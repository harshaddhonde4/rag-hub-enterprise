import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { config } from './config.js';
import { pool } from './db.js';
import { hasRoleCapability, type Capability, type Role } from './security.js';

export type { Role };
export type Session = {
  userId: string;
  tenantId: string;
  email: string;
  role: Role;
  departments: string[];
  platformAdmin?: boolean;
  apiKey?: boolean;
  scopes?: string[];
};

declare global {
  namespace Express {
    interface Request {
      session?: Session;
    }
  }
}

export const signSession = (session: Session) =>
  jwt.sign(session, config.jwtSecret, { algorithm: 'HS256', expiresIn: '8h' });

export async function loadUserDepartments(userId: string): Promise<string[]> {
  const res = await pool.query<{ department_id: string }>(
    `SELECT dm.department_id
     FROM department_memberships dm
     JOIN departments d ON d.id = dm.department_id
     WHERE dm.user_id = $1 AND d.approval_status = 'approved'`,
    [userId]
  );
  return res.rows.map(r => r.department_id);
}

export async function authenticate(req: Request, res: Response, next: NextFunction) {
  const token = req.header('authorization')?.replace(/^Bearer\s+/i, '').trim();
  if (!token) return res.status(401).json({ error: 'Authentication required' });

  // Enterprise API Keys (rh_live_... / rh_test_...)
  if (token.startsWith('rh_live_') || token.startsWith('rh_test_')) {
    try {
      const hash = crypto.createHash('sha256').update(token).digest('hex');
      const keyRes = await pool.query<{
        id: string;
        tenant_id: string;
        name: string;
        scopes: string[] | null;
        created_by: string | null;
        user_email: string | null;
        user_role: Role | null;
        user_approval_status: string | null;
        tenant_approval_status: string;
      }>('SELECT * FROM resolve_api_key_by_hash($1)', [hash]);

      if (!keyRes.rowCount) {
        return res.status(401).json({ error: 'Invalid or revoked API key' });
      }
      const key = keyRes.rows[0];
      if (key.created_by && key.user_approval_status !== 'approved') {
        return res.status(401).json({ error: 'API key owner account is inactive or suspended.' });
      }

      const role: Role = key.user_role || 'tenant_admin';
      let departments: string[] = [];
      if (role === 'tenant_admin') {
        const deptsRes = await pool.query<{ id: string }>(
          "SELECT id FROM departments WHERE tenant_id = $1 AND approval_status = 'approved'",
          [key.tenant_id]
        );
        departments = deptsRes.rows.map(r => r.id);
      } else if (key.created_by) {
        departments = await loadUserDepartments(key.created_by);
      }

      req.session = {
        userId: key.created_by || '00000000-0000-0000-0000-000000000101',
        tenantId: key.tenant_id,
        email: key.user_email || `api:${key.name}`,
        role,
        departments,
        apiKey: true,
        scopes: key.scopes || ['rag:query', 'documents:read']
      };
      return next();
    } catch {
      return res.status(500).json({ error: 'API key authentication failure' });
    }
  }

  // Standard JWT Bearer authentication with live database state re-validation
  try {
    const decoded = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] }) as Session;
    if (decoded.platformAdmin) {
      const adminRes = await pool.query<{ id: string; email: string }>(
        'SELECT id, email FROM platform_admins WHERE id = $1',
        [decoded.userId]
      );
      if (!adminRes.rowCount) {
        return res.status(401).json({ error: 'Platform administrator account not found.' });
      }
      req.session = {
        userId: adminRes.rows[0].id,
        tenantId: 'platform',
        email: adminRes.rows[0].email,
        role: 'tenant_admin',
        departments: [],
        platformAdmin: true
      };
      return next();
    }

    const userRes = await pool.query<{
      id: string;
      tenant_id: string;
      email: string;
      role: Role;
      approval_status: string;
      tenant_status: string;
    }>(
      `SELECT u.id, u.tenant_id, u.email, u.role, u.approval_status, t.approval_status AS tenant_status
       FROM users u
       JOIN tenants t ON t.id = u.tenant_id
       WHERE u.id = $1 AND u.tenant_id = $2`,
      [decoded.userId, decoded.tenantId]
    );

    const dbUser = userRes.rows[0];
    if (!dbUser || dbUser.approval_status !== 'approved' || dbUser.tenant_status !== 'approved') {
      return res.status(401).json({ error: 'User account is inactive or access has been suspended.' });
    }

    const departments = await loadUserDepartments(dbUser.id);
    req.session = {
      userId: dbUser.id,
      tenantId: dbUser.tenant_id,
      email: dbUser.email,
      role: dbUser.role,
      departments
    };
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
}

export function canAccessDepartment(session: Session, departmentId: string): boolean {
  return session.departments.includes(departmentId);
}

export function hasDepartmentAccess(session: Session, departmentId: string): boolean {
  if (session.role === 'tenant_admin' && !session.platformAdmin) return true;
  return session.departments.includes(departmentId);
}

export function requireCapability(capability: Capability, apiKeyScope?: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const session = req.session;
    if (!session) return res.status(401).json({ error: 'Authentication required' });
    if (session.platformAdmin) return res.status(403).json({ error: 'Tenant user session required.' });
    if (!hasRoleCapability(session.role, capability)) {
      return res.status(403).json({ error: `Role "${session.role}" is not permitted to perform ${capability}.` });
    }
    if (session.apiKey && apiKeyScope && !(session.scopes || []).includes(apiKeyScope)) {
      return res.status(403).json({ error: `API key lacks required scope "${apiKeyScope}".` });
    }
    next();
  };
}

export function requirePlatformAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.session?.platformAdmin) {
    return res.status(403).json({ error: 'Platform admin role required.' });
  }
  next();
}
