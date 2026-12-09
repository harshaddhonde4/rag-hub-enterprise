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

export async function uploadDocumentRequest(
  token: string,
  file: File,
  departmentId: string,
  classification: 'public' | 'internal' | 'confidential' | 'restricted'
): Promise<{ message?: string; chunks?: number }> {
  if (token?.startsWith('sandbox_') || isExplicitSandboxActive()) {
    await new Promise(r => setTimeout(r, 250));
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
      content: `Sandbox content extracted from ${file.name}. Department: ${departmentId}.`
    });
    return { message: `Document "${file.name}" indexed into offline sandbox.` };
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('departmentId', departmentId);
  formData.append('classification', classification);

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
