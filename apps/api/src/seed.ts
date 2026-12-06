import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './db.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const sqlDir = resolve(__dirname, '../sql');

const demoSql = await readFile(resolve(sqlDir, '002_demo_seed.sql'), 'utf8');
const usersSql = await readFile(resolve(sqlDir, '007_department_users_seed.sql'), 'utf8');

await pool.query(demoSql);
await pool.query(usersSql);
await pool.end();
console.log('Demo tenant, departments, and department-isolated accounts seeded.');
