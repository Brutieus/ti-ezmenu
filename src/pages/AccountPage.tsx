import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  User,
  Phone,
  Mail,
  KeyRound,
  Fingerprint,
  ArrowLeftRight,
  Plus,
  Trash2,
  LogOut,
  ShieldAlert,
  CheckCircle2,
  Clock,
  Star,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatBytes, isPasskeySupported, registerPasskeyInBrowser } from '../lib/api';
import { PasswordInput } from '../components/PasswordInput';

export function AccountPage() {
  const { user, identities, passkeys, backupEmails, refreshAuth, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const linkedNotice = searchParams.get('linked');
  const oauthErr = searchParams.get('error');

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [profileBusy, setProfileBusy] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [unlinkProviderAfterPw, setUnlinkProviderAfterPw] = useState<'' | 'google' | 'x'>('');
  const [pwBusy, setPwBusy] = useState(false);

  const [newPrimaryEmail, setNewPrimaryEmail] = useState('');
  const [emailChangePw, setEmailChangePw] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);

  const [backupInput, setBackupInput] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);

  const [passkeyName, setPasskeyName] = useState('');
  const [replaceWithPasskey, setReplaceWithPasskey] = useState<'' | 'google' | 'x'>('');
  const [pkBusy, setPkBusy] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [msg, setMsg] = useState(linkedNotice ? `Connected ${linkedNotice.toUpperCase()} sign-in!` : '');
  const [err, setErr] = useState(oauthErr || '');

  if (!user) return null;

  const googleIdentity = identities.find((i) => i.provider === 'google');
  const xIdentity = identities.find((i) => i.provider === 'x');
  const totalAuthMethods = (user.has_password ? 1 : 0) + identities.length + passkeys.length;

  const clearFeedback = () => {
    setMsg('');
    setErr('');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setProfileBusy(true);
    try {
      await apiFetch('/api/account/profile', {
        method: 'PATCH',
        body: JSON.stringify({ full_name: fullName, phone }),
      });
      await refreshAuth();
      setMsg('Profile details (name and phone number) saved.');
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setProfileBusy(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setPwBusy(true);
    try {
      await apiFetch('/api/account/change-password', {
        method: 'POST',
        body: JSON.stringify({
          current_password: currentPassword || undefined,
          new_password: newPassword,
          unlink_provider: unlinkProviderAfterPw || undefined,
        }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setUnlinkProviderAfterPw('');
      await refreshAuth();
      setMsg(
        user.has_password
          ? 'Password updated! Other active browser sessions were signed out.'
          : 'Password set! You can now sign in with Email & Password on both Web and Samsung TV.'
      );
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setPwBusy(false);
    }
  };

  const handleUnlinkIdentity = async (provider: 'google' | 'x' | 'password') => {
    clearFeedback();
    try {
      await apiFetch(`/api/account/identities/${provider}`, { method: 'DELETE' });
      await refreshAuth();
      setMsg(`Removed ${provider.toUpperCase()} sign-in method.`);
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleAddPasskey = async () => {
    clearFeedback();
    setPkBusy(true);
    try {
      await registerPasskeyInBrowser({
        deviceName: passkeyName.trim() || undefined,
        replaceProvider: replaceWithPasskey || undefined,
      });
      setPasskeyName('');
      setReplaceWithPasskey('');
      await refreshAuth();
      setMsg('Fingerprint / biometric Passkey registered!');
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setPkBusy(false);
    }
  };

  const handleRemovePasskey = async (id: string) => {
    clearFeedback();
    try {
      await apiFetch(`/api/account/passkeys/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await refreshAuth();
      setMsg('Passkey removed.');
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleAddBackupEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setBackupBusy(true);
    try {
      await apiFetch('/api/account/backup-emails', {
        method: 'POST',
        body: JSON.stringify({ email: backupInput }),
      });
      setBackupInput('');
      await refreshAuth();
      setMsg('Backup email added! Check your inbox (or Dev Outbox banner above) to verify it.');
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBackupBusy(false);
    }
  };

  const handlePromoteBackup = async (id: string) => {
    clearFeedback();
    try {
      await apiFetch(`/api/account/backup-emails/${id}/make-primary`, { method: 'POST', body: '{}' });
      await refreshAuth();
      setMsg('Backup email promoted to Primary! Your previous email was kept as a verified backup.');
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleRemoveBackup = async (id: string) => {
    clearFeedback();
    try {
      await apiFetch(`/api/account/backup-emails/${id}`, { method: 'DELETE' });
      await refreshAuth();
      setMsg('Backup email removed.');
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleChangePrimaryEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setEmailBusy(true);
    try {
      const res = await apiFetch('/api/account/change-email', {
        method: 'POST',
        body: JSON.stringify({ new_email: newPrimaryEmail, password: emailChangePw || undefined }),
      });
      setNewPrimaryEmail('');
      setEmailChangePw('');
      await refreshAuth();
      setMsg(res.message || 'Confirmation link sent to your new email.');
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setEmailBusy(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const handleSignOutEverywhere = async () => {
    await apiFetch('/api/account/sign-out-everywhere', { method: 'POST', body: '{}' });
    await refreshAuth();
    navigate('/login');
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setDeleteBusy(true);
    try {
      await apiFetch('/api/account', {
        method: 'DELETE',
        body: JSON.stringify({
          password: deletePassword || undefined,
          confirm: deleteConfirm || undefined,
        }),
      });
      await refreshAuth();
      navigate('/');
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setDeleteBusy(false);
    }
  };

  const pctUsed = Math.min(100, (user.storage_used_bytes / user.storage_quota_bytes) * 100);

  return (
    <div className="container" style={{ maxWidth: 960 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 24,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: '1.85rem' }}>Account & Security</h1>
          <p style={{ margin: 0, color: 'var(--cream-muted)', fontSize: '0.93rem' }}>
            Manage your contact details, backup emails, password, passkeys, and connected sign-in providers.
          </p>
        </div>
        <button type="button" onClick={handleLogout} className="btn btn-outline">
          <LogOut size={16} /> Log Out
        </button>
      </div>

      {err && <div className="alert alert-error">{err}</div>}
      {msg && <div className="alert alert-success">{msg}</div>}

      {/* Profile: Name, Phone Number, Storage */}
      <div className="grid-2" style={{ marginBottom: 22 }}>
        <form onSubmit={handleSaveProfile} className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <User size={18} color="var(--gold-bright)" /> Profile & Contact Details
          </h2>
          <div className="field">
            <label htmlFor="acctName">Full Name / Business Name</label>
            <input
              id="acctName"
              type="text"
              className="input"
              placeholder="Your name or restaurant name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="acctPhone">
              <Phone size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Phone Number
            </label>
            <input
              id="acctPhone"
              type="tel"
              className="input"
              placeholder="+1 (555) 234-5678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <button type="submit" disabled={profileBusy} className="btn btn-gold">
            {profileBusy ? 'Saving...' : 'Save Name & Phone'}
          </button>
        </form>

        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.2rem' }}>Account Plan & Storage</h2>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: '0.9rem' }}>
            <span>Beta Launch Tier (Free)</span>
            <strong style={{ color: 'var(--gold-bright)' }}>
              {formatBytes(user.storage_used_bytes)} / {formatBytes(user.storage_quota_bytes)}
            </strong>
          </div>
          <div className="progress-track" style={{ marginBottom: 16 }}>
            <div className="progress-fill" style={{ width: `${pctUsed}%` }} />
          </div>
          <div style={{ fontSize: '0.86rem', color: 'var(--cream-muted)', lineHeight: 1.7 }}>
            <div>• TV Screen Limit: Up to {user.screen_limit} screens</div>
            <div>• Max Menu Files: Up to {user.file_limit} images/videos</div>
            <div>
              • Primary Email: <strong style={{ color: 'var(--ivory)' }}>{user.email}</strong>{' '}
              {user.email_verified_at ? (
                <span className="badge badge-green">Verified</span>
              ) : (
                <span className="badge badge-amber">Pending Verification</span>
              )}
            </div>
          </div>
          <div style={{ marginTop: 14 }}>
            <Link to="/app/billing" className="btn btn-outline btn-sm">
              View Billing &amp; Future Plans
            </Link>
          </div>
        </div>
      </div>

      {/* Sign-In Methods & Provider Switching */}
      <div className="card card-gold" style={{ marginBottom: 22 }}>
        <div style={{ marginBottom: 16 }}>
          <h2 style={{ margin: '0 0 4px', fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <ArrowLeftRight size={19} color="var(--gold-bright)" /> Sign-In Methods & Switch Provider
          </h2>
          <p style={{ margin: 0, color: 'var(--cream-muted)', fontSize: '0.88rem' }}>
            You currently have <strong>{totalAuthMethods}</strong> active sign-in{' '}
            {totalAuthMethods === 1 ? 'method' : 'methods'}. Signed in with Google and want to switch to X, Passkey, or
            Email/Password? Use the one-click switch options below.
          </p>
        </div>

        <div className="grid-2" style={{ marginBottom: 20 }}>
          {/* Google Card */}
          <div
            style={{
              background: 'var(--bg-walnut)',
              border: '1px solid var(--wood-border)',
              borderRadius: 12,
              padding: 16,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong>Google Sign-In</strong>
              {googleIdentity ? (
                <span className="badge badge-green">Connected</span>
              ) : (
                <span className="badge badge-muted">Not Connected</span>
              )}
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--cream-muted)', margin: '0 0 12px' }}>
              {googleIdentity
                ? `Signed in via ${googleIdentity.provider_email || googleIdentity.provider_handle}`
                : 'Link your Google account for 1-click web & phone QR sign-in.'}
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {googleIdentity ? (
                <>
                  <a
                    href="/api/auth/oauth/x/start?mode=switch&replace=google&redirect=/app/account"
                    className="btn btn-gold btn-sm"
                  >
                    Switch from Google → X
                  </a>
                  <button
                    type="button"
                    onClick={() => handleUnlinkIdentity('google')}
                    disabled={totalAuthMethods <= 1}
                    className="btn btn-danger btn-sm"
                    title={totalAuthMethods <= 1 ? 'Add another sign-in method first' : 'Disconnect Google'}
                  >
                    Disconnect Google
                  </button>
                </>
              ) : (
                <>
                  <a href="/api/auth/oauth/google/start?mode=link&redirect=/app/account" className="btn btn-outline btn-sm">
                    Connect Google
                  </a>
                  {xIdentity && (
                    <a
                      href="/api/auth/oauth/google/start?mode=switch&replace=x&redirect=/app/account"
                      className="btn btn-gold btn-sm"
                    >
                      Switch from X → Google
                    </a>
                  )}
                </>
              )}
            </div>
          </div>

          {/* X (Twitter) Card */}
          <div
            style={{
              background: 'var(--bg-walnut)',
              border: '1px solid var(--wood-border)',
              borderRadius: 12,
              padding: 16,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong>X (Twitter) Sign-In</strong>
              {xIdentity ? (
                <span className="badge badge-green">Connected</span>
              ) : (
                <span className="badge badge-muted">Not Connected</span>
              )}
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--cream-muted)', margin: '0 0 12px' }}>
              {xIdentity
                ? `Connected as ${xIdentity.provider_handle || xIdentity.provider_email}`
                : 'Link your X account for fast sign-in.'}
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {xIdentity ? (
                <button
                  type="button"
                  onClick={() => handleUnlinkIdentity('x')}
                  disabled={totalAuthMethods <= 1}
                  className="btn btn-danger btn-sm"
                >
                  Disconnect X
                </button>
              ) : (
                <a href="/api/auth/oauth/x/start?mode=link&redirect=/app/account" className="btn btn-outline btn-sm">
                  Connect X
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Passkeys (Fingerprint / Biometrics) + Password Change/Set */}
        <div className="grid-2">
          {/* Passkeys Section */}
          <div
            style={{
              background: 'var(--bg-walnut)',
              border: '1px solid var(--wood-border)',
              borderRadius: 12,
              padding: 16,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <Fingerprint size={17} color="var(--gold-bright)" /> Passkeys (Fingerprint / Biometric)
              </strong>
              <span className="badge badge-gold">{passkeys.length} Active</span>
            </div>

            {passkeys.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
                {passkeys.map((pk) => (
                  <div
                    key={pk.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      background: '#FFFFFF',
                      border: '1px solid #E5E7EB',
                      padding: '8px 10px',
                      borderRadius: 8,
                      fontSize: '0.84rem',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600 }}>{pk.device_name}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--stone)' }}>
                        Added {new Date(pk.created_at).toLocaleDateString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemovePasskey(pk.id)}
                      disabled={totalAuthMethods <= 1}
                      className="btn btn-danger btn-sm"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {isPasskeySupported() ? (
              <div>
                <div className="field" style={{ marginBottom: 10 }}>
                  <label>Passkey Label (optional)</label>
                  <input
                    type="text"
                    className="input"
                    placeholder="e.g. Manager iPhone Touch ID / Laptop Fingerprint"
                    value={passkeyName}
                    onChange={(e) => setPasskeyName(e.target.value)}
                  />
                </div>
                {(googleIdentity || xIdentity) && (
                  <div className="field" style={{ marginBottom: 10 }}>
                    <label>Switch from social login when adding passkey?</label>
                    <select
                      className="select"
                      value={replaceWithPasskey}
                      onChange={(e) => setReplaceWithPasskey(e.target.value as any)}
                    >
                      <option value="">Keep existing sign-in methods</option>
                      {googleIdentity && <option value="google">Switch from Google → Passkey (unlink Google)</option>}
                      {xIdentity && <option value="x">Switch from X → Passkey (unlink X)</option>}
                    </select>
                  </div>
                )}
                <button type="button" onClick={handleAddPasskey} disabled={pkBusy} className="btn btn-gold btn-sm">
                  <Fingerprint size={15} /> {pkBusy ? 'Touch Fingerprint Sensor...' : 'Register Fingerprint / Passkey'}
                </button>
              </div>
            ) : (
              <p style={{ fontSize: '0.82rem', color: 'var(--stone)', margin: 0 }}>
                WebAuthn passkeys require a modern browser on HTTPS or localhost.
              </p>
            )}
          </div>

          {/* Change Password / Set Password Section */}
          <form
            onSubmit={handlePasswordSubmit}
            style={{
              background: 'var(--bg-walnut)',
              border: '1px solid var(--wood-border)',
              borderRadius: 12,
              padding: 16,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <KeyRound size={17} color="var(--gold-bright)" />{' '}
                {user.has_password ? 'Change Password' : 'Set Email Password'}
              </strong>
              {user.has_password ? (
                <span className="badge badge-green">Enabled</span>
              ) : (
                <span className="badge badge-muted">Social/Passkey Only</span>
              )}
            </div>

            {user.has_password && (
              <div className="field" style={{ marginBottom: 10 }}>
                <label>Current Password</label>
                <PasswordInput
                  required
                  autoComplete="current-password"
                  className="input"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </div>
            )}

            <div className="field" style={{ marginBottom: 10 }}>
              <label>{user.has_password ? 'New Password (min 10 chars)' : 'Create Password (min 10 chars)'}</label>
              <PasswordInput
                required
                minLength={10}
                autoComplete="new-password"
                className="input"
                placeholder="At least 10 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>

            {!user.has_password && (googleIdentity || xIdentity) && (
              <div className="field" style={{ marginBottom: 10 }}>
                <label>Switch from social sign-in?</label>
                <select
                  className="select"
                  value={unlinkProviderAfterPw}
                  onChange={(e) => setUnlinkProviderAfterPw(e.target.value as any)}
                >
                  <option value="">Keep social sign-in connected too</option>
                  {googleIdentity && (
                    <option value="google">Switch from Google → Email/Password (disconnect Google)</option>
                  )}
                  {xIdentity && <option value="x">Switch from X → Email/Password (disconnect X)</option>}
                </select>
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="submit" disabled={pwBusy} className="btn btn-gold btn-sm">
                {pwBusy ? 'Saving...' : user.has_password ? 'Update Password' : 'Save Password'}
              </button>
              {user.has_password && totalAuthMethods > 1 && (
                <button
                  type="button"
                  onClick={() => handleUnlinkIdentity('password')}
                  className="btn btn-danger btn-sm"
                >
                  Remove Password Login
                </button>
              )}
            </div>
          </form>
        </div>
      </div>

      {/* Backup Recovery Emails & Primary Email Change */}
      <div className="grid-2" style={{ marginBottom: 22 }}>
        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Mail size={18} color="var(--gold-bright)" /> Backup Recovery Emails
          </h2>
          <p style={{ fontSize: '0.86rem', color: 'var(--cream-muted)', marginTop: 0 }}>
            Verified backup emails can receive password reset links and can be promoted to your Primary Email in one click.
          </p>

          {backupEmails.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
              {backupEmails.map((b) => (
                <div
                  key={b.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    padding: '10px 12px',
                    background: 'var(--bg-walnut)',
                    border: '1px solid var(--wood-border)',
                    borderRadius: 9,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{b.email}</div>
                    <div style={{ marginTop: 3 }}>
                      {b.verified_at ? (
                        <span className="badge badge-green">
                          <CheckCircle2 size={11} /> Verified Recovery Email
                        </span>
                      ) : (
                        <span className="badge badge-amber">
                          <Clock size={11} /> Check Inbox to Verify
                        </span>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {b.verified_at && (
                      <button
                        type="button"
                        onClick={() => handlePromoteBackup(b.id)}
                        className="btn btn-outline btn-sm"
                        title="Promote to Primary Email"
                      >
                        <Star size={13} /> Make Primary
                      </button>
                    )}
                    <button type="button" onClick={() => handleRemoveBackup(b.id)} className="btn btn-danger btn-sm">
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleAddBackupEmail} style={{ display: 'flex', gap: 8 }}>
            <input
              type="email"
              required
              className="input"
              placeholder="backup@restaurant.com"
              value={backupInput}
              onChange={(e) => setBackupInput(e.target.value)}
            />
            <button type="submit" disabled={backupBusy} className="btn btn-gold" style={{ whiteSpace: 'nowrap' }}>
              <Plus size={16} /> Add Backup
            </button>
          </form>
        </div>

        <form onSubmit={handleChangePrimaryEmail} className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.2rem' }}>Change Primary Email Directly</h2>
          <p style={{ fontSize: '0.86rem', color: 'var(--cream-muted)', marginTop: 0 }}>
            Current primary: <strong>{user.email}</strong>. We send a confirmation link to the new address before switching.
          </p>
          <div className="field">
            <label>New Primary Email</label>
            <input
              type="email"
              required
              className="input"
              placeholder="new-owner@restaurant.com"
              value={newPrimaryEmail}
              onChange={(e) => setNewPrimaryEmail(e.target.value)}
            />
          </div>
          {user.has_password && (
            <div className="field">
              <label>Confirm Password</label>
              <PasswordInput
                required
                autoComplete="current-password"
                className="input"
                value={emailChangePw}
                onChange={(e) => setEmailChangePw(e.target.value)}
              />
            </div>
          )}
          <button type="submit" disabled={emailBusy} className="btn btn-outline">
            {emailBusy ? 'Sending Link...' : 'Send Change Confirmation'}
          </button>
        </form>
      </div>

      {/* Sessions & Danger Zone */}
      <div className="card" style={{ borderColor: '#FECACA' }}>
        <h2 style={{ marginTop: 0, fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: 8 }}>
          <ShieldAlert size={18} color="var(--danger)" /> Sessions & Account Deletion
        </h2>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
            paddingBottom: 18,
            marginBottom: 18,
            borderBottom: '1px solid var(--wood-border)',
          }}
        >
          <div>
            <strong>Active Web & Mobile Sessions</strong>
            <div style={{ fontSize: '0.85rem', color: 'var(--cream-muted)' }}>
              Log out of this browser, or revoke all logged-in web sessions across every phone and computer.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={handleLogout} className="btn btn-outline btn-sm">
              <LogOut size={14} /> Log Out Here
            </button>
            <button type="button" onClick={handleSignOutEverywhere} className="btn btn-danger btn-sm">
              Sign Out Everywhere
            </button>
          </div>
        </div>

        <form onSubmit={handleDeleteAccount} style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <label style={{ display: 'block', fontSize: '0.82rem', color: '#B91C1C', fontWeight: 600, marginBottom: 5 }}>
              {user.has_password
                ? 'Enter password to permanently wipe account & all menus'
                : 'Type DELETE to permanently wipe account & all menus'}
            </label>
            {user.has_password ? (
              <PasswordInput
                required
                autoComplete="current-password"
                className="input"
                placeholder="Your password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
              />
            ) : (
              <input
                type="text"
                required
                className="input"
                placeholder="Type DELETE"
                value={deleteConfirm}
                onChange={(e) => setDeleteConfirm(e.target.value)}
              />
            )}
          </div>
          <button type="submit" disabled={deleteBusy} className="btn btn-danger">
            <Trash2 size={15} /> {deleteBusy ? 'Deleting...' : 'Delete Account Permanently'}
          </button>
        </form>
      </div>
    </div>
  );
}
