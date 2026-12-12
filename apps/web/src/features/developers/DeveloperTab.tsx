import React, { type FormEvent } from 'react';
import { AlertCircle, BookOpen, Check, CheckCircle2, Clock, Copy, Download, KeyRound, Play, Plus, Radio, RefreshCw, Trash2, Zap } from 'lucide-react';
import { ModalShell } from '../../components/ui/ModalShell';
import type { ApiKeyItem, Department, SearchMode, WebhookItem } from '../../types/domain';

interface DeveloperTabProps {
  apiKeys: ApiKeyItem[];
  webhooks: WebhookItem[];
  departments: Department[];
  selectedDeptId: string;
  playgroundQuery: string;
  setPlaygroundQuery: (q: string) => void;
  playgroundDeptId: string;
  setPlaygroundDeptId: (id: string) => void;
  playgroundMode: SearchMode;
  setPlaygroundMode: (m: SearchMode) => void;
  playgroundLoading: boolean;
  playgroundResult: any | null;
  playgroundLatency: number | null;
  codeSnippetLang: 'curl' | 'python' | 'node' | 'go';
  setCodeSnippetLang: (lang: 'curl' | 'python' | 'node' | 'go') => void;
  copiedSnippet: boolean;
  webhookTestingId: string | null;
  webhookTestMessage: string | null;
  newKeyModal: boolean;
  setNewKeyModal: (open: boolean) => void;
  newKeyName: string;
  setNewKeyName: (n: string) => void;
  newKeyScopes: string[];
  setNewKeyScopes: (s: string[]) => void;
  newKeyExpires: number;
  setNewKeyExpires: (d: number) => void;
  newKeyLoading: boolean;
  newKeySecretModal: { name: string; keySecret: string; keyPrefix: string } | null;
  setNewKeySecretModal: (m: { name: string; keySecret: string; keyPrefix: string } | null) => void;
  newWebhookModal: boolean;
  setNewWebhookModal: (open: boolean) => void;
  newWebhookName: string;
  setNewWebhookName: (n: string) => void;
  newWebhookUrl: string;
  setNewWebhookUrl: (u: string) => void;
  newWebhookEvents: string[];
  setNewWebhookEvents: (e: string[]) => void;
  newWebhookLoading: boolean;
  onRefresh: () => void;
  onCreateApiKey: (e: FormEvent) => void;
  onRevokeApiKey: (keyId: string) => void;
  onCreateWebhook: (e: FormEvent) => void;
  onDeleteWebhook: (webhookId: string) => void;
  onTestWebhook: (webhookId: string) => void;
  onRunPlaygroundQuery: () => void;
  onDownloadOpenApiSpec: () => void;
  onCopyText: (text: string, label?: string) => void;
  onCopySnippet: (snippet: string) => void;
}

export function DeveloperTab(props: DeveloperTabProps) {
  const {
    apiKeys,
    webhooks,
    departments,
    selectedDeptId,
    playgroundQuery,
    setPlaygroundQuery,
    playgroundDeptId,
    setPlaygroundDeptId,
    playgroundMode,
    setPlaygroundMode,
    playgroundLoading,
    playgroundResult,
    playgroundLatency,
    codeSnippetLang,
    setCodeSnippetLang,
    copiedSnippet,
    webhookTestingId,
    webhookTestMessage,
    newKeyModal,
    setNewKeyModal,
    newKeyName,
    setNewKeyName,
    newKeyScopes,
    setNewKeyScopes,
    newKeyExpires,
    setNewKeyExpires,
    newKeyLoading,
    newKeySecretModal,
    setNewKeySecretModal,
    newWebhookModal,
    setNewWebhookModal,
    newWebhookName,
    setNewWebhookName,
    newWebhookUrl,
    setNewWebhookUrl,
    newWebhookEvents,
    setNewWebhookEvents,
    newWebhookLoading,
    onRefresh,
    onCreateApiKey,
    onRevokeApiKey,
    onCreateWebhook,
    onDeleteWebhook,
    onTestWebhook,
    onRunPlaygroundQuery,
    onDownloadOpenApiSpec,
    onCopyText,
    onCopySnippet
  } = props;

  const getCurrentCodeSnippet = () => {
    const host = typeof window !== 'undefined' ? window.location.origin : 'https://api.raghub.enterprise';
    const targetDeptId = playgroundDeptId || selectedDeptId || departments[0]?.id || '00000000-0000-0000-0000-000000000011';

    if (codeSnippetLang === 'curl') {
      return `curl -X POST "${host}/api/rag/query" \\
  -H "Authorization: Bearer rh_live_••••••••••••" \\
  -H "Content-Type: application/json" \\
  -d '{
    "question": "${playgroundQuery.replace(/"/g, '\\"')}",
    "departmentId": "${targetDeptId}",
    "searchMode": "${playgroundMode}"
  }'`;
    }
    if (codeSnippetLang === 'python') {
      return `import requests

url = "${host}/api/rag/query"
headers = {
    "Authorization": "Bearer rh_live_••••••••••••",
    "Content-Type": "application/json"
}
payload = {
    "question": "${playgroundQuery.replace(/"/g, '\\"')}",
    "departmentId": "${targetDeptId}",
    "searchMode": "${playgroundMode}"
}

response = requests.post(url, headers=headers, json=payload, timeout=20)
data = response.json()

print(f"Status: {response.status_code}")
print("Answer:", data.get("answer"))
for c in data.get("citations", []):
    print(f" - [{c.get('title')}] Score: {c.get('score')}")`;
    }
    if (codeSnippetLang === 'node') {
      return `// Enterprise RAG Hub API Client (Node.js 18+ / TypeScript)
const response = await fetch('${host}/api/rag/query', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer rh_live_••••••••••••',
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    question: '${playgroundQuery.replace(/'/g, "\\'")}',
    departmentId: '${targetDeptId}',
    searchMode: '${playgroundMode}'
  })
});

const data = await response.json();
console.log('AI Copilot Response:', data.answer);
console.log('Retrieved citations:', data.citations?.map((c) => c.title));`;
    }
    return `package main

import (
\t"bytes"
\t"encoding/json"
\t"fmt"
\t"io"
\t"net/http"
)

func main() {
\turl := "${host}/api/rag/query"
\tpayload := map[string]string{
\t\t"question":     "${playgroundQuery.replace(/"/g, '\\"')}",
\t\t"departmentId": "${targetDeptId}",
\t\t"searchMode":   "${playgroundMode}",
\t}
\tbody, _ := json.Marshal(payload)

\treq, _ := http.NewRequest("POST", url, bytes.NewBuffer(body))
\treq.Header.Set("Authorization", "Bearer rh_live_••••••••••••")
\treq.Header.Set("Content-Type", "application/json")

\tclient := &http.Client{}
\tresp, err := client.Do(req)
\tif err != nil {
\t\tpanic(err)
\t}
\tdefer resp.Body.Close()

\trespBody, _ := io.ReadAll(resp.Body)
\tfmt.Printf("HTTP Status: %s\\nPayload: %s\\n", resp.Status, string(respBody))
}`;
  };

  const snippet = getCurrentCodeSnippet();

  return (
    <div className="developer-tab-layout">
      <div className="dev-metrics-grid">
        <div className="metric-card card">
          <div className="metric-icon-box dev-icon-indigo">
            <KeyRound size={22} />
          </div>
          <div className="metric-info">
            <span className="metric-label">Active API Credentials</span>
            <div className="metric-value-row">
              <strong className="metric-number">{apiKeys.filter(k => !k.revoked).length}</strong>
              <span className="metric-badge positive">Live Keys</span>
            </div>
            <span className="metric-subtext">Scoped programmatic authentication</span>
          </div>
        </div>

        <div className="metric-card card">
          <div className="metric-icon-box dev-icon-green">
            <Radio size={22} />
          </div>
          <div className="metric-info">
            <span className="metric-label">Registered Webhooks</span>
            <div className="metric-value-row">
              <strong className="metric-number">{webhooks.length}</strong>
              <span className="metric-badge neutral">HMAC-SHA256</span>
            </div>
            <span className="metric-subtext">SSRF-guarded outbound event delivery</span>
          </div>
        </div>

        <div className="metric-card card">
          <div className="metric-icon-box dev-icon-amber">
            <Zap size={22} />
          </div>
          <div className="metric-info">
            <span className="metric-label">API Rate Limit Quota</span>
            <div className="metric-value-row">
              <strong className="metric-number">60 req/min</strong>
              <span className="metric-badge positive">Standard</span>
            </div>
            <span className="metric-subtext">Isolated per tenant & boundary</span>
          </div>
        </div>
      </div>

      <div className="card dev-section-card">
        <div className="dev-card-header">
          <div>
            <div className="badge-tag">Credentials</div>
            <h2>Production & CI/CD API Keys</h2>
            <p>Issue scoped API keys (`rag:query`, `documents:read`, `documents:write`) with automatic scope enforcement.</p>
          </div>
          <div className="header-actions">
            <button type="button" className="btn-primary" onClick={() => setNewKeyModal(true)}>
              <Plus size={15} /> Generate New API Key
            </button>
            <button type="button" className="btn-outline" onClick={onRefresh}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        </div>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Key Name</th>
                <th>Key Identifier</th>
                <th>Permissions & Scopes</th>
                <th>Created</th>
                <th>Last Used</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {apiKeys.length === 0 ? (
                <tr>
                  <td colSpan={7} className="empty-table-cell">
                    No API keys generated yet. Click "Generate New API Key" to create your first credential.
                  </td>
                </tr>
              ) : (
                apiKeys.map(k => (
                  <tr key={k.id} className={k.revoked ? 'revoked-row' : ''}>
                    <td>
                      <strong>{k.name}</strong>
                    </td>
                    <td>
                      <code className="key-code">{k.keyPrefix}</code>
                    </td>
                    <td>
                      <div className="scopes-wrap">
                        {k.scopes.map(s => (
                          <span key={s} className="scope-tag">
                            {s}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{new Date(k.createdAt).toLocaleDateString()}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : 'Never'}</td>
                    <td>
                      <span className={`status-pill ${k.revoked ? 'status-rejected' : 'status-approved'}`}>
                        {k.revoked ? 'Revoked' : 'Active'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {!k.revoked && (
                        <button type="button" className="btn-danger sm" onClick={() => onRevokeApiKey(k.id)}>
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card dev-section-card playground-card">
        <div className="dev-card-header">
          <div>
            <div className="badge-tag info">Playground</div>
            <h2>Interactive API Testing Console</h2>
            <p>Execute programmatic queries against your authorized department boundary to verify retrieval responses in real time.</p>
          </div>
        </div>

        <div className="playground-grid">
          <div className="playground-input-col">
            <div className="form-group">
              <label>Target Department Scope</label>
              <select
                className="input-field"
                value={playgroundDeptId || selectedDeptId || departments[0]?.id || ''}
                onChange={e => setPlaygroundDeptId(e.target.value)}
              >
                {departments.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Search Strategy</label>
              <div className="mode-toggle-group">
                <button
                  type="button"
                  className={`mode-btn ${playgroundMode === 'auto' ? 'active' : ''}`}
                  onClick={() => setPlaygroundMode('auto')}
                >
                  Auto (Adaptive)
                </button>
                <button
                  type="button"
                  className={`mode-btn ${playgroundMode === 'hybrid' ? 'active' : ''}`}
                  onClick={() => setPlaygroundMode('hybrid')}
                >
                  Hybrid RRF
                </button>
                <button
                  type="button"
                  className={`mode-btn ${playgroundMode === 'vector' ? 'active' : ''}`}
                  onClick={() => setPlaygroundMode('vector')}
                >
                  Dense Vector
                </button>
                <button
                  type="button"
                  className={`mode-btn ${playgroundMode === 'keyword' ? 'active' : ''}`}
                  onClick={() => setPlaygroundMode('keyword')}
                >
                  Lexical BM25
                </button>
              </div>
            </div>

            <div className="form-group">
              <label>Query Question</label>
              <textarea
                rows={3}
                className="input-field"
                value={playgroundQuery}
                onChange={e => setPlaygroundQuery(e.target.value)}
                placeholder="Enter a technical prompt or compliance query..."
              />
            </div>

            <button
              type="button"
              className="btn-primary"
              disabled={playgroundLoading}
              onClick={onRunPlaygroundQuery}
              style={{ width: '100%', justifyContent: 'center' }}
            >
              <Play size={15} className={playgroundLoading ? 'spin-icon' : ''} />
              <span>{playgroundLoading ? 'Executing Query...' : 'Send API Test Request'}</span>
            </button>
          </div>

          <div className="playground-output-col">
            <div className="playground-output-header">
              <span className="output-title">API Response (JSON Output)</span>
              {playgroundLatency !== null && (
                <span className="latency-badge">
                  <Clock size={12} /> {playgroundLatency} ms
                </span>
              )}
            </div>

            <div className="playground-terminal">
              {playgroundLoading ? (
                <div className="terminal-loading">
                  <RefreshCw size={20} className="spin-icon" />
                  <span>Querying pgvector & LLM inference...</span>
                </div>
              ) : playgroundResult ? (
                <pre className="terminal-code">{JSON.stringify(playgroundResult, null, 2)}</pre>
              ) : (
                <div className="terminal-placeholder">
                  <span>Click "Send API Test Request" to inspect the live JSON response payload, citations, and similarity scores.</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="card dev-section-card snippets-card">
        <div className="dev-card-header">
          <div>
            <div className="badge-tag">Integration</div>
            <h2>Multi-Language SDK Quickstart Snippets</h2>
            <p>Copy drop-in boilerplate code matching the live `/api/rag/query` schema.</p>
          </div>
          <div className="snippet-lang-tabs">
            {(['curl', 'python', 'node', 'go'] as const).map(lang => (
              <button
                key={lang}
                type="button"
                className={`lang-tab ${codeSnippetLang === lang ? 'active' : ''}`}
                onClick={() => setCodeSnippetLang(lang)}
              >
                {lang === 'curl' ? 'cURL' : lang === 'python' ? 'Python (requests)' : lang === 'node' ? 'Node.js / TS' : 'Go (net/http)'}
              </button>
            ))}
          </div>
        </div>

        <div className="code-snippet-box">
          <div className="snippet-toolbar">
            <span className="snippet-filename">
              {codeSnippetLang === 'curl' && 'terminal.sh'}
              {codeSnippetLang === 'python' && 'query_rag.py'}
              {codeSnippetLang === 'node' && 'rag-client.ts'}
              {codeSnippetLang === 'go' && 'main.go'}
            </span>
            <button type="button" className="btn-icon-subtle" onClick={() => onCopySnippet(snippet)} title="Copy code snippet">
              {copiedSnippet ? <Check size={14} style={{ color: '#10b981' }} /> : <Copy size={14} />}
              <span>{copiedSnippet ? 'Copied!' : 'Copy Code'}</span>
            </button>
          </div>
          <pre className="snippet-pre">
            <code>{snippet}</code>
          </pre>
        </div>
      </div>

      <div className="card dev-section-card">
        <div className="dev-card-header">
          <div>
            <div className="badge-tag">Automation</div>
            <h2>Event Webhooks & SIEM Streaming</h2>
            <p>SSRF-validated HTTPS webhooks signed with HMAC-SHA256 (`X-RagHub-Signature-256`).</p>
          </div>
          <button type="button" className="btn-primary" onClick={() => setNewWebhookModal(true)}>
            <Plus size={15} /> Register Webhook
          </button>
        </div>

        {webhookTestMessage && (
          <div className="info-banner" style={{ marginBottom: 16 }}>
            <CheckCircle2 size={16} style={{ color: '#10b981' }} />
            <span>{webhookTestMessage}</span>
          </div>
        )}

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Webhook Name</th>
                <th>Payload URL</th>
                <th>Subscribed Events</th>
                <th>Last Triggered</th>
                <th>Status Code</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {webhooks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty-table-cell">
                    No webhooks configured yet. Register an HTTPS webhook URL to receive real-time signed JSON payloads.
                  </td>
                </tr>
              ) : (
                webhooks.map(wh => (
                  <tr key={wh.id}>
                    <td>
                      <strong>{wh.name}</strong>
                    </td>
                    <td>
                      <code className="url-code">{wh.url}</code>
                    </td>
                    <td>
                      <div className="scopes-wrap">
                        {wh.events.map(ev => (
                          <span key={ev} className="scope-tag event">
                            {ev}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {wh.lastTriggeredAt ? new Date(wh.lastTriggeredAt).toLocaleString() : 'Pending trigger'}
                    </td>
                    <td>
                      {wh.lastStatusCode ? (
                        <span className={`status-pill ${wh.lastStatusCode >= 200 && wh.lastStatusCode < 300 ? 'status-approved' : 'status-rejected'}`}>
                          HTTP {wh.lastStatusCode}
                        </span>
                      ) : (
                        <span className="meta-text">—</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="actions-cluster" style={{ justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="btn-outline sm"
                          onClick={() => onTestWebhook(wh.id)}
                          disabled={webhookTestingId === wh.id}
                          title="Send signed HTTP POST ping"
                        >
                          {webhookTestingId === wh.id ? 'Dispatching...' : 'Send Test Ping'}
                        </button>
                        <button type="button" className="btn-icon" onClick={() => onDeleteWebhook(wh.id)} title="Delete webhook">
                          <Trash2 size={15} style={{ color: 'var(--accent-red)' }} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card dev-section-card openapi-card">
        <div className="openapi-content">
          <div className="openapi-icon-box">
            <BookOpen size={24} />
          </div>
          <div>
            <h3>OpenAPI 3.0.3 Specification</h3>
            <p>Download the live machine-readable OpenAPI schema served by `/api/openapi.json` to generate typed client SDKs.</p>
          </div>
        </div>
        <button type="button" className="btn-outline" onClick={onDownloadOpenApiSpec}>
          <Download size={14} /> Download OpenAPI 3.0 (JSON)
        </button>
      </div>

      <ModalShell
        open={newKeyModal}
        onClose={() => setNewKeyModal(false)}
        titleId="new-key-modal-title"
        headerContent={
          <div>
            <h2 id="new-key-modal-title">Generate Enterprise API Key</h2>
            <p>Create programmatic credentials for automated CI/CD pipelines or microservices.</p>
          </div>
        }
      >
        <form onSubmit={onCreateApiKey}>
          <div className="modal-body">
            <div className="form-group">
              <label>Key Name / Description *</label>
              <input
                type="text"
                required
                className="input-field"
                placeholder="e.g. GitHub Actions Ingestion Pipeline"
                value={newKeyName}
                onChange={e => setNewKeyName(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>Authorized Scopes & Boundaries</label>
              <div className="scopes-selection-list">
                {[
                  { id: 'rag:query', label: 'rag:query — Query RAG knowledge copilot' },
                  { id: 'documents:read', label: 'documents:read — Read and list authorized documents' },
                  { id: 'documents:write', label: 'documents:write — Upload and delete documents' },
                  { id: 'departments:read', label: 'departments:read — Inspect department boundaries' }
                ].map(scope => (
                  <label key={scope.id} className="scope-checkbox-label">
                    <input
                      type="checkbox"
                      checked={newKeyScopes.includes(scope.id)}
                      onChange={e => {
                        if (e.target.checked) setNewKeyScopes([...newKeyScopes, scope.id]);
                        else setNewKeyScopes(newKeyScopes.filter(s => s !== scope.id));
                      }}
                    />
                    <span>{scope.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="form-group">
              <label>Key Expiration</label>
              <select className="input-field" value={newKeyExpires} onChange={e => setNewKeyExpires(Number(e.target.value))}>
                <option value={30}>30 Days</option>
                <option value={90}>90 Days (Recommended)</option>
                <option value={180}>180 Days</option>
                <option value={365}>1 Year</option>
              </select>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn-outline" onClick={() => setNewKeyModal(false)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={newKeyLoading || !newKeyName.trim()}>
              {newKeyLoading ? 'Generating Key...' : 'Generate API Key'}
            </button>
          </div>
        </form>
      </ModalShell>

      <ModalShell
        open={Boolean(newKeySecretModal)}
        onClose={() => setNewKeySecretModal(null)}
        titleId="key-secret-modal-title"
        headerContent={
          <div>
            <h2 id="key-secret-modal-title">API Key Generated Successfully</h2>
            <p>Save your secret token in a secure password manager or CI/CD secrets store.</p>
          </div>
        }
        footer={
          <button type="button" className="btn-primary" onClick={() => setNewKeySecretModal(null)}>
            I Have Saved This Key
          </button>
        }
      >
        {newKeySecretModal && (
          <div className="modal-body">
            <div className="alert-banner warning" style={{ marginBottom: 16 }}>
              <AlertCircle size={18} />
              <div>
                <strong>Important Security Notice</strong>
                <p style={{ margin: 0, fontSize: 12.5 }}>
                  This secret token will NEVER be displayed again. If you lose this key, revoke it and generate a new one.
                </p>
              </div>
            </div>

            <div className="form-group">
              <label>Key Name</label>
              <p style={{ margin: '4px 0 12px', fontWeight: 600 }}>{newKeySecretModal.name}</p>
            </div>

            <div className="form-group">
              <label>Secret API Token</label>
              <div className="secret-copy-box">
                <input type="text" readOnly value={newKeySecretModal.keySecret} className="input-field key-secret-input" />
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => onCopyText(newKeySecretModal.keySecret, 'API key copied to clipboard.')}
                >
                  <Copy size={14} /> Copy
                </button>
              </div>
            </div>
          </div>
        )}
      </ModalShell>

      <ModalShell
        open={newWebhookModal}
        onClose={() => setNewWebhookModal(false)}
        titleId="new-webhook-modal-title"
        headerContent={
          <div>
            <h2 id="new-webhook-modal-title">Register Event Webhook</h2>
            <p>Configure HTTPS endpoints for HMAC-SHA256 signed event notifications.</p>
          </div>
        }
      >
        <form onSubmit={onCreateWebhook}>
          <div className="modal-body">
            <div className="form-group">
              <label>Webhook Name *</label>
              <input
                type="text"
                required
                className="input-field"
                placeholder="e.g. Slack Security Alert Bot"
                value={newWebhookName}
                onChange={e => setNewWebhookName(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>Endpoint URL (HTTPS) *</label>
              <input
                type="url"
                required
                className="input-field"
                placeholder="https://api.yourcompany.com/webhooks/rag"
                value={newWebhookUrl}
                onChange={e => setNewWebhookUrl(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>Subscribed Event Types</label>
              <div className="scopes-selection-list">
                {[
                  { id: 'document.indexed', label: 'document.indexed — Triggered when a new document is vectorized' },
                  { id: 'copilot.query', label: 'copilot.query — Triggered when a user queries RAG copilot' },
                  { id: 'security.boundary_breach', label: 'security.boundary_breach — Triggered on blocked boundary probes' },
                  { id: 'webhook.ping', label: 'webhook.ping — Diagnostic ping delivery test' }
                ].map(ev => (
                  <label key={ev.id} className="scope-checkbox-label">
                    <input
                      type="checkbox"
                      checked={newWebhookEvents.includes(ev.id)}
                      onChange={e => {
                        if (e.target.checked) setNewWebhookEvents([...newWebhookEvents, ev.id]);
                        else setNewWebhookEvents(newWebhookEvents.filter(x => x !== ev.id));
                      }}
                    />
                    <span>{ev.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn-outline" onClick={() => setNewWebhookModal(false)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={newWebhookLoading || !newWebhookName.trim() || !newWebhookUrl.trim()}>
              {newWebhookLoading ? 'Registering...' : 'Register Webhook'}
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}
