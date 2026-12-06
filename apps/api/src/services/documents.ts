import type { PoolClient } from 'pg';
import { hasDepartmentAccess, type Session } from '../auth.js';
import { logger } from '../logger.js';
import { assertSafeWebhookUrl, signWebhookPayload } from '../security.js';
import { config } from '../config.js';
import { pool } from '../db.js';

export interface AuthorizedDocumentText {
  id: string;
  title: string;
  departmentId: string;
  text: string;
  chunkCount: number;
}

/** Loads a document and verifies tenant & department authorization before returning assembled text. */
export async function getAuthorizedDocumentWithText(
  client: PoolClient,
  session: Session,
  documentId: string
): Promise<AuthorizedDocumentText> {
  const result = await client.query<{ id: string; title: string; department_id: string }>(
    'SELECT id, title, department_id FROM documents WHERE id = $1 AND tenant_id = $2',
    [documentId, session.tenantId]
  );
  if (!result.rowCount) {
    throw Object.assign(new Error('Document not found.'), { status: 404 });
  }
  const doc = result.rows[0];
  if (!hasDepartmentAccess(session, doc.department_id)) {
    throw Object.assign(new Error('Department boundary denied'), { status: 403 });
  }
  const chunks = await client.query<{ content: string }>(
    'SELECT content FROM document_chunks WHERE document_id = $1 AND tenant_id = $2 ORDER BY chunk_index',
    [documentId, session.tenantId]
  );
  return {
    id: doc.id,
    title: doc.title,
    departmentId: doc.department_id,
    text: chunks.rows.map(c => c.content).join('\n\n'),
    chunkCount: chunks.rowCount ?? chunks.rows.length
  };
}

export async function deliverWebhookRequest(
  webhook: { id: string; url: string; secret: string },
  eventType: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; statusCode: number; latencyMs: number; error?: string }> {
  const startedAt = Date.now();
  await assertSafeWebhookUrl(webhook.url, {
    allowLocalHttp: config.webhookAllowLocalHttp,
    resolveDns: true
  });

  const timestampSec = Math.floor(Date.now() / 1000);
  const bodyJson = JSON.stringify({
    event: eventType,
    timestamp: new Date(timestampSec * 1000).toISOString(),
    data: payload
  });
  const signature = signWebhookPayload(webhook.secret, timestampSec, bodyJson);

  try {
    const response = await fetch(webhook.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-RagHub-Event': eventType,
        'X-RagHub-Signature-256': signature,
        'User-Agent': 'RAGHub-Enterprise-Webhook/2.4'
      },
      body: bodyJson,
      signal: AbortSignal.timeout(5_000)
    });
    return {
      ok: response.ok,
      statusCode: response.status,
      latencyMs: Math.max(1, Date.now() - startedAt)
    };
  } catch (err) {
    return {
      ok: false,
      statusCode: 502,
      latencyMs: Math.max(1, Date.now() - startedAt),
      error: (err as Error).message
    };
  }
}

/** Dispatches matching tenant webhooks asynchronously without blocking the user response. */
export async function dispatchTenantWebhooks(
  tenantId: string,
  eventType: string,
  payload: Record<string, unknown>
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (config.dbRlsRole) {
      await client.query(`SET LOCAL ROLE ${config.dbRlsRole}`);
    }
    await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
    const hooks = await client.query<{ id: string; url: string; secret: string }>(
      `SELECT id, url, secret
       FROM webhooks
       WHERE tenant_id = $1 AND active = true AND $2 = ANY(events)`,
      [tenantId, eventType]
    );
    await client.query('COMMIT');

    for (const hook of hooks.rows) {
      try {
        const result = await deliverWebhookRequest(hook, eventType, payload);
        const updClient = await pool.connect();
        try {
          await updClient.query('BEGIN');
          if (config.dbRlsRole) await updClient.query(`SET LOCAL ROLE ${config.dbRlsRole}`);
          await updClient.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
          await updClient.query(
            'UPDATE webhooks SET last_triggered_at = now(), last_status_code = $1 WHERE id = $2 AND tenant_id = $3',
            [result.statusCode, hook.id, tenantId]
          );
          await updClient.query('COMMIT');
        } finally {
          updClient.release();
        }
      } catch (err) {
        logger.warn('webhook_dispatch_failed', { tenantId, webhookId: hook.id, error: (err as Error).message });
      }
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    logger.warn('webhook_query_failed', { tenantId, eventType, error: (err as Error).message });
  } finally {
    client.release();
  }
}
