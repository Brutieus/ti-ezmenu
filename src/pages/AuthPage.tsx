import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Fingerprint, Mail, Lock, User, ArrowRight, KeyRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, isPasskeySupported, loginWithPasskeyInBrowser } from '../lib/api';
import { PasswordInput } from '../components/PasswordInput';

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (widgetId?: string) => void;
    };
  }
}

export function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const { user, authConfig, refreshAuth } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTo = searchParams.get('redirect') || '/app';
  const oauthError = searchParams.get('error');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [error, setError] = useState(oauthError || '');
  const [info, setInfo] = useState('');
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');

  const turnstileRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (user) {
      navigate(redirectTo, { replace: true });
    }
  }, [user, navigate, redirectTo]);

  useEffect(() => {
    if (!authConfig.turnstileSiteKey || !turnstileRef.current) return;

    const scriptId = 'cf-turnstile-script';
    if (!document.getElementById(scriptId)) {
      const s = document.createElement('script');
      s.id = scriptId;
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.defer = true;
      document.head.appendChild(s);
    }

    const interval = window.setInterval(() => {
      if (window.turnstile && turnstileRef.current && !widgetIdRef.current) {
        widgetIdRef.current = window.turnstile.render(turnstileRef.current, {
          sitekey: authConfig.turnstileSiteKey,
          action: mode,
          theme: 'light',
          callback: (token: string) => setTurnstileToken(token),
        });
        window.clearInterval(interval);
      }
    }, 250);

    return () => {
      window.clearInterval(interval);
      widgetIdRef.current = null;
    };
  }, [authConfig.turnstileSiteKey, mode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (mode === 'signup') {
      const name = fullName.trim();
      if (!name) {
        setError('Please enter your name or restaurant name.');
        return;
      }
      if (name.length > 100) {
        setError('Name or restaurant name must be 100 characters or fewer.');
        return;
      }
    }
    if (!email.trim()) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    if (mode === 'signup' && password.length < 10) {
      setError('Password must be at least 10 characters long.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signup') {
        const res = await apiFetch('/api/auth/signup', {
          method: 'POST',
          body: JSON.stringify({
            email,
            password,
            full_name: fullName.trim(),
            client: 'web',
            'cf-turnstile-response': turnstileToken || undefined,
          }),
        });
        await refreshAuth();
        setInfo(res.message || 'Account created! Check your email for the verification link.');
        navigate(redirectTo);
      } else {
        await apiFetch('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            email,
            password,
            client: 'web',
            'cf-turnstile-response': turnstileToken || undefined,
          }),
        });
        await refreshAuth();
        navigate(redirectTo);
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed.');
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.reset(widgetIdRef.current);
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePasskeyLogin = async () => {
    setError('');
    setInfo('');
    setPasskeyBusy(true);
    try {
      await loginWithPasskeyInBrowser(email || undefined);
      await refreshAuth();
      navigate(redirectTo);
    } catch (err: any) {
      setError(err.message || 'Passkey sign-in failed.');
    } finally {
      setPasskeyBusy(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail }),
      });
      setInfo(res.message || 'Password reset link sent.');
      setShowForgot(false);
    } catch (err: any) {
      setError(err.message || 'Could not request password reset.');
    } finally {
      setBusy(false);
    }
  };

  const googleHref = `/api/auth/oauth/google/start?mode=login&redirect=${encodeURIComponent(redirectTo)}`;
  const xHref = `/api/auth/oauth/x/start?mode=login&redirect=${encodeURIComponent(redirectTo)}`;

  return (
    <div className="container" style={{ maxWidth: 480 }}>
      <div className="card card-gold" style={{ padding: 30 }}>
        <div style={{ textAlign: 'center', marginBottom: 22 }}>
          <span className="badge badge-gold" style={{ marginBottom: 8 }}>
            TI EZMenu Account
          </span>
          <h1 style={{ margin: '0 0 6px', fontSize: '1.65rem' }}>
            {mode === 'login' ? 'Welcome Back' : 'Create Your Free Account'}
          </h1>
          <p style={{ margin: 0, color: 'var(--cream-muted)', fontSize: '0.9rem' }}>
            {mode === 'login'
              ? 'Sign in with Passkey (fingerprint), Google, X, or your email & password.'
              : 'Get 4 TV screens and 1 GB of HD menu storage free.'}
          </p>
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {info && <div className="alert alert-success">{info}</div>}

        {/* Social + Passkey Sign-In Buttons */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {isPasskeySupported() && (
            <button
              type="button"
              onClick={handlePasskeyLogin}
              disabled={passkeyBusy}
              className="btn btn-gold"
              style={{ width: '100%' }}
            >
              <Fingerprint size={18} />
              {passkeyBusy ? 'Waiting for Fingerprint / Passkey...' : 'Sign in with Passkey (Fingerprint / Biometric)'}
            </button>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <a href={googleHref} className="btn btn-outline">
              <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.5c-.24 1.26-.96 2.33-2.04 3.05l3.3 2.56c1.92-1.77 3.03-4.38 3.03-7.49 0-.72-.06-1.41-.19-2.08H12z"
                />
                <path
                  fill="#34A853"
                  d="M12 22c2.75 0 5.06-.91 6.75-2.47l-3.3-2.56c-.91.61-2.08.98-3.45.98-2.65 0-4.9-1.79-5.7-4.2H2.89v2.64A9.99 9.99 0 0 0 12 22z"
                />
                <path
                  fill="#4A90E2"
                  d="M6.3 13.75A5.99 5.99 0 0 1 6 12c0-.61.11-1.2.3-1.75V7.61H2.89A9.99 9.99 0 0 0 2 12c0 1.61.39 3.14 1.08 4.39l3.22-2.64z"
                />
                <path
                  fill="#FBBC05"
                  d="M12 6.05c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 2.99 14.75 2 12 2A9.99 9.99 0 0 0 2.89 7.61l3.41 2.64c.8-2.41 3.05-4.2 5.7-4.2z"
                />
              </svg>
              Google
            </a>

            <a href={xHref} className="btn btn-outline">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
              Continue with X
            </a>
          </div>
        </div>

        <div className="divider-text">or with email & password</div>

        {!showForgot ? (
          <form onSubmit={handleSubmit} noValidate>
            {mode === 'signup' && (
              <div className="field">
                <label htmlFor="fullName">Your Name or Restaurant Name (required)</label>
                <div style={{ position: 'relative' }}>
                  <input
                    id="fullName"
                    type="text"
                    required
                    aria-required="true"
                    maxLength={100}
                    autoComplete="organization"
                    className="input"
                    placeholder="e.g. Brad — Oak & Ember Grill"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="field">
              <label htmlFor="email">Email Address</label>
              <input
                id="email"
                type="email"
                required
                autoComplete="username webauthn"
                className="input"
                placeholder="you@restaurant.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="field">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor="password">Password {mode === 'signup' && '(min 10 characters)'}</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(email);
                      setShowForgot(true);
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--gold-text)',
                      fontWeight: 600,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                      marginBottom: 6,
                    }}
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <PasswordInput
                id="password"
                required
                minLength={mode === 'signup' ? 10 : 1}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                className="input"
                placeholder="••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {authConfig.turnstileSiteKey && (
              <div style={{ marginBottom: 16 }}>
                <div ref={turnstileRef} />
              </div>
            )}

            <button type="submit" disabled={busy} className="btn btn-gold" style={{ width: '100%' }}>
              {mode === 'login' ? (
                <>
                  <Lock size={16} /> {busy ? 'Signing In...' : 'Log In with Email'}
                </>
              ) : (
                <>
                  <User size={16} /> {busy ? 'Creating Account...' : 'Create Free Account'} <ArrowRight size={16} />
                </>
              )}
            </button>

            {mode === 'signup' && (
              <>
                <p style={{ fontSize: '0.78rem', color: 'var(--stone)', textAlign: 'center', marginTop: 12 }}>
                  By creating an account, you agree to the{' '}
                  <Link to="/terms" style={{ fontWeight: 600 }}>
                    Terms of Service
                  </Link>{' '}
                  and{' '}
                  <Link to="/privacy" style={{ fontWeight: 600 }}>
                    Privacy Policy
                  </Link>
                  .
                </p>
                <p style={{ fontSize: '0.78rem', color: 'var(--stone)', textAlign: 'center', marginTop: 8 }}>
                  Want fingerprint sign-in? Once signed up, tap <strong>Add Passkey</strong> on your Account page to link
                  Touch ID, Face ID, or Windows Hello.
                </p>
              </>
            )}
          </form>
        ) : (
          <form onSubmit={handleForgotSubmit}>
            <div className="field">
              <label htmlFor="forgotEmail">Primary or Verified Backup Email</label>
              <input
                id="forgotEmail"
                type="email"
                required
                className="input"
                placeholder="Enter primary or backup email"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" onClick={() => setShowForgot(false)} className="btn btn-outline" style={{ flex: 1 }}>
                Back
              </button>
              <button type="submit" disabled={busy} className="btn btn-gold" style={{ flex: 2 }}>
                <KeyRound size={16} /> {busy ? 'Sending...' : 'Send Reset Link'}
              </button>
            </div>
          </form>
        )}

        <div
          style={{
            marginTop: 22,
            paddingTop: 16,
            borderTop: '1px solid var(--wood-border)',
            textAlign: 'center',
            fontSize: '0.9rem',
            color: 'var(--cream-muted)',
          }}
        >
          {mode === 'login' ? (
            <>
              New to TI EZMenu?{' '}
              <Link to={`/signup${redirectTo !== '/app' ? `?redirect=${encodeURIComponent(redirectTo)}` : ''}`}>
                Create a free account
              </Link>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <Link to={`/login${redirectTo !== '/app' ? `?redirect=${encodeURIComponent(redirectTo)}` : ''}`}>
                Log in
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
