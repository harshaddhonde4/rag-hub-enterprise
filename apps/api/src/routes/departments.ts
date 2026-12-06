import { Router } from 'express';
import { z } from 'zod';
import { authenticate, hasDepartmentAccess, requireCapability } from '../auth.js';
import { audit, inTenantTransaction } from '../db.js';
import { incrementCounter } from '../metrics.js';
import { rateLimit } from '../security.js';
import { dispatchTenantWebhooks } from '../services/documents.js';

export const departmentsRouter = Router();

departmentsRouter.post('/departments/requests', authenticate, requireCapability('departments:request'), async (req, res, next) => {
  try {
    const body = z.object({ name: z.string().min(2).max(80) }).parse(req.body);
    const trimmedName = body.name.trim();
    const department = await inTenantTransaction(req.session!, async client => {
      const existing = await client.query('SELECT id FROM departments WHERE tenant_id = $1 AND lower(name) = lower($2)', [
        req.session!.tenantId,
        trimmedName
      ]);
      if (existing.rowCount) throw Object.assign(new Error('A department with this name already exists.'), { status: 409 });

      const created = await client.query<{ id: string; name: string }>(
        `INSERT INTO departments (tenant_id, name, approval_status, requested_by) VALUES ($1,$2,'pending',$3) RETURNING id, name`,
        [req.session!.tenantId, trimmedName, req.session!.userId]
      );
      await audit(client, req.session!, 'department.requested', 'department', created.rows[0].id, { name: trimmedName });
      return created.rows[0];
    });
    res.status(201).json({ ...department, status: 'pending', message: 'Department request sent to your company administrator.' });
  } catch (error) {
    next(error);
  }
});

departmentsRouter.get('/departments', authenticate, async (req, res, next) => {
  try {
    if (req.session!.platformAdmin) return res.json([]);
    const rows = await inTenantTransaction(req.session!, async client =>
      (
        await client.query<{ id: string; name: string }>(
          "SELECT id, name FROM departments WHERE tenant_id = $1 AND approval_status = 'approved' ORDER BY name",
          [req.session!.tenantId]
        )
      ).rows
    );
    res.json(rows.filter(row => hasDepartmentAccess(req.session!, row.id)));
  } catch (error) {
    next(error);
  }
});

departmentsRouter.get('/departments/catalog', authenticate, async (req, res, next) => {
  try {
    if (req.session!.platformAdmin) return res.json([]);
    const rows = await inTenantTransaction(req.session!, async client =>
      (
        await client.query<{ id: string; name: string }>(
          "SELECT id, name FROM departments WHERE tenant_id = $1 AND approval_status = 'approved' ORDER BY name",
          [req.session!.tenantId]
        )
      ).rows
    );
    res.json(
      rows.map(r => ({
        ...r,
        authorized: hasDepartmentAccess(req.session!, r.id)
      }))
    );
  } catch (error) {
    next(error);
  }
});

/** Executes a live PostgreSQL RLS & department-boundary penetration probe. */
departmentsRouter.post('/simulator/probe', authenticate, rateLimit('rls-probe', 30, 60_000), async (req, res, next) => {
  try {
    if (req.session!.platformAdmin) return res.status(403).json({ error: 'Tenant user session required.' });
    const body = z
      .object({
        sourceDepartmentId: z.string().uuid().optional(),
        targetDepartmentId: z.string().uuid().optional(),
        targetDeptName: z.string().min(1).max(120).optional()
      })
      .parse(req.body);

    const startedAt = Date.now();
    const probe = await inTenantTransaction(req.session!, async client => {
      const depts = (
        await client.query<{ id: string; name: string }>(
          "SELECT id, name FROM departments WHERE tenant_id = $1 AND approval_status = 'approved' ORDER BY name",
          [req.session!.tenantId]
        )
      ).rows;

      const sourceDept =
        depts.find(d => d.id === (body.sourceDepartmentId || req.session!.departments[0])) ?? depts[0];
      const targetDept =
        depts.find(d => d.id === body.targetDepartmentId) ??
        depts.find(d => body.targetDeptName && d.name.toLowerCase() === body.targetDeptName.toLowerCase()) ??
        depts.find(d => d.id !== sourceDept?.id) ??
        sourceDept;

      if (!sourceDept || !targetDept) {
        throw Object.assign(new Error('No approved departments found for boundary probe.'), { status: 404 });
      }

      const roleRes = await client.query<{ dbRole: string }>('SELECT current_user AS "dbRole"');
      const authorizedForTarget = hasDepartmentAccess(req.session!, targetDept.id);

      // Gate 1: Department-scoped query as enforced by API boundary
      let deptRowsReturned = 0;
      if (authorizedForTarget) {
        const deptCount = await client.query<{ count: string }>(
          'SELECT count(*)::text AS count FROM document_chunks WHERE tenant_id = $1 AND department_id = $2',
          [req.session!.tenantId, targetDept.id]
        );
        deptRowsReturned = Number(deptCount.rows[0]?.count || 0);
      }

      // Gate 2: Live PostgreSQL kernel RLS check by switching app.tenant_id to an unprivileged foreign UUID
      await client.query('SAVEPOINT rls_foreign_probe');
      await client.query("SELECT set_config('app.tenant_id', $1, true)", ['ffffffff-ffff-ffff-ffff-ffffffffffff']);
      const kernelRes = await client.query<{ count: string }>('SELECT count(*)::text AS count FROM document_chunks');
      const crossTenantRows = Number(kernelRes.rows[0]?.count || 0);
      await client.query('ROLLBACK TO SAVEPOINT rls_foreign_probe');
      await client.query('RELEASE SAVEPOINT rls_foreign_probe');

      await audit(client, req.session!, 'rls.probe_executed', 'boundary', targetDept.id, {
        sourceDept: sourceDept.name,
        targetDept: targetDept.name,
        authorizedForTarget,
        deptRowsReturned,
        crossTenantRows,
        dbRole: roleRes.rows[0]?.dbRole
      });

      return {
        sourceDept: sourceDept.name,
        targetDept: targetDept.name,
        authorizedForTarget,
        deptRowsReturned,
        crossTenantRows,
        dbRole: roleRes.rows[0]?.dbRole || 'raghub_app'
      };
    });

    incrementCounter('rlsProbes');
    const latencyMs = Math.max(1, Date.now() - startedAt);

    if (!probe.authorizedForTarget) {
      void dispatchTenantWebhooks(req.session!.tenantId, 'security.boundary_breach', {
        actor: req.session!.email,
        sourceDept: probe.sourceDept,
        targetDept: probe.targetDept,
        blocked: true
      });
    }

    const message = probe.authorizedForTarget
      ? `Authorized access verified within ${probe.sourceDept} → ${probe.targetDept} (${probe.deptRowsReturned} chunks). Foreign-tenant RLS kernel check returned ${probe.crossTenantRows} rows under role "${probe.dbRole}".`
      : `Double-gated isolation enforced in ${latencyMs}ms: API boundary blocked ${probe.sourceDept} -> ${probe.targetDept} (0 chunks), and PostgreSQL RLS under role "${probe.dbRole}" returned ${probe.crossTenantRows} cross-tenant rows.`;

    res.json({
      sourceDept: probe.sourceDept,
      targetDept: probe.targetDept,
      status: probe.crossTenantRows === 0 ? 'verified' : 'failed',
      rlsEnforced: probe.crossTenantRows === 0,
      crossTenantRowsLeaked: probe.crossTenantRows,
      dbRole: probe.dbRole,
      latencyMs,
      message
    });
  } catch (error) {
    next(error);
  }
});
