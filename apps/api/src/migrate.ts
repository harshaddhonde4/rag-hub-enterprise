import 'dotenv/config';
import crypto from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SQL_DIR = resolve(__dirname, '../sql');

// Demo seed scripts belong to db:seed, not structural schema migrations.
const SEED_FILES = new Set(['002_demo_seed.sql', '007_department_users_seed.sql']);

async function runMigrations() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is required to run migrations.');
  }

  const pool = new Pool({ connectionString: databaseUrl });
  const client = await pool.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename text PRIMARY KEY,
        checksum text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    const files = (await readdir(SQL_DIR))
      .filter(f => f.endsWith('.sql') && !SEED_FILES.has(f))
      .sort();

    // Detect legacy databases initialized without schema_migrations tracking
    const appliedRes = await client.query<{ filename: string; checksum: string }>(
      'SELECT filename, checksum FROM schema_migrations'
    );
    const applied = new Map(appliedRes.rows.map(r => [r.filename, r.checksum]));

    if (applied.size === 0) {
      const legacyCheck = await client.query<{ exists: boolean }>(
        "SELECT to_regclass('public.tenants') IS NOT NULL AS exists"
      );
      if (legacyCheck.rows[0]?.exists) {
        for (const file of files) {
          if (file < '009_') {
            const sql = await readFile(resolve(SQL_DIR, file), 'utf8');
            const checksum = crypto.createHash('sha256').update(sql).digest('hex');
            await client.query(
              'INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2) ON CONFLICT (filename) DO NOTHING',
              [file, checksum]
            );
            applied.set(file, checksum);
          }
        }
      }
    }

    for (const file of files) {
      const sql = await readFile(resolve(SQL_DIR, file), 'utf8');
      const checksum = crypto.createHash('sha256').update(sql).digest('hex');
      const existingChecksum = applied.get(file);

      if (existingChecksum) {
        if (existingChecksum !== checksum) {
          console.warn(`[migrate] Checksum changed for already-applied migration ${file} (skipping re-run).`);
        }
        continue;
      }

      console.log(`[migrate] Applying ${file}...`);
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)', [file, checksum]);
        await client.query('COMMIT');
        console.log(`[migrate] Applied ${file}`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }

    console.log('[migrate] All schema migrations are up to date.');
  } finally {
    client.release();
    await pool.end();
  }
}

runMigrations().catch(err => {
  console.error('[migrate] Migration failed:', err);
  process.exit(1);
});
