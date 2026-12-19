import React from 'react';
import { AlertTriangle, Download, Lock, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import type { AuditEvent, AuditVerifyResult } from '../../types/domain';

interface AuditTabProps {
  auditLogs: AuditEvent[];
  filteredAuditLogs: AuditEvent[];
  auditSearch: string;
  setAuditSearch: (s: string) => void;
  auditActionFilter: string;
  setAuditActionFilter: (a: string) => void;
  auditVerifying: boolean;
  auditVerifyResult: AuditVerifyResult | null;
  onVerifyAuditChain: () => void;
  onDownloadCsv: () => void;
  onDownloadJson: () => void;
  onRefresh: () => void;
}

const KNOWN_AUDIT_ACTIONS = [
  'auth.login',
  'auth.password_changed',
  'rag.query',
  'rag.feedback',
  'rag.benchmark_executed',
  'security.guardrail_blocked',
  'security.dlp_upload_blocked',
  'document.ingested',
  'document.updated',
  'document.downloaded',
  'document.deleted',
  'document.summarized',
  'documents.compared',
  'rls.probe_executed',
  'department.created',
  'department.approved',
  'user.approved',
  'user.rejected',
  'user.updated',
  'developer.api_key_created',
  'developer.api_key_revoked',
  'developer.webhook_created',
  'developer.webhook_test_dispatched'
];

export function AuditTab({
  auditLogs,
  filteredAuditLogs,
  auditSearch,
  setAuditSearch,
  auditActionFilter,
  setAuditActionFilter,
  auditVerifying,
  auditVerifyResult,
  onVerifyAuditChain,
  onDownloadCsv,
  onDownloadJson,
  onRefresh
}: AuditTabProps) {
  const actionOptions = Array.from(new Set([...KNOWN_AUDIT_ACTIONS, ...auditLogs.map(l => l.action)]));

  return (
    <div className="audit-tab-layout">
      <div className="card">
        <div className="audit-header">
          <div>
            <h2>Immutable Compliance Audit Trail</h2>
            <p>Append-only PostgreSQL trigger-protected audit ledger with continuous SHA-256 hash chaining.</p>
          </div>
          <div className="header-actions">
            <button
              type="button"
              className="btn-outline"
              onClick={onVerifyAuditChain}
              disabled={auditVerifying}
              title="Cryptographically verify SHA-256 hash chain and Merkle root"
              style={{ borderColor: 'var(--brand-primary)', color: 'var(--brand-primary)' }}
            >
              <ShieldCheck size={14} className={auditVerifying ? 'spin-icon' : ''} />
              <span>{auditVerifying ? 'Verifying Chain...' : 'Verify Hash Chain'}</span>
            </button>
            <button type="button" className="btn-outline" onClick={onDownloadCsv} title="Export CSV for compliance audits">
              <Download size={14} /> Export CSV
            </button>
            <button type="button" className="btn-outline" onClick={onDownloadJson} title="Export raw JSON">
              <Download size={14} /> Export JSON
            </button>
            <button type="button" className="btn-outline" onClick={onRefresh}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        </div>

        {auditVerifyResult && (
          <div
            className="audit-verification-banner"
            style={
              !auditVerifyResult.verified
                ? { borderColor: 'rgba(239, 68, 68, 0.5)', background: 'rgba(239, 68, 68, 0.1)' }
                : undefined
            }
          >
            <div className="verification-badge">
              {auditVerifyResult.verified ? <ShieldCheck size={18} /> : <AlertTriangle size={18} color="#ef4444" />}
              <strong>
                {auditVerifyResult.verified
                  ? 'Cryptographic Hash Chain Verified (UNCOMPROMISED)'
                  : `Integrity Breach Detected at Event #${auditVerifyResult.brokenAtEventId || 'Unknown'}`}
              </strong>
            </div>
            <div className="verification-meta">
              <span>
                Events validated: <strong>{auditVerifyResult.eventsValidated}</strong>
              </span>
              <span>
                Algorithm: <code>{auditVerifyResult.algorithm}</code>
              </span>
              <span>
                Merkle Root: <code>{auditVerifyResult.merkleRoot?.slice(0, 16)}...</code>
              </span>
              <span>Certified: {new Date(auditVerifyResult.certifiedTimestamp).toLocaleTimeString()}</span>
            </div>
          </div>
        )}

        <div className="audit-controls">
          <div className="audit-search-wrap">
            <Search size={15} />
            <input
              type="text"
              placeholder="Search audit trail by action, entity, actor, or metadata..."
              value={auditSearch}
              onChange={e => setAuditSearch(e.target.value)}
            />
            {auditSearch && (
              <button type="button" className="btn-icon-subtle" onClick={() => setAuditSearch('')} aria-label="Clear search">
                <X size={14} />
              </button>
            )}
          </div>
          <select className="audit-action-select" value={auditActionFilter} onChange={e => setAuditActionFilter(e.target.value)}>
            <option value="ALL">All Actions</option>
            {actionOptions.map(action => (
              <option key={action} value={action}>
                {action}
              </option>
            ))}
          </select>
          <div className="table-count">
            Showing {filteredAuditLogs.length} of {auditLogs.length} events
          </div>
        </div>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Action</th>
                <th>Entity Type</th>
                <th>SHA-256 Chain Hash</th>
                <th>Metadata Payload</th>
              </tr>
            </thead>
            <tbody>
              {filteredAuditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="empty-table-cell">
                    No audit events recorded yet or matching query.
                  </td>
                </tr>
              ) : (
                filteredAuditLogs.map((log, idx) => (
                  <tr key={log.id ?? idx}>
                    <td style={{ whiteSpace: 'nowrap' }}>{new Date(log.createdAt).toLocaleString()}</td>
                    <td>
                      <span className="action-pill">{log.action}</span>
                    </td>
                    <td>{log.entityType}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <code className="hash-code" title={`Event ID: ${log.id || 'N/A'} | Prev: ${log.prevHash?.slice(0, 12) || 'genesis'}`}>
                        <Lock size={11} style={{ marginRight: 4, opacity: 0.7 }} />
                        {log.cryptoHash ? `sha256:${log.cryptoHash.slice(0, 16)}` : 'sha256:pending'}
                      </code>
                    </td>
                    <td>
                      <code className="metadata-code">{JSON.stringify(log.metadata || {})}</code>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
