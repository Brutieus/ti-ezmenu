import QRCode from 'qrcode';
import {
  exitTizenApp,
  getPlatformName,
  isTizenPlatform,
  normalizeKeyEvent,
  registerSamsungRemoteKeys,
  setTvScreensaver,
  watchNetworkConnectivity,
} from './platform';

const APP_VERSION = '1.0.0';
const STORAGE_TOKEN_KEY = 'tiezmenu_tv_screen_token';
const STORAGE_MANIFEST_KEY = 'tiezmenu_tv_cached_manifest';

type ViewName =
  | 'welcome'
  | 'signin'
  | 'signup'
  | 'forgot'
  | 'check_email'
  | 'claim_screen'
  | 'loop'
  | 'static'
  | 'browse'
  | 'viewer';

interface ManifestItem {
  asset_id: string;
  name: string;
  kind: 'image' | 'video';
  mime: string;
  duration_seconds: number;
  url: string;
  version: number;
}

interface ManifestPayload {
  screen: {
    id: string;
    name: string;
    play_mode: 'loop' | 'browse' | 'static';
    rotation: number;
    fit_mode: 'contain' | 'cover';
    bg_color: string;
    crossfade: boolean;
    content_version: number;
  };
  poll_interval_seconds: number;
  items: ManifestItem[];
}

const stageEl = document.getElementById('tv-stage') as HTMLElement;
const appViewEl = document.getElementById('app-view') as HTMLElement;
const overlayEl = document.getElementById('overlay-bar') as HTMLElement;
const exitModalEl = document.getElementById('exit-modal') as HTMLElement;
const netBannerEl = document.getElementById('net-banner') as HTMLElement;

function getApiBase(): string {
  const attr = document.body.getAttribute('data-api-base') || '';
  return attr.replace(/\/$/, '');
}

function apiUrl(path: string): string {
  return getApiBase() + path;
}

// Shared TI EZMenu header lockup (slate TI + golden EZ + flowy Menu + mini TV icon above u)
function renderBrandTopbarHtml(badgeText: string): string {
  return (
    '<div class="tv-topbar">' +
    '  <div class="tv-logo-lockup">' +
    '    <span class="tv-logo-ti">TI</span>' +
    '    <span class="tv-logo-ez">EZ</span>' +
    '    <span class="tv-logo-menu">Menu' +
    '      <svg width="22" height="18" viewBox="0 0 24 19" fill="none" style="position:absolute;top:-11px;right:-3px;">' +
    '        <rect x="2" y="1.5" width="20" height="13" rx="2" fill="#FFFFFF" stroke="#4E5258" stroke-width="1.9"/>' +
    '        <line x1="5.5" y1="5.5" x2="12.5" y2="5.5" stroke="#E5B526" stroke-width="1.8" stroke-linecap="round"/>' +
    '        <line x1="5.5" y1="8.5" x2="11" y2="8.5" stroke="#4E5258" stroke-width="1.5" stroke-linecap="round"/>' +
    '        <line x1="5.5" y1="11.2" x2="12.5" y2="11.2" stroke="#4E5258" stroke-width="1.5" stroke-linecap="round"/>' +
    '        <rect x="14.8" y="4.8" width="4" height="6.8" rx="0.8" fill="#E5B526"/>' +
    '        <path d="M9 17.5L10.5 14.5M15 17.5L13.5 14.5M7.5 17.5H16.5" stroke="#4E5258" stroke-width="1.6" stroke-linecap="round"/>' +
    '      </svg>' +
    '    </span>' +
    '  </div>' +
    '  <span class="brand-pill" style="margin-bottom:0;">' +
    escapeHtml(badgeText) +
    '</span>' +
    '</div>'
  );
}

// Deterministic synchronous SVG QR renderer using QRCode.create() matrix (never collapses to 0x0!)
function renderQrInto(container: HTMLElement, text: string): void {
  try {
    const qr = (QRCode as any).create(text, { errorCorrectionLevel: 'M' });
    const size: number = qr.modules.size;
    const data: Uint8Array | boolean[] = qr.modules.data;
    const margin = 2;
    const total = size + margin * 2;

    let rects = '';
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (data[r * size + c]) {
          rects += '<rect x="' + (c + margin) + '" y="' + (r + margin) + '" width="1" height="1" fill="#1C1F23"/>';
        }
      }
    }

    container.innerHTML =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
      total +
      ' ' +
      total +
      '" width="100%" height="100%" shape-rendering="crispEdges" style="display:block;width:100%;height:100%;">' +
      '<rect width="' +
      total +
      '" height="' +
      total +
      '" fill="#FFFFFF"/>' +
      rects +
      '</svg>';
  } catch {
    container.innerHTML = '<div style="padding:20px;color:#b91c1c;font-size:14px;">QR Error</div>';
  }
}

// ============================================================================
// Player State
// ============================================================================
let currentView: ViewName = 'welcome';
let screenToken: string | null = null;
let manifest: ManifestPayload | null = null;
let manifestEtag: string | null = null;

// Timers
let devicePollTimer: number | null = null;
let emailVerifyPollTimer: number | null = null;
let manifestPollTimer: number | null = null;
let heartbeatTimer: number | null = null;
let slideTimer: number | null = null;
let overlayHideTimer: number | null = null;

// Pairing / TV Auth state
let pairingData: {
  device_code: string;
  user_code: string;
  verification_uri: string;
  verification_uri_complete: string;
  interval: number;
} | null = null;

let tvPollToken: string | null = null;
let tvAccountToken: string | null = null;
let claimableScreens: { id: string; name: string; play_mode: string }[] = [];
let claimScreenLimit = 2;

// Playback state
let currentSlideIndex = 0;
let isPaused = false;
let overlayVisible = false;
let exitModalVisible = false;
let activeVideoEl: HTMLVideoElement | null = null;

// Focus management
let focusIndex = 0;

function getFocusableElements(): HTMLElement[] {
  const scope = exitModalVisible ? exitModalEl : overlayVisible ? overlayEl : appViewEl;
  const list = scope.querySelectorAll('.tv-focusable');
  const arr: HTMLElement[] = [];
  for (let i = 0; i < list.length; i++) {
    const el = list[i] as HTMLElement;
    if (!(el as HTMLButtonElement).disabled) {
      arr.push(el);
    }
  }
  return arr;
}

function applyFocus(idx: number): void {
  const els = getFocusableElements();
  if (els.length === 0) return;
  const clamped = ((idx % els.length) + els.length) % els.length;
  focusIndex = clamped;
  for (let i = 0; i < els.length; i++) {
    els[i].classList.toggle('tv-focused', i === clamped);
  }
  const target = els[clamped];
  if (target.tagName !== 'INPUT') {
    target.focus();
  } else if (document.activeElement && document.activeElement !== document.body) {
    (document.activeElement as HTMLElement).blur();
  }
}

function clearAllTimers(): void {
  if (devicePollTimer) window.clearTimeout(devicePollTimer);
  if (emailVerifyPollTimer) window.clearTimeout(emailVerifyPollTimer);
  if (slideTimer) window.clearTimeout(slideTimer);
  devicePollTimer = null;
  emailVerifyPollTimer = null;
  slideTimer = null;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ============================================================================
// HTTP Helpers (ES2015 Promise + fetch)
// ============================================================================
function postJson(path: string, body: Record<string, unknown>, bearer?: string): Promise<{ status: number; data: any }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (bearer) headers.Authorization = 'Bearer ' + bearer;
  return fetch(apiUrl(path), {
    method: 'POST',
    headers: headers,
    body: JSON.stringify(body),
  }).then(function (res) {
    return res
      .json()
      .catch(function () {
        return {};
      })
      .then(function (data) {
        return { status: res.status, data: data };
      });
  });
}

// ============================================================================
// Welcome & QR Pairing Screen
// ============================================================================
function showWelcomeScreen(): void {
  clearAllTimers();
  hideOverlay();
  currentView = 'welcome';
  setTvScreensaver(false);
  stageEl.style.background = '#F8F9FB';
  appViewEl.className = 'app-view';

  appViewEl.innerHTML =
    '<div class="auth-shell">' +
    renderBrandTopbarHtml('Smart TV & Web Player') +
    '  <div class="welcome-grid">' +
    '    <div class="qr-panel">' +
    '      <span class="brand-pill">Scan QR Code with Phone</span>' +
    '      <div id="qr-container" class="qr-box"></div>' +
    '      <div id="pair-code-text" class="pair-code">---- ----</div>' +
    '      <p class="tv-sub" style="margin-bottom:0;">Scan QR or visit <strong id="verify-uri-text" style="color:#1C1F23;">tiezmenu.com/activate</strong></p>' +
    '    </div>' +
    '    <div class="action-panel">' +
    '      <h1 class="tv-h1">Pair This Display</h1>' +
    '      <p class="tv-sub">Scan the QR code with your phone to pair in seconds (supports Passkey fingerprint, Google, X, or Email), or sign in directly using your TV remote below.</p>' +
    '      <button type="button" id="btn-tv-signin" class="tv-btn tv-btn-primary tv-focusable">Sign in with Email</button>' +
    '      <button type="button" id="btn-tv-signup" class="tv-btn tv-focusable">Create Free Account</button>' +
    '      <button type="button" id="btn-refresh-qr" class="tv-btn tv-focusable">Refresh Pairing Code</button>' +
    '      <p style="margin:14px 0 0;font-size:15px;color:#6B7280;">Support: <strong style="color:#1C1F23;">support@totallyimpressivemke.com</strong></p>' +
    '      <p style="margin:6px 0 0;font-size:14px;color:#6B7280;">' +
    '        <a href="' + escapeHtml(apiUrl('/terms')) + '" target="_blank" rel="noreferrer" style="color:#1C1F23;font-weight:700;text-decoration:underline;">Terms of Service</a> (tiezmenu.com/terms) &bull; ' +
    '        <a href="' + escapeHtml(apiUrl('/privacy')) + '" target="_blank" rel="noreferrer" style="color:#1C1F23;font-weight:700;text-decoration:underline;">Privacy Policy</a> (tiezmenu.com/privacy)' +
    '      </p>' +
    '    </div>' +
    '  </div>' +
    '</div>';

  // Render immediate placeholder QR to /activate while fetching unique code
  const fallbackActivateUrl = (getApiBase() || window.location.origin) + '/activate';
  renderQrInto(document.getElementById('qr-container')!, fallbackActivateUrl);

  document.getElementById('btn-refresh-qr')!.addEventListener('click', function () {
    requestNewDeviceCode();
  });
  document.getElementById('btn-tv-signin')!.addEventListener('click', function () {
    showEmailAuthForm('signin');
  });
  document.getElementById('btn-tv-signup')!.addEventListener('click', function () {
    showEmailAuthForm('signup');
  });

  applyFocus(0);
  requestNewDeviceCode();
}

function requestNewDeviceCode(): void {
  if (devicePollTimer) window.clearTimeout(devicePollTimer);
  postJson('/api/device/code', { platform: getPlatformName(), app_version: APP_VERSION })
    .then(function (res) {
      if (currentView !== 'welcome' || res.status >= 400) return;
      pairingData = res.data;
      const codeEl = document.getElementById('pair-code-text');
      const uriEl = document.getElementById('verify-uri-text');
      const qrBox = document.getElementById('qr-container');
      if (codeEl && pairingData) codeEl.textContent = pairingData.user_code;
      if (uriEl && pairingData) uriEl.textContent = pairingData.verification_uri.replace(/^https?:\/\//, '');
      if (qrBox && pairingData) renderQrInto(qrBox, pairingData.verification_uri_complete);
      scheduleDevicePoll((pairingData?.interval || 5) * 1000);
    })
    .catch(function () {
      if (currentView === 'welcome') {
        devicePollTimer = window.setTimeout(requestNewDeviceCode, 6000);
      }
    });
}

function scheduleDevicePoll(delayMs: number): void {
  if (devicePollTimer) window.clearTimeout(devicePollTimer);
  devicePollTimer = window.setTimeout(function () {
    if (currentView !== 'welcome' || !pairingData) return;
    postJson('/api/device/token', { device_code: pairingData.device_code })
      .then(function (res) {
        if (currentView !== 'welcome') return;
        if (res.status === 200 && res.data.access_token) {
          saveScreenTokenAndStart(res.data.access_token);
          return;
        }
        const err = res.data?.error;
        if (err === 'slow_down') {
          const nextSec = res.data.interval || (pairingData ? pairingData.interval + 2 : 7);
          if (pairingData) pairingData.interval = nextSec;
          scheduleDevicePoll(nextSec * 1000);
        } else if (err === 'expired_token' || err === 'access_denied') {
          requestNewDeviceCode();
        } else {
          scheduleDevicePoll((pairingData?.interval || 5) * 1000);
        }
      })
      .catch(function () {
        scheduleDevicePoll((pairingData?.interval || 5) * 1000);
      });
  }, delayMs);
}

const EYE_SVG =
  '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
const EYE_OFF_SVG =
  '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>';

function bindPasswordToggle(): void {
  const input = document.getElementById('tv-pw-input') as HTMLInputElement | null;
  const btn = document.getElementById('btn-tv-toggle-pw') as HTMLButtonElement | null;
  if (!input || !btn) return;
  btn.addEventListener('click', function () {
    const showing = input.type === 'text';
    input.type = showing ? 'password' : 'text';
    btn.setAttribute('aria-pressed', showing ? 'false' : 'true');
    btn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
    btn.innerHTML = showing ? EYE_SVG : EYE_OFF_SVG;
  });
}

// ============================================================================
// In-TV Email Sign-In & Sign-Up (Samsung IME Native Inputs — Seller Office 5.6(a))
// ============================================================================
function showEmailAuthForm(mode: 'signin' | 'signup', errorMsg?: string): void {
  clearAllTimers();
  currentView = mode;
  setTvScreensaver(false);
  stageEl.style.background = '#F8F9FB';

  const isSignup = mode === 'signup';
  appViewEl.innerHTML =
    '<div class="auth-shell">' +
    renderBrandTopbarHtml(isSignup ? 'Create Account on TV' : 'Sign In on TV') +
    '  <div class="form-card">' +
    '    <h1 class="tv-h1">' + (isSignup ? 'Create Free Account' : 'Sign In with Email') + '</h1>' +
    (errorMsg ? '<div class="tv-error">' + escapeHtml(errorMsg) + '</div>' : '') +
    (isSignup
      ? '    <label class="tv-label" for="tv-name-input">Your Name or Restaurant Name (required)</label>' +
        '    <input id="tv-name-input" type="text" class="tv-input tv-focusable" placeholder="e.g. Oak & Ember Grill" maxlength="100" autocomplete="off" />'
      : '') +
    '    <label class="tv-label" for="tv-email-input">Email Address (Press OK to open TV keyboard)</label>' +
    '    <input id="tv-email-input" type="email" class="tv-input tv-focusable" placeholder="owner@restaurant.com" autocomplete="off" />' +
    '    <label class="tv-label" for="tv-pw-input">Password ' + (isSignup ? '(10+ characters)' : '') + '</label>' +
    '    <div class="tv-pw-row">' +
    '      <input id="tv-pw-input" type="password" class="tv-input tv-focusable" placeholder="••••••••••" />' +
    '      <button type="button" id="btn-tv-toggle-pw" class="tv-pw-toggle tv-focusable" aria-label="Show password" aria-pressed="false">' +
    EYE_SVG +
    '      </button>' +
    '    </div>' +
    '    <button type="button" id="btn-tv-submit" class="tv-btn tv-btn-primary tv-focusable">' +
    (isSignup ? 'Create Account & Send Verification Email' : 'Sign In') +
    '    </button>' +
    (!isSignup
      ? '<button type="button" id="btn-tv-forgot" class="tv-btn tv-focusable">Forgot Password?</button>'
      : '') +
    '    <button type="button" id="btn-tv-back" class="tv-btn tv-focusable">Back to QR Pairing</button>' +
    (isSignup
      ? '    <p style="margin:12px 0 0;font-size:14px;color:#6B7280;">By creating an account, you agree to the ' +
        '<a href="' + escapeHtml(apiUrl('/terms')) + '" target="_blank" rel="noreferrer" style="color:#1C1F23;font-weight:700;text-decoration:underline;">Terms</a> (tiezmenu.com/terms) and ' +
        '<a href="' + escapeHtml(apiUrl('/privacy')) + '" target="_blank" rel="noreferrer" style="color:#1C1F23;font-weight:700;text-decoration:underline;">Privacy Policy</a> (tiezmenu.com/privacy).</p>'
      : '') +
    '  </div>' +
    '</div>';

  document.getElementById('btn-tv-submit')!.addEventListener('click', function () {
    const nameEl = document.getElementById('tv-name-input') as HTMLInputElement | null;
    const nameVal = nameEl ? (nameEl.value || '').trim() : '';
    const emailVal = ((document.getElementById('tv-email-input') as HTMLInputElement).value || '').trim();
    const pwVal = (document.getElementById('tv-pw-input') as HTMLInputElement).value || '';
    if (isSignup && !nameVal) {
      showEmailAuthForm(mode, 'Please enter your name or restaurant name.');
      return;
    }
    if (isSignup && nameVal.length > 100) {
      showEmailAuthForm(mode, 'Name or restaurant name must be 100 characters or fewer.');
      return;
    }
    if (!emailVal || !pwVal) {
      showEmailAuthForm(mode, 'Please enter both your email address and password.');
      return;
    }
    if (isSignup && pwVal.length < 10) {
      showEmailAuthForm(mode, 'Password must be at least 10 characters long.');
      return;
    }

    const endpoint = isSignup ? '/api/auth/signup' : '/api/auth/login';
    const payload: { email: string; password: string; client: 'tv'; full_name?: string } = {
      email: emailVal,
      password: pwVal,
      client: 'tv',
    };
    if (isSignup) payload.full_name = nameVal;
    postJson(endpoint, payload)
      .then(function (res) {
        if (res.status >= 400) {
          showEmailAuthForm(mode, res.data?.error || 'Authentication failed.');
          return;
        }
        if (res.data.poll_token) {
          tvPollToken = res.data.poll_token;
          showCheckEmailScreen(emailVal, res.data.interval_seconds || 4);
          return;
        }
        if (res.data.account_token) {
          tvAccountToken = res.data.account_token;
          claimableScreens = res.data.screens || [];
          claimScreenLimit = res.data.screen_limit || 2;
          showClaimScreen();
        }
      })
      .catch(function () {
        showEmailAuthForm(mode, 'Network error contacting TI EZMenu.');
      });
  });

  const forgotBtn = document.getElementById('btn-tv-forgot');
  if (forgotBtn) {
    forgotBtn.addEventListener('click', function () {
      showForgotPasswordQr();
    });
  }

  document.getElementById('btn-tv-back')!.addEventListener('click', function () {
    showWelcomeScreen();
  });

  bindPasswordToggle();
  applyFocus(0);
}

// Forgot password on TV shows message + QR to website (exact Build Plan rule)
function showForgotPasswordQr(): void {
  currentView = 'forgot';
  const resetUrl = (getApiBase() || window.location.origin) + '/login';
  appViewEl.innerHTML =
    '<div class="auth-shell">' +
    renderBrandTopbarHtml('Password Recovery') +
    '  <div class="form-card" style="text-align:center;">' +
    '    <h1 class="tv-h1">Reset Password on Phone or PC</h1>' +
    '    <p class="tv-sub">Scan this QR code or visit <strong>tiezmenu.com/login</strong> and choose "Forgot password?" to reset via your primary or backup email.</p>' +
    '    <div id="forgot-qr" class="qr-box" style="margin:0 auto 24px;"></div>' +
    '    <button type="button" id="btn-forgot-back" class="tv-btn tv-btn-primary tv-focusable" style="text-align:center;">Back to Sign In</button>' +
    '  </div>' +
    '</div>';

  renderQrInto(document.getElementById('forgot-qr')!, resetUrl);
  document.getElementById('btn-forgot-back')!.addEventListener('click', function () {
    showEmailAuthForm('signin');
  });
  applyFocus(0);
}

// Check Your Email polling screen
function showCheckEmailScreen(emailAddr: string, intervalSec: number, notice?: string): void {
  clearAllTimers();
  currentView = 'check_email';

  appViewEl.innerHTML =
    '<div class="auth-shell">' +
    renderBrandTopbarHtml('Waiting for Verification') +
    '  <div class="form-card">' +
    '    <h1 class="tv-h1">Check Your Email</h1>' +
    '    <p class="tv-sub">We sent a verification link to <strong>' + escapeHtml(emailAddr) + '</strong>. Open it on your phone or computer—this TV will continue automatically as soon as you click it.</p>' +
    (notice ? '<p style="color:#15803d;font-weight:700;margin-bottom:18px;">' + escapeHtml(notice) + '</p>' : '') +
    '    <button type="button" id="btn-tv-resend" class="tv-btn tv-btn-primary tv-focusable">Resend Verification Email</button>' +
    '    <button type="button" id="btn-tv-diff-email" class="tv-btn tv-focusable">Use a Different Email</button>' +
    '  </div>' +
    '</div>';

  document.getElementById('btn-tv-resend')!.addEventListener('click', function () {
    if (!tvPollToken) return;
    postJson('/api/auth/tv/resend-verification', { poll_token: tvPollToken }).then(function () {
      showCheckEmailScreen(emailAddr, intervalSec, 'Verification email resent!');
    });
  });

  document.getElementById('btn-tv-diff-email')!.addEventListener('click', function () {
    tvPollToken = null;
    showEmailAuthForm('signup');
  });

  applyFocus(0);

  function pollVerify(): void {
    if (currentView !== 'check_email' || !tvPollToken) return;
    postJson('/api/auth/tv/verification-status', { poll_token: tvPollToken })
      .then(function (res) {
        if (currentView !== 'check_email') return;
        if (res.data?.status === 'verified' && res.data.account_token) {
          tvAccountToken = res.data.account_token;
          claimableScreens = res.data.screens || [];
          claimScreenLimit = res.data.screen_limit || 2;
          showClaimScreen();
          return;
        }
        if (res.status === 410) {
          showEmailAuthForm('signin', 'Verification session timed out. Please sign in again.');
          return;
        }
        emailVerifyPollTimer = window.setTimeout(pollVerify, intervalSec * 1000);
      })
      .catch(function () {
        emailVerifyPollTimer = window.setTimeout(pollVerify, intervalSec * 1000);
      });
  }

  emailVerifyPollTimer = window.setTimeout(pollVerify, intervalSec * 1000);
}

// Name This Screen / Pick Existing Screen
function showClaimScreen(errMsg?: string): void {
  clearAllTimers();
  currentView = 'claim_screen';
  const canCreateNew = claimableScreens.length < claimScreenLimit;

  let buttonsHtml = '';
  for (let i = 0; i < claimableScreens.length; i++) {
    const s = claimableScreens[i];
    buttonsHtml +=
      '<button type="button" data-screen-id="' +
      escapeHtml(s.id) +
      '" class="tv-btn tv-focusable">Use Existing Screen: ' +
      escapeHtml(s.name) +
      '</button>';
  }

  appViewEl.innerHTML =
    '<div class="auth-shell">' +
    renderBrandTopbarHtml('Select Screen (' + claimableScreens.length + '/' + claimScreenLimit + ')') +
    '  <div class="form-card">' +
    '    <h1 class="tv-h1">Name This Screen</h1>' +
    (errMsg ? '<div class="tv-error">' + escapeHtml(errMsg) + '</div>' : '') +
    buttonsHtml +
    (canCreateNew
      ? '<label class="tv-label" for="tv-new-screen-name" style="margin-top:14px;">Or Add a New Screen</label>' +
        '<input id="tv-new-screen-name" type="text" class="tv-input tv-focusable" value="Menu TV ' +
        (claimableScreens.length + 1) +
        '" />' +
        '<button type="button" id="btn-claim-new" class="tv-btn tv-btn-primary tv-focusable">Create & Start Playback</button>'
      : '<p class="tv-sub" style="color:#b45309;font-weight:600;">Maximum of ' +
        claimScreenLimit +
        ' screens reached. Choose one of your existing screens above.</p>') +
    '    <button type="button" id="btn-claim-back" class="tv-btn tv-focusable">Back</button>' +
    '  </div>' +
    '</div>';

  const existingBtns = appViewEl.querySelectorAll('[data-screen-id]');
  for (let i = 0; i < existingBtns.length; i++) {
    existingBtns[i].addEventListener('click', function (this: HTMLElement) {
      const sid = this.getAttribute('data-screen-id') || '';
      claimScreenRequest({ screen_id: sid });
    });
  }

  const newBtn = document.getElementById('btn-claim-new');
  if (newBtn) {
    newBtn.addEventListener('click', function () {
      const nameInput = document.getElementById('tv-new-screen-name') as HTMLInputElement;
      claimScreenRequest({ screen_name: (nameInput.value || 'Menu TV').trim() });
    });
  }

  document.getElementById('btn-claim-back')!.addEventListener('click', function () {
    showWelcomeScreen();
  });

  applyFocus(0);
}

function claimScreenRequest(opts: { screen_id?: string; screen_name?: string }): void {
  if (!tvAccountToken) {
    showWelcomeScreen();
    return;
  }
  postJson('/api/auth/tv/claim-screen', {
    account_token: tvAccountToken,
    screen_id: opts.screen_id,
    screen_name: opts.screen_name,
    platform: getPlatformName(),
    app_version: APP_VERSION,
  }).then(function (res) {
    if (res.status >= 400 || !res.data?.screen_token) {
      showClaimScreen(res.data?.error || 'Could not claim screen.');
      return;
    }
    tvAccountToken = null;
    saveScreenTokenAndStart(res.data.screen_token);
  });
}

// ============================================================================
// Screen Token Persistence & Manifest Sync
// ============================================================================
function saveScreenTokenAndStart(token: string): void {
  screenToken = token;
  try {
    localStorage.setItem(STORAGE_TOKEN_KEY, token);
  } catch {
    // ignore storage errors
  }
  manifestEtag = null;
  fetchManifestAndRender(true);
  startBackgroundLoops();
}

function clearTokenAndReturnToPairing(): void {
  screenToken = null;
  manifest = null;
  manifestEtag = null;
  if (manifestPollTimer) window.clearInterval(manifestPollTimer);
  if (heartbeatTimer) window.clearInterval(heartbeatTimer);
  manifestPollTimer = null;
  heartbeatTimer = null;
  try {
    localStorage.removeItem(STORAGE_TOKEN_KEY);
    localStorage.removeItem(STORAGE_MANIFEST_KEY);
  } catch {
    // ignore
  }
  showWelcomeScreen();
}

function startBackgroundLoops(): void {
  if (manifestPollTimer) window.clearInterval(manifestPollTimer);
  if (heartbeatTimer) window.clearInterval(heartbeatTimer);

  manifestPollTimer = window.setInterval(function () {
    fetchManifestAndRender(false);
  }, 30_000);

  heartbeatTimer = window.setInterval(function () {
    if (!screenToken) return;
    postJson('/api/tv/heartbeat', { platform: getPlatformName(), app_version: APP_VERSION }, screenToken).then(
      function (res) {
        if (res.status === 401) {
          clearTokenAndReturnToPairing();
        }
      }
    );
  }, 60_000);
}

function fetchManifestAndRender(initialBoot: boolean): void {
  if (!screenToken) {
    showWelcomeScreen();
    return;
  }

  const headers: Record<string, string> = {
    Authorization: 'Bearer ' + screenToken,
  };
  if (manifestEtag) {
    headers['If-None-Match'] = manifestEtag;
  }

  fetch(apiUrl('/api/tv/manifest'), { method: 'GET', headers: headers })
    .then(function (res) {
      netBannerEl.classList.add('hidden');
      if (res.status === 401) {
        clearTokenAndReturnToPairing();
        return null;
      }
      if (res.status === 304) {
        return null;
      }
      if (!res.ok) throw new Error('Manifest HTTP ' + res.status);
      const nextEtag = res.headers.get('ETag');
      if (nextEtag) manifestEtag = nextEtag;
      return res.json();
    })
    .then(function (data: ManifestPayload | null) {
      if (!data) return;
      const prevView = currentView;
      const prevAssetId =
        manifest && manifest.items[currentSlideIndex] ? manifest.items[currentSlideIndex].asset_id : null;
      manifest = data;
      try {
        localStorage.setItem(STORAGE_MANIFEST_KEY, JSON.stringify(data));
      } catch {
        // ignore
      }
      // If user is already viewing a fullscreen menu in Browse mode, keep them on that menu instead of kicking back to the grid
      if (prevView === 'viewer' && data.screen.play_mode === 'browse' && data.items.length > 0) {
        let keepIdx = 0;
        if (prevAssetId) {
          for (let i = 0; i < data.items.length; i++) {
            if (data.items[i].asset_id === prevAssetId) {
              keepIdx = i;
              break;
            }
          }
        }
        applyRotationClass();
        openFullscreenViewer(keepIdx);
        return;
      }
      currentSlideIndex = 0;
      renderManifestView();
    })
    .catch(function () {
      netBannerEl.classList.remove('hidden');
      if (initialBoot && !manifest) {
        try {
          const cached = localStorage.getItem(STORAGE_MANIFEST_KEY);
          if (cached) {
            manifest = JSON.parse(cached);
            renderManifestView();
            return;
          }
        } catch {
          // ignore
        }
      }
    });
}

// ============================================================================
// Playback Views: Loop Mode, Browse Grid Mode, Fullscreen Viewer & Overlay
// ============================================================================
function applyRotationClass(): void {
  const rot = manifest?.screen.rotation || 0;
  if (rot === 90) appViewEl.className = 'app-view rotated-90';
  else if (rot === 270) appViewEl.className = 'app-view rotated-270';
  else appViewEl.className = 'app-view';
}

function renderManifestView(): void {
  if (!manifest) return;
  hideOverlay();
  applyRotationClass();

  if (manifest.items.length === 0) {
    setTvScreensaver(false);
    stageEl.style.background = '#F8F9FB';
    currentView = 'browse';
    appViewEl.innerHTML =
      '<div class="auth-shell">' +
      renderBrandTopbarHtml('Paired Screen: ' + manifest.screen.name) +
      '  <div class="form-card" style="text-align:center;">' +
      '    <h1 class="tv-h1">Ready for Your Menus</h1>' +
      '    <p class="tv-sub">This TV is paired and online! Upload menu images or videos at <strong>tiezmenu.com</strong> and assign them to <strong>' +
      escapeHtml(manifest.screen.name) +
      '</strong>—they will appear here automatically.</p>' +
      '    <button type="button" id="btn-empty-signout" class="tv-btn tv-focusable" style="text-align:center;">Sign Out of This TV</button>' +
      '  </div>' +
      '</div>';

    document.getElementById('btn-empty-signout')!.addEventListener('click', signOutOfTv);
    applyFocus(0);
    return;
  }

  if (manifest.screen.play_mode === 'browse') {
    showBrowseGrid();
  } else if (manifest.screen.play_mode === 'static') {
    startStaticMode();
  } else {
    startLoopMode(0);
  }
}

function startStaticMode(): void {
  if (!manifest || manifest.items.length === 0) return;
  currentView = 'static';
  isPaused = false;
  // Always display only the top image (or top item if no images exist), with no auto-advance or crossfade
  let topIdx = 0;
  for (let i = 0; i < manifest.items.length; i++) {
    if (manifest.items[i].kind === 'image') {
      topIdx = i;
      break;
    }
  }
  currentSlideIndex = topIdx;
  stageEl.style.background = manifest.screen.bg_color || '#0d0b09';
  setTvScreensaver(true);

  appViewEl.innerHTML = '<div id="playback-stage" class="playback-stage"></div>';
  mountSlide(currentSlideIndex, false);
}

function showBrowseGrid(): void {
  if (!manifest) return;
  if (slideTimer) window.clearTimeout(slideTimer);
  activeVideoEl = null;
  hideOverlay();
  currentView = 'browse';
  setTvScreensaver(false);
  stageEl.style.background = '#F8F9FB';
  applyRotationClass();

  let tiles = '';
  for (let i = 0; i < manifest.items.length; i++) {
    const it = manifest.items[i];
    const mediaThumb =
      it.kind === 'image'
        ? '<img src="' + escapeHtml(it.url) + '" alt="' + escapeHtml(it.name) + '" />'
        : '<video src="' + escapeHtml(it.url) + '" muted preload="metadata"></video>';
    tiles +=
      '<div class="browse-tile tv-focusable" tabindex="0" data-idx="' +
      i +
      '">' +
      '  <div class="browse-thumb">' +
      mediaThumb +
      '</div>' +
      '  <div class="browse-caption">' +
      escapeHtml(it.name) +
      '</div>' +
      '</div>';
  }

  tiles +=
    '<div class="browse-tile tv-focusable" tabindex="0" id="tile-signout">' +
    '  <div class="browse-thumb" style="background:#FFF8E1;"><span style="font-size:22px;color:#9A6B00;font-weight:800;">TV Settings</span></div>' +
    '  <div class="browse-caption">Sign Out of This TV</div>' +
    '</div>';

  appViewEl.innerHTML =
    '<div class="browse-shell">' +
    renderBrandTopbarHtml('Browse Mode • ' + manifest.screen.name) +
    '  <div class="browse-header">' +
    '    <h1 class="tv-h1" style="margin-bottom:0;">' +
    escapeHtml(manifest.screen.name) +
    '</h1>' +
    '    <div style="font-size:18px;color:#4B5563;font-weight:600;">Select a menu and press OK for Fullscreen</div>' +
    '  </div>' +
    '  <div class="browse-grid">' +
    tiles +
    '</div>' +
    '</div>';

  const itemTiles = appViewEl.querySelectorAll('[data-idx]');
  for (let i = 0; i < itemTiles.length; i++) {
    itemTiles[i].addEventListener('click', function (this: HTMLElement) {
      const idx = Number(this.getAttribute('data-idx') || 0);
      openFullscreenViewer(idx);
    });
  }

  document.getElementById('tile-signout')!.addEventListener('click', signOutOfTv);
  applyFocus(currentSlideIndex);
}

function openFullscreenViewer(index: number): void {
  if (!manifest || manifest.items.length === 0) return;
  if (slideTimer) {
    window.clearTimeout(slideTimer);
    slideTimer = null;
  }
  currentView = 'viewer';
  isPaused = false;
  currentSlideIndex = ((index % manifest.items.length) + manifest.items.length) % manifest.items.length;
  stageEl.style.background = manifest.screen.bg_color || '#0d0b09';
  setTvScreensaver(true);

  appViewEl.innerHTML = '<div id="playback-stage" class="playback-stage"></div>';
  mountSlide(currentSlideIndex, false);
}

function startLoopMode(startIndex: number): void {
  if (!manifest || manifest.items.length === 0) return;
  currentView = 'loop';
  isPaused = false;
  currentSlideIndex = ((startIndex % manifest.items.length) + manifest.items.length) % manifest.items.length;
  stageEl.style.background = manifest.screen.bg_color || '#0d0b09';
  setTvScreensaver(true);

  appViewEl.innerHTML = '<div id="playback-stage" class="playback-stage"></div>';
  mountSlide(currentSlideIndex, true);
}

function mountSlide(index: number, autoAdvance: boolean): void {
  if (!manifest || manifest.items.length === 0) return;
  if (slideTimer) window.clearTimeout(slideTimer);
  slideTimer = null;
  activeVideoEl = null;

  const container = document.getElementById('playback-stage');
  if (!container) return;

  const item = manifest.items[index];
  const fitClass = manifest.screen.fit_mode === 'cover' ? 'slide-media-cover' : 'slide-media-contain';
  const useFade = manifest.screen.crossfade;

  const prevLayers = container.querySelectorAll('.slide-layer');
  const layer = document.createElement('div');
  layer.className = 'slide-layer' + (useFade ? ' crossfade fade-out' : '');
  layer.style.background = manifest.screen.bg_color || '#0d0b09';

  const shouldAutoAdvance =
    autoAdvance && currentView === 'loop' && manifest.screen.play_mode === 'loop' && !isPaused;

  const advanceNext = function () {
    if (!manifest || manifest.items.length === 0) return;
    if (isPaused || currentView !== 'loop' || manifest.screen.play_mode !== 'loop') return;
    currentSlideIndex = (index + 1) % manifest.items.length;
    mountSlide(currentSlideIndex, true);
  };

  if (item.kind === 'image') {
    const img = document.createElement('img');
    img.className = fitClass;
    img.alt = item.name;
    img.onload = function () {
      if (useFade) {
        window.requestAnimationFrame(function () {
          layer.classList.remove('fade-out');
        });
      }
      cleanupOldLayers(prevLayers, useFade ? 700 : 0);
      if (shouldAutoAdvance) {
        const durMs = Math.max(3, item.duration_seconds || 10) * 1000;
        slideTimer = window.setTimeout(advanceNext, durMs);
      }
    };
    img.onerror = function () {
      cleanupOldLayers(prevLayers, 0);
      if (shouldAutoAdvance && manifest && manifest.items.length > 1) {
        slideTimer = window.setTimeout(advanceNext, 500);
      }
    };
    img.src = item.url;
    layer.appendChild(img);
  } else {
    const video = document.createElement('video');
    video.className = fitClass;
    video.playsInline = true;
    video.autoplay = true;
    video.preload = 'auto';
    video.loop = !shouldAutoAdvance || manifest.items.length === 1;
    activeVideoEl = video;

    video.onloadeddata = function () {
      if (useFade) {
        window.requestAnimationFrame(function () {
          layer.classList.remove('fade-out');
        });
      }
      cleanupOldLayers(prevLayers, useFade ? 700 : 0);
      const p = video.play();
      if (p && typeof p.catch === 'function') {
        p.catch(function () {
          video.muted = true;
          video.play().catch(function () {});
        });
      }
    };
    video.onended = function () {
      if (shouldAutoAdvance && manifest && manifest.items.length > 1) {
        advanceNext();
      }
    };
    video.onerror = function () {
      cleanupOldLayers(prevLayers, 0);
      if (shouldAutoAdvance && manifest && manifest.items.length > 1) {
        slideTimer = window.setTimeout(advanceNext, 500);
      }
    };
    video.src = item.url;
    layer.appendChild(video);
  }

  container.appendChild(layer);
}

function cleanupOldLayers(nodes: NodeListOf<Element>, delayMs: number): void {
  window.setTimeout(function () {
    for (let i = 0; i < nodes.length; i++) {
      if (nodes[i].parentNode) {
        nodes[i].parentNode!.removeChild(nodes[i]);
      }
    }
  }, delayMs);
}

function stepSlide(delta: number): void {
  if (!manifest || manifest.items.length === 0) return;
  currentSlideIndex = ((currentSlideIndex + delta) % manifest.items.length + manifest.items.length) % manifest.items.length;
  mountSlide(currentSlideIndex, currentView === 'loop' && !isPaused);
}

function togglePausePlayback(): void {
  isPaused = !isPaused;
  setTvScreensaver(!isPaused);

  if (activeVideoEl) {
    if (isPaused) activeVideoEl.pause();
    else activeVideoEl.play().catch(function () {});
  } else if (!isPaused && currentView === 'loop') {
    mountSlide(currentSlideIndex, true);
  } else if (isPaused && slideTimer) {
    window.clearTimeout(slideTimer);
    slideTimer = null;
  }

  if (overlayVisible) {
    showOverlay();
  }
}

// ============================================================================
// Overlay Bar (Shown on OK/Enter during playback; auto-hides after 5s)
// ============================================================================
function resetOverlayAutoHide(): void {
  if (overlayHideTimer) window.clearTimeout(overlayHideTimer);
  overlayHideTimer = window.setTimeout(function () {
    hideOverlay();
  }, 5000);
}

function showOverlay(): void {
  overlayVisible = true;
  overlayEl.classList.remove('hidden');

  overlayEl.innerHTML =
    '<button type="button" id="ov-grid" class="overlay-btn tv-focusable">Exit Fullscreen</button>' +
    '<button type="button" id="ov-prev" class="overlay-btn tv-focusable">Previous</button>' +
    '<button type="button" id="ov-toggle" class="overlay-btn tv-btn-primary tv-focusable">' +
    (isPaused ? 'Play' : 'Pause') +
    '</button>' +
    '<button type="button" id="ov-next" class="overlay-btn tv-focusable">Next</button>' +
    '<button type="button" id="ov-signout" class="overlay-btn tv-focusable">Sign Out of TV</button>' +
    '<button type="button" id="ov-back" class="overlay-btn tv-focusable">Close</button>';

  document.getElementById('ov-grid')!.addEventListener('click', function () {
    hideOverlay();
    showBrowseGrid();
  });
  document.getElementById('ov-prev')!.addEventListener('click', function () {
    resetOverlayAutoHide();
    stepSlide(-1);
  });
  document.getElementById('ov-toggle')!.addEventListener('click', function () {
    resetOverlayAutoHide();
    togglePausePlayback();
  });
  document.getElementById('ov-next')!.addEventListener('click', function () {
    resetOverlayAutoHide();
    stepSlide(1);
  });
  document.getElementById('ov-signout')!.addEventListener('click', function () {
    hideOverlay();
    signOutOfTv();
  });
  document.getElementById('ov-back')!.addEventListener('click', function () {
    hideOverlay();
  });

  applyFocus(2);
  resetOverlayAutoHide();
}

function hideOverlay(): void {
  overlayVisible = false;
  if (overlayHideTimer) window.clearTimeout(overlayHideTimer);
  overlayHideTimer = null;
  overlayEl.classList.add('hidden');
}

function signOutOfTv(): void {
  const tok = screenToken;
  if (tok) {
    postJson('/api/tv/unpair', {}, tok).catch(function () {});
  }
  clearTokenAndReturnToPairing();
}

// ============================================================================
// Samsung Return-Key Exit Confirmation Modal
// ============================================================================
function showExitConfirmation(): void {
  exitModalVisible = true;
  exitModalEl.classList.remove('hidden');
  exitModalEl.innerHTML =
    '<div class="exit-card">' +
    '  <h2 class="tv-h1">Exit TI EZMenu?</h2>' +
    '  <p class="tv-sub">Your paired screen stays saved and will resume automatically next time you launch TI EZMenu.</p>' +
    '  <div style="display:flex;">' +
    '    <button type="button" id="btn-exit-stay" class="tv-btn tv-btn-primary tv-focusable" style="text-align:center;margin:0;">No, Stay</button>' +
    '    <button type="button" id="btn-exit-yes" class="tv-btn tv-focusable" style="text-align:center;margin:0 0 0 16px;">Yes, Exit</button>' +
    '  </div>' +
    '</div>';

  document.getElementById('btn-exit-stay')!.addEventListener('click', hideExitConfirmation);
  document.getElementById('btn-exit-yes')!.addEventListener('click', function () {
    setTvScreensaver(false);
    exitTizenApp();
  });

  applyFocus(0);
}

function hideExitConfirmation(): void {
  exitModalVisible = false;
  exitModalEl.classList.add('hidden');
  applyFocus(0);
}

// ============================================================================
// Global D-Pad & Samsung IME Keyboard Dispatcher
// ============================================================================
document.addEventListener('keydown', function (e: KeyboardEvent) {
  const active = document.activeElement as HTMLElement | null;
  const isEditingInput = active && active.tagName === 'INPUT';
  const action = normalizeKeyEvent(e);

  if (isEditingInput) {
    if (action === 'IME_DONE' || action === 'IME_CANCEL' || action === 'BACK') {
      active!.blur();
      applyFocus(focusIndex);
      return;
    }
    if (action === 'DOWN') {
      active!.blur();
      applyFocus(focusIndex + 1);
      e.preventDefault();
      return;
    }
    if (action === 'UP') {
      active!.blur();
      applyFocus(focusIndex - 1);
      e.preventDefault();
      return;
    }
    return;
  }

  if (exitModalVisible) {
    if (action === 'LEFT' || action === 'UP') {
      e.preventDefault();
      applyFocus(focusIndex - 1);
    } else if (action === 'RIGHT' || action === 'DOWN') {
      e.preventDefault();
      applyFocus(focusIndex + 1);
    } else if (action === 'BACK') {
      e.preventDefault();
      hideExitConfirmation();
    }
    return;
  }

  if (overlayVisible) {
    resetOverlayAutoHide();
    if (action === 'LEFT' || action === 'UP') {
      e.preventDefault();
      applyFocus(focusIndex - 1);
    } else if (action === 'RIGHT' || action === 'DOWN') {
      e.preventDefault();
      applyFocus(focusIndex + 1);
    } else if (action === 'BACK') {
      e.preventDefault();
      hideOverlay();
    }
    return;
  }

  if (currentView === 'loop' || currentView === 'viewer' || currentView === 'static') {
    if (action === 'ENTER') {
      e.preventDefault();
      showOverlay();
    } else if (action === 'LEFT' && currentView !== 'static') {
      e.preventDefault();
      stepSlide(-1);
    } else if (action === 'RIGHT' && currentView !== 'static') {
      e.preventDefault();
      stepSlide(1);
    } else if (action === 'PLAY_PAUSE' && currentView !== 'static') {
      e.preventDefault();
      togglePausePlayback();
    } else if (action === 'BACK') {
      e.preventDefault();
      showBrowseGrid();
    }
    return;
  }

  if (action === 'UP' || action === 'LEFT') {
    e.preventDefault();
    const step = currentView === 'browse' && action === 'UP' ? -3 : -1;
    applyFocus(focusIndex + step);
  } else if (action === 'DOWN' || action === 'RIGHT') {
    e.preventDefault();
    const step = currentView === 'browse' && action === 'DOWN' ? 3 : 1;
    applyFocus(focusIndex + step);
  } else if (action === 'ENTER') {
    const els = getFocusableElements();
    const focused = els[focusIndex];
    if (focused) {
      if (focused.tagName === 'INPUT') {
        e.preventDefault();
        focused.focus();
      } else if (document.activeElement !== focused || (focused.tagName !== 'BUTTON' && focused.tagName !== 'A')) {
        // Buttons/links activate natively on OK; focusable <div> tiles (browse grid) do not, so click them here.
        e.preventDefault();
        focused.click();
      }
    }
  } else if (action === 'BACK') {
    e.preventDefault();
    if (currentView === 'signin' || currentView === 'signup' || currentView === 'claim_screen') {
      showWelcomeScreen();
    } else if (currentView === 'forgot') {
      showEmailAuthForm('signin');
    } else if (currentView === 'check_email') {
      tvPollToken = null;
      showEmailAuthForm('signup');
    } else if (currentView === 'welcome' || currentView === 'browse') {
      if (isTizenPlatform()) {
        showExitConfirmation();
      }
    }
  }
});

// Samsung multitasking rule: stop media while the app is hidden (Home / Smart Hub / source change)
// and resume where it was when the user returns.
function getActiveVideo(): HTMLVideoElement | null {
  return appViewEl.querySelector('video') as HTMLVideoElement | null;
}

document.addEventListener('visibilitychange', function () {
  if (document.hidden) {
    setTvScreensaver(false);
    const hiddenVideo = getActiveVideo();
    if (hiddenVideo && !hiddenVideo.paused) {
      try {
        hiddenVideo.pause();
      } catch {
        // ignore
      }
    }
  } else if ((currentView === 'loop' || currentView === 'viewer' || currentView === 'static') && !isPaused) {
    setTvScreensaver(true);
    const resumeVideo = getActiveVideo();
    if (resumeVideo && resumeVideo.paused) {
      try {
        const playResult: any = resumeVideo.play();
        if (playResult && typeof playResult.catch === 'function') playResult.catch(function () {});
      } catch {
        // ignore
      }
    }
    fetchManifestAndRender(false);
  }
});

// ============================================================================
// Boot
// ============================================================================
function boot(): void {
  registerSamsungRemoteKeys();

  watchNetworkConnectivity(function (online) {
    if (online) {
      netBannerEl.classList.add('hidden');
      if (screenToken) fetchManifestAndRender(false);
    } else {
      netBannerEl.classList.remove('hidden');
    }
  });

  try {
    screenToken = localStorage.getItem(STORAGE_TOKEN_KEY);
  } catch {
    screenToken = null;
  }

  if (screenToken) {
    fetchManifestAndRender(true);
    startBackgroundLoops();
  } else {
    showWelcomeScreen();
  }
}

boot();
