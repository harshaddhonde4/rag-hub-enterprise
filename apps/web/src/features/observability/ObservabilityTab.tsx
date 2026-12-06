import React from 'react';
import { Activity, AlertCircle, CheckCircle2, Clock, Cpu, Database, Layers, RefreshCw, ShieldCheck, Zap } from 'lucide-react';
import type { DiagnosticStep } from '../../types/domain';

interface ObservabilityTabProps {
  telemetry: any | null;
  analyticsData: any | null;
  diagnosticsRunning: boolean;
  diagnosticsResults: DiagnosticStep[] | null;
  diagnosticsTimestamp: string | null;
  onRunDiagnostics: () => void;
  onRefresh: () => void;
}

export function ObservabilityTab({
  telemetry,
  analyticsData,
  diagnosticsRunning,
  diagnosticsResults,
  diagnosticsTimestamp,
  onRunDiagnostics,
  onRefresh
}: ObservabilityTabProps) {
  const obs = telemetry?.telemetry;
  const sub = telemetry?.subsystems;
  const availability = obs?.observedAvailabilityPct ?? 100;
  const errorRate = obs?.errorRatePct ?? 0;
  const p95 = obs?.p95LatencyMs ?? 0;
  const totalRequests = obs?.totalRequests ?? 0;

  return (
    <div className="observability-tab-layout">
      <div className="sla-metrics-grid">
        <div className="metric-card card">
          <div className="metric-icon-box dev-icon-green">
            <ShieldCheck size={22} />
          </div>
          <div className="metric-info">
            <span className="metric-label">Observed API Availability</span>
            <div className="metric-value-row">
              <strong className="metric-number">{availability.toFixed(2)}%</strong>
              <span className={`metric-badge ${availability >= 99 ? 'positive' : 'alert'}`}>
                {availability >= 99 ? 'Healthy' : 'Degraded'}
              </span>
            </div>
            <span className="metric-subtext">{totalRequests} requests observed in process</span>
          </div>
        </div>

        <div className="metric-card card">
          <div className="metric-icon-box dev-icon-blue">
            <Activity size={22} />
          </div>
          <div className="metric-info">
            <span className="metric-label">5xx Error Rate</span>
            <div className="metric-value-row">
              <strong className="metric-number">{errorRate.toFixed(2)}%</strong>
              <span className={`metric-badge ${errorRate === 0 ? 'positive' : 'alert'}`}>
                {errorRate === 0 ? 'Zero Errors' : 'Errors Logged'}
              </span>
            </div>
            <span className="metric-subtext">Uptime: {obs?.uptimeSeconds ?? 0}s · RSS {obs?.rssMb ?? 0} MB</span>
          </div>
        </div>

        <div className="metric-card card">
          <div className="metric-icon-box dev-icon-purple">
            <Clock size={22} />
          </div>
          <div className="metric-info">
            <span className="metric-label">API Latency (p95)</span>
            <div className="metric-value-row">
              <strong className="metric-number">{p95} ms</strong>
              <span className="metric-badge neutral">p50: {obs?.p50LatencyMs ?? 0} ms</span>
            </div>
            <span className="metric-subtext">DB probe: {sub?.database?.latencyMs ?? 0} ms</span>
          </div>
        </div>

        <div className="metric-card card">
          <div className="metric-icon-box dev-icon-pink">
            <Cpu size={22} />
          </div>
          <div className="metric-info">
            <span className="metric-label">RAG & RLS Probes</span>
            <div className="metric-value-row">
              <strong className="metric-number">{obs?.ragQueries ?? 0}</strong>
              <span className="metric-badge positive">{obs?.rlsProbes ?? 0} RLS probes</span>
            </div>
            <span className="metric-subtext">{sub?.inferenceGateway?.primaryProvider || 'LLM Gateway'}</span>
          </div>
        </div>
      </div>

      <div className="card obs-section-card">
        <div className="obs-card-header">
          <div>
            <div className="badge-tag">Telemetry</div>
            <h2>Core Subsystems Status Matrix</h2>
            <p>Live introspection of PostgreSQL 16, pgvector HNSW indexing, inference runtime, and Forced RLS kernel.</p>
          </div>
          <div className="header-actions">
            <button type="button" className="btn-primary" onClick={onRunDiagnostics} disabled={diagnosticsRunning}>
              <RefreshCw size={14} className={diagnosticsRunning ? 'spin-icon' : ''} />
              <span>{diagnosticsRunning ? 'Probing Subsystems...' : 'Run Live Diagnostic Probe'}</span>
            </button>
            <button type="button" className="btn-outline" onClick={onRefresh}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        </div>

        <div className="subsystems-grid">
          <div className="subsystem-box">
            <div className="subsystem-top">
              <Database size={20} className="accent-icon" />
              <span className="status-dot green">{sub?.database?.status || 'healthy'}</span>
            </div>
            <h3>PostgreSQL Relational Storage</h3>
            <p className="subsystem-desc">Primary transactional datastore with strict ACID compliance and connection pooling.</p>
            <div className="subsystem-metrics">
              <div className="subsystem-kv">
                <span>Engine:</span>
                <strong>{sub?.database?.engine || 'Querying...'}</strong>
              </div>
              <div className="subsystem-kv">
                <span>Round-Trip Latency:</span>
                <strong className="val-good">{sub?.database?.latencyMs ?? 0} ms</strong>
              </div>
              <div className="subsystem-kv">
                <span>Active DB Role:</span>
                <code>{sub?.database?.activeDbRole || 'raghub_app'}</code>
              </div>
              <div className="subsystem-kv">
                <span>Connection Pool:</span>
                <strong>
                  {sub?.database?.totalPoolConnections ?? 0} total / {sub?.database?.idlePoolConnections ?? 0} idle
                </strong>
              </div>
            </div>
          </div>

          <div className="subsystem-box">
            <div className="subsystem-top">
              <Layers size={20} className="accent-icon" />
              <span className="status-dot green">{sub?.vectorEngine?.status || 'healthy'}</span>
            </div>
            <h3>pgvector Embedding Engine</h3>
            <p className="subsystem-desc">High-dimensional vector similarity indexing using Hierarchical Navigable Small World (HNSW).</p>
            <div className="subsystem-metrics">
              <div className="subsystem-kv">
                <span>Extension:</span>
                <strong>{sub?.vectorEngine?.extension || 'pgvector'}</strong>
              </div>
              <div className="subsystem-kv">
                <span>Index Type:</span>
                <strong>{sub?.vectorEngine?.indexType || 'HNSW'}</strong>
              </div>
              <div className="subsystem-kv">
                <span>Indexed Tenant Chunks:</span>
                <strong className="val-good">
                  {sub?.vectorEngine?.indexedChunksInTenant ?? analyticsData?.metrics?.totalChunks ?? 0} vectorized
                </strong>
              </div>
            </div>
          </div>

          <div className="subsystem-box">
            <div className="subsystem-top">
              <Zap size={20} className="accent-icon" />
              <span className="status-dot green">{sub?.inferenceGateway?.status || 'operational'}</span>
            </div>
            <h3>AI Inference Gateway</h3>
            <p className="subsystem-desc">Active LLM runtime with automatic fallback to local deterministic evidence when offline.</p>
            <div className="subsystem-metrics">
              <div className="subsystem-kv">
                <span>Primary Provider:</span>
                <strong>{sub?.inferenceGateway?.primaryProvider || 'Checking...'}</strong>
              </div>
              <div className="subsystem-kv">
                <span>Active Model:</span>
                <code>{sub?.inferenceGateway?.primaryModel || '—'}</code>
              </div>
              <div className="subsystem-kv">
                <span>Fallback Circuit:</span>
                <strong>{sub?.inferenceGateway?.fallbackProvider || 'Extractive'}</strong>
              </div>
            </div>
          </div>

          <div className="subsystem-box">
            <div className="subsystem-top">
              <ShieldCheck size={20} className="accent-icon" />
              <span className="status-dot green">{sub?.securityKernel?.boundaryVerified ? 'Enforced' : 'Check'}</span>
            </div>
            <h3>Multi-Tenant RLS Security Kernel</h3>
            <p className="subsystem-desc">Non-superuser role isolation enforced inside the database engine via FORCE ROW LEVEL SECURITY.</p>
            <div className="subsystem-metrics">
              <div className="subsystem-kv">
                <span>Isolation Mechanism:</span>
                <strong>{sub?.securityKernel?.isolationMechanism || 'PostgreSQL FORCE RLS'}</strong>
              </div>
              <div className="subsystem-kv">
                <span>Scope Variables:</span>
                <code>{(sub?.securityKernel?.scopeSettings || ['app.tenant_id']).join(', ')}</code>
              </div>
              <div className="subsystem-kv">
                <span>Boundary Verified:</span>
                <strong className="val-good">{sub?.securityKernel?.boundaryVerified ? 'Yes (Forced)' : 'Warning'}</strong>
              </div>
            </div>
          </div>
        </div>
      </div>

      {diagnosticsResults && (
        <div className="card obs-section-card diagnostics-card">
          <div className="obs-card-header">
            <div>
              <div className="badge-tag success">Diagnostics Completed</div>
              <h2>Diagnostic Probe Benchmark Results</h2>
              <p>
                Verified at {diagnosticsTimestamp ? new Date(diagnosticsTimestamp).toLocaleTimeString() : 'latest run'} across security
                and data layers.
              </p>
            </div>
          </div>

          <div className="diagnostics-list">
            {diagnosticsResults.map((diag, idx) => (
              <div key={idx} className="diagnostic-row">
                <div className="diagnostic-status-icon">
                  {diag.status === 'passed' ? (
                    <CheckCircle2 size={18} style={{ color: '#10b981' }} />
                  ) : (
                    <AlertCircle size={18} style={{ color: diag.status === 'warning' ? '#f59e0b' : '#ef4444' }} />
                  )}
                </div>
                <div className="diagnostic-details">
                  <div className="diagnostic-title-line">
                    <strong>{diag.step}</strong>
                    <span className="diagnostic-latency">{diag.latencyMs} ms</span>
                  </div>
                  <p>{diag.details}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card obs-section-card telemetry-export-card">
        <div className="obs-card-header">
          <div>
            <div className="badge-tag">DevOps & SRE</div>
            <h2>Prometheus Scrape Target (`/metrics`)</h2>
            <p>Scrape live OpenMetrics / Prometheus counters, latency quantiles, and memory telemetry from `/metrics`.</p>
          </div>
        </div>

        <div className="code-snippet-box">
          <div className="snippet-toolbar">
            <span className="snippet-filename">prometheus.yml (scrape_configs)</span>
          </div>
          <pre className="snippet-pre">
            <code>{`scrape_configs:
  - job_name: 'raghub-enterprise-metrics'
    scrape_interval: 15s
    static_configs:
      - targets: ['localhost:4000']
    metrics_path: '/metrics'
    authorization:
      credentials: 'YOUR_ADMIN_OR_AUDITOR_JWT'`}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
