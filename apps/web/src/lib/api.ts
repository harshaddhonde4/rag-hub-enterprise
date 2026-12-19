import { handleSandboxApi, SANDBOX_DOCUMENTS } from '../sandbox-store';
import { API_BASE } from './env';

export { API_BASE };

const EXPLICIT_SANDBOX_KEY = 'raghub_explicit_sandbox';

export function isExplicitSandboxActive(): boolean {
  try {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('demo') === 'sandbox') {
        window.sessionStorage.setItem(EXPLICIT_SANDBOX_KEY, 'true');
        return true;
      }
      return window.sessionStorage.getItem(EXPLICIT_SANDBOX_KEY) === 'true';
    }
  } catch {
    return false;
  }
  return false;
}

export function enableExplicitSandbox(): void {
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(EXPLICIT_SANDBOX_KEY, 'true');
    }
  } catch {}
}

export function disableExplicitSandbox(): void {
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(EXPLICIT_SANDBOX_KEY);
    }
  } catch {}
}

function notifyIfUnauthorized(status: number, token?: string, message?: string): void {
  if (
    status === 401 &&
    token &&
    typeof window !== 'undefined' &&
    typeof window.dispatchEvent === 'function' &&
    typeof CustomEvent === 'function'
  ) {
    window.dispatchEvent(
      new CustomEvent('raghub:unauthorized', {
        detail: { message: message || 'Your session has expired or is invalid. Please sign in again.' }
      })
    );
  }
}

export async function apiRequest<T = any>(path: string, token?: string, options?: RequestInit): Promise<T> {
  const normalizedPath = path.startsWith('/api') ? path.replace(/^\/api/, '') : path;

  // Offline demo sandbox runs ONLY when explicitly opted into or using a sandbox_ session token.
  // Live authentication failures (401/403/404) or backend errors never silently bypass security.
  if (token?.startsWith('sandbox_') || isExplicitSandboxActive()) {
    return handleSandboxApi(normalizedPath, token, options) as T;
  }

  const response = await fetch(`${API_BASE}${normalizedPath}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options?.headers || {})
    }
  });

  const body = await response.json().catch(() => ({ error: 'Non-JSON server response' }));
  if (!response.ok) {
    if (!normalizedPath.startsWith('/auth/')) {
      notifyIfUnauthorized(response.status, token, body.error);
    }
    const err = new Error(body.error || `Request failed (${response.status}).`) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }
  return body as T;
}

export async function downloadDocumentRequest(
  documentId: string,
  token: string,
  fallbackTitle: string
): Promise<{ filename: string; content: string }> {
  if (token?.startsWith('sandbox_') || isExplicitSandboxActive()) {
    return handleSandboxApi(`/documents/${documentId}/download`, token, { method: 'GET' }) as {
      filename: string;
      content: string;
    };
  }

  const response = await fetch(`${API_BASE}/documents/${documentId}/download`, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });
  if (!response.ok) {
    const errBody = await response.json().catch(() => ({ error: `Download failed (${response.status}).` }));
    notifyIfUnauthorized(response.status, token, errBody.error);
    const err = new Error(errBody.error || `Download failed (${response.status}).`) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }
  const content = await response.text();
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="([^"]+)"/i);
  const safeStem = fallbackTitle.replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 80) || 'document';
  return {
    filename: match?.[1] || `${safeStem}-sanitized.txt`,
    content
  };
}

export async function uploadDocumentRequest(
  token: string,
  file: File,
  departmentId: string,
  classification: 'public' | 'internal' | 'confidential' | 'restricted',
  dlpMode: 'redact' | 'audit' | 'strict' = 'redact'
): Promise<{ message?: string; chunks?: number; dlpRedactionsCount?: number }> {
  if (token?.startsWith('sandbox_') || isExplicitSandboxActive()) {
    await new Promise(r => setTimeout(r, 250));
    const sample = typeof file.text === 'function' ? await file.text().catch(() => '') : '';
    const emailMatches = (sample.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g) || []).length;
    const secretMatches = (sample.match(/\b(?:sk-[A-Za-z0-9_-]{16,}|rh_live_[A-Za-z0-9_-]{12,}|AKIA[0-9A-Z]{16})\b/g) || []).length;
    if (dlpMode === 'strict' && secretMatches > 0) {
      const err = new Error(
        `Strict DLP policy blocked ingestion: detected ${secretMatches} API Secret / Private Key. Switch DLP mode to Redact & Index to sanitize automatically.`
      ) as Error & { status?: number };
      err.status = 422;
      throw err;
    }
    const redactions = dlpMode === 'redact' ? emailMatches + secretMatches : 0;
    const findings: Array<{ category: 'secret_key' | 'email'; label: string; severity: 'critical' | 'medium'; count: number }> = [];
    if (secretMatches > 0) findings.push({ category: 'secret_key', label: 'API Secret / Private Key', severity: 'critical', count: secretMatches });
    if (emailMatches > 0) findings.push({ category: 'email', label: 'Personal / Corporate Email', severity: 'medium', count: emailMatches });

    SANDBOX_DOCUMENTS.unshift({
      id: 'doc-' + Date.now(),
      title: file.name,
      summary: `Offline Sandbox indexed document: ${file.name}.`,
      mimeType: file.type || 'text/plain',
      departmentId,
      classification,
      status: 'ready',
      byteSize: file.size,
      updatedAt: new Date().toISOString(),
      content: `Sandbox content extracted from ${file.name}. Department: ${departmentId}.`,
      dlpMode,
      dlpRedactionsCount: redactions,
      dlpFindings: findings
    });
    return {
      message:
        redactions > 0
          ? `Document "${file.name}" indexed into offline sandbox (${redactions} sensitive items redacted by Zero-Trust DLP).`
          : `Document "${file.name}" indexed into offline sandbox.`,
      dlpRedactionsCount: redactions
    };
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('departmentId', departmentId);
  formData.append('classification', classification);
  formData.append('dlpMode', dlpMode);

  const res = await fetch(`${API_BASE}/documents/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: formData
  });
  const data = await res.json().catch(() => ({ error: 'Upload failed' }));
  if (!res.ok) {
    notifyIfUnauthorized(res.status, token, data.error);
    const err = new Error(data.error || 'Upload failed') as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data;
}
