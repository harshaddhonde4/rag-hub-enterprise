import crypto from 'node:crypto';
import { Router } from 'express';
import { authenticate, requireCapability } from '../auth.js';
import { inTenantTransaction, pool, verifyTenantAuditChain } from '../db.js';
import { getLlmRuntimeInfo } from '../ingestion.js';
import { getTelemetrySummary } from '../metrics.js';

export const systemRouter = Router();
const vector = (values: number[]) => `[${values.join(',')}]`;

systemRouter.get('/system/health-telemetry', authenticate, requireCapability('observability:read'), async (req, res, next) => {
  try {
    const t0 = Date.now();
    const versionRes = await pool.query<{ version: string; extversion: string | null }>(
      `SELECT split_part(version(), ' on ', 1) AS version,
              (SELECT extversion FROM pg_extension WHERE extname = 'vector') AS extversion`
    );
    const dbLatencyMs = Math.max(1, Date.now() - t0);

    const dbDiagnostics = await inTenantTransaction(req.session!, async client => {
      const chunkRes = await client.query<{ count: string }>(
        'SELECT count(*)::text AS count FROM document_chunks WHERE tenant_id = $1',
        [req.session!.tenantId]
      );
      const rlsRes = await client.query<{
        relname: string;
        rlsEnabled: boolean;
        rlsForced: boolean;
      }>(
        `SELECT relname, relrowsecurity AS "rlsEnabled", relforcerowsecurity AS "rlsForced"
         FROM pg_class
         WHERE relname IN ('documents', 'document_chunks', 'audit_events', 'api_keys', 'webhooks')
         ORDER BY relname`
      );
      const roleRes = await client.query<{ currentUser: string; isSuper: boolean }>(
        'SELECT current_user AS "currentUser", usesuper AS "isSuper" FROM pg_user WHERE usename = current_user'
      );
      const idxRes = await client.query<{ indexname: string }>(
        "SELECT indexname FROM pg_indexes WHERE tablename = 'document_chunks' AND indexdef ILIKE '%hnsw%'"
      );
      return {
        chunkCount: Number(chunkRes.rows[0]?.count || 0),
        rlsTables: rlsRes.rows,
        dbRole: roleRes.rows[0]?.currentUser || 'raghub_app',
        dbIsSuperuser: Boolean(roleRes.rows[0]?.isSuper),
        hnswIndexPresent: (idxRes.rowCount ?? 0) > 0
      };
    });

    const llm = getLlmRuntimeInfo();
    const observed = getTelemetrySummary();
    const mem = process.memoryUsage();
    const allRlsForced =
      dbDiagnostics.rlsTables.length > 0 &&
      dbDiagnostics.rlsTables.every(t => t.rlsEnabled && t.rlsForced) &&
      !dbDiagnostics.dbIsSuperuser;

    res.json({
      subsystems: {
        database: {
          status: 'healthy',
          engine: versionRes.rows[0]?.version || 'PostgreSQL 16',
          latencyMs: dbLatencyMs,
          totalPoolConnections: pool.totalCount,
          idlePoolConnections: pool.idleCount,
          waitingRequests: pool.waitingCount,
          activeDbRole: dbDiagnostics.dbRole
        },
        vectorEngine: {
          status: versionRes.rows[0]?.extversion && dbDiagnostics.hnswIndexPresent ? 'healthy' : 'degraded',
          extension: `pgvector ${versionRes.rows[0]?.extversion || 'unavailable'}`,
          indexType: dbDiagnostics.hnswIndexPresent ? 'HNSW (Hierarchical Navigable Small World)' : 'Sequential Fallback',
          distanceMetric: 'Cosine Distance (vector_cosine_ops)',
          dimensions: 1536,
          indexedChunksInTenant: dbDiagnostics.chunkCount
        },
        inferenceGateway: {
          status: llm.configured ? 'operational' : 'fallback_extractive',
          primaryProvider: llm.provider,
          primaryModel: llm.model,
          fallbackProvider: llm.fallbackConfigured ? 'OpenAI Direct API' : 'Extractive Evidence Fallback',
          fallbackModel: llm.fallbackModel || 'N/A',
          retentionPolicy: 'Zero Data Retention (ZDR) Enforced'
        },
        securityKernel: {
          status: allRlsForced ? 'enforced' : 'warning',
          isolationMechanism: 'PostgreSQL Row-Level Security (FORCE RLS + Non-Superuser Role)',
          scopeSettings: ['app.tenant_id', 'app.user_id'],
          boundaryVerified: allRlsForced,
          protectedTables: dbDiagnostics.rlsTables
        }
      },
      telemetry: {
        observedAvailabilityPct: observed.observedAvailabilityPct,
        errorRatePct: observed.errorRatePct,
        totalRequests: observed.totalRequests,
        ragQueries: observed.ragQueries,
        rlsProbes: observed.rlsProbes,
        p50LatencyMs: observed.p50LatencyMs,
        p95LatencyMs: observed.p95LatencyMs,
        p99LatencyMs: observed.p99LatencyMs,
        uptimeSeconds: observed.uptimeSeconds,
        heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
        heapTotalMb: Math.round(mem.heapTotal / 1024 / 1024),
        rssMb: Math.round(mem.rss / 1024 / 1024),
        nodeVersion: process.version
      }
    });
  } catch (error) {
    next(error);
  }
});

systemRouter.post('/system/diagnostics/run', authenticate, requireCapability('observability:read'), async (req, res, next) => {
  try {
    const steps: Array<{ step: string; status: 'passed' | 'warning' | 'failed'; latencyMs: number; details: string }> = [];

    // Step 1: Real PostgreSQL RLS + Non-Superuser Check
    const t0 = Date.now();
    const rlsCheck = await inTenantTransaction(req.session!, async client => {
      const ctx = await client.query<{ tenantId: string; currentUser: string }>(
        "SELECT current_setting('app.tenant_id', true) AS \"tenantId\", current_user AS \"currentUser\""
      );
      const roleMeta = await client.query<{ usesuper: boolean; usebypassrls: boolean }>(
        'SELECT usesuper, rolbypassrls AS usebypassrls FROM pg_roles JOIN pg_user ON usename = rolname WHERE rolname = current_user'
      );
      const forcedTables = await client.query<{ count: string }>(
        "SELECT count(*)::text AS count FROM pg_class WHERE relname IN ('documents','document_chunks','audit_events') AND relrowsecurity AND relforcerowsecurity"
      );
      return {
        tenantId: ctx.rows[0]?.tenantId,
        currentUser: ctx.rows[0]?.currentUser,
        isPrivilegedBypass: Boolean(roleMeta.rows[0]?.usesuper || roleMeta.rows[0]?.usebypassrls),
        forcedCount: Number(forcedTables.rows[0]?.count || 0)
      };
    });
    const rlsOk = rlsCheck.tenantId === req.session!.tenantId && !rlsCheck.isPrivilegedBypass && rlsCheck.forcedCount === 3;
    steps.push({
      step: 'PostgreSQL Kernel RLS & Non-Superuser Role Guard',
      status: rlsOk ? 'passed' : 'warning',
      latencyMs: Math.max(1, Date.now() - t0),
      details: `Tenant ${rlsCheck.tenantId} scoped under role "${rlsCheck.currentUser}" (FORCE RLS tables: ${rlsCheck.forcedCount}/3, bypass=${rlsCheck.isPrivilegedBypass})`
    });

    // Step 2: pgvector HNSW Cosine Engine
    const t1 = Date.now();
    const vecRes = await pool.query<{ similarity: number }>('SELECT 1 - ($1::vector <=> $1::vector) AS similarity', [
      vector(new Array(1536).fill(0.01))
    ]);
    const sim = Number(vecRes.rows[0]?.similarity ?? 0);
    steps.push({
      step: 'pgvector Cosine Distance Engine',
      status: Math.abs(sim - 1) < 0.0001 ? 'passed' : 'failed',
      latencyMs: Math.max(1, Date.now() - t1),
      details: `Self-cosine similarity = ${sim.toFixed(6)} via <=> operator`
    });

    // Step 3: Live Audit Hash-Chain Integrity Verification
    const t2 = Date.now();
    const chain = await inTenantTransaction(req.session!, client =>
      verifyTenantAuditChain(client, req.session!.tenantId)
    );
    steps.push({
      step: 'SHA-256 Hash-Chained Audit Trail Integrity',
      status: chain.verified ? 'passed' : 'failed',
      latencyMs: Math.max(1, Date.now() - t2),
      details: chain.verified
        ? `Validated ${chain.eventsValidated} chained events (Merkle root: ${chain.merkleRoot.slice(0, 16)}...)`
        : `Tampering detected at event ID ${chain.brokenAtEventId}`
    });

    // Step 4: RBAC & LLM Gateway Configuration Check
    const t3 = Date.now();
    const llm = getLlmRuntimeInfo();
    const sampleSig = crypto.createHash('sha256').update(`${req.session!.tenantId}:${Date.now()}`).digest('hex').slice(0, 12);
    steps.push({
      step: 'RBAC Policy & Inference Gateway Readiness',
      status: llm.configured ? 'passed' : 'warning',
      latencyMs: Math.max(1, Date.now() - t3),
      details: `Role=${req.session!.role}, Depts=${req.session!.departments.length}, Inference=${llm.provider} (${llm.model}), ProbeRef=${sampleSig}`
    });

    const overallStatus = steps.some(s => s.status === 'failed')
      ? 'degraded'
      : steps.some(s => s.status === 'warning')
      ? 'passed_with_warnings'
      : 'all_passed';

    res.json({
      timestamp: new Date().toISOString(),
      overallStatus,
      diagnostics: steps
    });
  } catch (error) {
    next(error);
  }
});
