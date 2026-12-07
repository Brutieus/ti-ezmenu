import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, CreditCard, Mail, MonitorPlay, Sparkles, Clock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatBytes } from '../lib/api';

export function BillingPage() {
  const { user } = useAuth();
  const screenLimit = user?.screen_limit ?? 2;
  const fileLimit = user?.file_limit ?? 100;
  const storageQuota = user?.storage_quota_bytes ?? 1073741824;

  return (
    <div className="container" style={{ maxWidth: 960 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 14,
          marginBottom: 24,
        }}
      >
        <div>
          <span className="badge badge-gold" style={{ marginBottom: 10 }}>
            <Sparkles size={13} /> Beta Launch — Free Access
          </span>
          <h1 style={{ margin: '0 0 6px', display: 'flex', alignItems: 'center', gap: 10 }}>
            <CreditCard size={25} color="var(--gold-bright)" /> Billing &amp; Plans
          </h1>
          <p style={{ margin: 0, color: 'var(--cream-muted)', maxWidth: 660 }}>
            Right now, during our <strong>Beta Launch</strong>, TI EZMenu is completely free to use—no credit card or
            payment method required.
          </p>
        </div>

        {user && (
          <div
            className="card"
            style={{
              padding: '12px 18px',
              background: '#FFFDF7',
              borderColor: '#F3CF55',
              minWidth: 220,
            }}
          >
            <div style={{ fontSize: '0.78rem', color: 'var(--stone)', fontWeight: 600 }}>Current Plan</div>
            <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--ivory)' }}>Beta Launch ($0/mo)</div>
            <div style={{ fontSize: '0.8rem', color: '#15803D', fontWeight: 700, marginTop: 2 }}>
              Active • {screenLimit} TV Screens
            </div>
          </div>
        )}
      </div>

      {/* Beta Free Notice Banner */}
      <div
        className="card card-gold"
        style={{
          background: 'linear-gradient(135deg, #FFFDF7 0%, #FFF7DC 100%)',
          marginBottom: 24,
          padding: '24px 28px',
        }}
      >
        <h2 style={{ margin: '0 0 8px', fontSize: '1.3rem', fontWeight: 800 }}>
          Free During Beta Launch — Paid Subscriptions Coming Soon
        </h2>
        <p style={{ margin: 0, color: 'var(--ink-body)', lineHeight: 1.65 }}>
          Everyone who signs up during the TI EZMenu beta launch starts with our free plan at <strong>$0/month</strong>.
          In the future, we will introduce optional paid subscription plans that unlock{' '}
          <strong>additional TV screens</strong> and <strong>advanced features</strong> for growing restaurants, bars,
          cafes, and multi-location businesses. You will never be charged automatically, and we will give plenty of
          notice before paid plans roll out.
        </p>
      </div>

      {/* Plan Comparison Grid */}
      <div className="grid-2" style={{ marginBottom: 24, alignItems: 'stretch' }}>
        {/* Current Beta Launch Plan */}
        <div
          className="card card-gold"
          style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 18 }}
        >
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span className="badge badge-green">Current Plan</span>
              <span style={{ fontSize: '0.8rem', color: 'var(--stone)', fontWeight: 600 }}>No card required</span>
            </div>
            <h2 style={{ margin: '0 0 4px', fontSize: '1.45rem', fontWeight: 800 }}>Beta Launch Plan</h2>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginBottom: 14 }}>
              <span style={{ fontSize: '2.4rem', fontWeight: 900, color: '#D99B00', lineHeight: 1 }}>$0</span>
              <span style={{ color: 'var(--stone)', fontWeight: 600 }}>/ month</span>
            </div>
            <p style={{ color: 'var(--cream-muted)', fontSize: '0.92rem', marginTop: 0 }}>
              Everything you need to run crisp digital menu boards right away during our beta launch:
            </p>
            <ul
              style={{
                listStyle: 'none',
                padding: 0,
                margin: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                fontSize: '0.92rem',
              }}
            >
              <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={16} color="#16A34A" />
                <span>
                  Up to <strong>{screenLimit} Paired TV Screens</strong> per account
                </span>
              </li>
              <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={16} color="#16A34A" />
                <span>
                  Up to <strong>{fileLimit} Menu Uploads</strong> ({formatBytes(storageQuota)} cloud storage)
                </span>
              </li>
              <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={16} color="#16A34A" />
                <span>
                  PNG/JPEG images (up to <strong>10 MB</strong>) &amp; 1080p30 H.264 MP4 videos (up to{' '}
                  <strong>95 MB</strong>)
                </span>
              </li>
              <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={16} color="#16A34A" />
                <span>Static Image, Auto-Loop, and Browse play modes + 90° portrait rotation</span>
              </li>
              <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={16} color="#16A34A" />
                <span>Smart TV App &amp; Web Player with QR pairing and offline caching</span>
              </li>
            </ul>
          </div>

          <div>
            {user ? (
              <Link to="/app/screens" className="btn btn-gold" style={{ width: '100%' }}>
                <MonitorPlay size={16} /> Manage Your TV Screens
              </Link>
            ) : (
              <Link to="/signup" className="btn btn-gold" style={{ width: '100%' }}>
                Get Started Free
              </Link>
            )}
          </div>
        </div>

        {/* Future Paid Subscription Plans */}
        <div
          className="card"
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 18,
            background: '#F8F9FB',
          }}
        >
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span className="badge badge-amber">
                <Clock size={12} /> Coming Soon
              </span>
              <span style={{ fontSize: '0.8rem', color: 'var(--stone)', fontWeight: 600 }}>Future Releases</span>
            </div>
            <h2 style={{ margin: '0 0 4px', fontSize: '1.45rem', fontWeight: 800 }}>Pro &amp; Multi-Screen Plans</h2>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginBottom: 14 }}>
              <span style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--ink-body)', lineHeight: 1.2 }}>
                Pricing TBA
              </span>
            </div>
            <p style={{ color: 'var(--cream-muted)', fontSize: '0.92rem', marginTop: 0 }}>
              Upcoming monthly subscription tiers designed for busy venues and multi-screen setups:
            </p>
            <ul
              style={{
                listStyle: 'none',
                padding: 0,
                margin: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                fontSize: '0.92rem',
                color: 'var(--ink-body)',
              }}
            >
              <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={16} color="#D99B00" />
                <span>
                  <strong>More TV Screens</strong> — expand beyond 2 displays for full menu walls, bars, and drive-thrus
                </span>
              </li>
              <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={16} color="#D99B00" />
                <span>
                  <strong>Expanded Storage &amp; Upload Quotas</strong> — store more seasonal menus and promo videos
                </span>
              </li>
              <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={16} color="#D99B00" />
                <span>
                  <strong>Scheduled Menus (Dayparting)</strong> — automatically switch between Breakfast, Lunch, and
                  Dinner
                </span>
              </li>
              <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={16} color="#D99B00" />
                <span>
                  <strong>Additional Pro Features</strong> — team access, multi-location groups, and priority support
                </span>
              </li>
            </ul>
          </div>

          <a href="mailto:support@totallyimpressivemke.com?subject=TI%20EZMenu%20Future%20Plans%20%2F%20More%20Screens" className="btn btn-outline" style={{ width: '100%' }}>
            <Mail size={16} /> Contact Us About Extra Screens
          </a>
        </div>
      </div>

      {/* Billing FAQ / Support Note */}
      <div className="card">
        <h3 style={{ marginTop: 0, marginBottom: 8, fontSize: '1.05rem' }}>Questions About Billing or More Screens?</h3>
        <p style={{ margin: 0, color: 'var(--cream-muted)', fontSize: '0.92rem', lineHeight: 1.6 }}>
          No payment information is collected during the beta launch, and there are no active subscriptions to cancel.
          If your restaurant or business needs more than 2 TV screens during the beta—or if you have feedback on
          features you&apos;d like to see in future plans—email us anytime at{' '}
          <a href="mailto:support@totallyimpressivemke.com" style={{ fontWeight: 700 }}>
            support@totallyimpressivemke.com
          </a>
          .
        </p>
      </div>
    </div>
  );
}
