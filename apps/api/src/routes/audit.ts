import { Router } from 'express';
import { authenticate, requireCapability } from '../auth.js';
import { inTenantTransaction, pool, verifyTenantAuditChain } from '../db.js';

export const auditRouter = Router();

auditRouter.get('/dashboard', authenticate, async (req, res, next) => {
  try {
    if (req.session!.platformAdmin) {
      const tenants = await pool.query<{ count: string }>('SELECT count(*)::text AS count FROM tenants');
      const docs = await pool.query<{ count: number }>(
        'SELECT COALESCE(sum(document_count), 0)::int AS count FROM get_platform_document_counts()'
      );
      const users = await pool.query<{ count: string }>('SELECT count(*)::text AS count FROM users');
      const docTotal = Number(docs.rows[0]?.count || 0);
      return res.json({
        documentCount: docTotal,
        chunkCount: 0,
        readyCount: docTotal,
        tenantCount: Number(tenants.rows[0]?.count || 0),
        userCount: Number(users.rows[0]?.count || 0),
        recent: []
      });
    }

    const result = await inTenantTransaction(req.session!, async client => {
      const isTenantAdmin = req.session!.role === 'tenant_admin';
      const departments = req.session!.departments || [];
      if (!isTenantAdmin && !departments.length) {
        return { documentCount: 0, chunkCount: 0, readyCount: 0, recent: [] };
      }

      const scopeFilter = isTenantAdmin ? 'd.tenant_id = $1' : 'd.tenant_id = $1 AND d.department_id = ANY($2::uuid[])';
      const params = isTenantAdmin ? [req.session!.tenantId] : [req.session!.tenantId, departments];

      const counts = await client.query<{ documents: string; chunks: string; ready: string }>(
        `SELECT count(DISTINCT d.id)::text AS documents,
                count(c.id)::text AS chunks,
                count(DISTINCT d.id) FILTER (WHERE d.status = 'ready')::text AS ready
         FROM documents d
         LEFT JOIN document_chunks c ON c.document_id = d.id
         WHERE ${scopeFilter}`,
        params
      );
      const recent = await client.query(
        `SELECT d.title, d.updated_at AS "updatedAt"
         FROM documents d
         WHERE ${scopeFilter}
         ORDER BY d.updated_at DESC LIMIT 3`,
        params
      );
      return {
        documentCount: Number(counts.rows[0]?.documents || 0),
        chunkCount: Number(counts.rows[0]?.chunks || 0),
        readyCount: Number(counts.rows[0]?.ready || 0),
        recent: recent.rows
      };
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
});

auditRouter.get('/analytics', authenticate, async (req, res, next) => {
  try {
    if (req.session!.platformAdmin) return res.status(403).json({ error: 'Tenant user session required.' });
    const result = await inTenantTransaction(req.session!, async client => {
      const isTenantAdmin = req.session!.role === 'tenant_admin';
      const depts = req.session!.departments || [];

      if (!isTenantAdmin && !depts.length) {
        return {
          metrics: {
            totalDocs: 0,
            totalChunks: 0,
            totalTokens: 0,
            totalBytes: 0,
            internalDocs: 0,
            confidentialDocs: 0,
            restrictedDocs: 0,
            publicDocs: 0,
            dlpRedactionsTotal: 0,
            dlpFlaggedDocs: 0
          },
          queries7d: 0,
          guardrailBlocks30d: 0,
          avgGroundednessPct: null,
          feedbackSummary: { positive: 0, negative: 0, helpfulPct: 100 },
          departmentBreakdown: [],
          agentBreakdown: []
        };
      }

      const docScopeSql = isTenantAdmin ? 'tenant_id = $1' : 'tenant_id = $1 AND department_id = ANY($2::uuid[])';
      const scopeParams = isTenantAdmin ? [req.session!.tenantId] : [req.session!.tenantId, depts];

      const docStats = await client.query<{
        totalDocs: number;
        totalBytes: number;
        internalDocs: number;
        confidentialDocs: number;
        restrictedDocs: number;
        publicDocs: number;
        dlpRedactionsTotal: number;
        dlpFlaggedDocs: number;
      }>(
        `SELECT
           count(*)::int AS "totalDocs",
           COALESCE(sum(byte_size), 0)::double precision AS "totalBytes",
           count(*) FILTER (WHERE classification = 'internal')::int AS "internalDocs",
           count(*) FILTER (WHERE classification = 'confidential')::int AS "confidentialDocs",
           count(*) FILTER (WHERE classification = 'restricted')::int AS "restrictedDocs",
           count(*) FILTER (WHERE classification = 'public')::int AS "publicDocs",
           COALESCE(sum(dlp_redactions_count), 0)::int AS "dlpRedactionsTotal",
           count(*) FILTER (WHERE jsonb_array_length(dlp_findings) > 0)::int AS "dlpFlaggedDocs"
         FROM documents
         WHERE ${docScopeSql}`,
        scopeParams
      );

      const chunkStats = await client.query<{
        totalChunks: number;
        totalTokens: number;
      }>(
        `SELECT
           count(*)::int AS "totalChunks",
           COALESCE(sum(token_count), 0)::int AS "totalTokens"
         FROM document_chunks
         WHERE ${docScopeSql}`,
        scopeParams
      );

      const queries = isTenantAdmin
        ? await client.query<{ count: string }>(
            `SELECT count(*)::text AS count FROM audit_events
             WHERE tenant_id = $1 AND action = 'rag.query' AND created_at > now() - interval '7 days'`,
            [req.session!.tenantId]
          )
        : await client.query<{ count: string }>(
            `SELECT count(*)::text AS count FROM audit_events
             WHERE tenant_id = $1 AND action = 'rag.query' AND created_at > now() - interval '7 days'
               AND (entity_id = ANY($2::text[]) OR actor_id = $3)`,
            [req.session!.tenantId, depts, req.session!.userId]
          );

      const guardrailBlocks = await client.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM audit_events
         WHERE tenant_id = $1 AND action IN ('security.guardrail_blocked', 'security.dlp_upload_blocked')
           AND created_at > now() - interval '30 days'`,
        [req.session!.tenantId]
      );

      const groundingRes = await client.query<{ avgScore: number | null }>(
        `SELECT ROUND(AVG((metadata->>'groundednessPct')::numeric), 0)::int AS "avgScore"
         FROM audit_events
         WHERE tenant_id = $1 AND action = 'rag.query' AND metadata ? 'groundednessPct'`,
        [req.session!.tenantId]
      );

      const feedbackRes = await client.query<{ positive: number; negative: number }>(
        `SELECT
           count(*) FILTER (WHERE metadata->>'rating' = 'positive')::int AS positive,
           count(*) FILTER (WHERE metadata->>'rating' = 'negative')::int AS negative
         FROM audit_events
         WHERE tenant_id = $1 AND action = 'rag.feedback'`,
        [req.session!.tenantId]
      );

      const positive = Number(feedbackRes.rows[0]?.positive || 0);
      const negative = Number(feedbackRes.rows[0]?.negative || 0);
      const totalFeedback = positive + negative;
      const helpfulPct = totalFeedback > 0 ? Math.round((positive / totalFeedback) * 100) : 100;

      const deptSql = isTenantAdmin
        ? `SELECT dp.name,
                  count(DISTINCT d.id)::int AS "documentCount",
                  (SELECT count(*)::int FROM audit_events ae WHERE ae.tenant_id = $1 AND ae.action = 'rag.query' AND ae.entity_id = dp.id::text) AS "queryCount"
           FROM departments dp
           LEFT JOIN documents d ON d.department_id = dp.id AND d.tenant_id = dp.tenant_id
           WHERE dp.tenant_id = $1 AND dp.approval_status = 'approved'
           GROUP BY dp.id, dp.name
           ORDER BY "queryCount" DESC, "documentCount" DESC, dp.name ASC`
        : `SELECT dp.name,
                  count(DISTINCT d.id)::int AS "documentCount",
                  (SELECT count(*)::int FROM audit_events ae WHERE ae.tenant_id = $1 AND ae.action = 'rag.query' AND ae.entity_id = dp.id::text) AS "queryCount"
           FROM departments dp
           LEFT JOIN documents d ON d.department_id = dp.id AND d.tenant_id = dp.tenant_id
           WHERE dp.tenant_id = $1 AND dp.approval_status = 'approved' AND dp.id = ANY($2::uuid[])
           GROUP BY dp.id, dp.name
           ORDER BY "queryCount" DESC, "documentCount" DESC, dp.name ASC`;

      const departmentBreakdown = (await client.query(deptSql, scopeParams)).rows;

      const agentBreakdown = isTenantAdmin
        ? (
            await client.query<{ name: string; queryCount: number }>(
              `SELECT COALESCE(metadata->>'agentName', 'Enterprise Knowledge Copilot') AS name,
                      count(*)::int AS "queryCount"
               FROM audit_events
               WHERE tenant_id = $1 AND action = 'rag.query'
               GROUP BY 1
               ORDER BY "queryCount" DESC`,
              [req.session!.tenantId]
            )
          ).rows
        : (
            await client.query<{ name: string; queryCount: number }>(
              `SELECT COALESCE(metadata->>'agentName', 'Enterprise Knowledge Copilot') AS name,
                      count(*)::int AS "queryCount"
               FROM audit_events
               WHERE tenant_id = $1 AND action = 'rag.query' AND (entity_id = ANY($2::text[]) OR actor_id = $3)
               GROUP BY 1
               ORDER BY "queryCount" DESC`,
              [req.session!.tenantId, depts, req.session!.userId]
            )
          ).rows;

      return {
        metrics: {
          ...docStats.rows[0],
          ...chunkStats.rows[0]
        },
        queries7d: Number(queries.rows[0]?.count || 0),
        guardrailBlocks30d: Number(guardrailBlocks.rows[0]?.count || 0),
        avgGroundednessPct: groundingRes.rows[0]?.avgScore ?? null,
        feedbackSummary: { positive, negative, helpfulPct },
        departmentBreakdown,
        agentBreakdown
      };
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
});

auditRouter.get('/audit', authenticate, requireCapability('audit:read'), async (req, res, next) => {
  try {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 60));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const action = typeof req.query.action === 'string' && req.query.action !== 'ALL' ? req.query.action.trim() : null;

    const rows = await inTenantTransaction(req.session!, async client =>
      (
        await client.query(
          `SELECT id::text AS id, actor_id AS "actorId", action, entity_type AS "entityType",
                  entity_id AS "entityId", metadata, created_at AS "createdAt",
                  prev_hash AS "prevHash", event_hash AS "cryptoHash"
           FROM audit_events
           WHERE tenant_id = $1 AND ($2::text IS NULL OR action = $2)
           ORDER BY audit_events.id DESC
           LIMIT $3 OFFSET $4`,
          [req.session!.tenantId, action, limit, offset]
        )
      ).rows
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

auditRouter.post('/audit/verify', authenticate, requireCapability('audit:verify'), async (req, res, next) => {
  try {
    const verification = await inTenantTransaction(req.session!, client =>
      verifyTenantAuditChain(client, req.session!.tenantId)
    );
    res.json({
      ...verification,
      algorithm: 'SHA-256 Hash Chain + Binary Merkle Root (pgcrypto + Node)',
      certifiedTimestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

auditRouter.get('/audit/export', authenticate, requireCapability('audit:export'), async (req, res, next) => {
  try {
    const payload = await inTenantTransaction(req.session!, async client => {
      const verification = await verifyTenantAuditChain(client, req.session!.tenantId);
      const events = (
        await client.query(
          `SELECT id::text AS id, actor_id AS "actorId", action, entity_type AS "entityType",
                  entity_id AS "entityId", metadata, prev_hash AS "prevHash", event_hash AS "eventHash",
                  created_at AS "createdAt"
           FROM audit_events
           WHERE tenant_id = $1
           ORDER BY audit_events.id DESC
           LIMIT 500`,
          [req.session!.tenantId]
        )
      ).rows;
      return {
        exportMetadata: {
          tenantId: req.session!.tenantId,
          exportedAt: new Date().toISOString(),
          totalRecords: events.length,
          verified: verification.verified,
          integrityStatus: verification.integrityStatus,
          merkleRoot: verification.merkleRoot,
          complianceStandard: 'SOC 2 Type II / ISO 27001'
        },
        events
      };
    });

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="raghub-audit-trail.json"');
    res.json(payload);
  } catch (error) {
    next(error);
  }
});
