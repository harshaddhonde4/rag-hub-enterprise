import React from 'react';
import { Activity, CheckCircle2, Database, FileText } from 'lucide-react';
import { formatBytes } from '../../lib/export';

interface AnalyticsTabProps {
  analyticsData: any;
  documentCountFallback: number;
}

export function AnalyticsTab({ analyticsData, documentCountFallback }: AnalyticsTabProps) {
  return (
    <div className="analytics-tab-layout">
      <div className="platform-metrics-grid">
        <div className="metric-card card">
          <FileText size={24} className="metric-icon" />
          <div className="metric-content">
            <span className="metric-title">Total Knowledge Documents</span>
            <strong className="metric-value">{analyticsData?.metrics?.totalDocs ?? documentCountFallback}</strong>
            <span className="metric-sub">{analyticsData?.metrics?.totalChunks ?? 0} vectorized chunks</span>
          </div>
        </div>

        <div className="metric-card card">
          <Database size={24} className="metric-icon" />
          <div className="metric-content">
            <span className="metric-title">Indexed Token Volume</span>
            <strong className="metric-value">{(analyticsData?.metrics?.totalTokens ?? 0).toLocaleString()}</strong>
            <span className="metric-sub">{formatBytes(analyticsData?.metrics?.totalBytes ?? 0)} storage</span>
          </div>
        </div>

        <div className="metric-card card">
          <Activity size={24} className="metric-icon" />
          <div className="metric-content">
            <span className="metric-title">7-Day RAG Inquiries</span>
            <strong className="metric-value">{analyticsData?.queries7d ?? 0}</strong>
            <span className="metric-sub">Across authorized departments</span>
          </div>
        </div>
      </div>

      <div className="card classification-breakdown-card">
        <h2>Data Classification & Sensitivity Distribution</h2>
        <p>Breakdown of enterprise knowledge documents by security classification level.</p>
        <div className="class-grid">
          <div className="class-box internal">
            <span className="class-title">Internal</span>
            <strong className="class-count">{analyticsData?.metrics?.internalDocs ?? 0}</strong>
            <p>Standard organizational procedures & runbooks</p>
          </div>
          <div className="class-box confidential">
            <span className="class-title">Confidential</span>
            <strong className="class-count">{analyticsData?.metrics?.confidentialDocs ?? 0}</strong>
            <p>Contracts, finance matrices, and agreements</p>
          </div>
          <div className="class-box restricted">
            <span className="class-title">Restricted</span>
            <strong className="class-count">{analyticsData?.metrics?.restrictedDocs ?? 0}</strong>
            <p>Infrastructure keys & security access policies</p>
          </div>
          <div className="class-box public">
            <span className="class-title">Public</span>
            <strong className="class-count">{analyticsData?.metrics?.publicDocs ?? 0}</strong>
            <p>Customer-facing release notes & announcements</p>
          </div>
        </div>
      </div>

      <div className="card compliance-card">
        <h2>Security & Compliance Verification Checklist</h2>
        <div className="compliance-list">
          <div className="compliance-item">
            <CheckCircle2 size={18} className="accent-icon" />
            <div>
              <strong>PostgreSQL Forced Row-Level Security (RLS)</strong>
              <p>
                Transactional <code>SET LOCAL ROLE raghub_app</code> + <code>app.tenant_id</code> enforced on every tenant query.
              </p>
            </div>
          </div>
          <div className="compliance-item">
            <CheckCircle2 size={18} className="accent-icon" />
            <div>
              <strong>Zero-Retention Inference Agreement</strong>
              <p>Groq / OpenAI API calls operate under enterprise confidentiality with zero training retention.</p>
            </div>
          </div>
          <div className="compliance-item">
            <CheckCircle2 size={18} className="accent-icon" />
            <div>
              <strong>Cryptographic Hash-Chained Audit Logging</strong>
              <p>Append-only PostgreSQL trigger-enforced ledger with continuous SHA-256 hash chaining.</p>
            </div>
          </div>
          <div className="compliance-item">
            <CheckCircle2 size={18} className="accent-icon" />
            <div>
              <strong>SHA-256 Content Deduplication</strong>
              <p>Prevents identical document versions from polluting vector indexes.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
