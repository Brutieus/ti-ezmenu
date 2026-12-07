import { Hono } from 'hono';
import { setCookie, deleteCookie } from 'hono/cookie';
import type { AppContext, Bindings } from '../types';
import {
  bytesToBase64Url,
  hashPassword,
  randomToken,
  sha256Hex,
  verifyPassword,
} from '../lib/crypto';
import { verifyPasskeyAssertion, verifyPasskeyRegistration } from '../lib/webauthn';
import { verifyTurnstileToken } from '../lib/turnstile';
import { sendMail } from '../lib/email';
import { checkRateLimit, writeAuditLog } from '../lib/rate-limit';
import { parseSignupFullName } from '../lib/signup-name';

export const authRoutes = new Hono<AppContext>();

const SESSION_COOKIE = 'tiezmenu_session';
const SESSION_TTL_DAYS = 30;

function getAppOrigin(env: Bindings, reqUrl: string): string {
  if (env.APP_ORIGIN) return env.APP_ORIGIN.replace(/\/$/, '');
  const u = new URL(reqUrl);
  return `${u.protocol}//${u.host}`;
}

function getRpId(env: Bindings, reqUrl: string): string {
  if (env.RP_ID) return env.RP_ID;
  return new URL(reqUrl).hostname;
}

function getClientIp(req: Request): string | undefined {
  return req.headers.get('CF-Connecting-IP') || req.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() || '127.0.0.1';
}

export async function issueSessionCookie(
  c: any,
  userId: string,
  authMethod: string,
  clientIp?: string
): Promise<string> {
  const rawToken = randomToken(32);
  const tokenHash = await sha256Hex(rawToken);
  const expires = new Date(Date.now() + SESSION_TTL_DAYS * 86400_000);
  const ipHash = clientIp ? (await sha256Hex(clientIp)).slice(0, 24) : null;
  const ua = (c.req.header('User-Agent') || '').slice(0, 200);

  await c.env.DB.prepare(
    `INSERT INTO sessions (id, token_hash, user_id, auth_method, ip_hash, user_agent, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(crypto.randomUUID(), tokenHash, userId, authMethod, ipHash, ua, expires.toISOString())
    .run();

  const isSecure = new URL(c.req.url).protocol === 'https:';
  setCookie(c, SESSION_COOKIE, rawToken, {
    httpOnly: true,
    secure: isSecure,
    sameSite: 'Lax',
    path: '/',
    expires,
  });

  return rawToken;
}

async function createAndSendEmailToken(
  env: Bindings,
  reqUrl: string,
  userId: string,
  toEmail: string,
  purpose: 'verify_email' | 'reset_password',
  ttlMinutes = 60
): Promise<string> {
  const raw = randomToken(32);
  const tokenHash = await sha256Hex(raw);
  const expiresAt = new Date(Date.now() + ttlMinutes * 60_000).toISOString();

  await env.DB.prepare(
    `INSERT INTO email_tokens (id, token_hash, user_id, purpose, expires_at)
     VALUES (?, ?, ?, ?, ?)`
  )
    .bind(crypto.randomUUID(), tokenHash, userId, purpose, expiresAt)
    .run();

  const origin = getAppOrigin(env, reqUrl);
  const path = purpose === 'verify_email' ? '/verify-email' : '/reset-password';
  const link = `${origin}${path}?token=${encodeURIComponent(raw)}`;

  const subject =
    purpose === 'verify_email'
      ? 'Verify your TI EZMenu email address'
      : 'Reset your TI EZMenu password';
  const intro =
    purpose === 'verify_email'
      ? 'Click below to verify your email address and start managing your digital menu boards.'
      : 'A password reset was requested for your TI EZMenu account. Click below to set a new password.';
  const text = `TI EZMenu

${intro}

${link}

If you did not request this, you can ignore this email.

Totally Impressive
support@totallyimpressivemke.com`;
  const html = `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#14110F;color:#F8F5F0;border:1px solid #C89B3C;border-radius:12px;">
    <h2 style="color:#E2B857;margin-top:0;">TI EZMenu</h2>
    <p>${intro}</p>
    <p style="margin:24px 0;"><a href="${link}" style="background:#C89B3C;color:#14110F;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:700;">${purpose === 'verify_email' ? 'Verify Email Address' : 'Reset Password'}</a></p>
    <p style="font-size:12px;color:#A89F91;">Or copy this URL: ${link}</p>
    <p style="font-size:12px;color:#A89F91;margin-top:24px;">Totally Impressive<br>Questions? Reply to this email or write to support@totallyimpressivemke.com</p>
  </div>`;

  await sendMail(env, { to: toEmail, subject, html, text, actionUrl: link });
  return link;
}

// Public config + current user session
authRoutes.get('/me', async (c) => {
  const user = c.get('user');
  const devMode = c.env.DEV_AUTH_MODE === 'true';
  const authConfig = {
    turnstileSiteKey: c.env.TURNSTILE_SITE_KEY || null,
    devAuthMode: devMode,
    googleConfigured: Boolean(c.env.GOOGLE_CLIENT_ID || devMode),
    xConfigured: Boolean(c.env.X_CLIENT_ID || devMode),
    passkeySupported: true,
  };

  if (!user) {
    let devOutbox: unknown[] = [];
    if (devMode) {
      const out = await c.env.DB.prepare(
        `SELECT id, to_email, subject, action_url, created_at FROM dev_outbox ORDER BY created_at DESC LIMIT 5`
      ).all();
      devOutbox = out.results ?? [];
    }
    return c.json({ user: null, authConfig, devOutbox });
  }

  const identities = await c.env.DB.prepare(
    `SELECT id, provider, provider_email, provider_handle, created_at FROM auth_identities WHERE user_id = ?`
  )
    .bind(user.id)
    .all();

  const passkeys = await c.env.DB.prepare(
    `SELECT id, device_name, created_at, last_used_at FROM passkey_credentials WHERE user_id = ? ORDER BY created_at DESC`
  )
    .bind(user.id)
    .all();

  const backupEmails = await c.env.DB.prepare(
    `SELECT id, email, verified_at, created_at FROM backup_emails WHERE user_id = ? ORDER BY created_at ASC`
  )
    .bind(user.id)
    .all();

  let devOutbox: unknown[] = [];
  if (devMode) {
    const out = await c.env.DB.prepare(
      `SELECT id, to_email, subject, action_url, created_at FROM dev_outbox ORDER BY created_at DESC LIMIT 5`
    ).all();
    devOutbox = out.results ?? [];
  }

  return c.json({
    user,
    identities: identities.results ?? [],
    passkeys: passkeys.results ?? [],
    backupEmails: backupEmails.results ?? [],
    authConfig,
    devOutbox,
  });
});

// Sign-up (Web + TV Email Auth)
authRoutes.post('/signup', async (c) => {
  const ip = getClientIp(c.req.raw);
  const rl = await checkRateLimit(c.env.DB, `signup:${ip}`, 10, 600);
  if (!rl.allowed) {
    return c.json({ error: 'Too many sign-up attempts. Please wait and try again.' }, 429);
  }

  const body = (await c.req.json().catch(() => ({}))) as {
    email?: string;
    password?: string;
    full_name?: string;
    phone?: string;
    client?: 'web' | 'tv';
    'cf-turnstile-response'?: string;
  };

  const email = (body.email || '').trim().toLowerCase();
  const password = body.password || '';
  const isTv = body.client === 'tv';

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return c.json({ error: 'Please enter a valid email address.' }, 400);
  }
  if (password.length < 10) {
    return c.json({ error: 'Password must be at least 10 characters long.' }, 400);
  }

  const fullName = parseSignupFullName(body.full_name);
  if (!fullName.ok) {
    return c.json({ error: fullName.error }, 400);
  }

  if (!isTv) {
    const ts = await verifyTurnstileToken(c.env, body['cf-turnstile-response'], 'signup', ip);
    if (!ts.ok) return c.json({ error: ts.error || 'Captcha verification failed.' }, 403);
  }

  const existing = await c.env.DB.prepare('SELECT id, email_verified_at FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string; email_verified_at: string | null }>();

  let userId: string;

  if (!existing) {
    userId = crypto.randomUUID();
    const pwHash = await hashPassword(password);

    await c.env.DB.prepare(
      `INSERT INTO users (id, email, password_hash, full_name, phone, role, screen_limit)
       VALUES (?, ?, ?, ?, ?, 'user', 2)`
    )
      .bind(userId, email, pwHash, fullName.value, (body.phone || '').trim())
      .run();

    await createAndSendEmailToken(c.env, c.req.url, userId, email, 'verify_email', 60 * 24);
    await writeAuditLog(c.env.DB, { userId, action: 'user.signup', detail: { client: isTv ? 'tv' : 'web' }, clientIp: ip });
  } else {
    userId = existing.id;
    if (!existing.email_verified_at) {
      await createAndSendEmailToken(c.env, c.req.url, userId, email, 'verify_email', 60 * 24);
    }
  }

  if (isTv) {
    // Issue a poll_token so TV can show "Check your email" and poll without leaking account existence
    const rawPoll = randomToken(32);
    const pollHash = await sha256Hex(rawPoll);
    const expiresAt = new Date(Date.now() + 30 * 60_000).toISOString();
    await c.env.DB.prepare(
      `INSERT INTO tv_auth_polls (id, poll_token_hash, user_id, status, expires_at)
       VALUES (?, ?, ?, 'pending', ?)`
    )
      .bind(crypto.randomUUID(), pollHash, userId, expiresAt)
      .run();

    return c.json({
      ok: true,
      message: 'Check your email to verify your account.',
      poll_token: rawPoll,
      interval_seconds: 4,
    });
  }

  // Same response shape whether or not an email already existed (anti-enumeration)
  if (!existing) {
    await issueSessionCookie(c, userId, 'password', ip);
  }
  return c.json({
    ok: true,
    message: 'If this email is new or unverified, we sent a verification link to your inbox.',
  });
});

// Login (Web + TV Email Auth)
authRoutes.post('/login', async (c) => {
  const ip = getClientIp(c.req.raw);
  const body = (await c.req.json().catch(() => ({}))) as {
    email?: string;
    password?: string;
    client?: 'web' | 'tv';
    'cf-turnstile-response'?: string;
  };

  const email = (body.email || '').trim().toLowerCase();
  const password = body.password || '';
  const isTv = body.client === 'tv';

  // Throttle BEFORE any PBKDF2 hashing (per Build Plan: 10 wrong passwords throttled before hashing)
  const ipLimit = await checkRateLimit(c.env.DB, `login_ip:${ip}`, 15, 300);
  const acctLimit = await checkRateLimit(c.env.DB, `login_acct:${email}`, 10, 300);
  if (!ipLimit.allowed || !acctLimit.allowed) {
    return c.json(
      { error: 'Too many login attempts. Please wait a few minutes before trying again.' },
      429
    );
  }

  const user = await c.env.DB.prepare(
    `SELECT id, email, email_verified_at, password_hash, status, failed_login_count, screen_limit
     FROM users WHERE email = ?`
  )
    .bind(email)
    .first<{
      id: string;
      email: string;
      email_verified_at: string | null;
      password_hash: string | null;
      status: string;
      failed_login_count: number;
      screen_limit: number;
    }>();

  if (!isTv && user && user.failed_login_count >= 3) {
    const ts = await verifyTurnstileToken(c.env, body['cf-turnstile-response'], 'login', ip);
    if (!ts.ok) {
      return c.json({ error: ts.error || 'Captcha required after multiple failed attempts.', requireCaptcha: true }, 403);
    }
  }

  const valid = user ? await verifyPassword(password, user.password_hash) : false;
  if (!user || !valid) {
    if (user) {
      await c.env.DB.prepare('UPDATE users SET failed_login_count = failed_login_count + 1 WHERE id = ?')
        .bind(user.id)
        .run();
    }
    return c.json({ error: 'Invalid email or password.' }, 401);
  }

  if (user.status === 'suspended') {
    return c.json({ error: 'This account has been suspended. Please contact support.' }, 403);
  }

  await c.env.DB.prepare('UPDATE users SET failed_login_count = 0 WHERE id = ?').bind(user.id).run();
  await writeAuditLog(c.env.DB, { userId: user.id, action: 'user.login', detail: { method: isTv ? 'tv_email' : 'password' }, clientIp: ip });

  if (isTv) {
    if (!user.email_verified_at) {
      const rawPoll = randomToken(32);
      const pollHash = await sha256Hex(rawPoll);
      const expiresAt = new Date(Date.now() + 30 * 60_000).toISOString();
      await c.env.DB.prepare(
        `INSERT INTO tv_auth_polls (id, poll_token_hash, user_id, status, expires_at)
         VALUES (?, ?, ?, 'pending', ?)`
      )
        .bind(crypto.randomUUID(), pollHash, user.id, expiresAt)
        .run();
      await createAndSendEmailToken(c.env, c.req.url, user.id, user.email, 'verify_email', 60 * 24);
      return c.json({
        ok: true,
        status: 'verification_required',
        poll_token: rawPoll,
        interval_seconds: 4,
      });
    }

    const rawAccountToken = randomToken(32);
    const acctTokenHash = await sha256Hex(rawAccountToken);
    const pollHash = await sha256Hex(randomToken(32));
    const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
    await c.env.DB.prepare(
      `INSERT INTO tv_auth_polls (id, poll_token_hash, account_token_hash, user_id, status, expires_at)
       VALUES (?, ?, ?, ?, 'verified', ?)`
    )
      .bind(crypto.randomUUID(), pollHash, acctTokenHash, user.id, expiresAt)
      .run();

    const screens = await c.env.DB.prepare(
      `SELECT id, name, play_mode, paired_at FROM screens WHERE user_id = ? ORDER BY created_at ASC`
    )
      .bind(user.id)
      .all();

    return c.json({
      ok: true,
      status: 'verified',
      account_token: rawAccountToken,
      screens: screens.results ?? [],
      screen_limit: user.screen_limit,
    });
  }

  await issueSessionCookie(c, user.id, 'password', ip);
  return c.json({ ok: true });
});

authRoutes.post('/logout', async (c) => {
  const tokenHash = c.get('sessionTokenHash');
  if (tokenHash) {
    await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
  }
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json({ ok: true });
});

// Verify email token (also unlocks any waiting TV Check-your-email poll!)
authRoutes.post('/verify-email', async (c) => {
  const { token } = (await c.req.json().catch(() => ({}))) as { token?: string };
  if (!token) return c.json({ error: 'Verification token is required.' }, 400);

  const tokenHash = await sha256Hex(token);
  const row = await c.env.DB.prepare(
    `SELECT id, user_id, purpose, expires_at, used_at FROM email_tokens WHERE token_hash = ?`
  )
    .bind(tokenHash)
    .first<{ id: string; user_id: string; purpose: string; expires_at: string; used_at: string | null }>();

  if (!row || row.purpose !== 'verify_email') {
    return c.json({ error: 'Invalid verification link.' }, 400);
  }
  if (row.used_at) {
    return c.json({ ok: true, alreadyVerified: true });
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return c.json({ error: 'This verification link has expired. Please request a new one.', expired: true }, 400);
  }

  const now = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE email_tokens SET used_at = ? WHERE id = ?').bind(now, row.id),
    c.env.DB.prepare('UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?').bind(
      now,
      now,
      row.user_id
    ),
  ]);

  return c.json({ ok: true });
});

authRoutes.post('/resend-verification', async (c) => {
  const ip = getClientIp(c.req.raw);
  const rl = await checkRateLimit(c.env.DB, `resend:${ip}`, 5, 300);
  if (!rl.allowed) return c.json({ error: 'Please wait before requesting another email.' }, 429);

  const user = c.get('user');
  const body = (await c.req.json().catch(() => ({}))) as { email?: string };
  const targetEmail = user?.email || (body.email || '').trim().toLowerCase();

  if (targetEmail) {
    const u = await c.env.DB.prepare('SELECT id, email, email_verified_at FROM users WHERE email = ?')
      .bind(targetEmail)
      .first<{ id: string; email: string; email_verified_at: string | null }>();
    if (u && !u.email_verified_at) {
      await createAndSendEmailToken(c.env, c.req.url, u.id, u.email, 'verify_email', 60 * 24);
    }
  }
  return c.json({ ok: true, message: 'Verification link sent if the account is pending verification.' });
});

// Forgot password (supports primary email OR verified backup email!)
authRoutes.post('/forgot-password', async (c) => {
  const ip = getClientIp(c.req.raw);
  const rl = await checkRateLimit(c.env.DB, `forgot:${ip}`, 5, 300);
  if (!rl.allowed) return c.json({ error: 'Too many requests. Please wait a few minutes.' }, 429);

  const { email } = (await c.req.json().catch(() => ({}))) as { email?: string };
  const normalized = (email || '').trim().toLowerCase();

  if (normalized) {
    let targetUser = await c.env.DB.prepare('SELECT id, email FROM users WHERE email = ?')
      .bind(normalized)
      .first<{ id: string; email: string }>();

    let sendTo = targetUser?.email;

    if (!targetUser) {
      // Check verified backup emails!
      const backup = await c.env.DB.prepare(
        `SELECT user_id, email FROM backup_emails WHERE email = ? AND verified_at IS NOT NULL`
      )
        .bind(normalized)
        .first<{ user_id: string; email: string }>();
      if (backup) {
        const u = await c.env.DB.prepare('SELECT id, email FROM users WHERE id = ?')
          .bind(backup.user_id)
          .first<{ id: string; email: string }>();
        if (u) {
          targetUser = u;
          sendTo = backup.email;
        }
      }
    }

    if (targetUser && sendTo) {
      await createAndSendEmailToken(c.env, c.req.url, targetUser.id, sendTo, 'reset_password', 60);
    }
  }

  return c.json({
    ok: true,
    message: 'If an account matches that primary or verified backup email, a reset link is on its way.',
  });
});

authRoutes.post('/reset-password', async (c) => {
  const { token, password } = (await c.req.json().catch(() => ({}))) as {
    token?: string;
    password?: string;
  };
  if (!token || !password || password.length < 10) {
    return c.json({ error: 'Valid token and a password of at least 10 characters are required.' }, 400);
  }

  const tokenHash = await sha256Hex(token);
  const row = await c.env.DB.prepare(
    `SELECT id, user_id, purpose, expires_at, used_at FROM email_tokens WHERE token_hash = ?`
  )
    .bind(tokenHash)
    .first<{ id: string; user_id: string; purpose: string; expires_at: string; used_at: string | null }>();

  if (!row || row.purpose !== 'reset_password' || row.used_at) {
    return c.json({ error: 'Invalid or already-used password reset link.' }, 400);
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return c.json({ error: 'This password reset link has expired.', expired: true }, 400);
  }

  const pwHash = await hashPassword(password);
  const now = new Date().toISOString();

  // Revoke all existing sessions on password reset (per Build Plan)
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE email_tokens SET used_at = ? WHERE id = ?').bind(now, row.id),
    c.env.DB.prepare('UPDATE users SET password_hash = ?, failed_login_count = 0, email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?').bind(
      pwHash,
      now,
      now,
      row.user_id
    ),
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(row.user_id),
  ]);

  await writeAuditLog(c.env.DB, { userId: row.user_id, action: 'user.password_reset', clientIp: getClientIp(c.req.raw) });
  return c.json({ ok: true });
});

// ============================================================================
// TV Email Auth Endpoints (Seller Office 5.6(a) — body tokens, any-origin CORS)
// ============================================================================
authRoutes.post('/tv/verification-status', async (c) => {
  const { poll_token } = (await c.req.json().catch(() => ({}))) as { poll_token?: string };
  if (!poll_token) return c.json({ error: 'poll_token required' }, 400);

  const pollHash = await sha256Hex(poll_token);
  const poll = await c.env.DB.prepare(
    `SELECT p.id, p.user_id, p.status, p.expires_at, u.email_verified_at, u.screen_limit
     FROM tv_auth_polls p
     JOIN users u ON u.id = p.user_id
     WHERE p.poll_token_hash = ?`
  )
    .bind(pollHash)
    .first<{
      id: string;
      user_id: string;
      status: string;
      expires_at: string;
      email_verified_at: string | null;
      screen_limit: number;
    }>();

  if (!poll || new Date(poll.expires_at).getTime() < Date.now() || poll.status === 'claimed') {
    return c.json({ status: 'expired' }, 410);
  }

  if (!poll.email_verified_at) {
    return c.json({ status: 'pending' });
  }

  // User verified their email! Issue a 10-minute single-use account_token
  const rawAccountToken = randomToken(32);
  const acctHash = await sha256Hex(rawAccountToken);
  const tenMin = new Date(Date.now() + 10 * 60_000).toISOString();

  await c.env.DB.prepare(
    `UPDATE tv_auth_polls SET status = 'verified', account_token_hash = ?, expires_at = ? WHERE id = ?`
  )
    .bind(acctHash, tenMin, poll.id)
    .run();

  const screens = await c.env.DB.prepare(
    `SELECT id, name, play_mode, paired_at FROM screens WHERE user_id = ? ORDER BY created_at ASC`
  )
    .bind(poll.user_id)
    .all();

  return c.json({
    status: 'verified',
    account_token: rawAccountToken,
    screens: screens.results ?? [],
    screen_limit: poll.screen_limit,
  });
});

authRoutes.post('/tv/resend-verification', async (c) => {
  const { poll_token } = (await c.req.json().catch(() => ({}))) as { poll_token?: string };
  if (!poll_token) return c.json({ error: 'poll_token required' }, 400);

  const ip = getClientIp(c.req.raw);
  const rl = await checkRateLimit(c.env.DB, `tv_resend:${ip}`, 4, 300);
  if (!rl.allowed) return c.json({ error: 'Please wait before resending.' }, 429);

  const pollHash = await sha256Hex(poll_token);
  const poll = await c.env.DB.prepare(
    `SELECT u.id, u.email, u.email_verified_at
     FROM tv_auth_polls p JOIN users u ON u.id = p.user_id
     WHERE p.poll_token_hash = ?`
  )
    .bind(pollHash)
    .first<{ id: string; email: string; email_verified_at: string | null }>();

  if (poll && !poll.email_verified_at) {
    await createAndSendEmailToken(c.env, c.req.url, poll.id, poll.email, 'verify_email', 60 * 24);
  }
  return c.json({ ok: true });
});

authRoutes.post('/tv/claim-screen', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    account_token?: string;
    screen_id?: string;
    screen_name?: string;
    platform?: string;
    app_version?: string;
  };
  if (!body.account_token) return c.json({ error: 'account_token required' }, 400);

  const acctHash = await sha256Hex(body.account_token);
  const poll = await c.env.DB.prepare(
    `SELECT p.id, p.user_id, p.status, p.expires_at, u.screen_limit, u.status as user_status
     FROM tv_auth_polls p JOIN users u ON u.id = p.user_id
     WHERE p.account_token_hash = ?`
  )
    .bind(acctHash)
    .first<{
      id: string;
      user_id: string;
      status: string;
      expires_at: string;
      screen_limit: number;
      user_status: string;
    }>();

  if (!poll || poll.status !== 'verified' || new Date(poll.expires_at).getTime() < Date.now()) {
    return c.json({ error: 'TV sign-in token expired. Please sign in again.' }, 401);
  }
  if (poll.user_status !== 'active') {
    return c.json({ error: 'Account suspended.' }, 403);
  }

  const rawScreenToken = randomToken(32);
  const screenTokenHash = await sha256Hex(rawScreenToken);
  const now = new Date().toISOString();
  const platform = (body.platform || 'web').slice(0, 32);
  const appVer = (body.app_version || '1.0.0').slice(0, 32);

  let screenId = body.screen_id;
  let screenName = (body.screen_name || '').trim();

  if (screenId) {
    const existing = await c.env.DB.prepare('SELECT id, name FROM screens WHERE id = ? AND user_id = ?')
      .bind(screenId, poll.user_id)
      .first<{ id: string; name: string }>();
    if (!existing) return c.json({ error: 'Screen not found.' }, 404);
    screenName = existing.name;

    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE screens SET token_hash = ?, paired_at = ?, last_seen_at = ?, platform = ?, app_version = ?, updated_at = ? WHERE id = ?`
      ).bind(screenTokenHash, now, now, platform, appVer, now, screenId),
      c.env.DB.prepare(`UPDATE tv_auth_polls SET status = 'claimed', account_token_hash = NULL WHERE id = ?`).bind(
        poll.id
      ),
    ]);
  } else {
    const cnt = await c.env.DB.prepare('SELECT COUNT(*) as c FROM screens WHERE user_id = ?')
      .bind(poll.user_id)
      .first<{ c: number }>();
    if ((cnt?.c ?? 0) >= poll.screen_limit) {
      return c.json(
        { error: `Screen limit reached (${poll.screen_limit} screens max). Choose an existing screen slot.`, code: 'screen_limit' },
        409
      );
    }
    screenId = crypto.randomUUID();
    screenName = screenName || `Menu TV ${(cnt?.c ?? 0) + 1}`;
    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO screens (id, user_id, name, token_hash, paired_at, last_seen_at, platform, app_version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(screenId, poll.user_id, screenName, screenTokenHash, now, now, platform, appVer),
      c.env.DB.prepare(`UPDATE tv_auth_polls SET status = 'claimed', account_token_hash = NULL WHERE id = ?`).bind(
        poll.id
      ),
    ]);
  }

  await writeAuditLog(c.env.DB, {
    userId: poll.user_id,
    action: 'screen.claimed_tv_email',
    detail: { screenId, platform },
    clientIp: getClientIp(c.req.raw),
  });

  return c.json({
    ok: true,
    screen_token: rawScreenToken,
    screen: { id: screenId, name: screenName },
  });
});

// ============================================================================
// Google & X (Twitter) OAuth 2.0 + PKCE (Login, Link, and Switch Sign-In!)
// ============================================================================
authRoutes.get('/oauth/:provider/start', async (c) => {
  const provider = c.req.param('provider');
  if (provider !== 'google' && provider !== 'x') {
    return c.json({ error: 'Unsupported OAuth provider' }, 400);
  }

  const mode = c.req.query('mode') || 'login'; // 'login' | 'link' | 'switch'
  const replaceProvider = c.req.query('replace') || null;
  const redirectAfter = c.req.query('redirect') || (mode === 'login' ? '/app' : '/app/account');
  const currentUser = c.get('user');

  if ((mode === 'link' || mode === 'switch') && !currentUser) {
    return c.redirect('/login');
  }

  const state = randomToken(24);
  const codeVerifier = randomToken(32);
  const verifierDigest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(codeVerifier));
  const codeChallenge = bytesToBase64Url(new Uint8Array(verifierDigest));
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();

  await c.env.DB.prepare(
    `INSERT INTO auth_challenges (id, challenge, user_id, purpose, code_verifier, mode, replace_provider, redirect_after, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      crypto.randomUUID(),
      state,
      currentUser?.id ?? null,
      `oauth_${provider}`,
      codeVerifier,
      mode,
      replaceProvider,
      redirectAfter,
      expiresAt
    )
    .run();

  const origin = getAppOrigin(c.env, c.req.url);
  const callbackUri = `${origin}/api/auth/oauth/${provider}/callback`;

  if (provider === 'google' && c.env.GOOGLE_CLIENT_ID) {
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', c.env.GOOGLE_CLIENT_ID);
    authUrl.searchParams.set('redirect_uri', callbackUri);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'openid email profile');
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('code_challenge', codeChallenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');
    authUrl.searchParams.set('prompt', 'select_account');
    return c.redirect(authUrl.toString());
  }

  if (provider === 'x' && c.env.X_CLIENT_ID) {
    const authUrl = new URL('https://twitter.com/i/oauth2/authorize');
    authUrl.searchParams.set('client_id', c.env.X_CLIENT_ID);
    authUrl.searchParams.set('redirect_uri', callbackUri);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'users.read tweet.read');
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('code_challenge', codeChallenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');
    return c.redirect(authUrl.toString());
  }

  if (c.env.DEV_AUTH_MODE === 'true') {
    return c.redirect(`/api/auth/oauth/${provider}/dev-consent?state=${encodeURIComponent(state)}`);
  }

  return c.redirect(`${redirectAfter}?error=${encodeURIComponent(`${provider.toUpperCase()} OAuth client credentials are not configured yet.`)}`);
});

// Built-in local dev OAuth simulator when DEV_AUTH_MODE=true and client keys aren't set yet
authRoutes.get('/oauth/:provider/dev-consent', async (c) => {
  if (c.env.DEV_AUTH_MODE !== 'true') return c.notFound();
  const provider = c.req.param('provider');
  const state = c.req.query('state') || '';
  const user = c.get('user');
  const label = provider === 'google' ? 'Google' : 'X (Twitter)';
  const defaultEmail = user?.email || `owner@${provider === 'google' ? 'gmail.com' : 'x-restaurant.com'}`;
  const defaultName = user?.full_name || 'Restaurant Owner';
  const defaultHandle = provider === 'x' ? '@ezmenu_bistro' : defaultEmail;

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Dev ${label} Sign-In Simulator — TI EZMenu</title>
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    body { margin:0; min-height:100vh; display:grid; place-items:center; background:#F8F9FB; color:#22252A; font-family:system-ui,-apple-system,sans-serif; }
    .card { width:min(440px,92vw); background:#FFFFFF; border:1px solid #EAECF0; border-radius:18px; padding:28px; box-shadow:0 16px 40px rgba(17,24,39,.08); }
    .badge { display:inline-block; font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:.08em; background:#FFF8E1; color:#9A6B00; border:1px solid #F3CF55; padding:4px 10px; border-radius:99px; margin-bottom:12px; }
    h1 { font-size:21px; margin:0 0 8px; color:#17191C; }
    p { font-size:13px; color:#4B5563; line-height:1.5; margin:0 0 18px; }
    label { display:block; font-size:12px; color:#374151; margin:12px 0 4px; font-weight:600; }
    input { width:100%; box-sizing:border-box; padding:10px 12px; border-radius:10px; border:1.5px solid #D5D9E0; background:#FFFFFF; color:#17191C; font-size:14px; }
    .btns { display:flex; gap:10px; margin-top:20px; }
    button, a { flex:1; text-align:center; padding:11px 14px; border-radius:10px; font-weight:700; font-size:14px; cursor:pointer; text-decoration:none; border:none; }
    button { background:#F7C325; color:#1C1F23; }
    a { background:#F1F3F6; color:#374151; }
  </style>
</head>
<body>
  <form class="card" method="GET" action="/api/auth/oauth/${provider}/callback">
    <span class="badge">Local Dev Mode</span>
    <h1>Continue with ${label}</h1>
    <p>Real OAuth 2.0 + PKCE is wired in <code>worker/routes/auth.ts</code>. Because <code>${provider.toUpperCase()}_CLIENT_ID</code> is not set in <code>.dev.vars</code> yet, this local simulator lets you test ${label} login, linking, and switching sign-in methods.</p>
    <input type="hidden" name="state" value="${state.replace(/"/g, '&quot;')}" />
    <input type="hidden" name="code" value="dev_oauth_code" />
    <label>${label} Account Email</label>
    <input name="dev_email" type="email" required value="${defaultEmail.replace(/"/g, '&quot;')}" />
    <label>Display Name</label>
    <input name="dev_name" type="text" required value="${defaultName.replace(/"/g, '&quot;')}" />
    <label>${provider === 'x' ? 'X Handle' : 'Google Subject / Handle'}</label>
    <input name="dev_handle" type="text" required value="${defaultHandle.replace(/"/g, '&quot;')}" />
    <div class="btns">
      <a href="/login">Cancel</a>
      <button type="submit">Authorize ${label}</button>
    </div>
  </form>
</body>
</html>`;
  return c.html(html);
});

authRoutes.get('/oauth/:provider/callback', async (c) => {
  const provider = c.req.param('provider');
  if (provider !== 'google' && provider !== 'x') return c.redirect('/login?error=invalid_provider');

  const state = c.req.query('state') || '';
  const code = c.req.query('code') || '';
  if (!state || !code) return c.redirect('/login?error=oauth_cancelled');

  const ch = await c.env.DB.prepare(
    `SELECT id, user_id, code_verifier, mode, replace_provider, redirect_after, expires_at
     FROM auth_challenges WHERE challenge = ? AND purpose = ?`
  )
    .bind(state, `oauth_${provider}`)
    .first<{
      id: string;
      user_id: string | null;
      code_verifier: string;
      mode: string;
      replace_provider: string | null;
      redirect_after: string | null;
      expires_at: string;
    }>();

  if (!ch || new Date(ch.expires_at).getTime() < Date.now()) {
    return c.redirect('/login?error=oauth_expired');
  }

  await c.env.DB.prepare('DELETE FROM auth_challenges WHERE id = ?').bind(ch.id).run();

  const origin = getAppOrigin(c.env, c.req.url);
  const callbackUri = `${origin}/api/auth/oauth/${provider}/callback`;
  const redirectTarget = ch.redirect_after || '/app';

  let providerUserId = '';
  let providerEmail = '';
  let providerName = '';
  let providerHandle = '';

  try {
    if (provider === 'google' && c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET) {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: c.env.GOOGLE_CLIENT_ID,
          client_secret: c.env.GOOGLE_CLIENT_SECRET,
          code,
          code_verifier: ch.code_verifier,
          grant_type: 'authorization_code',
          redirect_uri: callbackUri,
        }),
      });
      if (!tokenRes.ok) throw new Error('Google token exchange failed');
      const tokens = (await tokenRes.json()) as { access_token: string };
      const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      if (!profileRes.ok) throw new Error('Google userinfo failed');
      const profile = (await profileRes.json()) as { sub: string; email?: string; name?: string };
      providerUserId = profile.sub;
      providerEmail = (profile.email || '').toLowerCase();
      providerName = profile.name || '';
      providerHandle = providerEmail;
    } else if (provider === 'x' && c.env.X_CLIENT_ID) {
      const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded' };
      if (c.env.X_CLIENT_SECRET) {
        headers.Authorization = `Basic ${btoa(`${c.env.X_CLIENT_ID}:${c.env.X_CLIENT_SECRET}`)}`;
      }
      const tokenRes = await fetch('https://api.twitter.com/2/oauth2/token', {
        method: 'POST',
        headers,
        body: new URLSearchParams({
          client_id: c.env.X_CLIENT_ID,
          code,
          code_verifier: ch.code_verifier,
          grant_type: 'authorization_code',
          redirect_uri: callbackUri,
        }),
      });
      if (!tokenRes.ok) throw new Error('X token exchange failed');
      const tokens = (await tokenRes.json()) as { access_token: string };
      const meRes = await fetch('https://api.twitter.com/2/users/me', {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      if (!meRes.ok) throw new Error('X profile fetch failed');
      const me = (await meRes.json()) as { data: { id: string; username: string; name: string } };
      providerUserId = me.data.id;
      providerHandle = `@${me.data.username}`;
      providerName = me.data.name || me.data.username;
      providerEmail = `${me.data.username.toLowerCase()}@users.x.tiezmenu.local`;
    } else if (c.env.DEV_AUTH_MODE === 'true' && code === 'dev_oauth_code') {
      providerEmail = (c.req.query('dev_email') || 'owner@example.com').trim().toLowerCase();
      providerName = (c.req.query('dev_name') || 'Owner').trim();
      providerHandle = (c.req.query('dev_handle') || providerEmail).trim();
      providerUserId = `dev_${provider}_${await sha256Hex(providerHandle.toLowerCase())}`.slice(0, 40);
    } else {
      return c.redirect(`${redirectTarget}?error=oauth_not_configured`);
    }
  } catch {
    return c.redirect(`${redirectTarget}?error=oauth_exchange_failed`);
  }

  const now = new Date().toISOString();

  // Case 1: Linking or Switching on an already signed-in account
  if ((ch.mode === 'link' || ch.mode === 'switch') && ch.user_id) {
    const conflict = await c.env.DB.prepare(
      'SELECT user_id FROM auth_identities WHERE provider = ? AND provider_user_id = ?'
    )
      .bind(provider, providerUserId)
      .first<{ user_id: string }>();

    if (conflict && conflict.user_id !== ch.user_id) {
      return c.redirect(`${redirectTarget}?error=${encodeURIComponent('That social account is already linked to another user.')}`);
    }

    await c.env.DB.prepare(
      `INSERT INTO auth_identities (id, user_id, provider, provider_user_id, provider_email, provider_handle)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, provider) DO UPDATE SET
         provider_user_id = excluded.provider_user_id,
         provider_email = excluded.provider_email,
         provider_handle = excluded.provider_handle`
    )
      .bind(crypto.randomUUID(), ch.user_id, provider, providerUserId, providerEmail, providerHandle)
      .run();

    if (ch.replace_provider && ch.replace_provider !== provider) {
      if (ch.replace_provider === 'google' || ch.replace_provider === 'x') {
        await c.env.DB.prepare('DELETE FROM auth_identities WHERE user_id = ? AND provider = ?')
          .bind(ch.user_id, ch.replace_provider)
          .run();
      } else if (ch.replace_provider === 'password') {
        await c.env.DB.prepare('UPDATE users SET password_hash = NULL WHERE id = ?').bind(ch.user_id).run();
      }
    }

    await writeAuditLog(c.env.DB, {
      userId: ch.user_id,
      action: 'user.oauth_linked',
      detail: { provider, replaced: ch.replace_provider },
      clientIp: getClientIp(c.req.raw),
    });

    const sep = redirectTarget.includes('?') ? '&' : '?';
    return c.redirect(`${redirectTarget}${sep}linked=${provider}`);
  }

  // Case 2: Signing in or signing up via OAuth
  let targetUserId: string | null = null;
  const existingIdentity = await c.env.DB.prepare(
    'SELECT user_id FROM auth_identities WHERE provider = ? AND provider_user_id = ?'
  )
    .bind(provider, providerUserId)
    .first<{ user_id: string }>();

  if (existingIdentity) {
    targetUserId = existingIdentity.user_id;
  } else {
    const byEmail = providerEmail
      ? await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(providerEmail).first<{ id: string }>()
      : null;

    if (byEmail) {
      targetUserId = byEmail.id;
      await c.env.DB.prepare(
        'UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?'
      )
        .bind(now, now, targetUserId)
        .run();
    } else {
      targetUserId = crypto.randomUUID();
      const adminGoogleEmail = (c.env.ADMIN_GOOGLE_EMAIL || 'slyguy133@sbcglobal.com').trim().toLowerCase();
      const role = provider === 'google' && providerEmail === adminGoogleEmail ? 'admin' : 'user';
      await c.env.DB.prepare(
        `INSERT INTO users (id, email, email_verified_at, password_hash, full_name, role, screen_limit)
         VALUES (?, ?, ?, NULL, ?, ?, 2)`
      )
        .bind(targetUserId, providerEmail, now, providerName, role)
        .run();
    }

    await c.env.DB.prepare(
      `INSERT INTO auth_identities (id, user_id, provider, provider_user_id, provider_email, provider_handle)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, provider) DO UPDATE SET provider_user_id = excluded.provider_user_id, provider_email = excluded.provider_email`
    )
      .bind(crypto.randomUUID(), targetUserId, provider, providerUserId, providerEmail, providerHandle)
      .run();
  }

  // Keep D1 role column synced so only the owner's Google account has admin; Google sign-in also verifies email
  const adminGoogleEmail = (c.env.ADMIN_GOOGLE_EMAIL || 'slyguy133@sbcglobal.com').trim().toLowerCase();
  if (provider === 'google' && providerEmail === adminGoogleEmail) {
    await c.env.DB.prepare(
      `UPDATE users SET role = 'admin', email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?`
    )
      .bind(now, now, targetUserId)
      .run();
  } else if (provider === 'google') {
    await c.env.DB.prepare(
      `UPDATE users SET role = 'user', email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?`
    )
      .bind(now, now, targetUserId)
      .run();
  } else {
    await c.env.DB.prepare(`UPDATE users SET role = 'user', updated_at = ? WHERE id = ?`).bind(now, targetUserId).run();
  }

  const userStatus = await c.env.DB.prepare('SELECT status FROM users WHERE id = ?')
    .bind(targetUserId)
    .first<{ status: string }>();
  if (userStatus?.status === 'suspended') {
    return c.redirect('/login?error=account_suspended');
  }

  await issueSessionCookie(c, targetUserId, provider, getClientIp(c.req.raw));
  await writeAuditLog(c.env.DB, {
    userId: targetUserId,
    action: 'user.oauth_login',
    detail: { provider },
    clientIp: getClientIp(c.req.raw),
  });

  return c.redirect(redirectTarget);
});

// ============================================================================
// WebAuthn / Passkey (Fingerprint / Face ID / Windows Hello)
// ============================================================================
authRoutes.post('/passkey/register/options', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Authentication required to register a passkey.' }, 401);

  const challenge = randomToken(32);
  const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();
  const body = (await c.req.json().catch(() => ({}))) as { replace_provider?: string };

  await c.env.DB.prepare(
    `INSERT INTO auth_challenges (id, challenge, user_id, purpose, replace_provider, expires_at)
     VALUES (?, ?, ?, 'webauthn_register', ?, ?)`
  )
    .bind(crypto.randomUUID(), challenge, user.id, body.replace_provider || null, expiresAt)
    .run();

  const existing = await c.env.DB.prepare('SELECT id FROM passkey_credentials WHERE user_id = ?')
    .bind(user.id)
    .all<{ id: string }>();

  return c.json({
    challenge,
    rp: {
      name: c.env.RP_NAME || 'TI EZMenu',
      id: getRpId(c.env, c.req.url),
    },
    user: {
      id: bytesToBase64Url(new TextEncoder().encode(user.id)),
      name: user.email,
      displayName: user.full_name || user.email,
    },
    pubKeyCredParams: [
      { type: 'public-key', alg: -7 }, // ES256 (P-256)
      { type: 'public-key', alg: -257 }, // RS256
    ],
    timeout: 60000,
    attestation: 'none',
    authenticatorSelection: {
      residentKey: 'preferred',
      userVerification: 'preferred',
    },
    excludeCredentials: (existing.results ?? []).map((cred) => ({
      type: 'public-key',
      id: cred.id,
    })),
  });
});

authRoutes.post('/passkey/register/verify', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Authentication required.' }, 401);

  const body = (await c.req.json().catch(() => ({}))) as {
    challenge?: string;
    credentialId?: string;
    clientDataJSON?: string;
    authenticatorData?: string;
    publicKeySpki?: string;
    algorithm?: number;
    transports?: string[];
    deviceName?: string;
  };

  if (
    !body.challenge ||
    !body.credentialId ||
    !body.clientDataJSON ||
    !body.authenticatorData ||
    !body.publicKeySpki
  ) {
    return c.json({ error: 'Incomplete passkey registration payload.' }, 400);
  }

  const ch = await c.env.DB.prepare(
    `SELECT id, replace_provider, expires_at FROM auth_challenges
     WHERE challenge = ? AND user_id = ? AND purpose = 'webauthn_register'`
  )
    .bind(body.challenge, user.id)
    .first<{ id: string; replace_provider: string | null; expires_at: string }>();

  if (!ch || new Date(ch.expires_at).getTime() < Date.now()) {
    return c.json({ error: 'Passkey challenge expired. Please try again.' }, 400);
  }
  await c.env.DB.prepare('DELETE FROM auth_challenges WHERE id = ?').bind(ch.id).run();

  const expectedOrigin = new URL(c.req.url).origin;
  const expectedRpId = getRpId(c.env, c.req.url);

  try {
    const { counter } = await verifyPasskeyRegistration({
      expectedChallenge: body.challenge,
      expectedOrigin,
      expectedRpId,
      credentialId: body.credentialId,
      clientDataJSON: body.clientDataJSON,
      authenticatorData: body.authenticatorData,
      publicKeySpki: body.publicKeySpki,
      algorithm: body.algorithm ?? -7,
    });

    await c.env.DB.prepare(
      `INSERT INTO passkey_credentials (id, user_id, public_key_spki, algorithm, counter, transports, device_name)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        body.credentialId,
        user.id,
        body.publicKeySpki,
        body.algorithm ?? -7,
        counter,
        JSON.stringify(body.transports ?? []),
        (body.deviceName || 'Fingerprint / Biometric Passkey').slice(0, 80)
      )
      .run();

    if (ch.replace_provider === 'google' || ch.replace_provider === 'x') {
      await c.env.DB.prepare('DELETE FROM auth_identities WHERE user_id = ? AND provider = ?')
        .bind(user.id, ch.replace_provider)
        .run();
    } else if (ch.replace_provider === 'password') {
      await c.env.DB.prepare('UPDATE users SET password_hash = NULL WHERE id = ?').bind(user.id).run();
    }

    await writeAuditLog(c.env.DB, {
      userId: user.id,
      action: 'user.passkey_registered',
      detail: { replaced: ch.replace_provider },
      clientIp: getClientIp(c.req.raw),
    });

    return c.json({ ok: true });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Passkey verification failed.' }, 400);
  }
});

authRoutes.post('/passkey/login/options', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { email?: string };
  const challenge = randomToken(32);
  const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();

  await c.env.DB.prepare(
    `INSERT INTO auth_challenges (id, challenge, purpose, expires_at)
     VALUES (?, ?, 'webauthn_login', ?)`
  )
    .bind(crypto.randomUUID(), challenge, expiresAt)
    .run();

  let allowCredentials: { type: 'public-key'; id: string; transports?: string[] }[] = [];
  if (body.email) {
    const u = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?')
      .bind(body.email.trim().toLowerCase())
      .first<{ id: string }>();
    if (u) {
      const creds = await c.env.DB.prepare('SELECT id, transports FROM passkey_credentials WHERE user_id = ?')
        .bind(u.id)
        .all<{ id: string; transports: string }>();
      allowCredentials = (creds.results ?? []).map((cr) => ({
        type: 'public-key',
        id: cr.id,
        transports: JSON.parse(cr.transports || '[]'),
      }));
    }
  }

  return c.json({
    challenge,
    rpId: getRpId(c.env, c.req.url),
    timeout: 60000,
    userVerification: 'preferred',
    allowCredentials,
  });
});

authRoutes.post('/passkey/login/verify', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    challenge?: string;
    credentialId?: string;
    clientDataJSON?: string;
    authenticatorData?: string;
    signature?: string;
  };

  if (!body.challenge || !body.credentialId || !body.clientDataJSON || !body.authenticatorData || !body.signature) {
    return c.json({ error: 'Incomplete passkey login assertion.' }, 400);
  }

  const ch = await c.env.DB.prepare(
    `SELECT id, expires_at FROM auth_challenges WHERE challenge = ? AND purpose = 'webauthn_login'`
  )
    .bind(body.challenge)
    .first<{ id: string; expires_at: string }>();

  if (!ch || new Date(ch.expires_at).getTime() < Date.now()) {
    return c.json({ error: 'Passkey login challenge expired. Please try again.' }, 400);
  }
  await c.env.DB.prepare('DELETE FROM auth_challenges WHERE id = ?').bind(ch.id).run();

  const cred = await c.env.DB.prepare(
    `SELECT p.id, p.user_id, p.public_key_spki, p.algorithm, p.counter, u.status
     FROM passkey_credentials p JOIN users u ON u.id = p.user_id
     WHERE p.id = ?`
  )
    .bind(body.credentialId)
    .first<{
      id: string;
      user_id: string;
      public_key_spki: string;
      algorithm: number;
      counter: number;
      status: string;
    }>();

  if (!cred) return c.json({ error: 'Passkey not recognized on this site.' }, 401);
  if (cred.status === 'suspended') return c.json({ error: 'Account suspended.' }, 403);

  try {
    const { newCounter } = await verifyPasskeyAssertion({
      expectedChallenge: body.challenge,
      expectedOrigin: new URL(c.req.url).origin,
      expectedRpId: getRpId(c.env, c.req.url),
      storedPublicKeySpki: cred.public_key_spki,
      storedAlgorithm: cred.algorithm,
      storedCounter: cred.counter,
      clientDataJSON: body.clientDataJSON,
      authenticatorData: body.authenticatorData,
      signature: body.signature,
    });

    const now = new Date().toISOString();
    await c.env.DB.prepare('UPDATE passkey_credentials SET counter = ?, last_used_at = ? WHERE id = ?')
      .bind(newCounter, now, cred.id)
      .run();

    await issueSessionCookie(c, cred.user_id, 'passkey', getClientIp(c.req.raw));
    await writeAuditLog(c.env.DB, {
      userId: cred.user_id,
      action: 'user.passkey_login',
      clientIp: getClientIp(c.req.raw),
    });

    return c.json({ ok: true });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Passkey signature verification failed.' }, 401);
  }
});
