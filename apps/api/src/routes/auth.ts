import bcrypt from 'bcrypt';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, loadUserDepartments, signSession, type Session } from '../auth.js';
import { config } from '../config.js';
import { audit, inTenantTransaction, pool } from '../db.js';
import { rateLimit } from '../security.js';

export const authRouter = Router();

authRouter.post('/auth/login', rateLimit('login', 12, 15 * 60_000), async (req, res, next) => {
  try {
    const body = z
      .object({
        email: z.string().email(),
        password: z.string().min(8),
        tenantSlug: z
          .string()
          .default('acme')
          .transform(v => v.trim().toLowerCase())
      })
      .parse(req.body);

    const result = await pool.query<{
      id: string;
      tenant_id: string;
      email: string;
      display_name: string;
      role: Session['role'];
      password_hash: string | null;
    }>(
      `SELECT u.id, u.tenant_id, u.email, u.display_name, u.role, u.password_hash
       FROM users u
       JOIN tenants t ON t.id = u.tenant_id
       WHERE lower(u.email) = lower($1)
         AND t.slug = $2
         AND t.approval_status = 'approved'
         AND u.approval_status = 'approved'`,
      [body.email, body.tenantSlug]
    );

    const user = result.rows[0];
    if (!user?.password_hash || !(await bcrypt.compare(body.password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid email, password, or tenant.' });
    }

    const departments = await loadUserDepartments(user.id);
    const session: Session = {
      userId: user.id,
      tenantId: user.tenant_id,
      email: user.email,
      role: user.role,
      departments
    };
    await inTenantTransaction(session, client => audit(client, session, 'auth.login', 'user', user.id));
    res.json({ token: signSession(session), user: session });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/auth/platform/login', rateLimit('platform-login', 10, 15 * 60_000), async (req, res, next) => {
  try {
    const body = z.object({ email: z.string().email(), password: z.string().min(8) }).parse(req.body);
    const result = await pool.query<{ id: string; email: string; password_hash: string }>(
      'SELECT id, email, password_hash FROM platform_admins WHERE lower(email) = lower($1)',
      [body.email]
    );
    const admin = result.rows[0];
    if (!admin || !(await bcrypt.compare(body.password, admin.password_hash))) {
      return res.status(401).json({ error: 'Invalid platform credentials.' });
    }
    const session: Session = {
      userId: admin.id,
      tenantId: 'platform',
      email: admin.email,
      role: 'tenant_admin',
      departments: [],
      platformAdmin: true
    };
    res.json({ token: signSession(session), user: session });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/companies/register', rateLimit('company-register', 5, 60 * 60_000), async (req, res, next) => {
  try {
    const body = z
      .object({
        companyName: z.string().min(2).max(120),
        companySlug: z.string().regex(/^[a-z0-9-]{3,50}$/),
        adminName: z.string().min(2).max(120),
        adminEmail: z.string().email(),
        password: z.string().min(8).max(128)
      })
      .parse(req.body);

    const existing = await pool.query('SELECT id FROM tenants WHERE slug = $1', [body.companySlug]);
    if (existing.rowCount) {
      return res.status(409).json({ error: 'A company with this URL slug already exists.' });
    }

    const passwordHash = await bcrypt.hash(body.password, 12);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      if (config.dbRlsRole) {
        await client.query(`SET LOCAL ROLE ${config.dbRlsRole}`);
      }
      const tenant = await client.query<{ id: string }>(
        "INSERT INTO tenants (name, slug, approval_status, approved_at) VALUES ($1,$2,'approved',now()) RETURNING id",
        [body.companyName.trim(), body.companySlug]
      );
      const tenantId = tenant.rows[0].id;
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);

      const user = await client.query<{ id: string }>(
        `INSERT INTO users (tenant_id,email,display_name,password_hash,role,approval_status,approved_at)
         VALUES ($1,$2,$3,$4,'tenant_admin','approved',now()) RETURNING id`,
        [tenantId, body.adminEmail.trim(), body.adminName.trim(), passwordHash]
      );
      await client.query("SELECT set_config('app.user_id', $1, true)", [user.rows[0].id]);

      const department = await client.query<{ id: string }>(
        'INSERT INTO departments (tenant_id, name) VALUES ($1,$2) RETURNING id',
        [tenantId, 'General']
      );
      await client.query('INSERT INTO department_memberships (user_id, department_id) VALUES ($1,$2)', [
        user.rows[0].id,
        department.rows[0].id
      ]);
      await client.query(
        `INSERT INTO audit_events (tenant_id, actor_id, action, entity_type, entity_id, metadata)
         VALUES ($1::uuid,$2::uuid,'company.registered','tenant',$1::text,$3::jsonb)`,
        [tenantId, user.rows[0].id, JSON.stringify({ companyName: body.companyName.trim() })]
      );
      await client.query('COMMIT');
      res.status(201).json({
        companyId: tenantId,
        status: 'approved',
        message: 'Company created. The company administrator can now sign in and approve employee requests.'
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    next(error);
  }
});

authRouter.get('/companies/:slug/departments', rateLimit('company-departments', 30, 60_000), async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const company = await pool.query<{ id: string; name: string }>(
      "SELECT id, name FROM tenants WHERE slug = $1 AND approval_status = 'approved'",
      [slug]
    );
    if (!company.rows[0]) return res.status(404).json({ error: 'Approved company not found.' });
    const depts = await pool.query<{ id: string; name: string }>(
      "SELECT id, name FROM departments WHERE tenant_id = $1 AND approval_status = 'approved' ORDER BY name",
      [company.rows[0].id]
    );
    res.json({ company: company.rows[0], departments: depts.rows });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/companies/:slug/users/register', rateLimit('user-register', 8, 60 * 60_000), async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const body = z
      .object({
        displayName: z.string().min(2).max(120),
        email: z.string().email(),
        password: z.string().min(8).max(128),
        departmentId: z.string().uuid().optional()
      })
      .parse(req.body);

    const company = await pool.query<{ id: string }>(
      "SELECT id FROM tenants WHERE slug = $1 AND approval_status = 'approved'",
      [slug]
    );
    if (!company.rows[0]) return res.status(404).json({ error: 'Approved company not found.' });
    const tenantId = company.rows[0].id;

    const existing = await pool.query('SELECT id FROM users WHERE tenant_id = $1 AND lower(email) = lower($2)', [
      tenantId,
      body.email
    ]);
    if (existing.rows[0]) {
      return res.status(409).json({ error: 'An account with this email already exists for this company.' });
    }

    let targetDeptId = body.departmentId;
    if (targetDeptId) {
      const deptCheck = await pool.query<{ id: string }>(
        "SELECT id FROM departments WHERE id = $1 AND tenant_id = $2 AND approval_status = 'approved'",
        [targetDeptId, tenantId]
      );
      if (!deptCheck.rowCount) {
        return res.status(400).json({ error: 'Selected department does not belong to this organization.' });
      }
    } else {
      const fallbackDept = await pool.query<{ id: string }>(
        "SELECT id FROM departments WHERE tenant_id = $1 AND approval_status = 'approved' ORDER BY name LIMIT 1",
        [tenantId]
      );
      targetDeptId = fallbackDept.rows[0]?.id;
    }

    const passwordHash = await bcrypt.hash(body.password, 12);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const created = await client.query<{ id: string }>(
        `INSERT INTO users (tenant_id,email,display_name,password_hash,role) VALUES ($1,$2,$3,$4,'member') RETURNING id`,
        [tenantId, body.email.trim(), body.displayName.trim(), passwordHash]
      );
      if (targetDeptId) {
        await client.query('INSERT INTO department_memberships (user_id, department_id) VALUES ($1,$2)', [
          created.rows[0].id,
          targetDeptId
        ]);
      }
      await client.query('COMMIT');
      res.status(201).json({
        userId: created.rows[0].id,
        status: 'pending',
        message: 'Registration received. Your company administrator must approve access.'
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  } catch (error) {
    next(error);
  }
});

authRouter.get('/me', authenticate, async (req, res, next) => {
  try {
    if (req.session!.platformAdmin) {
      return res.json({ ...req.session, companyName: 'Platform Central Admin', companySlug: 'platform' });
    }
    const userRes = await pool.query<{
      id: string;
      email: string;
      display_name: string;
      role: Session['role'];
      approval_status: string;
    }>('SELECT id, email, display_name, role, approval_status FROM users WHERE id = $1 AND tenant_id = $2', [
      req.session!.userId,
      req.session!.tenantId
    ]);
    if (!userRes.rows[0] || userRes.rows[0].approval_status !== 'approved') {
      return res.status(401).json({ error: 'User account is inactive or access has been suspended.' });
    }
    const dbUser = userRes.rows[0];
    const memberships = await pool.query<{ department_id: string; department_name: string }>(
      `SELECT dm.department_id, d.name AS department_name
       FROM department_memberships dm
       JOIN departments d ON d.id = dm.department_id
       WHERE dm.user_id = $1 AND d.approval_status = 'approved'
       ORDER BY d.name`,
      [req.session!.userId]
    );
    const tenant = await pool.query<{ name: string; slug: string }>('SELECT name, slug FROM tenants WHERE id = $1', [
      req.session!.tenantId
    ]);
    res.json({
      userId: dbUser.id,
      tenantId: req.session!.tenantId,
      email: dbUser.email,
      displayName: dbUser.display_name,
      role: dbUser.role,
      departments: memberships.rows.map(m => m.department_id),
      departmentDetails: memberships.rows.map(m => ({ id: m.department_id, name: m.department_name })),
      companyName: tenant.rows[0]?.name || 'Unknown Company',
      companySlug: tenant.rows[0]?.slug || ''
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/auth/change-password', authenticate, rateLimit('change-password', 10, 15 * 60_000), async (req, res, next) => {
  try {
    if (req.session!.platformAdmin) {
      return res.status(400).json({ error: 'Platform administrator password is managed via deployment configuration.' });
    }
    const body = z
      .object({
        currentPassword: z.string().min(1, 'Current password is required.'),
        newPassword: z.string().min(8, 'New password must be at least 8 characters.').max(128)
      })
      .parse(req.body);

    if (body.currentPassword === body.newPassword) {
      return res.status(400).json({ error: 'New password must be different from your current password.' });
    }

    const userRes = await pool.query<{ id: string; password_hash: string | null }>(
      "SELECT id, password_hash FROM users WHERE id = $1 AND tenant_id = $2 AND approval_status = 'approved'",
      [req.session!.userId, req.session!.tenantId]
    );
    const user = userRes.rows[0];
    if (!user?.password_hash) {
      return res.status(400).json({ error: 'Password changes are not available for SSO-only accounts.' });
    }

    const valid = await bcrypt.compare(body.currentPassword, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const nextHash = await bcrypt.hash(body.newPassword, 12);
    await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2 AND tenant_id = $3', [
      nextHash,
      req.session!.userId,
      req.session!.tenantId
    ]);
    await inTenantTransaction(req.session!, client =>
      audit(client, req.session!, 'auth.password_changed', 'user', req.session!.userId)
    );
    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (error) {
    next(error);
  }
});

authRouter.get('/me/export', authenticate, rateLimit('gdpr-export', 10, 60_000), async (req, res, next) => {
  try {
    res.setHeader('Content-Disposition', 'attachment; filename="personal-data-export.json"');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.session!.platformAdmin) {
      return res.json({
        regulation: 'GDPR Art. 15 & Art. 20 (Right of Access & Data Portability)',
        exportedAt: new Date().toISOString(),
        profile: {
          userId: req.session!.userId,
          email: req.session!.email,
          displayName: 'Platform Central Admin',
          role: req.session!.role,
          platformAdmin: true
        },
        organization: { name: 'Platform Central Admin', slug: 'platform' },
        departments: [],
        personalAuditActivity: []
      });
    }

    const userRes = await pool.query<{
      id: string;
      email: string;
      display_name: string;
      role: Session['role'];
      approval_status: string;
      created_at: string;
    }>(
      'SELECT id, email, display_name, role, approval_status, created_at FROM users WHERE id = $1 AND tenant_id = $2',
      [req.session!.userId, req.session!.tenantId]
    );
    const dbUser = userRes.rows[0];
    if (!dbUser) return res.status(404).json({ error: 'User profile not found.' });

    const [memberships, tenant, auditRows] = await Promise.all([
      pool.query<{ id: string; name: string }>(
        `SELECT d.id, d.name
         FROM department_memberships dm
         JOIN departments d ON d.id = dm.department_id
         WHERE dm.user_id = $1 AND d.approval_status = 'approved'
         ORDER BY d.name`,
        [req.session!.userId]
      ),
      pool.query<{ id: string; name: string; slug: string }>('SELECT id, name, slug FROM tenants WHERE id = $1', [
        req.session!.tenantId
      ]),
      inTenantTransaction(req.session!, async client => {
        const rows = await client.query<{
          id: string;
          action: string;
          entityType: string;
          entityId: string | null;
          metadata: Record<string, unknown>;
          createdAt: string;
        }>(
          `SELECT id::text, action, entity_type AS "entityType", entity_id AS "entityId", metadata, created_at AS "createdAt"
           FROM audit_events
           WHERE tenant_id = $1 AND actor_id = $2
           ORDER BY id DESC
           LIMIT 200`,
          [req.session!.tenantId, req.session!.userId]
        );
        return rows.rows;
      })
    ]);

    res.json({
      regulation: 'GDPR Art. 15 & Art. 20 (Right of Access & Data Portability)',
      exportedAt: new Date().toISOString(),
      profile: {
        userId: dbUser.id,
        email: dbUser.email,
        displayName: dbUser.display_name,
        role: dbUser.role,
        approvalStatus: dbUser.approval_status,
        createdAt: dbUser.created_at
      },
      organization: tenant.rows[0] || { id: req.session!.tenantId, name: 'Unknown Company', slug: '' },
      departments: memberships.rows,
      personalAuditActivity: auditRows
    });
  } catch (error) {
    next(error);
  }
});
