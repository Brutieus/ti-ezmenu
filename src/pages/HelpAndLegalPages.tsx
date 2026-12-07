import React, { useEffect, useState } from 'react';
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
              <strong>Effective date:</strong> December 6, 2026 &nbsp;•&nbsp; <strong>Last updated:</strong> December 7,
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
                <strong>Paired TV screens:</strong> up to 2 screens per account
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
              {' '}
              &nbsp;•&nbsp;{' '}
              <Link to="/privacy/ko" lang="ko" hrefLang="ko" style={{ fontWeight: 700 }}>
                한국어
              </Link>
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

export function PrivacyKoPage() {
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.lang;
    root.lang = 'ko';
    return () => {
      root.lang = previous || 'en';
    };
  }, []);

  return (
    <div className="container" lang="ko" style={{ maxWidth: 820 }}>
      <div className="card" style={{ lineHeight: 1.7 }}>
        <h1 style={{ marginTop: 0, marginBottom: 6 }}>TI EZMenu 개인정보 처리방침</h1>
        <p style={{ color: 'var(--stone)', fontSize: '0.9rem', marginTop: 0 }}>
          <strong>시행일:</strong> 2026년 12월 6일 &nbsp;•&nbsp; <strong>최종 수정일:</strong> 2026년 12월 6일
        </p>
        <p style={{ color: 'var(--cream-muted)' }}>
          이 페이지는 영어 개인정보 처리방침의 한국어 번역입니다. 효력이 있는 정식 문서는{' '}
          <Link to="/privacy" hrefLang="en" style={{ fontWeight: 700 }}>
            영어 버전(/privacy)
          </Link>
          입니다.
        </p>
        <p style={{ color: 'var(--cream-muted)' }}>
          TI EZMenu(<code>tiezmenu.com</code> 및 TI EZMenu 삼성 TV 앱)는 미국 Wisconsin주 Oak Creek에서{' '}
          <strong>Totally Impressive</strong>라는 상호로 사업을 하는 <strong>Bradley Chappel</strong>이
          운영합니다(&ldquo;당사&rdquo;, &ldquo;저희&rdquo;). 문의:{' '}
          <a href="mailto:support@totallyimpressivemke.com" style={{ fontWeight: 700 }}>
            support@totallyimpressivemke.com
          </a>
          .
        </p>

        <h3>수집하는 정보</h3>
        <ul style={{ color: 'var(--cream-muted)', paddingLeft: 20 }}>
          <li>
            <strong>계정 정보:</strong> 이메일 주소, 안전하게 해시된 비밀번호(실제 비밀번호는 저장하지 않습니다),
            그리고 직접 추가하는 경우 이름, 전화번호, 백업용 복구 이메일 주소.
          </li>
          <li>
            <strong>선택하신 로그인 방법:</strong> 패스키 공개 키, 또는 Google이나 X로 로그인하는 경우 해당 계정의
            ID와 이메일.
          </li>
          <li>
            <strong>콘텐츠:</strong> 업로드하신 메뉴 이미지와 동영상, 그 이름, 그리고 스크린 이름 및 설정.
          </li>
          <li>
            <strong>TV 및 기기 정보:</strong> TV가 연결되면 해당 스크린에 대한 철회 가능한 액세스 토큰, 플랫폼(예:
            &ldquo;tizen&rdquo;), 앱 버전, 그리고 스크린이 마지막으로 접속한 시각을 저장합니다. TV 앱은 TV의
            일련번호, 광고 ID, 시청 활동을 읽거나 전송하지 않습니다.
          </li>
          <li>
            <strong>보안 및 서비스 로그:</strong> 로그인 시도, 요청 제한, 부정 이용 방지 및 계정 활동 로그를 위한
            IP 주소와 시각.
          </li>
        </ul>

        <h3>이용 목적</h3>
        <p style={{ color: 'var(--cream-muted)' }}>
          계정을 운영하고, 스크린에 메뉴를 표시하고, 계정 관련 이메일(인증, 비밀번호 재설정, 로그인 및 보안
          안내)을 보내며, 서비스를 안전하게 유지하고, 부정 이용을 방지하며, 지원 요청에 응답하기 위해
          사용합니다. 당사는 개인정보를 판매하거나 임대하지 않으며, 광고에 사용하지 않습니다. 앱에는 광고가
          없습니다.
        </p>

        <h3>콘텐츠 검토 및 관리</h3>
        <p style={{ color: 'var(--cream-muted)' }}>
          업로드하신 콘텐츠는 해당 계정에만 공개되며 다른 고객에게는 표시되지 않습니다. 서비스를 안전하고
          적법하게 유지하기 위해, TI EZMenu 직원과 자동화된 도구는 이미지, 동영상, 파일 이름, 스크린 이름을
          포함하여 플랫폼에 업로드된 모든 콘텐츠에 접근하고, 열람하며, 검토할 수 있습니다. 이는 콘텐츠 관리와
          안전, 신고나 부정 이용 의심 사례 조사, 이용약관 시행, 요청하신 문제 해결, 그리고 법령이 요구하는
          경우를 위한 것입니다. 이용약관을 위반하는 콘텐츠(예: 불법, 권리 침해, 성적으로 노골적인, 혐오 또는
          폭력적인 자료, 또는 악성코드)는 삭제하거나 비활성화할 수 있으며, 해당 계정을 정지할 수 있습니다.
          법령이 요구하는 경우, 불법 콘텐츠를 관할 당국에 신고할 수 있습니다.
        </p>

        <h3>당사를 대신하여 처리하는 자</h3>
        <ul style={{ color: 'var(--cream-muted)', paddingLeft: 20 }}>
          <li>
            <strong>Cloudflare</strong>는 웹사이트, API, 데이터베이스, 미디어 저장소를 호스팅하고, Turnstile 봇
            방지 검사를 제공합니다.
          </li>
          <li>
            <strong>Resend</strong>는 계정 관련 이메일을 발송합니다.
          </li>
          <li>
            <strong>Google</strong> 및 <strong>X</strong> — 해당 서비스로 로그인을 선택한 경우에만 해당합니다.
          </li>
        </ul>
        <p style={{ color: 'var(--cream-muted)' }}>
          당사는 서비스 운영을 위해 위 제공업체와만 정보를 공유하거나, 법령이 요구하는 경우에 공유합니다.
        </p>

        <h3>쿠키</h3>
        <p style={{ color: 'var(--cream-muted)' }}>
          웹사이트는 로그인 상태를 유지하기 위해 로그인 세션 쿠키 하나를 사용합니다. 광고 또는 추적 쿠키는
          사용하지 않습니다. TV 앱은 스크린 토큰과 재생목록 사본을 TV에 저장하여, 잠시 오프라인 상태에서도 계속
          동작할 수 있게 합니다.
        </p>

        <h3>보관 기간</h3>
        <p style={{ color: 'var(--cream-muted)' }}>
          계정이 유지되는 동안 보관합니다. 계정 설정(
          <Link to="/app/account" style={{ fontWeight: 700 }}>
            tiezmenu.com/app/account
          </Link>
          )에서 언제든지 업로드를 삭제하거나, TV 연결을 해제하거나, 계정과 업로드된 모든 미디어를 영구적으로
          삭제할 수 있습니다. 보안 로그는 최대 12개월간 보관한 뒤 삭제됩니다. 백업은 완전히 삭제되기까지 최대
          30일이 걸릴 수 있습니다.
        </p>

        <h3>귀하의 선택과 권리</h3>
        <p style={{ color: 'var(--cream-muted)' }}>
          계정 설정에서 정보를 열람하고 수정할 수 있으며,{' '}
          <a href="mailto:support@totallyimpressivemke.com" style={{ fontWeight: 700 }}>
            support@totallyimpressivemke.com
          </a>
          으로 이메일을 보내 데이터 사본, 정정 또는 삭제를 요청할 수 있습니다. 개인정보 관련 법률이 있는 주(예:
          California)의 거주자에게도 이러한 권리가 있으며, 당사는 그 권리를 행사하신다고 해서 달리 대우하지
          않습니다.
        </p>

        <h3>아동</h3>
        <p style={{ color: 'var(--cream-muted)' }}>
          TI EZMenu는 비즈니스용 도구이며 13세 미만 아동을 대상으로 하지 않습니다. 당사는 고의로 아동의 정보를
          수집하지 않습니다. 아동이 정보를 제공한 것으로 생각되시면 연락해 주시기 바랍니다. 해당 정보를
          삭제하겠습니다.
        </p>

        <h3>보안</h3>
        <p style={{ color: 'var(--cream-muted)' }}>
          비밀번호는 해시 처리되며, 연결은 HTTPS를 사용합니다. TV 액세스 토큰은 TV에서 로그아웃하거나 웹사이트에서
          연결을 해제하여 언제든지 철회할 수 있습니다.
        </p>

        <h3>변경</h3>
        <p style={{ color: 'var(--cream-muted)' }}>
          본 방침을 변경하는 경우 위의 날짜를 업데이트하며, 중요한 변경이 있을 때에는 계정 소유자에게 이메일을
          보냅니다.
        </p>

        <h3>문의</h3>
        <p style={{ color: 'var(--cream-muted)', marginBottom: 0 }}>
          <a href="mailto:support@totallyimpressivemke.com" style={{ fontWeight: 700 }}>
            support@totallyimpressivemke.com
          </a>{' '}
          — Bradley Chappel / Totally Impressive, 6631 Bobolink Rd., Racine, WI
        </p>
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
