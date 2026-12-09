import React, { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Lock, Moon, Play, ShieldCheck, Sun } from 'lucide-react';
import { apiRequest, enableExplicitSandbox } from '../../lib/api';
import { normalizeSlugInput, toSlug } from '../../lib/export';

interface AuthViewProps {
  onLogin: (token: string) => void;
  onCancel?: () => void;
  theme?: 'dark' | 'light';
  toggleTheme?: () => void;
  initialNotice?: { type: 'error' | 'success'; text: string } | null;
}

export function AuthView({ onLogin, onCancel, theme, toggleTheme, initialNotice }: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'company' | 'user' | 'platform'>('login');
  const [values, setValues] = useState<Record<string, string>>({
    email: '',
    password: '',
    tenantSlug: 'acme',
    companySlug: 'acme',
    departmentId: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [teamDepartments, setTeamDepartments] = useState<Array<{ id: string; name: string }>>([]);
  const [loadingDepts, setLoadingDepts] = useState(false);
  const [deptLookupError, setDeptLookupError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [dismissedInitialNotice, setDismissedInitialNotice] = useState<AuthViewProps['initialNotice']>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeNotice = notice ?? (initialNotice && initialNotice !== dismissedInitialNotice ? initialNotice : null);

  const setField = (key: string) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const val = event.target.value;
    setValues(curr => {
      if (key === 'companySlug') {
        return { ...curr, companySlug: normalizeSlugInput(val), departmentId: '' };
      }
      if (key.toLowerCase().includes('slug')) {
        return { ...curr, [key]: normalizeSlugInput(val) };
      }
      return { ...curr, [key]: val };
    });
  };

  const finalizeSlugField = (key: string) => () => {
    setValues(curr => ({ ...curr, [key]: toSlug(curr[key] || '') }));
  };

  const switchMode = (nextMode: 'login' | 'company' | 'user' | 'platform') => {
    setMode(nextMode);
    setNotice(null);
    setDismissedInitialNotice(initialNotice ?? null);
    setShowPassword(false);
    setValues(curr => ({
      ...curr,
      password: '',
      email: nextMode === 'platform' || mode === 'platform' ? '' : curr.email
    }));
  };

  useEffect(() => {
    if (mode !== 'user') return;
    let cancelled = false;
    const slug = toSlug(values.companySlug || '');
    if (!slug) {
      Promise.resolve().then(() => {
        if (cancelled) return;
        setTeamDepartments([]);
        setDeptLookupError('Enter an approved company slug to load departments.');
      });
      return () => {
        cancelled = true;
      };
    }
    Promise.resolve().then(() => {
      if (!cancelled) {
        setLoadingDepts(true);
        setDeptLookupError(null);
      }
    });
    apiRequest<{ departments?: Array<{ id: string; name: string }> }>(`/companies/${slug}/departments`)
      .then(res => {
        if (cancelled) return;
        const depts = res?.departments || [];
        setTeamDepartments(depts);
        setDeptLookupError(depts.length === 0 ? 'No approved departments found for this company yet.' : null);
        setValues(curr => ({
          ...curr,
          departmentId: depts.some(d => d.id === curr.departmentId) ? curr.departmentId : depts[0]?.id || ''
        }));
      })
      .catch(err => {
        if (!cancelled) {
          setTeamDepartments([]);
          setDeptLookupError((err as Error).message || 'Approved company not found.');
        }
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
    setShowPassword(false);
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
    setDismissedInitialNotice(initialNotice ?? null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const normalizedSlug = toSlug(values.tenantSlug || '') || 'acme';
        const res = await apiRequest<{ token: string }>('/auth/login', undefined, {
          method: 'POST',
          body: JSON.stringify({
            tenantSlug: normalizedSlug,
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
        const companySlug = toSlug(values.companySlug || '');
        const res = await apiRequest<{ message?: string }>('/companies/register', undefined, {
          method: 'POST',
          body: JSON.stringify({
            companyName: values.companyName?.trim() || '',
            companySlug,
            adminName: values.adminName?.trim() || '',
            adminEmail: values.adminEmail?.trim() || '',
            password: values.password || ''
          })
        });
        setNotice({ type: 'success', text: res.message || 'Company registered successfully. You can now login.' });
        setShowPassword(false);
        setValues(curr => ({
          ...curr,
          tenantSlug: companySlug || curr.tenantSlug,
          email: curr.adminEmail || '',
          password: ''
        }));
        setMode('login');
      } else if (mode === 'user') {
        const companySlug = toSlug(values.companySlug || '') || 'acme';
        const res = await apiRequest<{ message?: string }>(`/companies/${companySlug}/users/register`, undefined, {
          method: 'POST',
          body: JSON.stringify({
            displayName: values.displayName?.trim() || '',
            email: values.email?.trim() || '',
            password: values.password || '',
            departmentId: values.departmentId || undefined
          })
        });
        setNotice({ type: 'success', text: res.message || 'Registration submitted for company administrator approval.' });
        setShowPassword(false);
        setValues(curr => ({ ...curr, displayName: '', email: '', password: '' }));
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
          <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => switchMode('login')}>
            Tenant Login
          </button>
          <button type="button" className={mode === 'company' ? 'active' : ''} onClick={() => switchMode('company')}>
            Register Company
          </button>
          <button type="button" className={mode === 'user' ? 'active' : ''} onClick={() => switchMode('user')}>
            Join Team
          </button>
          <button type="button" className={mode === 'platform' ? 'active' : ''} onClick={() => switchMode('platform')}>
            Platform Portal
          </button>
        </div>

        <form key={mode} onSubmit={handleSubmit} className="auth-form" autoComplete="off">
          {mode === 'company' && (
            <>
              <div className="input-group">
                <label htmlFor="auth-company-name">Company Name</label>
                <input
                  id="auth-company-name"
                  name="company-name"
                  autoComplete="organization"
                  required
                  placeholder="e.g. Acme Corporation"
                  value={values.companyName || ''}
                  onChange={setField('companyName')}
                />
              </div>
              <div className="input-group">
                <label htmlFor="auth-company-slug">Company Slug (URL Identifier)</label>
                <input
                  id="auth-company-slug"
                  name="company-slug"
                  autoComplete="off"
                  required
                  placeholder="e.g. acme-corp"
                  value={values.companySlug || ''}
                  onChange={setField('companySlug')}
                  onBlur={finalizeSlugField('companySlug')}
                />
              </div>
              <div className="input-group">
                <label htmlFor="auth-admin-name">Administrator Full Name</label>
                <input
                  id="auth-admin-name"
                  name="admin-name"
                  autoComplete="name"
                  required
                  placeholder="e.g. Jane Doe"
                  value={values.adminName || ''}
                  onChange={setField('adminName')}
                />
              </div>
              <div className="input-group">
                <label htmlFor="auth-admin-email">Administrator Work Email</label>
                <input
                  id="auth-admin-email"
                  name="admin-email"
                  autoComplete="off"
                  required
                  type="email"
                  placeholder="admin@acme.com"
                  value={values.adminEmail || ''}
                  onChange={setField('adminEmail')}
                />
              </div>
            </>
          )}

          {mode === 'user' && (
            <>
              <div className="input-group">
                <label htmlFor="auth-join-slug">Company Slug</label>
                <input
                  id="auth-join-slug"
                  name="join-company-slug"
                  autoComplete="off"
                  required
                  placeholder="e.g. acme or aster-research"
                  value={values.companySlug || ''}
                  onChange={setField('companySlug')}
                  onBlur={finalizeSlugField('companySlug')}
                />
              </div>
              <div className="input-group">
                <label htmlFor="auth-join-department">Target Department</label>
                {loadingDepts ? (
                  <div className="input-loading-placeholder">Loading available departments...</div>
                ) : teamDepartments.length > 0 ? (
                  <select
                    id="auth-join-department"
                    name="department-id"
                    value={values.departmentId || ''}
                    onChange={setField('departmentId')}
                    className="dept-select-full"
                    required
                  >
                    <option value="">Select your assigned department...</option>
                    {teamDepartments.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.name} Department
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="input-loading-placeholder">{deptLookupError || 'No approved departments loaded.'}</div>
                )}
                <small className="help-text">Database Row-Level Security will isolate your session to this department boundary.</small>
              </div>
              <div className="input-group">
                <label htmlFor="auth-user-name">Your Full Name</label>
                <input
                  id="auth-user-name"
                  name="display-name"
                  autoComplete="name"
                  required
                  placeholder="e.g. Alex Smith"
                  value={values.displayName || ''}
                  onChange={setField('displayName')}
                />
              </div>
              <div className="input-group">
                <label htmlFor="auth-user-email">Work Email</label>
                <input
                  id="auth-user-email"
                  name="join-email"
                  autoComplete="off"
                  required
                  type="email"
                  placeholder="alex@acme.com"
                  value={values.email || ''}
                  onChange={setField('email')}
                />
              </div>
            </>
          )}

          {mode === 'login' && (
            <>
              <div className="input-group">
                <label htmlFor="auth-login-slug">Company URL Slug</label>
                <input
                  id="auth-login-slug"
                  name="tenant-slug"
                  autoComplete="off"
                  required
                  placeholder="acme or aster-research"
                  value={values.tenantSlug || ''}
                  onChange={setField('tenantSlug')}
                  onBlur={finalizeSlugField('tenantSlug')}
                />
              </div>
              <div className="input-group">
                <label htmlFor="auth-login-email">Work Email</label>
                <input
                  id="auth-login-email"
                  name="login-email"
                  autoComplete="off"
                  required
                  type="email"
                  placeholder="admin@acme.demo"
                  value={values.email || ''}
                  onChange={setField('email')}
                />
              </div>
            </>
          )}

          {mode === 'platform' && (
            <div className="input-group">
              <label htmlFor="auth-platform-email">Platform Master Email</label>
              <input
                id="auth-platform-email"
                name="platform-email"
                autoComplete="off"
                required
                type="email"
                placeholder="platform@raghub.demo"
                value={values.email || ''}
                onChange={setField('email')}
              />
            </div>
          )}

          <div className="input-group">
            <label htmlFor={`auth-password-${mode}`}>Password</label>
            <div className="password-input-wrap">
              <input
                id={`auth-password-${mode}`}
                name={`password-${mode}`}
                autoComplete="new-password"
                required
                type={showPassword ? 'text' : 'password'}
                placeholder={mode === 'login' || mode === 'platform' ? 'Enter your password' : 'Create password (min. 8 characters)'}
                minLength={8}
                value={values.password || ''}
                onChange={setField('password')}
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowPassword(prev => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <small className="help-text">Standard enterprise security requires at least 8 characters.</small>
          </div>

          {activeNotice && (
            <div className={`status-banner ${activeNotice.type}`} role="alert">
              {activeNotice.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
              <span>{activeNotice.text}</span>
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
