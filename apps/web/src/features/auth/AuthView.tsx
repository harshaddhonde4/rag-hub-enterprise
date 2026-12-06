import React, { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Lock, Moon, Play, ShieldCheck, Sun } from 'lucide-react';
import { apiRequest, enableExplicitSandbox } from '../../lib/api';
import { toSlug } from '../../lib/export';

interface AuthViewProps {
  onLogin: (token: string) => void;
  onCancel?: () => void;
  theme?: 'dark' | 'light';
  toggleTheme?: () => void;
}

export function AuthView({ onLogin, onCancel, theme, toggleTheme }: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'company' | 'user' | 'platform'>('login');
  const [values, setValues] = useState<Record<string, string>>({
    email: '',
    password: '',
    tenantSlug: 'acme',
    companySlug: 'acme',
    departmentId: ''
  });
  const [teamDepartments, setTeamDepartments] = useState<Array<{ id: string; name: string }>>([]);
  const [loadingDepts, setLoadingDepts] = useState(false);
  const [notice, setNotice] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const setField = (key: string) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const val = event.target.value;
    setValues(curr => ({
      ...curr,
      [key]: key.toLowerCase().includes('slug') ? toSlug(val) : val
    }));
  };

  useEffect(() => {
    if (mode !== 'user') return;
    let cancelled = false;
    const slug = values.companySlug || 'acme';
    Promise.resolve().then(() => {
      if (!cancelled) setLoadingDepts(true);
    });
    apiRequest<{ departments?: Array<{ id: string; name: string }> }>(`/companies/${slug}/departments`)
      .then(res => {
        if (cancelled) return;
        const depts = res?.departments;
        if (depts) {
          setTeamDepartments(depts);
          if (depts[0]) {
            setValues(curr => (curr.departmentId ? curr : { ...curr, departmentId: depts[0].id }));
          }
        }
      })
      .catch(() => {
        if (!cancelled) setTeamDepartments([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingDepts(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, values.companySlug]);

  const fillQuickDemo = async (
    type: 'acme_admin' | 'acme_ops' | 'acme_finance' | 'acme_legal' | 'acme_auditor' | 'platform_admin' | 'aster_member',
    autoLogin = false
  ) => {
    let nextMode: 'login' | 'platform' = 'login';
    let nextValues: Record<string, string> = {};

    if (type === 'acme_admin') {
      nextMode = 'login';
      nextValues = { email: 'admin@acme.demo', password: 'demo-password', tenantSlug: 'acme' };
    } else if (type === 'acme_ops') {
      nextMode = 'login';
      nextValues = { email: 'ops@acme.demo', password: 'demo-password', tenantSlug: 'acme' };
    } else if (type === 'acme_finance') {
      nextMode = 'login';
      nextValues = { email: 'finance@acme.demo', password: 'demo-password', tenantSlug: 'acme' };
    } else if (type === 'acme_legal') {
      nextMode = 'login';
      nextValues = { email: 'legal@acme.demo', password: 'demo-password', tenantSlug: 'acme' };
    } else if (type === 'acme_auditor') {
      nextMode = 'login';
      nextValues = { email: 'auditor@acme.demo', password: 'demo-password', tenantSlug: 'acme' };
    } else if (type === 'platform_admin') {
      nextMode = 'platform';
      nextValues = { email: 'platform@raghub.demo', password: 'platform-password' };
    } else if (type === 'aster_member') {
      nextMode = 'login';
      nextValues = { email: 'user@aster.demo', password: 'demo-password', tenantSlug: 'aster-research' };
    }

    setMode(nextMode);
    setValues(curr => ({ ...curr, ...nextValues }));
    setNotice(null);

    if (autoLogin) {
      setSubmitting(true);
      try {
        const endpoint = nextMode === 'platform' ? '/auth/platform/login' : '/auth/login';
        const res = await apiRequest<{ token?: string }>(endpoint, undefined, {
          method: 'POST',
          body: JSON.stringify(nextValues)
        });
        if (res?.token) onLogin(res.token);
      } catch (err) {
        setNotice({ type: 'error', text: (err as Error).message || 'Login failed.' });
      } finally {
        setSubmitting(false);
      }
    }
  };

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const res = await apiRequest<{ token: string }>('/auth/login', undefined, {
          method: 'POST',
          body: JSON.stringify({
            tenantSlug: values.tenantSlug?.trim() || 'acme',
            email: values.email?.trim() || '',
            password: values.password || ''
          })
        });
        onLogin(res.token);
      } else if (mode === 'platform') {
        const res = await apiRequest<{ token: string }>('/auth/platform/login', undefined, {
          method: 'POST',
          body: JSON.stringify({
            email: values.email?.trim() || '',
            password: values.password || ''
          })
        });
        onLogin(res.token);
      } else if (mode === 'company') {
        const res = await apiRequest<{ message?: string }>('/companies/register', undefined, {
          method: 'POST',
          body: JSON.stringify(values)
        });
        setNotice({ type: 'success', text: res.message || 'Company registered successfully. You can now login.' });
        setMode('login');
      } else if (mode === 'user') {
        const res = await apiRequest<{ message?: string }>(`/companies/${values.companySlug || 'acme'}/users/register`, undefined, {
          method: 'POST',
          body: JSON.stringify({
            displayName: values.displayName,
            email: values.email,
            password: values.password,
            departmentId: values.departmentId || undefined
          })
        });
        setNotice({ type: 'success', text: res.message || 'Registration submitted for company administrator approval.' });
      }
    } catch (err) {
      setNotice({ type: 'error', text: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLaunchOfflineSandbox() {
    setNotice(null);
    setSubmitting(true);
    try {
      enableExplicitSandbox();
      const res = await apiRequest<{ token: string }>('/auth/login', undefined, {
        method: 'POST',
        body: JSON.stringify({ email: 'admin@acme.demo', password: 'demo-password', tenantSlug: 'acme' })
      });
      onLogin(res.token);
    } catch (err) {
      setNotice({ type: 'error', text: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-card-top-nav">
          {onCancel ? (
            <button type="button" className="btn-back-link" onClick={onCancel}>
              ← Return to Platform Overview
            </button>
          ) : (
            <div />
          )}
          {toggleTheme && (
            <button
              type="button"
              className="btn-theme-auth"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
              <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
            </button>
          )}
        </div>
        <div className="auth-brand">
          <div className="logo-gem">
            <ShieldCheck size={24} />
          </div>
          <div>
            <h1 className="brand-title">RAG Hub Enterprise</h1>
            <p className="brand-tagline">Multi-Tenant Knowledge Intelligence Platform</p>
          </div>
        </div>

        <div className="demo-credentials-bar">
          <span className="demo-label">Instant One-Click Demo Role Access:</span>
          <div className="demo-pills demo-pills-wrap">
            <button
              type="button"
              className="demo-pill"
              onClick={() => fillQuickDemo('acme_admin')}
              onDoubleClick={() => fillQuickDemo('acme_admin', true)}
              title="Acme Company Admin (Click to fill, double-click to sign in)"
            >
              🏢 Acme Admin
            </button>
            <button
              type="button"
              className="demo-pill"
              onClick={() => fillQuickDemo('acme_ops')}
              onDoubleClick={() => fillQuickDemo('acme_ops', true)}
              title="Operations Isolated Member (Click to fill, double-click to sign in)"
            >
              ⚙️ Ops Lead (Isolated)
            </button>
            <button
              type="button"
              className="demo-pill"
              onClick={() => fillQuickDemo('acme_finance')}
              onDoubleClick={() => fillQuickDemo('acme_finance', true)}
              title="Finance Isolated Member (Click to fill, double-click to sign in)"
            >
              💰 Finance (Isolated)
            </button>
            <button
              type="button"
              className="demo-pill"
              onClick={() => fillQuickDemo('acme_legal')}
              onDoubleClick={() => fillQuickDemo('acme_legal', true)}
              title="Legal Dept Admin (Click to fill, double-click to sign in)"
            >
              ⚖️ Legal Counsel
            </button>
            <button
              type="button"
              className="demo-pill"
              onClick={() => fillQuickDemo('acme_auditor')}
              onDoubleClick={() => fillQuickDemo('acme_auditor', true)}
              title="Compliance Auditor (Click to fill, double-click to sign in)"
            >
              🛡️ Auditor
            </button>
            <button
              type="button"
              className="demo-pill"
              onClick={() => fillQuickDemo('platform_admin')}
              onDoubleClick={() => fillQuickDemo('platform_admin', true)}
              title="Central Platform Administrator (Click to fill, double-click to sign in)"
            >
              ⚡ Platform Admin
            </button>
            <button
              type="button"
              className="demo-pill"
              onClick={() => fillQuickDemo('aster_member')}
              onDoubleClick={() => fillQuickDemo('aster_member', true)}
              title="Aster Research Member (Click to fill, double-click to sign in)"
            >
              🔬 Aster Lab
            </button>
          </div>
          <small style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)', marginTop: '6px' }}>
            Tip: Click any role to inspect credentials, or double-click to authenticate against the live API.
          </small>
        </div>

        <div className="auth-tabs">
          <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setNotice(null); }}>
            Tenant Login
          </button>
          <button type="button" className={mode === 'company' ? 'active' : ''} onClick={() => { setMode('company'); setNotice(null); }}>
            Register Company
          </button>
          <button type="button" className={mode === 'user' ? 'active' : ''} onClick={() => { setMode('user'); setNotice(null); }}>
            Join Team
          </button>
          <button type="button" className={mode === 'platform' ? 'active' : ''} onClick={() => { setMode('platform'); setNotice(null); }}>
            Platform Portal
          </button>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {mode === 'company' && (
            <>
              <div className="input-group">
                <label>Company Name</label>
                <input required placeholder="e.g. Acme Corporation" value={values.companyName || ''} onChange={setField('companyName')} />
              </div>
              <div className="input-group">
                <label>Company Slug (URL Identifier)</label>
                <input required placeholder="e.g. acme" value={values.companySlug || ''} onChange={setField('companySlug')} />
              </div>
              <div className="input-group">
                <label>Administrator Full Name</label>
                <input required placeholder="e.g. Jane Doe" value={values.adminName || ''} onChange={setField('adminName')} />
              </div>
              <div className="input-group">
                <label>Administrator Work Email</label>
                <input required type="email" placeholder="admin@acme.com" value={values.adminEmail || ''} onChange={setField('adminEmail')} />
              </div>
            </>
          )}

          {mode === 'user' && (
            <>
              <div className="input-group">
                <label>Company Slug</label>
                <input required placeholder="e.g. acme" value={values.companySlug || 'acme'} onChange={setField('companySlug')} />
              </div>
              <div className="input-group">
                <label>Target Department</label>
                {loadingDepts ? (
                  <div className="input-loading-placeholder">Loading available departments...</div>
                ) : teamDepartments.length > 0 ? (
                  <select value={values.departmentId || ''} onChange={setField('departmentId')} className="dept-select-full" required>
                    <option value="">Select your assigned department...</option>
                    {teamDepartments.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.name} Department
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    placeholder="Enter department name (defaults to General)"
                    value={values.departmentName || ''}
                    onChange={setField('departmentName')}
                  />
                )}
                <small className="help-text">Database Row-Level Security will isolate your session to this department boundary.</small>
              </div>
              <div className="input-group">
                <label>Your Full Name</label>
                <input required placeholder="e.g. Alex Smith" value={values.displayName || ''} onChange={setField('displayName')} />
              </div>
              <div className="input-group">
                <label>Work Email</label>
                <input required type="email" placeholder="alex@acme.com" value={values.email || ''} onChange={setField('email')} />
              </div>
            </>
          )}

          {mode === 'login' && (
            <>
              <div className="input-group">
                <label>Company URL Slug</label>
                <input required placeholder="acme" value={values.tenantSlug || ''} onChange={setField('tenantSlug')} />
              </div>
              <div className="input-group">
                <label>Work Email</label>
                <input required type="email" placeholder="admin@acme.demo" value={values.email || ''} onChange={setField('email')} />
              </div>
            </>
          )}

          {mode === 'platform' && (
            <div className="input-group">
              <label>Platform Master Email</label>
              <input required type="email" placeholder="platform@raghub.demo" value={values.email || ''} onChange={setField('email')} />
            </div>
          )}

          <div className="input-group">
            <label>Password</label>
            <input
              required
              type="password"
              placeholder="••••••••"
              minLength={8}
              value={values.password || ''}
              onChange={setField('password')}
            />
            <small className="help-text">Standard enterprise security requires at least 8 characters.</small>
          </div>

          {notice && (
            <div className={`status-banner ${notice.type}`} role="alert">
              {notice.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
              <span>{notice.text}</span>
            </div>
          )}

          <button type="submit" className="btn-primary full-width" disabled={submitting}>
            {submitting
              ? 'Authenticating...'
              : mode === 'login'
              ? 'Sign In'
              : mode === 'platform'
              ? 'Enter Platform Console'
              : mode === 'company'
              ? 'Register & Provision Workspace'
              : 'Submit Registration'}
          </button>
        </form>

        <div style={{ marginTop: '12px', textAlign: 'center' }}>
          <button
            type="button"
            className="btn-outline full-width"
            onClick={handleLaunchOfflineSandbox}
            disabled={submitting}
            title="Explicitly launch local in-memory simulation mode without a running database"
          >
            <Play size={14} />
            <span>Launch Offline Demo Sandbox (No Backend Required)</span>
          </button>
        </div>

        <div className="auth-footer">
          <div className="security-tag">
            <Lock size={12} />
            <span>PostgreSQL pgvector & Row-Level Security (RLS) Enforced</span>
          </div>
          <div className="auth-contact-line">
            <span>Enterprise Desk: </span>
            <a href="mailto:enterprise.raghub@gmail.com">enterprise.raghub@gmail.com</a>
          </div>
        </div>
      </div>
    </div>
  );
}
