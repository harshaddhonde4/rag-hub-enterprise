import crypto from 'node:crypto';
import { Pool, type PoolClient } from 'pg';
import type { Session } from './auth.js';
import { config } from './config.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROLE_NAME_REGEX = /^[a-z_][a-z0-9_]{0,62}$/;

export const pool = new Pool({ connectionString: config.databaseUrl, max: 12 });

/** Applies non-superuser RLS role & tenant context before any RLS-protected statements. */
export async function inTenantTransaction<T>(session: Session, work: (client: PoolClient) => Promise<T>): Promise<T> {
  if (session.platformAdmin || !UUID_REGEX.test(session.tenantId)) {
    throw Object.assign(new Error('Valid tenant context is required for tenant-scoped operations.'), { status: 403 });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (config.dbRlsRole && ROLE_NAME_REGEX.test(config.dbRlsRole)) {
      await client.query(`SET LOCAL ROLE ${config.dbRlsRole}`);
    }
    await client.query("SELECT set_config('app.tenant_id', $1, true), set_config('app.user_id', $2, true)", [
      session.tenantId,
      UUID_REGEX.test(session.userId) ? session.userId : ''
    ]);
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function audit(
  client: PoolClient,
  session: Session,
  action: string,
  entityType: string,
  entityId?: string,
  metadata: Record<string, unknown> = {}
) {
  const actorId = UUID_REGEX.test(session.userId) ? session.userId : null;
  await client.query(
    'INSERT INTO audit_events (tenant_id, actor_id, action, entity_type, entity_id, metadata) VALUES ($1,$2,$3,$4,$5,$6)',
    [session.tenantId, actorId, action, entityType, entityId ?? null, metadata]
  );
}

export function computeMerkleRoot(hashes: string[]): string {
  if (hashes.length === 0) {
    return crypto.createHash('sha256').update('raghub-empty-audit-chain').digest('hex');
  }
  let level = [...hashes];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1] ?? left;
      next.push(crypto.createHash('sha256').update(`${left}:${right}`).digest('hex'));
    }
    level = next;
  }
  return level[0];
}

export async function verifyTenantAuditChain(client: PoolClient, tenantId: string) {
  const res = await client.query<{
    id: string;
    prevHash: string | null;
    eventHash: string | null;
    recomputedHash: string;
  }>(
    `SELECT id::text AS id,
            prev_hash AS "prevHash",
            event_hash AS "eventHash",
            compute_audit_event_hash(prev_hash, tenant_id, actor_id, action, entity_type, entity_id, metadata, created_at) AS "recomputedHash"
     FROM audit_events
     WHERE tenant_id = $1
     ORDER BY audit_events.id ASC`,
    [tenantId]
  );

  let expectedPrev = '0'.repeat(64);
  const hashes: string[] = [];

  for (const row of res.rows) {
    if (!row.eventHash || !row.prevHash || row.prevHash !== expectedPrev || row.eventHash !== row.recomputedHash) {
      return {
        verified: false,
        integrityStatus: 'TAMPER_DETECTED' as const,
        eventsValidated: hashes.length,
        brokenAtEventId: row.id,
        merkleRoot: computeMerkleRoot(hashes)
      };
    }
    hashes.push(row.eventHash);
    expectedPrev = row.eventHash;
  }

  return {
    verified: true,
    integrityStatus: 'UNCOMPROMISED' as const,
    eventsValidated: hashes.length,
    brokenAtEventId: null,
    merkleRoot: computeMerkleRoot(hashes)
  };
}
