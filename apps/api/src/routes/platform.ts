import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePlatformAdmin } from '../auth.js';
import { config } from '../config.js';
import { pool } from '../db.js';
import { logger } from '../logger.js';
import { rateLimit } from '../security.js';

export const platformRouter = Router();

platformRouter.post('/contact', rateLimit('contact', 10, 15 * 60_000), async (req, res, next) => {
  try {
    const body = z
      .object({
        name: z.string().min(2).max(120),
        email: z.string().email(),
        company: z.string().min(2).max(160),
        companySize: z.string().max(60).optional(),
        department: z.string().max(120).optional(),
        message: z.string().min(10).max(5000)
      })
      .parse(req.body);

    const inserted = await pool.query<{ id: string; created_at: string }>(
      `INSERT INTO contact_inquiries (name, email, company, company_size, department, message, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'new')
       RETURNING id, created_at`,
      [body.name.trim(), body.email.trim(), body.company.trim(), body.companySize || null, body.department || null, body.message.trim()]
    );

    logger.info('contact_inquiry_created', { inquiryId: inserted.rows[0].id, company: body.company.trim() });

    res.json({
      success: true,
      inquiryId: inserted.rows[0].id,
      message:
        'Thank you for reaching out to RAG Hub Enterprise. An Enterprise Solutions Architect will contact you within 4 business hours to schedule your tailored security briefing and sandbox access.'
    });
  } catch (error) {
    next(error);
  }
});

platformRouter.get('/platform/inquiries', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const inquiries = await pool.query(
      `SELECT id, name, email, company, company_size AS "companySize", department, message, status,
              admin_notes AS "adminNotes", created_at AS "createdAt", updated_at AS "updatedAt"
       FROM contact_inquiries
       ORDER BY created_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    res.json(inquiries.rows);
  } catch (error) {
    next(error);
  }
});

platformRouter.patch('/platform/inquiries/:id', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const body = z
      .object({
        status: z.enum(['new', 'in_review', 'contacted', 'archived']).optional(),
        adminNotes: z.string().max(4000).optional()
      })
      .parse(req.body);

    const updates: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (body.status !== undefined) {
      updates.push(`status = $${idx++}`);
      values.push(body.status);
    }
    if (body.adminNotes !== undefined) {
      updates.push(`admin_notes = $${idx++}`);
      values.push(body.adminNotes);
    }
    updates.push('updated_at = now()');
    values.push(id);

    const result = await pool.query(
      `UPDATE contact_inquiries
       SET ${updates.join(', ')}
       WHERE id = $${idx}
       RETURNING id, name, email, company, company_size AS "companySize", department, message, status,
                 admin_notes AS "adminNotes", created_at AS "createdAt", updated_at AS "updatedAt"`,
      values
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Inquiry not found.' });
    res.json({ success: true, inquiry: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

platformRouter.delete('/platform/inquiries/:id', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const deleted = await pool.query('DELETE FROM contact_inquiries WHERE id = $1 RETURNING id', [id]);
    if (!deleted.rowCount) return res.status(404).json({ error: 'Inquiry not found.' });
    res.json({ success: true, message: 'Inquiry deleted.' });
  } catch (error) {
    next(error);
  }
});

platformRouter.get('/platform/companies/pending', authenticate, requirePlatformAdmin, async (_req, res, next) => {
  try {
    const companies = await pool.query(
      `SELECT id, name, slug, created_at AS "createdAt" FROM tenants WHERE approval_status = 'pending' ORDER BY created_at`
    );
    res.json(companies.rows);
  } catch (error) {
    next(error);
  }
});

platformRouter.get('/platform/companies', authenticate, requirePlatformAdmin, async (_req, res, next) => {
  try {
    const companies = await pool.query(`
      SELECT t.id, t.name, t.slug, t.approval_status AS "approvalStatus", t.created_at AS "createdAt",
        (SELECT count(*) FROM users u WHERE u.tenant_id = t.id)::int AS "userCount",
        (SELECT count(*) FROM departments d WHERE d.tenant_id = t.id)::int AS "departmentCount",
        COALESCE(dc.document_count, 0)::int AS "documentCount"
      FROM tenants t
      LEFT JOIN get_platform_document_counts() dc ON dc.tenant_id = t.id
      ORDER BY t.created_at DESC
    `);
    res.json(companies.rows);
  } catch (error) {
    next(error);
  }
});

platformRouter.post('/platform/companies/:companyId/approve', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const companyId = z.string().uuid().parse(req.params.companyId);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      if (config.dbRlsRole) await client.query(`SET LOCAL ROLE ${config.dbRlsRole}`);
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [companyId]);

      const company = await client.query(
        "UPDATE tenants SET approval_status = 'approved', approved_at = now() WHERE id = $1 AND approval_status = 'pending' RETURNING id, name, slug",
        [companyId]
      );
      if (!company.rowCount) throw Object.assign(new Error('Pending company not found.'), { status: 404 });
      await client.query(
        "UPDATE users SET approval_status = 'approved', approved_at = now() WHERE tenant_id = $1 AND role = 'tenant_admin' AND approval_status = 'pending'",
        [companyId]
      );
      await client.query(
        `INSERT INTO audit_events (tenant_id, actor_id, action, entity_type, entity_id)
         VALUES ($1::uuid,$2::uuid,'company.approved','tenant',$1::text)`,
        [companyId, req.session!.userId]
      );
      await client.query('COMMIT');
      res.json({ ...company.rows[0], status: 'approved' });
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

platformRouter.post('/platform/companies/:companyId/reject', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const companyId = z.string().uuid().parse(req.params.companyId);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      if (config.dbRlsRole) await client.query(`SET LOCAL ROLE ${config.dbRlsRole}`);
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [companyId]);

      const company = await client.query(
        "UPDATE tenants SET approval_status = 'rejected' WHERE id = $1 AND approval_status = 'pending' RETURNING id, name",
        [companyId]
      );
      if (!company.rowCount) throw Object.assign(new Error('Pending company not found.'), { status: 404 });
      await client.query("UPDATE users SET approval_status = 'rejected' WHERE tenant_id = $1 AND approval_status = 'pending'", [
        companyId
      ]);
      await client.query(
        `INSERT INTO audit_events (tenant_id, actor_id, action, entity_type, entity_id)
         VALUES ($1::uuid,$2::uuid,'company.rejected','tenant',$1::text)`,
        [companyId, req.session!.userId]
      );
      await client.query('COMMIT');
      res.json({ id: companyId, status: 'rejected' });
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
