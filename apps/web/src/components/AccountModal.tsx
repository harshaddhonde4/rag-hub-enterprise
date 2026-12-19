import React, { useState, type FormEvent } from 'react';
import { CheckCircle2, Download, Eye, EyeOff, KeyRound, ShieldCheck, UserCheck } from 'lucide-react';
import { ModalShell } from './ui/ModalShell';
import type { Department, UserProfile } from '../types/domain';

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  user?: UserProfile;
  departments: Department[];
  isPlatformAdmin: boolean;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<string>;
  onExportPersonalData: () => Promise<void>;
}

export function AccountModal({
  open,
  onClose,
  user,
  departments,
  isPlatformAdmin,
  onChangePassword,
  onExportPersonalData
}: AccountModalProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const resetAndClose = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setFeedback(null);
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!currentPassword) {
      setFeedback({ type: 'error', text: 'Please enter your current password.' });
      return;
    }
    if (newPassword.length < 8) {
      setFeedback({ type: 'error', text: 'New password must be at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }
    setSaving(true);
    try {
      const msg = await onChangePassword(currentPassword, newPassword);
      setFeedback({ type: 'success', text: msg });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message || 'Could not update password.' });
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async () => {
    setFeedback(null);
    setExporting(true);
    try {
      await onExportPersonalData();
      setFeedback({ type: 'success', text: 'GDPR personal data export downloaded as JSON.' });
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message || 'Could not export personal data.' });
    } finally {
      setExporting(false);
    }
  };

  const scopeLabel = isPlatformAdmin
    ? 'Global Platform Console'
    : departments.length
    ? departments.map(d => d.name).join(', ')
    : 'Tenant Scoped';

  return (
    <ModalShell
      open={open}
      onClose={resetAndClose}
      titleId="account-modal-title"
      headerContent={
        <div className="modal-header-left">
          <div className="modal-header-icon">
            <UserCheck size={20} />
          </div>
          <div>
            <h3 id="account-modal-title">Account &amp; Security Settings</h3>
            <p className="modal-subtitle">Manage credentials, view RBAC scopes, and export personal data (GDPR Art. 15/20).</p>
          </div>
        </div>
      }
      footer={
        <button type="button" className="btn-outline" onClick={resetAndClose}>
          Close
        </button>
      }
    >
      <div className="modal-body account-modal-body">
        {feedback && (
          <div className={`status-banner ${feedback.type}`} role="status">
            {feedback.type === 'success' ? <CheckCircle2 size={15} /> : <ShieldCheck size={15} />}
            <span>{feedback.text}</span>
          </div>
        )}

        <section className="account-section">
          <h4>
            <ShieldCheck size={15} /> Identity &amp; Access Profile
          </h4>
          <div className="account-kv-grid">
            <div className="account-kv-item">
              <span className="account-kv-label">Name</span>
              <span className="account-kv-value">{user?.displayName || user?.email || '—'}</span>
            </div>
            <div className="account-kv-item">
              <span className="account-kv-label">Email</span>
              <span className="account-kv-value">{user?.email || '—'}</span>
            </div>
            <div className="account-kv-item">
              <span className="account-kv-label">Organization</span>
              <span className="account-kv-value">{user?.companyName || 'RAG Hub Enterprise'}</span>
            </div>
            <div className="account-kv-item">
              <span className="account-kv-label">Assigned Role</span>
              <span className="account-kv-value">{isPlatformAdmin ? 'Platform Central Admin' : user?.role || 'member'}</span>
            </div>
            <div className="account-kv-item" style={{ gridColumn: '1 / -1' }}>
              <span className="account-kv-label">Authorized Department Scope</span>
              <span className="account-kv-value">{scopeLabel}</span>
            </div>
          </div>
        </section>

        <section className="account-section">
          <h4>
            <KeyRound size={15} /> Change Password
          </h4>
          {isPlatformAdmin ? (
            <p className="muted-text" style={{ margin: 0, fontSize: '13px' }}>
              Platform administrator credentials are managed securely via deployment configuration.
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="account-modal-body" style={{ gap: '12px' }}>
              <div className="form-group">
                <label htmlFor="acct-current-password">Current Password</label>
                <div className="password-input-wrap">
                  <input
                    id="acct-current-password"
                    type={showCurrent ? 'text' : 'password'}
                    className="input-field"
                    value={currentPassword}
                    onChange={e => setCurrentPassword(e.target.value)}
                    autoComplete="current-password"
                    placeholder="Enter current password"
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowCurrent(v => !v)}
                    aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                  >
                    {showCurrent ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="acct-new-password">New Password (min 8 characters)</label>
                <div className="password-input-wrap">
                  <input
                    id="acct-new-password"
                    type={showNew ? 'text' : 'password'}
                    className="input-field"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                    minLength={8}
                    placeholder="Enter strong new password"
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowNew(v => !v)}
                    aria-label={showNew ? 'Hide new password' : 'Show new password'}
                  >
                    {showNew ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="acct-confirm-password">Confirm New Password</label>
                <input
                  id="acct-confirm-password"
                  type={showNew ? 'text' : 'password'}
                  className="input-field"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  placeholder="Re-enter new password"
                  required
                />
              </div>

              <div>
                <button type="submit" className="btn-primary" disabled={saving}>
                  <KeyRound size={14} />
                  <span>{saving ? 'Updating Password...' : 'Update Password'}</span>
                </button>
              </div>
            </form>
          )}
        </section>

        <section className="account-section">
          <h4>
            <Download size={15} /> Privacy &amp; GDPR Data Portability
          </h4>
          <p className="muted-text" style={{ margin: 0, fontSize: '12.5px', lineHeight: 1.5 }}>
            Download a machine-readable JSON archive of your profile, assigned department memberships, and personal audit activity under
            GDPR Articles 15 and 20.
          </p>
          <div>
            <button type="button" className="btn-outline" onClick={handleExport} disabled={exporting}>
              <Download size={14} />
              <span>{exporting ? 'Preparing Export...' : 'Export My Data (JSON)'}</span>
            </button>
          </div>
        </section>
      </div>
    </ModalShell>
  );
}
