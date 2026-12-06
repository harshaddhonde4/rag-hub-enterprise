import type { NextFunction, Request, Response } from 'express';

const MAX_LATENCY_SAMPLES = 1000;

interface MetricsState {
  startedAtMs: number;
  totalRequests: number;
  errorRequests: number;
  ragQueries: number;
  rlsProbes: number;
  routeCounts: Map<string, number>;
  latencySamplesMs: number[];
}

const state: MetricsState = {
  startedAtMs: Date.now(),
  totalRequests: 0,
  errorRequests: 0,
  ragQueries: 0,
  rlsProbes: 0,
  routeCounts: new Map(),
  latencySamplesMs: []
};

function recordLatency(ms: number) {
  state.latencySamplesMs.push(ms);
  if (state.latencySamplesMs.length > MAX_LATENCY_SAMPLES) {
    state.latencySamplesMs.shift();
  }
}

export function incrementCounter(metric: 'ragQueries' | 'rlsProbes') {
  state[metric] += 1;
}

export function metricsMiddleware(req: Request, res: Response, next: NextFunction) {
  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    state.totalRequests += 1;
    if (res.statusCode >= 500) state.errorRequests += 1;
    recordLatency(durationMs);
    const routePattern = req.route?.path ? `${req.baseUrl || ''}${req.route.path}` : req.path;
    const key = `${req.method}|${routePattern}|${res.statusCode}`;
    state.routeCounts.set(key, (state.routeCounts.get(key) ?? 0) + 1);
  });
  next();
}

function percentile(sorted: number[], pct: number): number {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((pct / 100) * sorted.length) - 1));
  return Math.round(sorted[idx] * 100) / 100;
}

export function getTelemetrySummary() {
  const sorted = [...state.latencySamplesMs].sort((a, b) => a - b);
  const errorRatePct = state.totalRequests > 0 ? Math.round((state.errorRequests / state.totalRequests) * 10_000) / 100 : 0;
  const observedAvailabilityPct =
    state.totalRequests > 0 ? Math.round(((state.totalRequests - state.errorRequests) / state.totalRequests) * 10_000) / 100 : 100;

  return {
    totalRequests: state.totalRequests,
    errorRequests: state.errorRequests,
    errorRatePct,
    observedAvailabilityPct,
    ragQueries: state.ragQueries,
    rlsProbes: state.rlsProbes,
    p50LatencyMs: percentile(sorted, 50),
    p95LatencyMs: percentile(sorted, 95),
    p99LatencyMs: percentile(sorted, 99),
    uptimeSeconds: Math.floor((Date.now() - state.startedAtMs) / 1000)
  };
}

export function renderPrometheusMetrics(): string {
  const summary = getTelemetrySummary();
  const mem = process.memoryUsage();
  const lines: string[] = [
    '# HELP raghub_http_requests_total Total HTTP requests processed by the API',
    '# TYPE raghub_http_requests_total counter',
    `raghub_http_requests_total ${summary.totalRequests}`,
    '# HELP raghub_http_errors_total Total 5xx HTTP responses',
    '# TYPE raghub_http_errors_total counter',
    `raghub_http_errors_total ${summary.errorRequests}`,
    '# HELP raghub_rag_queries_total Total grounded RAG queries executed',
    '# TYPE raghub_rag_queries_total counter',
    `raghub_rag_queries_total ${summary.ragQueries}`,
    '# HELP raghub_rls_probes_total Total PostgreSQL RLS boundary probes executed',
    '# TYPE raghub_rls_probes_total counter',
    `raghub_rls_probes_total ${summary.rlsProbes}`,
    '# HELP raghub_http_request_duration_p95_ms Observed 95th percentile HTTP request latency in milliseconds',
    '# TYPE raghub_http_request_duration_p95_ms gauge',
    `raghub_http_request_duration_p95_ms ${summary.p95LatencyMs}`,
    '# HELP raghub_process_resident_memory_bytes Process resident set size in bytes',
    '# TYPE raghub_process_resident_memory_bytes gauge',
    `raghub_process_resident_memory_bytes ${mem.rss}`,
    '# HELP raghub_process_uptime_seconds Process uptime in seconds',
    '# TYPE raghub_process_uptime_seconds gauge',
    `raghub_process_uptime_seconds ${summary.uptimeSeconds}`
  ];

  lines.push('# HELP raghub_http_route_requests_total HTTP requests partitioned by method, route, and status');
  lines.push('# TYPE raghub_http_route_requests_total counter');
  for (const [key, count] of state.routeCounts.entries()) {
    const [method, route, status] = key.split('|');
    const safeRoute = route.replace(/"/g, '\\"');
    lines.push(`raghub_http_route_requests_total{method="${method}",route="${safeRoute}",status="${status}"} ${count}`);
  }

  return `${lines.join('\n')}\n`;
}

export function resetMetricsForTests() {
  state.totalRequests = 0;
  state.errorRequests = 0;
  state.ragQueries = 0;
  state.rlsProbes = 0;
  state.routeCounts.clear();
  state.latencySamplesMs = [];
}
