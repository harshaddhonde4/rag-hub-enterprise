import React from 'react';
import { CheckCircle2, Users } from 'lucide-react';
import { ModalShell } from '../../components/ui/ModalShell';
import type { CompanyUser, Department, Role } from '../../types/domain';

interface EditUserModalProps {
  user: CompanyUser | null;
  role: Role;
  setRole: (role: Role) => void;
  deptIds: string[];
  setDeptIds: React.Dispatch<React.SetStateAction<string[]>>;
  availableDepartments: Department[];
  isSaving: boolean;
  onClose: () => void;
  onSave: () => void;
}

const ROLE_OPTIONS: Array<{ id: Role; label: string; desc: string }> = [
  { id: 'member', label: 'Member', desc: 'Standard employee. Queries and reads authorized department knowledge (no uploads/deletions).' },
  { id: 'department_admin', label: 'Department Admin', desc: 'Lead permissions. Can upload, analyze, and manage documents in assigned departments.' },
  { id: 'auditor', label: 'Compliance Auditor', desc: 'Strictly read-only access to documents, audit trail exports, and SRE observability.' },
  { id: 'tenant_admin', label: 'Tenant Admin', desc: 'Full company administrator. Manages users, departments, API keys, webhooks, and audit logs.' }
];

export function EditUserModal({
  user,
  role,
  setRole,
  deptIds,
  setDeptIds,
  availableDepartments,
  isSaving,
  onClose,
  onSave
}: EditUserModalProps) {
  return (
    <ModalShell
      open={Boolean(user)}
      onClose={onClose}
      titleId="edit-user-modal-title"
      cardClassName="modal-card edit-user-modal"
      headerContent={
        user ? (
          <div className="modal-header-left">
            <div className="modal-header-icon" style={{ background: 'var(--brand-light)', color: 'var(--brand-primary)', border: '1px solid var(--brand-border)' }}>
              <Users size={20} />
            </div>
            <div>
              <h3 id="edit-user-modal-title">Manage Access & Boundary Scopes</h3>
              <p className="modal-subtitle">
                Configure enterprise RBAC role and PostgreSQL RLS department memberships for <strong>{user.displayName}</strong> (
                {user.email}).
              </p>
            </div>
          </div>
        ) : null
      }
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn-primary" onClick={onSave} disabled={isSaving}>
            {isSaving ? 'Saving Permissions...' : 'Save Access Policies'}
          </button>
        </>
      }
    >
      {user && (
        <div className="modal-body">
          <div className="input-group">
            <label>Enterprise Security Role</label>
            <div className="role-options-grid">
              {ROLE_OPTIONS.map(r => (
                <button
                  key={r.id}
                  type="button"
                  className={`role-option-card ${role === r.id ? 'active' : ''}`}
                  style={{ textAlign: 'left', font: 'inherit' }}
                  onClick={() => setRole(r.id)}
                >
                  <div className="role-option-header">
                    <strong>{r.label}</strong>
                    {role === r.id && <CheckCircle2 size={16} className="accent-icon" />}
                  </div>
                  <p>{r.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="input-group" style={{ marginTop: '16px' }}>
            <label>Assigned Department Boundary Scopes</label>
            <p className="help-text" style={{ marginBottom: '10px' }}>
              PostgreSQL Row-Level Security restricts this user's queries strictly to checked departments. Unchecked departments remain
              cryptographically inaccessible.
            </p>
            <div className="dept-checkboxes-grid">
              {availableDepartments.map(dept => {
                const isChecked = deptIds.includes(dept.id);
                return (
                  <label key={dept.id} className={`dept-checkbox-label ${isChecked ? 'checked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={e => {
                        if (e.target.checked) {
                          setDeptIds(prev => [...prev, dept.id]);
                        } else {
                          setDeptIds(prev => prev.filter(id => id !== dept.id));
                        }
                      }}
                    />
                    <div className="dept-checkbox-content">
                      <span className="dept-name-label">{dept.name} Department</span>
                      <span className="dept-scope-sub">{isChecked ? 'Authorized Scope' : 'Isolated Scope (Access Denied)'}</span>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </ModalShell>
  );
}
