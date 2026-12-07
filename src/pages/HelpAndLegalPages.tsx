import React, { useState } from 'react';
import { Link } from 'react-router-dom';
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
      <div className="card" style={{ lineHeight: 1.7 }}>
        {type === 'terms' ? (
          <>
            <h1 style={{ marginTop: 0, marginBottom: 6 }}>TI EZMenu Terms of Service</h1>
            <p style={{ color: 'var(--stone)', fontSize: '0.9rem', marginTop: 0 }}>
              <strong>Effective date:</strong> December 6, 2026 &nbsp;•&nbsp; <strong>Last updated:</strong> December 6,
              2026
            </p>
            <p style={{ color: 'var(--cream-muted)' }}>
              Welcome to <strong>TI EZMenu</strong> (<code>tiezmenu.com</code> and the TI EZMenu Smart TV app),
              operated by <strong>Bradley Chappel, doing business as Totally Impressive</strong>, Oak Creek, Wisconsin,
              USA (&ldquo;we&rdquo;, &ldquo;us&rdquo;). By creating an account or pairing a Smart TV or web display, you
              agree to these Terms of Service and our{' '}
              <Link to="/privacy" style={{ fontWeight: 700 }}>
                Privacy Policy
              </Link>
              . You agree to upload only menu images and promotional videos that you own or have permission to display
              publicly in your establishment.
            </p>

            <h3>Account &amp; Upload Limits</h3>
            <p style={{ color: 'var(--cream-muted)', marginBottom: 8 }}>
              Standard TI EZMenu accounts enforce the following limits:
            </p>
            <ul style={{ color: 'var(--cream-muted)', paddingLeft: 20 }}>
              <li>
                <strong>Paired TV screens:</strong> up to 4 screens per account
              </li>
              <li>
                <strong>Uploaded files:</strong> up to 100 files per account
              </li>
              <li>
                <strong>Total storage:</strong> up to 1 GB per account
              </li>
              <li>
                <strong>Image uploads:</strong> PNG or JPEG up to 10 MB per file (maximum 4096 px per side)
              </li>
              <li>
                <strong>Video uploads:</strong> H.264 MP4 up to 95 MB per file (maximum 1920×1080 or 1080×1920 at 30
                fps)
              </li>
            </ul>

            <h3>Acceptable Content</h3>
            <p style={{ color: 'var(--cream-muted)' }}>
              Illegal, infringing, deceptive, sexually explicit, hateful, violent, or harmful material—and any malware
              or abusive uploads—are strictly prohibited.
            </p>

            <h3>Content Review and Removal</h3>
            <p style={{ color: 'var(--cream-muted)' }}>
              TI EZMenu staff and automated tools may access, view, and review any uploaded content (including images,
              videos, file names, and screen names) for moderation, safety, abuse investigation, Terms enforcement,
              customer support, and legal compliance. We may remove or disable content, or suspend or terminate accounts,
              that violate these Terms, and we may report illegal content to the appropriate authorities when required by
              law.
            </p>

            <h3>Consumer TV Notice</h3>
            <p style={{ color: 'var(--cream-muted)' }}>
              Consumer Samsung Smart TVs are designed for general viewing and do not automatically launch third-party
              apps at power-on without user selection.
            </p>

            <h3>Contact</h3>
            <p style={{ color: 'var(--cream-muted)', marginBottom: 0 }}>
              Questions about these Terms? Email{' '}
              <a href="mailto:support@totallyimpressivemke.com" style={{ fontWeight: 700 }}>
                support@totallyimpressivemke.com
              </a>{' '}
              — Bradley Chappel / Totally Impressive, 6631 Bobolink Rd., Racine, WI.
            </p>
          </>
        ) : (
          <>
            <h1 style={{ marginTop: 0, marginBottom: 6 }}>TI EZMenu Privacy Policy</h1>
            <p style={{ color: 'var(--stone)', fontSize: '0.9rem', marginTop: 0 }}>
              <strong>Effective date:</strong> December 6, 2026 &nbsp;•&nbsp; <strong>Last updated:</strong> December 6,
              2026
            </p>
            <p style={{ color: 'var(--cream-muted)' }}>
              TI EZMenu (<code>tiezmenu.com</code> and the TI EZMenu Samsung TV app) is operated by{' '}
              <strong>Bradley Chappel, doing business as Totally Impressive</strong>, Oak Creek, Wisconsin, USA
              (&ldquo;we&rdquo;, &ldquo;us&rdquo;). Questions:{' '}
              <a href="mailto:support@totallyimpressivemke.com" style={{ fontWeight: 700 }}>
                support@totallyimpressivemke.com
              </a>
              .
            </p>

            <h3>What we collect</h3>
            <ul style={{ color: 'var(--cream-muted)', paddingLeft: 20 }}>
              <li>
                <strong>Account details:</strong> your email address, a securely hashed password (we never store your
                actual password), and, if you add them, your name, phone number and backup recovery email addresses.
              </li>
              <li>
                <strong>Sign-in methods you choose:</strong> passkey public keys, or the account ID and email from
                Google or X if you sign in with them.
              </li>
              <li>
                <strong>Your content:</strong> the menu images and videos you upload, their names, and your screen names
                and settings.
              </li>
              <li>
                <strong>TV and device information:</strong> when a TV is connected we store a revocable access token for
                that screen, the platform (for example &ldquo;tizen&rdquo;) and the app version, and when the screen
                last checked in. The TV app does not read or send your TV&apos;s serial number, advertising ID or
                viewing activity.
              </li>
              <li>
                <strong>Security and service logs:</strong> IP addresses and timestamps for sign-in attempts, rate
                limiting, abuse prevention and an account activity log.
              </li>
            </ul>

            <h3>How we use it</h3>
            <p style={{ color: 'var(--cream-muted)' }}>
              To run your account, show your menus on your screens, send account emails (verification, password reset,
              sign-in and security notices), keep the service secure, prevent abuse, and answer support requests. We do
              not sell or rent your personal information, and we do not use it for advertising. The app has no ads.
            </p>

            <h3>Content review and moderation</h3>
            <p style={{ color: 'var(--cream-muted)' }}>
              Your uploads are private to your account and are not shown to other customers. To keep the service safe
              and lawful, TI EZMenu staff and automated tools can access, view and review any content uploaded to the
              platform, including images, videos, file names and screen names. We do this for content moderation and
              safety, to investigate reports or suspected abuse, to enforce our Terms of Service, to troubleshoot
              problems you ask us to help with, and when required by law. We may remove or disable content, or suspend
              an account, that violates our Terms (for example illegal, infringing, sexually explicit, hateful or violent
              material, or malware). Where the law requires, we may report illegal content to the appropriate
              authorities.
            </p>

            <h3>Who processes it for us</h3>
            <ul style={{ color: 'var(--cream-muted)', paddingLeft: 20 }}>
              <li>
                <strong>Cloudflare</strong> hosts the website, API, database and media storage, and provides the
                Turnstile anti-bot check.
              </li>
              <li>
                <strong>Resend</strong> delivers our account emails.
              </li>
              <li>
                <strong>Google</strong> and <strong>X</strong>, only if you choose to sign in with them.
              </li>
            </ul>
            <p style={{ color: 'var(--cream-muted)' }}>
              We share information only with these providers to run the service, or when the law requires it.
            </p>

            <h3>Cookies</h3>
            <p style={{ color: 'var(--cream-muted)' }}>
              The website uses one sign-in session cookie to keep you logged in. We do not use advertising or tracking
              cookies. The TV app stores its screen token and a copy of your playlist on the TV so it can keep running
              briefly offline.
            </p>

            <h3>How long we keep it</h3>
            <p style={{ color: 'var(--cream-muted)' }}>
              While your account is open. You can delete any upload, disconnect any TV, or permanently delete your
              account and all uploaded media at any time from Account settings (
              <Link to="/app/account" style={{ fontWeight: 700 }}>
                tiezmenu.com/app/account
              </Link>
              ). Security logs are kept for up to 12 months and then deleted. Backups may take up to 30 days to clear.
            </p>

            <h3>Your choices and rights</h3>
            <p style={{ color: 'var(--cream-muted)' }}>
              You can view and update your information in Account settings, or email{' '}
              <a href="mailto:support@totallyimpressivemke.com" style={{ fontWeight: 700 }}>
                support@totallyimpressivemke.com
              </a>{' '}
              to ask for a copy of your data, a correction, or deletion. Residents of states with privacy laws (such as
              California) have these rights too, and we will not treat you differently for using them.
            </p>

            <h3>Children</h3>
            <p style={{ color: 'var(--cream-muted)' }}>
              TI EZMenu is a business tool and is not directed to children under 13. We do not knowingly collect
              children&apos;s information; if you believe a child gave us information, contact us and we will delete it.
            </p>

            <h3>Security</h3>
            <p style={{ color: 'var(--cream-muted)' }}>
              Passwords are hashed, connections use HTTPS, and TV access tokens can be revoked at any time by signing
              the TV out or disconnecting it on the website.
            </p>

            <h3>Changes</h3>
            <p style={{ color: 'var(--cream-muted)' }}>
              If we change this policy we will update the date above and, for significant changes, email account owners.
            </p>

            <h3>Contact</h3>
            <p style={{ color: 'var(--cream-muted)', marginBottom: 0 }}>
              <a href="mailto:support@totallyimpressivemke.com" style={{ fontWeight: 700 }}>
                support@totallyimpressivemke.com
              </a>{' '}
              — Bradley Chappel / Totally Impressive, 6631 Bobolink Rd., Racine, WI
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
