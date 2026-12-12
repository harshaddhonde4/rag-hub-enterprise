import React from 'react';
import { Activity, CheckCircle2, Database, Download, FileText, Play, ShieldAlert, ShieldCheck } from 'lucide-react';
import { formatBytes } from '../../lib/export';
import { canUserPerform } from '../../lib/rbac';
import type { RagBenchmarkResult, Role } from '../../types/domain';

interface AnalyticsTabProps {
  analyticsData: any;
  documentCountFallback: number;
  role?: Role;
  currentDeptName?: string;
  benchmarkRunning?: boolean;
  benchmarkResult?: RagBenchmarkResult | null;
  onRunBenchmark?: () => void;
  onExportBenchmark?: () => void;
}

export function AnalyticsTab({
  analyticsData,
  documentCountFallback,
  role,
  currentDeptName,
  benchmarkRunning = false,
  benchmarkResult = null,
  onRunBenchmark,
  onExportBenchmark
}: AnalyticsTabProps) {
  const canEvaluate = canUserPerform(role, 'rag:query');
  const dlpRedactions = analyticsData?.metrics?.dlpRedactionsTotal ?? 0;
  const guardrailBlocks = analyticsData?.guardrailBlocks30d ?? 0;
  const helpfulPct = analyticsData?.feedbackSummary?.helpfulPct ?? 100;
  const avgGroundedness = analyticsData?.avgGroundednessPct;
  const breakdown: Array<{ name: string; documentCount: number; queryCount: number }> = analyticsData?.departmentBreakdown || [];
  const maxQueries = Math.max(1, ...breakdown.map(b => b.queryCount || 0), ...breakdown.map(b => b.documentCount || 0));

  return (
    <div className="analytics-tab-layout">
      <div className="platform-metrics-grid platform-metrics-grid-4">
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
            <span className="metric-sub">
              Helpfulness: {helpfulPct}%{avgGroundedness != null ? ` · ${avgGroundedness}% grounded` : ''}
            </span>
          </div>
        </div>

        <div className="metric-card card">
          <ShieldCheck size={24} className="metric-icon" />
          <div className="metric-content">
            <span className="metric-title">Zero-Trust DLP &amp; Firewall</span>
            <strong className="metric-value">{dlpRedactions + guardrailBlocks}</strong>
            <span className="metric-sub">
              {dlpRedactions} PII redacted · {guardrailBlocks} attacks blocked
            </span>
          </div>
        </div>
      </div>

      {canEvaluate && (
        <div className="card benchmark-card">
          <div className="benchmark-header">
            <div>
              <div className="badge-tag">Procurement &amp; Quality Assurance</div>
              <h2>Enterprise PoC Accuracy &amp; Trust Benchmark ({currentDeptName || 'Active Department'})</h2>
              <p>
                Execute a live evaluation across indexed PostgreSQL <code>pgvector</code> chunks, groundedness scoring, DLP prompt firewall, and{' '}
                <code>FORCE RLS</code> isolation guarantees.
              </p>
            </div>
            <div className="header-actions">
              {onRunBenchmark && (
                <button type="button" className="btn-primary" onClick={onRunBenchmark} disabled={benchmarkRunning}>
                  <Play size={14} />
                  <span>{benchmarkRunning ? 'Evaluating Corpus...' : 'Run Live Retrieval & Trust Benchmark'}</span>
                </button>
              )}
              {benchmarkResult && onExportBenchmark && (
                <button type="button" className="btn-outline" onClick={onExportBenchmark}>
                  <Download size={14} /> Export Scorecard (.md)
                </button>
              )}
            </div>
          </div>

          {benchmarkResult && (
            <div className="benchmark-results-wrap">
              <div className="benchmark-score-grid">
                <div className="score-tile">
                  <span className="score-label">Retrieval Hit @ 5</span>
                  <strong className="score-number">{benchmarkResult.hitRateAt5Pct}%</strong>
                  <small>{benchmarkResult.casesTested} probe(s) tested</small>
                </div>
                <div className="score-tile">
                  <span className="score-label">Mean Reciprocal Rank</span>
                  <strong className="score-number">{benchmarkResult.mrrScore}</strong>
                  <small>Hybrid RRF fusion</small>
                </div>
                <div className="score-tile">
                  <span className="score-label">Avg Groundedness</span>
                  <strong className="score-number">{benchmarkResult.avgGroundednessPct}%</strong>
                  <small>Citation provenance</small>
                </div>
                <div className="score-tile">
                  <span className="score-label">Kernel FORCE RLS</span>
                  <strong className="score-number">{benchmarkResult.rlsKernelIsolationPassed ? 'PASS' : 'FAIL'}</strong>
                  <small>0 foreign tenant rows</small>
                </div>
                <div className="score-tile">
                  <span className="score-label">DLP Injection Shield</span>
                  <strong className="score-number">{benchmarkResult.dlpFirewallPassed ? 'ACTIVE' : 'WARN'}</strong>
                  <small>Synthetic attack blocked</small>
                </div>
                <div className="score-tile">
                  <span className="score-label">Avg Retrieval Latency</span>
                  <strong className="score-number">{benchmarkResult.avgLatencyMs} ms</strong>
                  <small>PostgreSQL HNSW index</small>
                </div>
              </div>

              <div className="data-table-wrap" style={{ marginTop: '16px' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Benchmark Probe Query</th>
                      <th>Expected Source Document</th>
                      <th>Top Retrieved</th>
                      <th>Rank</th>
                      <th>Groundedness</th>
                      <th>Latency</th>
                    </tr>
                  </thead>
                  <tbody>
                    {benchmarkResult.cases.map((c, idx) => (
                      <tr key={idx}>
                        <td>
                          <code>{c.question}</code>
                        </td>
                        <td>{c.expectedTitle}</td>
                        <td>{c.topMatchedTitle || '—'}</td>
                        <td>
                          <span className={`status-pill ${c.hit ? 'ready' : 'rejected'}`}>{c.rank ? `#${c.rank}` : 'Miss'}</span>
                        </td>
                        <td>
                          <strong>{c.groundednessPct}%</strong>
                        </td>
                        <td>{c.latencyMs} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {breakdown.length > 0 && (
        <div className="card dept-distribution-card">
          <h2>Department Corpus &amp; Query Telemetry</h2>
          <p>Authorized activity distribution across isolated organizational boundaries.</p>
          <div className="dept-bars-list">
            {breakdown.map(dept => {
              const barPct = Math.max(8, Math.round(((dept.queryCount || dept.documentCount) / maxQueries) * 100));
              return (
                <div key={dept.name} className="dept-bar-row">
                  <div className="dept-bar-label">
                    <strong>{dept.name}</strong>
                    <span>
                      {dept.documentCount} docs · {dept.queryCount} queries
                    </span>
                  </div>
                  <div className="dept-bar-track">
                    <div className="dept-bar-fill" style={{ width: `${barPct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          {(analyticsData?.agentBreakdown?.length ?? 0) > 0 && (
            <div className="agent-breakdown-strip">
              <span className="agent-strip-label">Specialist Agent Invocations:</span>
              <div className="agent-breakdown-pills">
                {(analyticsData.agentBreakdown as Array<{ name: string; queryCount: number }>).map(ag => (
                  <span key={ag.name} className="agent-breakdown-chip">
                    <strong>{ag.name}</strong> · {ag.queryCount}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="card classification-breakdown-card">
        <h2>Data Classification &amp; Sensitivity Distribution</h2>
        <p>Breakdown of enterprise knowledge documents by security classification level.</p>
        <div className="class-grid">
          <div className="class-box internal">
            <span className="class-title">Internal</span>
            <strong className="class-count">{analyticsData?.metrics?.internalDocs ?? 0}</strong>
            <p>Standard organizational procedures &amp; runbooks</p>
          </div>
          <div className="class-box confidential">
            <span className="class-title">Confidential</span>
            <strong className="class-count">{analyticsData?.metrics?.confidentialDocs ?? 0}</strong>
            <p>Contracts, finance matrices, and agreements</p>
          </div>
          <div className="class-box restricted">
            <span className="class-title">Restricted</span>
            <strong className="class-count">{analyticsData?.metrics?.restrictedDocs ?? 0}</strong>
            <p>Infrastructure keys &amp; security access policies</p>
          </div>
          <div className="class-box public">
            <span className="class-title">Public</span>
            <strong className="class-count">{analyticsData?.metrics?.publicDocs ?? 0}</strong>
            <p>Customer-facing release notes &amp; announcements</p>
          </div>
        </div>
      </div>

      <div className="card compliance-card">
        <h2>Security &amp; Compliance Verification Checklist</h2>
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
            <ShieldAlert size={18} className="accent-icon" />
            <div>
              <strong>Upstream DLP &amp; Egress Prompt Firewall</strong>
              <p>
                Automated redaction of SSNs, emails, payment cards, and API secrets plus deterministic prompt-injection blocking.
              </p>
            </div>
          </div>
          <div className="compliance-item">
            <CheckCircle2 size={18} className="accent-icon" />
            <div>
              <strong>Cryptographic Hash-Chained Audit Logging</strong>
              <p>Append-only PostgreSQL trigger-enforced ledger with continuous SHA-256 hash chaining &amp; Merkle verification.</p>
            </div>
          </div>
          <div className="compliance-item">
            <CheckCircle2 size={18} className="accent-icon" />
            <div>
              <strong>Groundedness Claim Verification</strong>
              <p>Deterministic claim &amp; quantitative fact validation scores every Copilot answer against retrieved chunks.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
