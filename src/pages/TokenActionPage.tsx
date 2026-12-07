import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { PasswordInput } from '../components/PasswordInput';
import { useAuth } from '../context/AuthContext';

export function TokenActionPage({
  kind,
}: {
  kind: 'verify-email' | 'reset-password' | 'confirm-email-change' | 'verify-backup-email';
}) {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const { refreshAuth } = useAuth();

  const [status, setStatus] = useState<'loading' | 'ready' | 'success' | 'error'>(
    kind === 'reset-password' ? 'ready' : 'loading'
  );
  const [message, setMessage] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (kind === 'reset-password') return;
    if (!token) {
      setStatus('error');
      setMessage('Missing verification token in URL.');
      return;
    }

    const endpoint =
      kind === 'verify-email'
        ? '/api/auth/verify-email'
        : kind === 'confirm-email-change'
          ? '/api/account/confirm-email-change'
          : '/api/account/backup-emails/verify';

    apiFetch(endpoint, {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
      .then(async () => {
        await refreshAuth();
        setStatus('success');
        setMessage(
          kind === 'verify-email'
            ? 'Your email address is verified! Any waiting Samsung TV sign-in will advance automatically.'
            : kind === 'confirm-email-change'
              ? 'Your primary email address has been updated.'
              : 'Your backup recovery email is now verified!'
        );
      })
      .catch((err: any) => {
        setStatus('error');
        setMessage(err.message || 'This link is invalid or has expired.');
      });
  }, [kind, token, refreshAuth]);

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password: newPassword }),
      });
      setStatus('success');
      setMessage('Your password has been updated and older sessions have been signed out.');
    } catch (err: any) {
      setStatus('error');
      setMessage(err.message || 'Password reset failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container" style={{ maxWidth: 460 }}>
      <div className="card card-gold" style={{ textAlign: 'center', padding: 30 }}>
        {status === 'loading' && <p>Verifying your link...</p>}

        {kind === 'reset-password' && status === 'ready' && (
          <form onSubmit={handleResetSubmit} style={{ textAlign: 'left' }}>
            <h2 style={{ marginTop: 0 }}>Set a New Password</h2>
            <p style={{ color: 'var(--cream-muted)', fontSize: '0.9rem' }}>
              Choose a new password of at least 10 characters.
            </p>
            <div className="field">
              <label>New Password</label>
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
            <button type="submit" disabled={busy || !token} className="btn btn-gold" style={{ width: '100%' }}>
              {busy ? 'Saving...' : 'Save New Password'}
            </button>
          </form>
        )}

        {status === 'success' && (
          <>
            <CheckCircle2 size={44} color="var(--success)" style={{ marginBottom: 12 }} />
            <h2 style={{ marginTop: 0 }}>Success</h2>
            <p style={{ color: 'var(--cream-muted)' }}>{message}</p>
            <Link to={kind === 'reset-password' ? '/login' : '/app'} className="btn btn-gold">
              {kind === 'reset-password' ? 'Go to Login' : 'Continue to Dashboard'}
            </Link>
          </>
        )}

        {status === 'error' && (
          <>
            <XCircle size={44} color="var(--danger)" style={{ marginBottom: 12 }} />
            <h2 style={{ marginTop: 0 }}>Link Invalid or Expired</h2>
            <p style={{ color: 'var(--cream-muted)' }}>{message}</p>
            <Link to="/login" className="btn btn-outline">
              Back to Sign In
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
