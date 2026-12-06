import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireCapability } from '../auth.js';
import { audit, inTenantTransaction } from '../db.js';

export const adminRouter = Router();

adminRouter.get('/admin/pending-users', authenticate, requireCapability('admin:users'), async (req, res, next) => {
  try {
    const rows = await inTenantTransaction(req.session!, async client =>
      (
        await client.query(
          `SELECT u.id, u.email, u.display_name AS "displayName", u.role, u.created_at AS "createdAt",
                  d.id AS "requestedDepartmentId", d.name AS "requestedDepartmentName"
           FROM users u
           LEFT JOIN department_memberships dm ON dm.user_id = u.id
           LEFT JOIN departments d ON d.id = dm.department_id
           WHERE u.tenant_id = $1 AND u.approval_status = 'pending'
           ORDER BY u.created_at`,
          [req.session!.tenantId]
        )
      ).rows
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

adminRouter.get('/admin/users', authenticate, requireCapability('admin:users'), async (req, res, next) => {
  try {
    const rows = await inTenantTransaction(req.session!, async client =>
      (
        await client.query(
          `SELECT u.id, u.email, u.display_name AS "displayName", u.role,
                  u.approval_status AS "approvalStatus", u.approved_at AS "approvedAt", u.created_at AS "createdAt",
                  COALESCE(
                    json_agg(json_build_object('id', d.id, 'name', d.name)) FILTER (WHERE d.id IS NOT NULL),
                    '[]'
                  ) AS departments
           FROM users u
           LEFT JOIN department_memberships dm ON dm.user_id = u.id
           LEFT JOIN departments d ON d.id = dm.department_id AND d.approval_status = 'approved'
           WHERE u.tenant_id = $1
           GROUP BY u.id
           ORDER BY u.created_at DESC`,
          [req.session!.tenantId]
        )
      ).rows
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

adminRouter.patch('/admin/users/:userId', authenticate, requireCapability('admin:users'), async (req, res, next) => {
  try {
    const userId = z.string().uuid().parse(req.params.userId);
    const body = z
      .object({
        role: z.enum(['tenant_admin', 'department_admin', 'member', 'auditor']).optional(),
        approvalStatus: z.enum(['approved', 'rejected', 'pending']).optional(),
        departmentIds: z.array(z.string().uuid()).max(50).optional()
      })
      .parse(req.body);

    await inTenantTransaction(req.session!, async client => {
      const check = await client.query('SELECT id FROM users WHERE id = $1 AND tenant_id = $2', [
        userId,
        req.session!.tenantId
      ]);
      if (!check.rowCount) throw Object.assign(new Error('User not found in this company.'), { status: 404 });

      if (body.role !== undefined || body.approvalStatus !== undefined) {
        const updates: string[] = [];
        const vals: unknown[] = [];
        let idx = 1;
        if (body.role !== undefined) {
          updates.push(`role = $${idx++}`);
          vals.push(body.role);
        }
        if (body.approvalStatus !== undefined) {
          updates.push(`approval_status = $${idx++}`);
          vals.push(body.approvalStatus);
          if (body.approvalStatus === 'approved') {
            updates.push('approved_at = now()');
          }
        }
        vals.push(userId, req.session!.tenantId);
        await client.query(`UPDATE users SET ${updates.join(', ')} WHERE id = $${idx} AND tenant_id = $${idx + 1}`, vals);
      }

      if (body.departmentIds !== undefined) {
        const uniqueDepts = [...new Set(body.departmentIds)];
        if (uniqueDepts.length > 0) {
          const deptCheck = await client.query(
            "SELECT id FROM departments WHERE tenant_id = $1 AND approval_status = 'approved' AND id = ANY($2::uuid[])",
            [req.session!.tenantId, uniqueDepts]
          );
          if (deptCheck.rowCount !== uniqueDepts.length) {
            throw Object.assign(new Error('One or more department IDs do not belong to this company.'), { status: 400 });
          }
        }
        await client.query('DELETE FROM department_memberships WHERE user_id = $1', [userId]);
        for (const deptId of uniqueDepts) {
          await client.query('INSERT INTO department_memberships (user_id, department_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
            userId,
            deptId
          ]);
        }
      }

      await audit(client, req.session!, 'user.updated', 'user', userId, {
        role: body.role,
        approvalStatus: body.approvalStatus,
        departmentIds: body.departmentIds
      });
    });

    res.json({ success: true, message: 'User settings and department assignments updated.' });
  } catch (error) {
    next(error);
  }
});

adminRouter.delete('/admin/users/:userId', authenticate, requireCapability('admin:users'), async (req, res, next) => {
  try {
    const userId = z.string().uuid().parse(req.params.userId);
    if (userId === req.session!.userId) {
      return res.status(400).json({ error: 'Cannot remove your own administrator account.' });
    }
    await inTenantTransaction(req.session!, async client => {
      const deleted = await client.query('DELETE FROM users WHERE id = $1 AND tenant_id = $2 RETURNING id, email', [
        userId,
        req.session!.tenantId
      ]);
      if (!deleted.rowCount) throw Object.assign(new Error('User not found.'), { status: 404 });
      await audit(client, req.session!, 'user.deleted', 'user', userId, { email: deleted.rows[0].email });
    });
    res.json({ success: true, message: 'User removed from company workspace.' });
  } catch (error) {
    next(error);
  }
});

adminRouter.post('/admin/users/:userId/approve', authenticate, requireCapability('admin:users'), async (req, res, next) => {
  try {
    const userId = z.string().uuid().parse(req.params.userId);
    const body = z
      .object({
        departmentIds: z.array(z.string().uuid()).max(50).optional(),
        role: z.enum(['tenant_admin', 'department_admin', 'member', 'auditor']).optional()
      })
      .optional()
      .parse(req.body);

    const user = await inTenantTransaction(req.session!, async client => {
      const updated = body?.role
        ? await client.query(
            `UPDATE users SET approval_status = 'approved', approved_at = now(), role = $3
             WHERE id = $1 AND tenant_id = $2 AND approval_status = 'pending' RETURNING id, email, role`,
            [userId, req.session!.tenantId, body.role]
          )
        : await client.query(
            `UPDATE users SET approval_status = 'approved', approved_at = now()
             WHERE id = $1 AND tenant_id = $2 AND approval_status = 'pending' RETURNING id, email, role`,
            [userId, req.session!.tenantId]
          );

      if (!updated.rowCount) throw Object.assign(new Error('Pending user not found.'), { status: 404 });

      if (body?.departmentIds && body.departmentIds.length > 0) {
        const uniqueDepts = [...new Set(body.departmentIds)];
        const deptCheck = await client.query(
          "SELECT id FROM departments WHERE tenant_id = $1 AND approval_status = 'approved' AND id = ANY($2::uuid[])",
          [req.session!.tenantId, uniqueDepts]
        );
        if (deptCheck.rowCount !== uniqueDepts.length) {
          throw Object.assign(new Error('One or more department IDs do not belong to this company.'), { status: 400 });
        }
        await client.query('DELETE FROM department_memberships WHERE user_id = $1', [userId]);
        for (const deptId of uniqueDepts) {
          await client.query('INSERT INTO department_memberships (user_id, department_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [
            userId,
            deptId
          ]);
        }
      }

      await audit(client, req.session!, 'user.approved', 'user', userId, {
        role: body?.role,
        departmentIds: body?.departmentIds
      });
      return updated.rows[0];
    });
    res.json({ ...user, status: 'approved' });
  } catch (error) {
    next(error);
  }
});

adminRouter.post('/admin/users/:userId/reject', authenticate, requireCapability('admin:users'), async (req, res, next) => {
  try {
    const userId = z.string().uuid().parse(req.params.userId);
    await inTenantTransaction(req.session!, async client => {
      const updated = await client.query(
        `UPDATE users SET approval_status = 'rejected' WHERE id = $1 AND tenant_id = $2 AND approval_status = 'pending' RETURNING id`,
        [userId, req.session!.tenantId]
      );
      if (!updated.rowCount) throw Object.assign(new Error('Pending user not found.'), { status: 404 });
      await audit(client, req.session!, 'user.rejected', 'user', userId);
    });
    res.json({ id: userId, status: 'rejected' });
  } catch (error) {
    next(error);
  }
});

adminRouter.post('/admin/departments', authenticate, requireCapability('admin:departments'), async (req, res, next) => {
  try {
    const body = z.object({ name: z.string().min(2).max(80) }).parse(req.body);
    const trimmedName = body.name.trim();
    const department = await inTenantTransaction(req.session!, async client => {
      const exists = await client.query('SELECT id FROM departments WHERE tenant_id = $1 AND lower(name) = lower($2)', [
        req.session!.tenantId,
        trimmedName
      ]);
      if (exists.rowCount) throw Object.assign(new Error('A department with this name already exists.'), { status: 409 });

      const created = await client.query<{ id: string; name: string }>(
        `INSERT INTO departments (tenant_id, name, approval_status, requested_by, approved_at)
         VALUES ($1,$2,'approved',$3,now()) RETURNING id, name`,
        [req.session!.tenantId, trimmedName, req.session!.userId]
      );
      const deptId = created.rows[0].id;
      await client.query('INSERT INTO department_memberships (user_id, department_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [
        req.session!.userId,
        deptId
      ]);
      await audit(client, req.session!, 'department.created', 'department', deptId, { name: trimmedName });
      return created.rows[0];
    });
    res.status(201).json({ ...department, status: 'approved', message: `Department "${department.name}" created and assigned.` });
  } catch (error) {
    next(error);
  }
});

adminRouter.get('/admin/pending-departments', authenticate, requireCapability('admin:departments'), async (req, res, next) => {
  try {
    const rows = await inTenantTransaction(req.session!, async client =>
      (
        await client.query(
          `SELECT d.id, d.name, d.requested_by AS "requestedBy", u.display_name AS "requestedByName",
                  u.email AS "requestedByEmail", d.created_at AS "createdAt"
           FROM departments d
           JOIN users u ON u.id = d.requested_by
           WHERE d.tenant_id = $1 AND d.approval_status = 'pending'
           ORDER BY d.created_at`,
          [req.session!.tenantId]
        )
      ).rows
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

adminRouter.post('/admin/departments/:departmentId/approve', authenticate, requireCapability('admin:departments'), async (req, res, next) => {
  try {
    const departmentId = z.string().uuid().parse(req.params.departmentId);
    const department = await inTenantTransaction(req.session!, async client => {
      const updated = await client.query<{ id: string; name: string; requested_by: string }>(
        `UPDATE departments SET approval_status = 'approved', approved_at = now()
         WHERE id = $1 AND tenant_id = $2 AND approval_status = 'pending' RETURNING id, name, requested_by`,
        [departmentId, req.session!.tenantId]
      );
      if (!updated.rowCount) throw Object.assign(new Error('Pending department request not found.'), { status: 404 });
      if (updated.rows[0].requested_by) {
        await client.query('INSERT INTO department_memberships (user_id, department_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [
          updated.rows[0].requested_by,
          departmentId
        ]);
      }
      await audit(client, req.session!, 'department.approved', 'department', departmentId, { name: updated.rows[0].name });
      return updated.rows[0];
    });
    res.json({ id: department.id, name: department.name, status: 'approved' });
  } catch (error) {
    next(error);
  }
});

adminRouter.post('/admin/departments/:departmentId/reject', authenticate, requireCapability('admin:departments'), async (req, res, next) => {
  try {
    const departmentId = z.string().uuid().parse(req.params.departmentId);
    await inTenantTransaction(req.session!, async client => {
      const updated = await client.query(
        `UPDATE departments SET approval_status = 'rejected' WHERE id = $1 AND tenant_id = $2 AND approval_status = 'pending' RETURNING id`,
        [departmentId, req.session!.tenantId]
      );
      if (!updated.rowCount) throw Object.assign(new Error('Pending department request not found.'), { status: 404 });
      await audit(client, req.session!, 'department.rejected', 'department', departmentId);
    });
    res.json({ id: departmentId, status: 'rejected' });
  } catch (error) {
    next(error);
  }
});

adminRouter.get('/admin/upload-departments', authenticate, requireCapability('admin:departments'), async (req, res, next) => {
  try {
    const rows = await inTenantTransaction(req.session!, async client =>
      (
        await client.query<{ id: string; name: string }>(
          "SELECT id, name FROM departments WHERE tenant_id = $1 AND approval_status = 'approved' ORDER BY name",
          [req.session!.tenantId]
        )
      ).rows
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});
