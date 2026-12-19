import React, { type FormEvent } from 'react';
import { Bot, CheckCircle2, Download, Eye, FileText, Filter, Lock, Search, ShieldCheck, Sparkles, Trash2, Upload } from 'lucide-react';
import { formatBytes } from '../../lib/export';
import { canUserPerform } from '../../lib/rbac';
import type { Department, DocumentItem, Role } from '../../types/domain';

interface DocumentsTabProps {
  role?: Role;
  isCompanyAdmin: boolean;
  departments: Department[];
  uploadDepartments: Department[];
  uploadDeptId: string;
  setUploadDeptId: (id: string) => void;
  uploadClassification: 'public' | 'internal' | 'confidential' | 'restricted';
  setUploadClassification: (cls: 'public' | 'internal' | 'confidential' | 'restricted') => void;
  uploadDlpMode?: 'redact' | 'audit' | 'strict';
  setUploadDlpMode?: (mode: 'redact' | 'audit' | 'strict') => void;
  uploadFile: File | null;
  setUploadFile: (f: File | null) => void;
  isUploading: boolean;
  onUpload: (e: FormEvent) => void;
  documents: DocumentItem[];
  filteredDocs: DocumentItem[];
  docSearch: string;
  setDocSearch: (s: string) => void;
  docClassificationFilter: 'all' | 'internal' | 'confidential' | 'restricted' | 'public';
  setDocClassificationFilter: (c: 'all' | 'internal' | 'confidential' | 'restricted' | 'public') => void;
  onOpenBriefing: (doc: DocumentItem) => void;
  onGenerateSummary: (doc: DocumentItem) => void;
  onOpenToolForDoc: (doc: DocumentItem, mode: 'summarize' | 'checklist') => void;
  onAskDocInChat: (doc: DocumentItem) => void;
  onInspectReferences: (doc: DocumentItem) => void;
  onDeleteDocument: (docId: string, title: string) => void;
  onUpdateClassification?: (docId: string, classification: 'public' | 'internal' | 'confidential' | 'restricted') => void;
  onDownloadDocument?: (doc: DocumentItem) => void;
}

export function DocumentsTab({
  role,
  isCompanyAdmin,
  departments,
  uploadDepartments,
  uploadDeptId,
  setUploadDeptId,
  uploadClassification,
  setUploadClassification,
  uploadDlpMode = 'redact',
  setUploadDlpMode,
  uploadFile,
  setUploadFile,
  isUploading,
  onUpload,
  documents,
  filteredDocs,
  docSearch,
  setDocSearch,
  docClassificationFilter,
  setDocClassificationFilter,
  onOpenBriefing,
  onGenerateSummary,
  onOpenToolForDoc,
  onAskDocInChat,
  onInspectReferences,
  onDeleteDocument,
  onUpdateClassification,
  onDownloadDocument
}: DocumentsTabProps) {
  const canUpload = canUserPerform(role, 'documents:write');
  const canDelete = canUserPerform(role, 'documents:delete');
  const canAnalyze = canUserPerform(role, 'documents:analyze');
  const canChat = canUserPerform(role, 'rag:query');

  return (
    <div className="documents-tab-layout">
      {canUpload ? (
        <div className="upload-container card">
          <div className="upload-header">
            <div>
              <h2>Upload & Ingest Knowledge Document</h2>
              <p>Accepts PDF, DOCX, TXT, Markdown, CSV, and JSON. Extracted, vectorized, and summarized automatically.</p>
            </div>
          </div>

          <form onSubmit={onUpload} className="upload-form">
            <div className="upload-fields-row">
              <div className="field-group">
                <label>Target Department Scope</label>
                <select value={uploadDeptId} onChange={e => setUploadDeptId(e.target.value)} className="form-select">
                  {(isCompanyAdmin ? uploadDepartments : departments).map(d => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <label>Data Classification Level</label>
                <select
                  value={uploadClassification}
                  onChange={e => setUploadClassification(e.target.value as 'public' | 'internal' | 'confidential' | 'restricted')}
                  className="form-select"
                >
                  <option value="internal">Internal (Default)</option>
                  <option value="confidential">Confidential</option>
                  <option value="restricted">Restricted (Sensitive)</option>
                  <option value="public">Public</option>
                </select>
              </div>

              <div className="field-group">
                <label>Zero-Trust DLP Policy</label>
                <select
                  value={uploadDlpMode}
                  onChange={e => setUploadDlpMode?.(e.target.value as 'redact' | 'audit' | 'strict')}
                  className="form-select"
                  title="Controls how PII, SSNs, payment cards, and API secrets are handled prior to vector indexing"
                >
                  <option value="redact">Redact PII &amp; Secrets (Default)</option>
                  <option value="audit">Audit &amp; Flag Findings Only</option>
                  <option value="strict">Strict Block Secrets / IDs</option>
                </select>
              </div>

              <div className="field-group file-field">
                <label>File Document (Max 15MB)</label>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.md,.markdown,.csv,.json"
                  onChange={e => setUploadFile(e.target.files?.[0] || null)}
                />
              </div>

              <button type="submit" className="btn-primary upload-btn" disabled={isUploading || !uploadFile}>
                <Upload size={16} />
                <span>{isUploading ? 'Chunking & Embedding...' : 'Upload & Index'}</span>
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '16px 20px' }}>
          <Lock size={18} className="accent-icon" />
          <div>
            <strong>Read-Only Knowledge Access ({role || 'member'})</strong>
            <p style={{ margin: '2px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>
              Least-privilege RBAC restricts document ingestion and deletion to Department Administrators and Tenant Administrators.
            </p>
          </div>
        </div>
      )}

      <div className="documents-table-card card">
        <div className="table-top-bar">
          <div className="search-wrap">
            <Search size={16} />
            <input
              type="text"
              placeholder="Search documents by title or abstract content..."
              value={docSearch}
              onChange={e => setDocSearch(e.target.value)}
            />
          </div>
          <div className="table-count">
            Showing {filteredDocs.length} of {documents.length} documents
          </div>
        </div>

        <div className="doc-filter-pills">
          <span className="filter-pill-label">
            <Filter size={13} /> Classification:
          </span>
          {(['all', 'internal', 'confidential', 'restricted', 'public'] as const).map(cls => (
            <button
              key={cls}
              type="button"
              className={`doc-filter-pill ${docClassificationFilter === cls ? 'active' : ''}`}
              onClick={() => setDocClassificationFilter(cls)}
            >
              {cls.charAt(0).toUpperCase() + cls.slice(1)}
            </button>
          ))}
        </div>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Document Title & Executive Abstract</th>
                <th>Classification</th>
                <th>Status</th>
                <th>File Size</th>
                <th>Ingested</th>
                <th className="actions-header">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredDocs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty-table-cell">
                    No documents found matching the current search or department filter.
                  </td>
                </tr>
              ) : (
                filteredDocs.map(doc => (
                  <tr key={doc.id}>
                    <td className="doc-main-col">
                      <div className="doc-title-row">
                        <FileText size={16} className="doc-type-icon" />
                        <button
                          type="button"
                          className="doc-title-text"
                          style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left', font: 'inherit' }}
                          onClick={() => onOpenBriefing(doc)}
                        >
                          {doc.title}
                        </button>
                      </div>
                      {doc.summary ? (
                        <p className="doc-abstract-text" onClick={() => onOpenBriefing(doc)}>
                          {doc.summary.slice(0, 240)}
                          {doc.summary.length > 240 ? '…' : ''}
                        </p>
                      ) : canAnalyze ? (
                        <button type="button" className="btn-link inline-btn" onClick={() => onGenerateSummary(doc)}>
                          <Sparkles size={12} /> Generate AI Abstract
                        </button>
                      ) : null}
                    </td>
                    <td>
                      {canUpload && onUpdateClassification ? (
                        <select
                          aria-label={`Classification for ${doc.title}`}
                          value={doc.classification}
                          onChange={e =>
                            onUpdateClassification(
                              doc.id,
                              e.target.value as 'public' | 'internal' | 'confidential' | 'restricted'
                            )
                          }
                          className={`classification-select ${doc.classification}`}
                          title="Update document data classification level"
                        >
                          <option value="public">Public</option>
                          <option value="internal">Internal</option>
                          <option value="confidential">Confidential</option>
                          <option value="restricted">Restricted</option>
                        </select>
                      ) : (
                        <span className={`tag-pill ${doc.classification}`}>{doc.classification}</span>
                      )}
                    </td>
                    <td>
                      <div className="doc-status-stack">
                        <span className={`status-pill ${doc.status}`}>{doc.status}</span>
                        {(doc.dlpRedactionsCount ?? 0) > 0 ? (
                          <span
                            className="dlp-pill redacted"
                            title={`DLP (${doc.dlpMode || 'redact'}): ${doc.dlpFindings?.map(f => `${f.count} ${f.label}`).join(', ') || `${doc.dlpRedactionsCount} items redacted`}`}
                          >
                            <ShieldCheck size={11} /> {doc.dlpRedactionsCount} Redacted
                          </span>
                        ) : (doc.dlpFindings?.length ?? 0) > 0 ? (
                          <span
                            className="dlp-pill audited"
                            title={`DLP Audit Alert: ${doc.dlpFindings?.map(f => `${f.count} ${f.label}`).join(', ')}`}
                          >
                            ⚠ PII Audited
                          </span>
                        ) : (
                          <span className="dlp-pill clean" title="Zero-Trust DLP scan verified no exposed PII or secrets">
                            <ShieldCheck size={11} /> DLP Clean
                          </span>
                        )}
                      </div>
                    </td>
                    <td>{formatBytes(doc.byteSize)}</td>
                    <td>{new Date(doc.updatedAt).toLocaleDateString()}</td>
                    <td>
                      <div className="table-actions">
                        {canAnalyze && (
                          <>
                            <button
                              type="button"
                              className="btn-toolbar-action"
                              onClick={() => onOpenToolForDoc(doc, 'summarize')}
                              title="Generate Executive Briefing & Analysis"
                            >
                              <Sparkles size={13} /> Summarize
                            </button>
                            <button
                              type="button"
                              className="btn-toolbar-action"
                              onClick={() => onOpenToolForDoc(doc, 'checklist')}
                              title="Extract Mandatory Compliance Checklist"
                            >
                              <CheckCircle2 size={13} /> Checklist
                            </button>
                          </>
                        )}
                        {canChat && (
                          <button
                            type="button"
                            className="btn-toolbar-action"
                            onClick={() => onAskDocInChat(doc)}
                            title="Ask Copilot About This Resource"
                          >
                            <Bot size={13} /> Ask Chat
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => onInspectReferences(doc)}
                          title="Inspect Chunks & 1536-d Embeddings"
                        >
                          <Eye size={15} />
                        </button>
                        {onDownloadDocument && (
                          <button
                            type="button"
                            className="btn-icon"
                            onClick={() => onDownloadDocument(doc)}
                            title="Download DLP-Sanitized Text"
                            aria-label={`Download ${doc.title}`}
                          >
                            <Download size={15} />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            className="btn-icon danger-icon"
                            onClick={() => onDeleteDocument(doc.id, doc.title)}
                            title="Delete Document"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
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
