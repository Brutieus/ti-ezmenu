import React, { useState } from 'react';
import { Terminal, Tv, Flag, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../lib/api';

export function HelpPage() {
  return (
    <div className="container" style={{ maxWidth: 880 }}>
      <h1 style={{ marginTop: 0 }}>Help: Pairing a Samsung TV & Exporting Menus</h1>

      <div className="card card-gold" style={{ marginBottom: 22 }}>
        <h2 style={{ marginTop: 0, fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Tv size={19} color="var(--gold-bright)" /> How to Pair Your Samsung Smart TV (2018+)
        </h2>
        <ol style={{ color: 'var(--cream-muted)', lineHeight: 1.8, paddingLeft: 20 }}>
          <li>
            Install and open <strong>TI EZMenu</strong> on your 2018 or newer Samsung Smart TV (or open{' '}
            <code>https://tiezmenu.com/tv</code> in any TV/PC browser).
          </li>
          <li>
            <strong>Option A — QR Code Pairing (Fastest):</strong> Scan the on-screen QR code with your phone camera,
            sign in with Fingerprint Passkey, Google, X, or Email, name your screen, and tap <strong>Approve</strong>.
          </li>
          <li>
            <strong>Option B — In-TV Email Sign-In / Sign-Up:</strong> Use the Samsung TV remote directional pad to
            choose <em>Sign in with email</em> or <em>Create an account</em> directly on the TV using the native Samsung
            on-screen keyboard.
          </li>
          <li>
            Assign your uploaded images and videos on the <strong>TV Screens</strong> page. Press <strong>OK/Enter</strong>{' '}
            on your TV remote anytime during playback to bring up the control bar (Pause/Play, Previous/Next, Exit
            Fullscreen, or Sign Out).
          </li>
        </ol>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Terminal size={19} color="var(--gold-bright)" /> Video & Image Export Reference
        </h2>
        <p style={{ color: 'var(--cream-muted)' }}>
          Samsung Smart TVs from 2018 onward play <strong>1920×1080 (or vertical 1080×1920) H.264 MP4 at 30 fps</strong>{' '}
          smoothly in hardware. Use this exact <code>ffmpeg</code> command to convert any ProRes, MOV, HEVC, or 4K60
          video into a compliant TI EZMenu file under 95 MB:
        </p>
        <pre
          style={{
            background: '#1E2228',
            border: '1px solid #2E343D',
            borderRadius: 8,
            padding: 14,
            overflowX: 'auto',
            fontSize: '0.84rem',
            color: '#F8FAFC',
          }}
        >
          {`ffmpeg -i in.mov -vf "scale='min(1920,iw)':-2,fps=30" -c:v libx264 -profile:v high -level 4.0 -pix_fmt yuv420p -preset slow -crf 23 -maxrate 6M -bufsize 12M -c:a aac -b:a 128k -movflags +faststart out.mp4`}
        </pre>
        <ul style={{ color: 'var(--cream-muted)', lineHeight: 1.7 }}>
          <li>
            <strong>4 Mbps total bitrate:</strong> ~3 minutes fits inside 95 MB
          </li>
          <li>
            <strong>6 Mbps (recommended):</strong> ~2 minutes 5 seconds fits inside 95 MB
          </li>
          <li>
            <strong>8 Mbps (ceiling):</strong> ~95 seconds fits inside 95 MB
          </li>
          <li>
            <strong>Menu Images:</strong> Export as PNG or JPEG at <code>1920×1080</code> (or <code>1080×1920</code> for
            90° rotated vertical screens), up to 10 MB.
          </li>
        </ul>
      </div>
    </div>
  );
}

export function LegalPage({ type }: { type: 'terms' | 'privacy' }) {
  return (
    <div className="container" style={{ maxWidth: 820 }}>
      <div className="card">
        <span className="badge badge-amber" style={{ marginBottom: 10 }}>
          Draft Marked for Legal Review before Production Launch
        </span>
        {type === 'terms' ? (
          <>
            <h1 style={{ marginTop: 0 }}>TI EZMenu — Terms of Service</h1>
            <p style={{ color: 'var(--cream-muted)' }}>
              Welcome to <strong>TI EZMenu</strong> (<code>tiezmenu.com</code>). By creating an account or pairing a
              Samsung Smart TV or web display, you agree to upload only menu images and promotional videos that you own
              or have permission to display publicly in your establishment.
            </p>
            <h3>Acceptable Content & Account Limits</h3>
            <p style={{ color: 'var(--cream-muted)' }}>
              Accounts include up to 4 paired screens, 100 uploaded files, and 1 GB of media storage during our free
              launch period. Illegal, infringing, deceptive, or harmful media is strictly prohibited and subject to
              immediate takedown and account suspension.
            </p>
            <h3>Consumer TV Notice</h3>
            <p style={{ color: 'var(--cream-muted)' }}>
              Consumer Samsung Smart TVs are designed for general viewing and do not automatically launch third-party
              apps at power-on without user selection.
            </p>
            <h3>Contact</h3>
            <p style={{ color: 'var(--cream-muted)' }}>
              Questions about these Terms? Email{' '}
              <a href="mailto:support@totallyimpressivemke.com" style={{ fontWeight: 700 }}>
                support@totallyimpressivemke.com
              </a>
              .
            </p>
          </>
        ) : (
          <>
            <h1 style={{ marginTop: 0 }}>TI EZMenu — Privacy Policy</h1>
            <p style={{ color: 'var(--cream-muted)' }}>
              <strong>TI EZMenu</strong> collects only the information needed to operate your digital menu account and
              paired screens: your email address, optional backup recovery emails, optional name and phone number,
              authentication credentials (hashed passwords, WebAuthn public keys, or linked Google/X account identifiers),
              and the menu images/videos you upload.
            </p>
            <h3>TV Device Storage & Security</h3>
            <p style={{ color: 'var(--cream-muted)' }}>
              Paired Samsung Smart TVs store only a revocable screen Bearer token and cached menu playlist metadata—never
              your email address or password. You can unpair any TV or permanently delete your account and all uploaded
              media at any time from <code>/app/account</code>. For privacy requests, contact{' '}
              <a href="mailto:support@totallyimpressivemke.com" style={{ fontWeight: 700 }}>
                support@totallyimpressivemke.com
              </a>
              .
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export function SupportPage() {
  const [assetId, setAssetId] = useState('');
  const [reason, setReason] = useState('Inappropriate or unauthorized content');
  const [note, setNote] = useState('');
  const [sent, setSent] = useState(false);

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/reports', {
      method: 'POST',
      body: JSON.stringify({ asset_id: assetId || undefined, reason, note }),
    });
    setSent(true);
  };

  return (
    <div className="container" style={{ maxWidth: 680 }}>
      <div className="card" style={{ marginBottom: 22 }}>
        <h1 style={{ marginTop: 0 }}>Customer Support</h1>
        <p style={{ color: 'var(--cream-muted)' }}>
          Need help setting up your digital menus or Smart TV? Reach the TI EZMenu support desk at{' '}
          <a href="mailto:support@totallyimpressivemke.com" style={{ fontWeight: 700 }}>
            support@totallyimpressivemke.com
          </a>
          .
        </p>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Flag size={18} color="var(--gold-bright)" /> Report Abuse or Unauthorized Media
        </h2>
        {sent ? (
          <div className="alert alert-success">
            <CheckCircle2 size={18} /> Thank you—your report has been queued for admin review.
          </div>
        ) : (
          <form onSubmit={submitReport}>
            <div className="field">
              <label>Asset ID or Media URL (optional)</label>
              <input
                type="text"
                className="input"
                placeholder="Paste URL or leave blank"
                value={assetId}
                onChange={(e) => setAssetId(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Reason</label>
              <select className="select" value={reason} onChange={(e) => setReason(e.target.value)}>
                <option>Inappropriate or unauthorized content</option>
                <option>Copyright / trademark concern</option>
                <option>Technical playback issue</option>
              </select>
            </div>
            <div className="field">
              <label>Details</label>
              <textarea
                rows={3}
                className="textarea"
                placeholder="Describe the issue..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-gold">
              Submit Report
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
