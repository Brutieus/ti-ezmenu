import React, { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Tv,
  Film,
  MonitorPlay,
  UserCog,
  LayoutDashboard,
  HelpCircle,
  CreditCard,
  ShieldAlert,
  LogOut,
  MailCheck,
  Sparkles,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';

/* "TI EZMenu" wordmark: single-line unbreakable lockup with bold 'TI' + flowy 'Menu' + mini TV above 'u' */
export function BrandWordmark() {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'baseline',
        gap: 6,
        lineHeight: 1,
        paddingTop: 10,
        whiteSpace: 'nowrap',
        flexShrink: 0,
      }}
    >
      <span
        style={{
          fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
          fontSize: '1.65rem',
          fontWeight: 800,
          color: '#4E5258',
          letterSpacing: '-0.03em',
          whiteSpace: 'nowrap',
        }}
      >
        TI
      </span>
      <span style={{ display: 'inline-flex', alignItems: 'baseline', whiteSpace: 'nowrap' }}>
        <span
          style={{
            fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
            fontSize: '1.55rem',
            fontWeight: 700,
            color: '#E5B526',
            letterSpacing: '-0.02em',
            marginRight: 1,
          }}
        >
          EZ
        </span>
        <span
          style={{
            fontFamily: "'Courgette', 'Segoe Script', 'Bradley Hand', cursive",
            fontSize: '1.76rem',
            fontWeight: 400,
            color: '#E5B526',
            position: 'relative',
            display: 'inline-block',
            whiteSpace: 'nowrap',
          }}
        >
          Menu
          {/* Mini TV icon anchored directly above the 'u' at the end of 'Menu' */}
          <svg
            width="20"
            height="16"
            viewBox="0 0 24 19"
            fill="none"
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: -12,
              right: -2,
              pointerEvents: 'none',
            }}
          >
            <rect x="2" y="1.5" width="20" height="13" rx="2" fill="#FFFFFF" stroke="#4E5258" strokeWidth="1.9" />
            <line x1="5.5" y1="5.5" x2="12.5" y2="5.5" stroke="#E5B526" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="5.5" y1="8.5" x2="11" y2="8.5" stroke="#4E5258" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="5.5" y1="11.2" x2="12.5" y2="11.2" stroke="#4E5258" strokeWidth="1.5" strokeLinecap="round" />
            <rect x="14.8" y="4.8" width="4" height="6.8" rx="0.8" fill="#E5B526" />
            <path
              d="M9 17.5L10.5 14.5M15 17.5L13.5 14.5M7.5 17.5H16.5"
              stroke="#4E5258"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </span>
      </span>
    </span>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, devOutbox, authConfig, logout, refreshAuth } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isHome = location.pathname === '/';

  const [resending, setResending] = useState(false);
  const [resentMsg, setResentMsg] = useState('');
  const [hideOutbox, setHideOutbox] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const handleResendVerify = async () => {
    setResending(true);
    setResentMsg('');
    try {
      await apiFetch('/api/auth/resend-verification', { method: 'POST', body: '{}' });
      await refreshAuth();
      setResentMsg('Verification link sent! Check your inbox (or Dev Outbox below).');
    } catch (e: any) {
      setResentMsg(e.message || 'Could not resend verification email.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: '#FFFFFF' }}>
      <header className="site-nav">
        <div className="container site-nav-inner">
          <Link to="/" className="brand-logo" aria-label="TI EZMenu Home" onClick={() => setMobileMenuOpen(false)}>
            <BrandWordmark />
          </Link>

          <button
            type="button"
            className="mobile-menu-btn"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileMenuOpen((o) => !o)}
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          <nav className={`nav-links ${mobileMenuOpen ? 'open' : ''}`} onClick={() => setMobileMenuOpen(false)}>
            {user ? (
              <>
                <NavLink to="/app" end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                  <LayoutDashboard size={16} /> Dashboard
                </NavLink>
                <NavLink to="/app/library" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                  <Film size={16} /> Menus & Upload
                </NavLink>
                <NavLink to="/app/screens" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                  <MonitorPlay size={16} /> TV Screens
                </NavLink>
                <NavLink to="/app/account" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                  <UserCog size={16} /> Account
                </NavLink>
                <NavLink to="/app/billing" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                  <CreditCard size={16} /> Billing
                </NavLink>
                <NavLink to="/app/help" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                  <HelpCircle size={16} /> Help
                </NavLink>
                {user.role === 'admin' && (
                  <NavLink to="/admin" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                    <ShieldAlert size={16} /> Admin
                  </NavLink>
                )}
                <a href="/tv" target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
                  <Tv size={15} /> TV Player
                </a>
                <button type="button" onClick={handleLogout} className="btn btn-ghost btn-sm" title="Log out">
                  <LogOut size={15} /> Log out
                </button>
              </>
            ) : (
              <>
                <a href={isHome ? '#features' : '/#features'} className="nav-link">
                  Features
                </a>
                <a href={isHome ? '#templates' : '/#templates'} className="nav-link">
                  Templates & Specs
                </a>
                <a href={isHome ? '#pricing' : '/#pricing'} className="nav-link">
                  Pricing
                </a>
                <a href={isHome ? '#how-it-works' : '/#how-it-works'} className="nav-link">
                  How It Works
                </a>
                <Link to="/activate" className="nav-link">
                  Pair TV
                </Link>
                <Link to="/login" className="nav-link" style={{ fontWeight: 700 }}>
                  Log In
                </Link>
                <Link to="/signup" className="btn btn-gold" style={{ marginLeft: 4 }}>
                  Get Started
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {user && !user.email_verified_at && (
        <div
          style={{
            background: '#FFFBEB',
            borderBottom: '1px solid #FDE68A',
            padding: '10px 0',
          }}
        >
          <div
            className="container"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}
          >
            <span style={{ fontSize: '0.9rem', color: '#92400E', display: 'flex', alignItems: 'center', gap: 8 }}>
              <MailCheck size={17} />
              Please verify <strong>{user.email}</strong> to enable menu uploads and TV pairing.
              {resentMsg && <span style={{ color: '#15803D', fontWeight: 600 }}> — {resentMsg}</span>}
            </span>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleResendVerify}
              disabled={resending}
            >
              {resending ? 'Sending...' : 'Resend Verification Email'}
            </button>
          </div>
        </div>
      )}

      {authConfig.devAuthMode && !hideOutbox && devOutbox.length > 0 && (
        <div
          style={{
            background: '#F8F9FB',
            borderBottom: '1px dashed #D5D9E0',
            padding: '8px 0',
            fontSize: '0.83rem',
          }}
        >
          <div
            className="container"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span className="badge badge-gold">
                <Sparkles size={12} /> Local Dev Email Outbox
              </span>
              <span style={{ color: 'var(--ink-body)' }}>
                Latest email to <strong>{devOutbox[0].to_email}</strong>: {devOutbox[0].subject}
              </span>
              {devOutbox[0].action_url && (
                <a
                  href={devOutbox[0].action_url}
                  className="btn btn-gold btn-sm"
                  style={{ padding: '4px 12px', fontSize: '0.78rem' }}
                >
                  Click Verification / Action Link
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={() => setHideOutbox(true)}
              className="btn btn-ghost btn-sm"
              style={{ padding: '2px 8px' }}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main style={{ flex: 1, padding: isHome ? '8px 0 72px' : '32px 0 72px' }}>{children}</main>

      <footer
        style={{
          borderTop: '1px solid #EAECF0',
          background: '#F8F9FB',
          padding: '36px 0',
          color: 'var(--ink-muted)',
          fontSize: '0.88rem',
        }}
      >
        <div
          className="container"
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 18 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <BrandWordmark />
            <span>— Digital Menu Display System for Samsung Smart TVs (2018+) & Web</span>
          </div>
          <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
            <a href="/tv" target="_blank" rel="noreferrer" style={{ color: 'var(--ink-body)' }}>
              Live TV Player
            </a>
            <Link to="/billing" style={{ color: 'var(--ink-body)' }}>
              Billing &amp; Plans
            </Link>
            <Link to="/app/help" style={{ color: 'var(--ink-body)' }}>
              Video Export Guide
            </Link>
            <Link to="/terms" style={{ color: 'var(--ink-body)' }}>
              Terms
            </Link>
            <Link to="/privacy" style={{ color: 'var(--ink-body)' }}>
              Privacy
            </Link>
            <Link to="/support" style={{ color: 'var(--ink-body)' }}>
              Support
            </Link>
            <a href="mailto:support@totallyimpressivemke.com" style={{ color: 'var(--ink-body)' }}>
              support@totallyimpressivemke.com
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
