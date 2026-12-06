import React from 'react';
import { Clock, Layers, Search, Trash2, Users } from 'lucide-react';
import type { CompanyUser, Department, PendingDepartment, PendingUser, Role } from '../../types/domain';

interface TeamRbacTabProps {
  companyName?: string;
  currentUserId?: string;
  departments: Department[];
  pendingUsers: PendingUser[];
  pendingDepartments: PendingDepartment[];
  companyUsers: CompanyUser[];
  filteredCompanyUsers: CompanyUser[];
  userSearch: string;
  setUserSearch: (s: string) => void;
  userRoleFilter: 'ALL' | Role;
  setUserRoleFilter: (r: 'ALL' | Role) => void;
  onApproveAction: (endpoint: string, successMessage: string) => void;
  onEditUser: (user: CompanyUser) => void;
  onDeleteUser: (userId: string, displayName: string) => void;
}

export function TeamRbacTab({
  companyName,
  currentUserId,
  departments,
  pendingUsers,
  pendingDepartments,
  companyUsers,
  filteredCompanyUsers,
  userSearch,
  setUserSearch,
  userRoleFilter,
  setUserRoleFilter,
  onApproveAction,
  onEditUser,
  onDeleteUser
}: TeamRbacTabProps) {
  return (
    <div className="approvals-tab-layout">
      <div className="team-metrics-grid">
        <div className="card metric-card">
          <div className="metric-icon-box dev-icon-blue">
            <Users size={22} />
          </div>
          <div className="metric-info">
            <span className="metric-label">Total Company Members</span>
            <div className="metric-value-row">
              <strong className="metric-number">{companyUsers.length}</strong>
              <span className="metric-badge positive">Verified</span>
            </div>
            <span className="metric-subtext">{companyName || 'Organization'} Personnel</span>
          </div>
        </div>

        <div className="card metric-card">
          <div className="metric-icon-box dev-icon-green">
            <Layers size={22} />
          </div>
          <div className="metric-info">
            <span className="metric-label">Verified Departments</span>
            <div className="metric-value-row">
              <strong className="metric-number">{departments.length}</strong>
              <span className="metric-badge neutral">RLS Isolated</span>
            </div>
            <span className="metric-subtext">PostgreSQL Boundary Enforced</span>
          </div>
        </div>

        <div className="card metric-card">
          <div className="metric-icon-box dev-icon-amber">
            <Clock size={22} />
          </div>
          <div className="metric-info">
            <span className="metric-label">Pending Access Requests</span>
            <div className="metric-value-row">
              <strong className="metric-number">{pendingUsers.length + pendingDepartments.length}</strong>
              {pendingUsers.length + pendingDepartments.length > 0 ? (
                <span className="metric-badge alert">Action Required</span>
              ) : (
                <span className="metric-badge positive">All Cleared</span>
              )}
            </div>
            <span className="metric-subtext">
              {pendingUsers.length > 0 ? `${pendingUsers.length} employee(s) awaiting approval` : 'Zero pending approvals'}
            </span>
          </div>
        </div>
      </div>

      {(pendingUsers.length > 0 || pendingDepartments.length > 0) && (
        <div className="pending-requests-section">
          {pendingUsers.length > 0 && (
            <div className="card approval-card">
              <div className="card-header-clean">
                <div className="badge-tag alert">Action Required</div>
                <h2>Pending Employee Access Requests ({pendingUsers.length})</h2>
                <p>Employees requesting to join your company. Verify their identity and department scope before approving.</p>
              </div>

              <div className="approval-list">
                {pendingUsers.map(user => (
                  <div key={user.id} className="approval-item">
                    <div className="approval-details">
                      <div className="approval-user-name">
                        <strong>{user.displayName}</strong>
                        {user.requestedDepartmentName && (
                          <span className="dept-badge requested">Requested: {user.requestedDepartmentName}</span>
                        )}
                      </div>
                      <span className="approval-email">{user.email}</span>
                      <small className="approval-time">Requested: {new Date(user.createdAt).toLocaleDateString()}</small>
                    </div>
                    <div className="approval-actions">
                      <button
                        type="button"
                        className="btn-outline danger-btn"
                        onClick={() => onApproveAction(`/admin/users/${user.id}/reject`, 'User registration rejected.')}
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => onApproveAction(`/admin/users/${user.id}/approve`, 'Employee access approved.')}
                      >
                        Approve Employee
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {pendingDepartments.length > 0 && (
            <div className="card approval-card">
              <div className="card-header-clean">
                <div className="badge-tag alert">Action Required</div>
                <h2>Pending Department Creation Requests ({pendingDepartments.length})</h2>
                <p>Employee-initiated department boundary requests requiring architectural approval.</p>
              </div>

              <div className="approval-list">
                {pendingDepartments.map(item => (
                  <div key={item.id} className="approval-item">
                    <div className="approval-details">
                      <strong>{item.name} Department</strong>
                      <span className="approval-email">
                        Requested by {item.requestedByName} ({item.requestedByEmail})
                      </span>
                      <small className="approval-time">Submitted: {new Date(item.createdAt).toLocaleDateString()}</small>
                    </div>
                    <div className="approval-actions">
                      <button
                        type="button"
                        className="btn-outline danger-btn"
                        onClick={() => onApproveAction(`/admin/departments/${item.id}/reject`, 'Department request rejected.')}
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => onApproveAction(`/admin/departments/${item.id}/approve`, 'Department created & approved.')}
                      >
                        Approve Boundary
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="card team-roster-card">
        <div className="team-roster-header">
          <div>
            <h2>Company Members & Department Boundary Roster</h2>
            <p>Granular oversight of all active users, security roles, and isolated department access scopes.</p>
          </div>
          <div className="team-filter-bar">
            <div className="search-input-wrap">
              <Search size={15} />
              <input
                type="text"
                placeholder="Search member, email, or role..."
                value={userSearch}
                onChange={e => setUserSearch(e.target.value)}
              />
            </div>
            <select
              value={userRoleFilter}
              onChange={e => setUserRoleFilter(e.target.value as 'ALL' | Role)}
              className="role-filter-select"
            >
              <option value="ALL">All Roles</option>
              <option value="tenant_admin">Tenant Admin</option>
              <option value="department_admin">Department Admin</option>
              <option value="member">Member</option>
              <option value="auditor">Auditor</option>
            </select>
          </div>
        </div>

        <div className="data-table-wrap">
          <table className="data-table team-table">
            <thead>
              <tr>
                <th>Team Member</th>
                <th>Role & Permissions</th>
                <th>Assigned Department Boundaries</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredCompanyUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="empty-table-state">
                    <Users size={24} className="accent-icon" />
                    <span>No team members match the search query.</span>
                  </td>
                </tr>
              ) : (
                filteredCompanyUsers.map(user => (
                  <tr key={user.id}>
                    <td>
                      <div className="user-cell">
                        <div className="member-avatar">{(user.displayName || user.email || '?').slice(0, 2).toUpperCase()}</div>
                        <div className="user-cell-meta">
                          <strong>{user.displayName}</strong>
                          <span className="member-email">{user.email}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={`role-pill role-${user.role}`}>
                        {user.role === 'tenant_admin'
                          ? 'Tenant Administrator'
                          : user.role === 'department_admin'
                          ? 'Department Admin'
                          : user.role === 'auditor'
                          ? 'Compliance Auditor'
                          : 'Member'}
                      </span>
                    </td>
                    <td>
                      <div className="dept-pills-wrap">
                        {user.departments && user.departments.length > 0 ? (
                          user.departments.map(d => (
                            <span key={d.id} className="dept-badge">
                              {d.name}
                            </span>
                          ))
                        ) : (
                          <span className="dept-badge empty">None (Unassigned)</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`status-pill ${
                          user.approvalStatus === 'approved'
                            ? 'ready'
                            : user.approvalStatus === 'pending'
                            ? 'pending'
                            : 'restricted'
                        }`}
                      >
                        {user.approvalStatus === 'approved'
                          ? 'Active'
                          : user.approvalStatus === 'pending'
                          ? 'Pending Approval'
                          : 'Suspended'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="table-actions">
                        <button
                          type="button"
                          className="btn-toolbar"
                          onClick={() => onEditUser(user)}
                          title="Edit Role & Department Scopes"
                        >
                          Edit Access
                        </button>
                        {user.id !== currentUserId && (
                          <button
                            type="button"
                            className="btn-toolbar danger"
                            onClick={() => onDeleteUser(user.id, user.displayName)}
                            title="Remove user from company"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
