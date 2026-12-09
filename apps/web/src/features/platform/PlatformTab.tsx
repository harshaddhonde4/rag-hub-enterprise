import React, { useState } from 'react';
import { Building2, FileText, Mail, RefreshCw, Search, StickyNote, Trash2, Users } from 'lucide-react';
import type { ContactInquiry, PlatformCompany } from '../../types/domain';

interface PlatformTabProps {
  dashboard: any;
  platformCompanies: PlatformCompany[];
  platformInquiries: ContactInquiry[];
  filteredInquiries: ContactInquiry[];
  newInquiriesCount: number;
  inquirySearch: string;
  setInquirySearch: (s: string) => void;
  inquiryFilter: 'all' | 'new' | 'in_review' | 'contacted' | 'archived';
  setInquiryFilter: (f: 'all' | 'new' | 'in_review' | 'contacted' | 'archived') => void;
  onApproveAction: (endpoint: string, message: string) => void;
  onUpdateInquiryStatus: (id: string, status: ContactInquiry['status'], adminNotes?: string) => void;
  onDeleteInquiry: (id: string) => void;
  onRefresh?: () => void;
}

export function PlatformTab({
  dashboard,
  platformCompanies,
  platformInquiries,
  filteredInquiries,
  newInquiriesCount,
  inquirySearch,
  setInquirySearch,
  inquiryFilter,
  setInquiryFilter,
  onApproveAction,
  onUpdateInquiryStatus,
  onDeleteInquiry,
  onRefresh
}: PlatformTabProps) {
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  return (
    <div className="platform-tab-layout">
      <div className="platform-metrics-grid platform-metrics-grid-4">
        <div className="metric-card card">
          <Building2 size={24} className="metric-icon" />
          <div className="metric-content">
            <span className="metric-title">Total Tenant Companies</span>
            <strong className="metric-value">{dashboard?.tenantCount ?? platformCompanies.length}</strong>
          </div>
        </div>
        <div className="metric-card card">
          <Users size={24} className="metric-icon" />
          <div className="metric-content">
            <span className="metric-title">Platform Users</span>
            <strong className="metric-value">{dashboard?.userCount ?? 0}</strong>
          </div>
        </div>
        <div className="metric-card card">
          <FileText size={24} className="metric-icon" />
          <div className="metric-content">
            <span className="metric-title">Total Indexed Documents</span>
            <strong className="metric-value">{dashboard?.documentCount ?? 0}</strong>
          </div>
        </div>
        <div className="metric-card card">
          <Mail size={24} className="metric-icon" />
          <div className="metric-content">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="metric-title">Sales Inquiries</span>
              {newInquiriesCount > 0 && (
                <span className="status-pill pending" style={{ fontSize: '11px', padding: '2px 6px' }}>
                  {newInquiriesCount} new
                </span>
              )}
            </div>
            <strong className="metric-value">{platformInquiries.length}</strong>
          </div>
        </div>
      </div>

      <div className="card platform-companies-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '12px' }}>
          <div>
            <h2 style={{ marginBottom: '4px' }}>Registered Tenant Organizations</h2>
            <p style={{ margin: 0 }}>Monitor multi-tenant boundaries and approve pending enterprise workspaces.</p>
          </div>
          {onRefresh && (
            <button type="button" className="btn-outline sm" onClick={onRefresh} title="Refresh Platform Metrics & Inquiries">
              <RefreshCw size={14} />
              <span>Refresh Data</span>
            </button>
          )}
        </div>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Company Name</th>
                <th>Slug</th>
                <th>Status</th>
                <th>Users</th>
                <th>Departments</th>
                <th>Documents</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {platformCompanies.map(c => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.name}</strong>
                  </td>
                  <td>
                    <code>{c.slug}</code>
                  </td>
                  <td>
                    <span className={`status-pill ${c.approvalStatus}`}>{c.approvalStatus}</span>
                  </td>
                  <td>{c.userCount}</td>
                  <td>{c.departmentCount}</td>
                  <td>{c.documentCount}</td>
                  <td>{new Date(c.createdAt).toLocaleDateString()}</td>
                  <td>
                    {c.approvalStatus === 'pending' && (
                      <div className="table-actions">
                        <button
                          type="button"
                          className="btn-primary sm"
                          onClick={() => onApproveAction(`/platform/companies/${c.id}/approve`, `Approved company: ${c.name}`)}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="btn-outline danger-btn sm"
                          onClick={() => onApproveAction(`/platform/companies/${c.id}/reject`, `Rejected company: ${c.name}`)}
                        >
                          Reject
                        </button>
                      </div>
                    )}
                    {c.approvalStatus === 'approved' && <span className="status-pill ready">Active</span>}
                    {c.approvalStatus === 'rejected' && <span className="status-pill rejected">Rejected</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card platform-companies-card" style={{ marginTop: '24px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '16px',
            marginBottom: '16px'
          }}
        >
          <div>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Mail size={20} className="accent-icon" />
              <span>Enterprise Sales & Architecture Inquiries</span>
              {newInquiriesCount > 0 && (
                <span className="status-pill pending" style={{ fontSize: '12px' }}>
                  {newInquiriesCount} New
                </span>
              )}
            </h2>
            <p style={{ margin: 0 }}>Prospective client requests submitted via the Contact Sales & Architecture consultation portal.</p>
          </div>
          <div className="team-filter-bar">
            <div className="search-bar platform-inquiry-search">
              <Search size={15} />
              <input
                type="text"
                placeholder="Search inquiries..."
                value={inquirySearch}
                onChange={e => setInquirySearch(e.target.value)}
                style={{ width: '100%' }}
              />
            </div>
            <div className="classification-filter-pills">
              {(['all', 'new', 'in_review', 'contacted', 'archived'] as const).map(tab => (
                <button
                  key={tab}
                  type="button"
                  className={`filter-pill ${inquiryFilter === tab ? 'active' : ''}`}
                  onClick={() => setInquiryFilter(tab)}
                >
                  {tab === 'all' && `All (${platformInquiries.length})`}
                  {tab === 'new' && `New (${newInquiriesCount})`}
                  {tab === 'in_review' && `In Review (${platformInquiries.filter(i => i.status === 'in_review').length})`}
                  {tab === 'contacted' && `Contacted (${platformInquiries.filter(i => i.status === 'contacted').length})`}
                  {tab === 'archived' && `Archived (${platformInquiries.filter(i => i.status === 'archived').length})`}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredInquiries.length === 0 ? (
          <div className="empty-state-notice" style={{ padding: '36px', textAlign: 'center' }}>
            <Mail size={32} style={{ opacity: 0.4, marginBottom: '8px' }} />
            <p>No enterprise inquiries matching current filter.</p>
          </div>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Prospective Client</th>
                  <th>Company & Scale</th>
                  <th>Department / Use Case</th>
                  <th>Requirements & Message</th>
                  <th>Status</th>
                  <th>Date Received</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredInquiries.map(inq => (
                  <tr key={inq.id}>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <strong>{inq.name}</strong>
                        <a
                          href={`mailto:${inq.email}?subject=RAG%20Hub%20Enterprise%20Architecture%20Consultation`}
                          style={{ fontSize: '12px', color: 'var(--accent)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        >
                          <Mail size={11} />
                          <span>{inq.email}</span>
                        </a>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <strong>{inq.company}</strong>
                        <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                          {inq.companySize ? `${inq.companySize} employees` : 'Enterprise'}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className="dept-badge">{inq.department || 'General Enterprise'}</span>
                    </td>
                    <td style={{ maxWidth: '300px' }}>
                      <p style={{ margin: 0, fontSize: '13px', lineHeight: '1.4', wordBreak: 'break-word' }}>{inq.message}</p>
                      {inq.adminNotes && editingNoteId !== inq.id && (
                        <div
                          style={{
                            marginTop: '6px',
                            fontSize: '11px',
                            color: 'var(--accent)',
                            background: 'var(--surface-sunken)',
                            padding: '4px 8px',
                            borderRadius: '4px'
                          }}
                        >
                          <strong>Note:</strong> {inq.adminNotes}
                        </div>
                      )}
                      {editingNoteId === inq.id && (
                        <div className="inquiry-note-editor">
                          <textarea
                            placeholder="Add internal architect follow-up note..."
                            value={noteDraft}
                            maxLength={4000}
                            onChange={e => setNoteDraft(e.target.value)}
                          />
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              className="btn-primary sm"
                              onClick={() => {
                                onUpdateInquiryStatus(inq.id, inq.status, noteDraft.trim());
                                setEditingNoteId(null);
                              }}
                            >
                              Save Note
                            </button>
                            <button
                              type="button"
                              className="btn-ghost sm"
                              onClick={() => {
                                setEditingNoteId(null);
                                setNoteDraft('');
                              }}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </td>
                    <td>
                      <span
                        className={`status-pill ${
                          inq.status === 'new'
                            ? 'pending'
                            : inq.status === 'in_review'
                            ? 'processing'
                            : inq.status === 'contacted'
                            ? 'ready'
                            : 'archived'
                        }`}
                      >
                        {inq.status === 'new'
                          ? 'New'
                          : inq.status === 'in_review'
                          ? 'In Review'
                          : inq.status === 'contacted'
                          ? 'Contacted'
                          : 'Archived'}
                      </span>
                    </td>
                    <td style={{ whiteSpace: 'nowrap', fontSize: '12px' }}>
                      {new Date(inq.createdAt).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </td>
                    <td>
                      <div className="table-actions" style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {inq.status !== 'in_review' && (
                          <button
                            type="button"
                            className="btn-outline sm"
                            title="Mark In Review"
                            onClick={() => onUpdateInquiryStatus(inq.id, 'in_review')}
                          >
                            In Review
                          </button>
                        )}
                        {inq.status !== 'contacted' && (
                          <button
                            type="button"
                            className="btn-primary sm"
                            title="Mark as Contacted"
                            onClick={() => onUpdateInquiryStatus(inq.id, 'contacted')}
                          >
                            Contacted
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-outline sm"
                          title={inq.adminNotes ? 'Edit Architect Note' : 'Add Architect Note'}
                          onClick={() => {
                            setEditingNoteId(inq.id);
                            setNoteDraft(inq.adminNotes || '');
                          }}
                        >
                          <StickyNote size={12} />
                          <span>{inq.adminNotes ? 'Edit Note' : 'Note'}</span>
                        </button>
                        <a
                          href={`mailto:${inq.email}?subject=RAG%20Hub%20Enterprise%20Follow-up%20for%20${encodeURIComponent(inq.company)}`}
                          className="btn-outline sm"
                          title="Send Email"
                          target="_blank"
                          rel="noreferrer"
                          style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        >
                          <Mail size={12} />
                          <span>Reply</span>
                        </a>
                        {inq.status !== 'archived' && (
                          <button
                            type="button"
                            className="btn-ghost sm"
                            title="Archive Inquiry"
                            onClick={() => onUpdateInquiryStatus(inq.id, 'archived')}
                          >
                            Archive
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-outline danger-btn sm"
                          title="Delete Record"
                          onClick={() => onDeleteInquiry(inq.id)}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
