import type { Role, WorkspaceTabKey } from '../types/domain';

export type WebCapability =
  | 'rag:query'
  | 'documents:read'
  | 'documents:write'
  | 'documents:delete'
  | 'documents:analyze'
  | 'audit:read'
  | 'developer:manage'
  | 'observability:read'
  | 'admin:users';

const ROLE_CAPABILITIES: Record<Role, ReadonlySet<WebCapability>> = {
  tenant_admin: new Set<WebCapability>([
    'rag:query',
    'documents:read',
    'documents:write',
    'documents:delete',
    'documents:analyze',
    'audit:read',
    'developer:manage',
    'observability:read',
    'admin:users'
  ]),
  department_admin: new Set<WebCapability>([
    'rag:query',
    'documents:read',
    'documents:write',
    'documents:delete',
    'documents:analyze'
  ]),
  member: new Set<WebCapability>(['rag:query', 'documents:read', 'documents:analyze']),
  auditor: new Set<WebCapability>(['documents:read', 'audit:read', 'observability:read'])
};

export function canUserPerform(role: Role | undefined, capability: WebCapability): boolean {
  if (!role) return false;
  return ROLE_CAPABILITIES[role]?.has(capability) ?? false;
}

export function isTabAllowed(tab: WorkspaceTabKey, role: Role | undefined, isPlatformAdmin: boolean): boolean {
  if (isPlatformAdmin) return tab === 'platform';
  if (tab === 'platform') return false;
  if (tab === 'approvals' || tab === 'developers') return role === 'tenant_admin';
  if (tab === 'audit' || tab === 'observability') return role === 'tenant_admin' || role === 'auditor';
  return true;
}

export function getDefaultTab(role: Role | undefined, isPlatformAdmin: boolean): WorkspaceTabKey {
  if (isPlatformAdmin) return 'platform';
  if (role === 'auditor') return 'audit';
  return 'chat';
}
