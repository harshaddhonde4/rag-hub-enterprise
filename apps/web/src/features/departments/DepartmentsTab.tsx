import React, { type FormEvent } from 'react';
import { CheckCircle2, Database, Layers, Lock, Plus, ShieldAlert } from 'lucide-react';
import type { Department, DepartmentCatalogItem, ProbeResult, Role } from '../../types/domain';

interface DepartmentsTabProps {
  role?: Role;
  isCompanyAdmin: boolean;
  departments: Department[];
  departmentCatalog: DepartmentCatalogItem[];
  currentDept?: Department;
  probeRunning: boolean;
  probeResult: ProbeResult | null;
  newDeptName: string;
  setNewDeptName: (name: string) => void;
  onOpenDeptChat: (deptId: string) => void;
  onRunProbe: (dept: { id?: string; name: string }) => void;
  onCreateDepartment: (e: FormEvent) => void;
}

export function DepartmentsTab({
  role,
  isCompanyAdmin,
  departments,
  departmentCatalog,
  currentDept,
  probeRunning,
  probeResult,
  newDeptName,
  setNewDeptName,
  onOpenDeptChat,
  onRunProbe,
  onCreateDepartment
}: DepartmentsTabProps) {
  const catalog = departmentCatalog.length > 0 ? departmentCatalog : departments.map(d => ({ ...d, authorized: true }));

  return (
    <div className="departments-tab-layout">
      <div className="card architecture-banner">
        <div className="arch-icon">
          <Database size={28} />
        </div>
        <div>
          <h2>Enterprise Boundary Isolation Architecture</h2>
          <p>
            Every query, upload, and vector index is isolated with double-gated protection: live JWT/API-key authorization validates tenant
            and department memberships, followed by PostgreSQL Row-Level Security (<code>FORCE ROW LEVEL SECURITY</code> + non-superuser
            role <code>raghub_app</code>) setting <code>app.tenant_id</code> inside each transaction.
          </p>
        </div>
      </div>

      <div className="department-grid">
        {catalog.map(dept => (
          <div key={dept.id} className={`dept-card card ${dept.authorized ? 'dept-authorized' : 'dept-restricted'}`}>
            <div className="dept-card-header">
              <div className={`dept-icon-box ${dept.authorized ? '' : 'restricted'}`}>
                {dept.authorized ? <Layers size={20} /> : <Lock size={20} />}
              </div>
              <div>
                <h3>{dept.name}</h3>
                <span className="dept-id-badge">ID: {dept.id.slice(0, 8)}...</span>
              </div>
            </div>

            <div className="dept-card-body">
              <div className="metric-row">
                <span>Boundary Status</span>
                <span className={`status-pill ${dept.authorized ? 'ready' : 'restricted'}`}>
                  {dept.authorized ? 'Authorized Scope' : 'Isolated Scope'}
                </span>
              </div>
              <div className="metric-row">
                <span>Access Level</span>
                <strong>
                  {dept.authorized
                    ? isCompanyAdmin
                      ? 'Administrator'
                      : role === 'department_admin'
                      ? 'Dept Admin'
                      : role === 'auditor'
                      ? 'Auditor (Read-Only)'
                      : 'Authorized Member'
                    : '🔒 Access Denied (RLS)'}
                </strong>
              </div>
              <div className="metric-row">
                <span>Vector Boundary</span>
                <strong>{dept.authorized ? 'Active 1536-d HNSW' : '0 Records (RLS Filtered)'}</strong>
              </div>
            </div>

            <div className="dept-card-footer">
              {dept.authorized ? (
                <button type="button" className="btn-outline full-width" onClick={() => onOpenDeptChat(dept.id)}>
                  Open Knowledge Chat →
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-outline probe-btn full-width"
                  onClick={() => onRunProbe(dept)}
                  disabled={probeRunning}
                  title="Execute live PostgreSQL RLS isolation probe against cross-department boundary"
                >
                  <ShieldAlert size={14} /> Probe RLS Boundary
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="card boundary-probe-card">
        <div className="probe-header">
          <div>
            <div className="badge-tag">Security Kernel Simulator</div>
            <h2>Real-Time Department Boundary & RLS Penetration Probe</h2>
            <p>
              Execute a live PostgreSQL transaction probe verifying that your active session ({currentDept?.name || 'Current Scope'})
              cannot leak data across department or tenant boundaries.
            </p>
          </div>
        </div>
        <div className="probe-controls">
          <span className="probe-label">Select External Department to Probe:</span>
          <div className="probe-buttons">
            {catalog
              .filter(d => d.id !== currentDept?.id)
              .map(d => (
                <button
                  key={d.id}
                  type="button"
                  className={`btn-outline probe-btn ${!d.authorized ? 'probe-highlight' : ''}`}
                  disabled={probeRunning}
                  onClick={() => onRunProbe(d)}
                >
                  <ShieldAlert size={14} /> Probe {d.name} {!d.authorized ? '(Restricted)' : ''}
                </button>
              ))}
          </div>
        </div>
        {probeRunning && (
          <div className="probe-running">
            <div className="pulse-dot" />
            <span>Executing live PostgreSQL RLS query under non-superuser role...</span>
          </div>
        )}
        {probeResult && (
          <div className={`probe-result-box ${probeResult.status === 'verified' ? 'success' : 'error'}`}>
            <div className="probe-result-title">
              <CheckCircle2 size={16} />
              <strong>
                {probeResult.status === 'verified' ? 'Boundary Secure: Zero Leakage Enforced' : 'Boundary Warning'}
              </strong>
              {probeResult.dbRole && (
                <code style={{ marginLeft: '8px', fontSize: '12px' }}>role={probeResult.dbRole}</code>
              )}
              {probeResult.latencyMs !== undefined && (
                <span style={{ marginLeft: '8px', fontSize: '12px', opacity: 0.8 }}>{probeResult.latencyMs}ms</span>
              )}
            </div>
            <p className="probe-result-detail">
              {probeResult.message} Tested probe from <strong>{probeResult.sourceDept}</strong> against{' '}
              <strong>{probeResult.targetDept}</strong>.
            </p>
          </div>
        )}
      </div>

      <div className="card rbac-card">
        <h2>Role-Based Access Control (RBAC) Matrix</h2>
        <p>Canonical least-privilege access policies enforced identically across API middleware and workspace UI.</p>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Capability / Permission</th>
                <th>Tenant Admin</th>
                <th>Department Admin</th>
                <th>Member</th>
                <th>Auditor</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Knowledge Chat Retrieval</td>
                <td><span className="check-badge">All Depts</span></td>
                <td><span className="check-badge">Assigned Dept</span></td>
                <td><span className="check-badge">Assigned Dept</span></td>
                <td><span className="cross-badge">—</span></td>
              </tr>
              <tr>
                <td>Document Ingestion & Chunking</td>
                <td><span className="check-badge">Any Dept</span></td>
                <td><span className="check-badge">Assigned Dept</span></td>
                <td><span className="cross-badge">—</span></td>
                <td><span className="cross-badge">—</span></td>
              </tr>
              <tr>
                <td>Document Deletion</td>
                <td><span className="check-badge">All Depts</span></td>
                <td><span className="check-badge">Assigned Dept</span></td>
                <td><span className="cross-badge">—</span></td>
                <td><span className="cross-badge">—</span></td>
              </tr>
              <tr>
                <td>Department & User Approvals</td>
                <td><span className="check-badge">Yes</span></td>
                <td><span className="cross-badge">—</span></td>
                <td><span className="cross-badge">—</span></td>
                <td><span className="cross-badge">—</span></td>
              </tr>
              <tr>
                <td>API Keys & Webhooks Management</td>
                <td><span className="check-badge">Yes</span></td>
                <td><span className="cross-badge">—</span></td>
                <td><span className="cross-badge">—</span></td>
                <td><span className="cross-badge">—</span></td>
              </tr>
              <tr>
                <td>Compliance Audit & SRE Observability</td>
                <td><span className="check-badge">Yes</span></td>
                <td><span className="cross-badge">—</span></td>
                <td><span className="cross-badge">—</span></td>
                <td><span className="check-badge">Read-Only</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {role !== 'auditor' && (
        <div className="card dept-action-card">
          <h2>{isCompanyAdmin ? 'Create New Department' : 'Request New Department'}</h2>
          <p>
            {isCompanyAdmin
              ? 'Add a department to your company. You will be automatically enrolled as an initial administrator.'
              : 'Submit a request to your company administrator to create and authorize a new department boundary.'}
          </p>
          <form onSubmit={onCreateDepartment} className="dept-form">
            <input
              type="text"
              placeholder="e.g. Human Resources, Engineering, Compliance"
              required
              minLength={2}
              value={newDeptName}
              onChange={e => setNewDeptName(e.target.value)}
            />
            <button type="submit" className="btn-primary">
              <Plus size={16} />
              <span>{isCompanyAdmin ? 'Create Department' : 'Submit Request'}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
