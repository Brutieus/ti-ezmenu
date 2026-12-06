import { Hono } from 'hono';
import { deleteCookie } from 'hono/cookie';
import type { AppContext, Bindings } from '../types';
import { hashPassword, randomToken, sha256Hex, verifyPassword } from '../lib/crypto';
import { sendMail } from '../lib/email';
import { writeAuditLog } from '../lib/rate-limit';

export const accountRoutes = new Hono<AppContext>();

function getAppOrigin(env: Bindings, reqUrl: string): string {
  if (env.APP_ORIGIN) return env.APP_ORIGIN.replace(/\/$/, '');
  const u = new URL(reqUrl);
  return `${u.protocol}//${u.host}`;
}

function getClientIp(req: Request): string | undefined {
  return req.headers.get('CF-Connecting-IP') || req.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() || '127.0.0.1';
}

async function countRemainingAuthMethods(
  db: D1Database,
  userId: string,
  excluding: { provider?: string; passkeyId?: string }
): Promise<number> {
  const u = await db
    .prepare('SELECT password_hash FROM users WHERE id = ?')
    .bind(userId)
    .first<{ password_hash: string | null }>();
  const identities = await db
    .prepare('SELECT provider FROM auth_identities WHERE user_id = ?')
    .bind(userId)
    .all<{ provider: string }>();
  const passkeys = await db
    .prepare('SELECT id FROM passkey_credentials WHERE user_id = ?')
    .bind(userId)
    .all<{ id: string }>();

  let count = 0;
  if (u?.password_hash && excluding.provider !== 'password') count += 1;
  for (const idRow of identities.results ?? []) {
    if (idRow.provider !== excluding.provider) count += 1;
  }
  for (const pk of passkeys.results ?? []) {
    if (pk.id !== excluding.passkeyId) count += 1;
  }
  return count;
}

// Require session for all /api/account/* routes except token confirmation endpoints
accountRoutes.use('*', async (c, next) => {
  const path = c.req.path;
  if (path.endsWith('/confirm-email-change') || path.endsWith('/backup-emails/verify')) {
    return next();
  }
  const user = c.get('user');
  if (!user) return c.json({ error: 'Authentication required.' }, 401);
  return next();
});

// Update Full Name & Phone Number
accountRoutes.patch('/profile', async (c) => {
  const user = c.get('user')!;
  const body = (await c.req.json().catch(() => ({}))) as {
    full_name?: string;
    phone?: string;
  };

  const fullName = typeof body.full_name === 'string' ? body.full_name.trim().slice(0, 120) : user.full_name;
  const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 40) : user.phone;
  const now = new Date().toISOString();

  await c.env.DB.prepare('UPDATE users SET full_name = ?, phone = ?, updated_at = ? WHERE id = ?')
    .bind(fullName, phone, now, user.id)
    .run();

  await writeAuditLog(c.env.DB, {
    userId: user.id,
    action: 'account.profile_updated',
    clientIp: getClientIp(c.req.raw),
  });

  return c.json({ ok: true, full_name: fullName, phone });
});

// Change password OR set password (e.g. when switching from Google/X sign-in to Email/Password)
accountRoutes.post('/change-password', async (c) => {
  const user = c.get('user')!;
  const body = (await c.req.json().catch(() => ({}))) as {
    current_password?: string;
    new_password?: string;
    unlink_provider?: 'google' | 'x';
  };

  const newPassword = body.new_password || '';
  if (newPassword.length < 10) {
    return c.json({ error: 'New password must be at least 10 characters long.' }, 400);
  }

  const dbUser = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?')
    .bind(user.id)
    .first<{ password_hash: string | null }>();

  if (dbUser?.password_hash) {
    const valid = await verifyPassword(body.current_password || '', dbUser.password_hash);
    if (!valid) {
      return c.json({ error: 'Current password is incorrect.' }, 401);
    }
  }

  const newHash = await hashPassword(newPassword);
  const now = new Date().toISOString();
  const currentSessionHash = c.get('sessionTokenHash');

  await c.env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
    .bind(newHash, now, user.id)
    .run();

  if (currentSessionHash) {
    await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?')
      .bind(user.id, currentSessionHash)
      .run();
  }

  // Optional atomic switch: e.g., user signed up with Google, sets an Email/Password, and unlinks Google in one step!
  if (body.unlink_provider === 'google' || body.unlink_provider === 'x') {
    await c.env.DB.prepare('DELETE FROM auth_identities WHERE user_id = ? AND provider = ?')
      .bind(user.id, body.unlink_provider)
      .run();
  }

  await writeAuditLog(c.env.DB, {
    userId: user.id,
    action: dbUser?.password_hash ? 'account.password_changed' : 'account.password_set',
    detail: { unlinked: body.unlink_provider ?? null },
    clientIp: getClientIp(c.req.raw),
  });

  return c.json({ ok: true });
});

// Disconnect Google, X, or Password sign-in (safeguarded so user always retains >=1 sign-in method)
accountRoutes.delete('/identities/:provider', async (c) => {
  const user = c.get('user')!;
  const provider = c.req.param('provider');
  if (provider !== 'google' && provider !== 'x' && provider !== 'password') {
    return c.json({ error: 'Invalid sign-in provider.' }, 400);
  }

  const remaining = await countRemainingAuthMethods(c.env.DB, user.id, { provider });
  if (remaining < 1) {
    return c.json(
      {
        error:
          'You cannot remove your only active sign-in method. Link another provider, add a passkey, or set a password first.',
      },
      400
    );
  }

  if (provider === 'password') {
    await c.env.DB.prepare('UPDATE users SET password_hash = NULL, updated_at = ? WHERE id = ?')
      .bind(new Date().toISOString(), user.id)
      .run();
  } else {
    await c.env.DB.prepare('DELETE FROM auth_identities WHERE user_id = ? AND provider = ?')
      .bind(user.id, provider)
      .run();
  }

  await writeAuditLog(c.env.DB, {
    userId: user.id,
    action: 'account.identity_removed',
    detail: { provider },
    clientIp: getClientIp(c.req.raw),
  });

  return c.json({ ok: true });
});

// Remove a Passkey
accountRoutes.delete('/passkeys/:id', async (c) => {
  const user = c.get('user')!;
  const pkId = c.req.param('id');

  const remaining = await countRemainingAuthMethods(c.env.DB, user.id, { passkeyId: pkId });
  if (remaining < 1) {
    return c.json(
      {
        error:
          'This passkey is your only active sign-in method. Add a password or connect Google/X before removing it.',
      },
      400
    );
  }

  await c.env.DB.prepare('DELETE FROM passkey_credentials WHERE id = ? AND user_id = ?')
    .bind(pkId, user.id)
    .run();

  await writeAuditLog(c.env.DB, {
    userId: user.id,
    action: 'account.passkey_removed',
    clientIp: getClientIp(c.req.raw),
  });

  return c.json({ ok: true });
});

// Request Primary Email Change (sends verification link to NEW email per Build Plan)
accountRoutes.post('/change-email', async (c) => {
  const user = c.get('user')!;
  const body = (await c.req.json().catch(() => ({}))) as {
    new_email?: string;
    password?: string;
  };

  const newEmail = (body.new_email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
    return c.json({ error: 'Please enter a valid email address.' }, 400);
  }
  if (newEmail === user.email.toLowerCase()) {
    return c.json({ error: 'That is already your primary email address.' }, 400);
  }

  const dbUser = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?')
    .bind(user.id)
    .first<{ password_hash: string | null }>();

  if (dbUser?.password_hash) {
    const ok = await verifyPassword(body.password || '', dbUser.password_hash);
    if (!ok) return c.json({ error: 'Password required to change primary email.' }, 401);
  }

  const taken = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(newEmail).first();
  if (taken) {
    return c.json({ error: 'That email address is already in use by another account.' }, 409);
  }

  const raw = randomToken(32);
  const tokenHash = await sha256Hex(raw);
  const expiresAt = new Date(Date.now() + 60 * 60_000).toISOString();

  await c.env.DB.prepare(
    `INSERT INTO email_tokens (id, token_hash, user_id, purpose, new_email, expires_at)
     VALUES (?, ?, ?, 'change_email', ?, ?)`
  )
    .bind(crypto.randomUUID(), tokenHash, user.id, newEmail, expiresAt)
    .run();

  const origin = getAppOrigin(c.env, c.req.url);
  const link = `${origin}/confirm-email-change?token=${encodeURIComponent(raw)}`;
  await sendMail(c.env, {
    to: newEmail,
    subject: 'Confirm your new TI EZMenu primary email',
    text: `Click to confirm changing your TI EZMenu primary email to ${newEmail}: ${link}`,
    html: `<p>Confirm changing your TI EZMenu primary email to <strong>${newEmail}</strong>:</p><p><a href="${link}">${link}</a></p>`,
    actionUrl: link,
  });

  return c.json({ ok: true, message: `Confirmation link sent to ${newEmail}.` });
});

accountRoutes.post('/confirm-email-change', async (c) => {
  const { token } = (await c.req.json().catch(() => ({}))) as { token?: string };
  if (!token) return c.json({ error: 'Token required.' }, 400);

  const tokenHash = await sha256Hex(token);
  const row = await c.env.DB.prepare(
    `SELECT id, user_id, purpose, new_email, expires_at, used_at FROM email_tokens WHERE token_hash = ?`
  )
    .bind(tokenHash)
    .first<{
      id: string;
      user_id: string;
      purpose: string;
      new_email: string | null;
      expires_at: string;
      used_at: string | null;
    }>();

  if (!row || row.purpose !== 'change_email' || !row.new_email || row.used_at) {
    return c.json({ error: 'Invalid or already-used confirmation link.' }, 400);
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return c.json({ error: 'This email change link has expired.', expired: true }, 400);
  }

  const now = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE email_tokens SET used_at = ? WHERE id = ?').bind(now, row.id),
    c.env.DB.prepare('UPDATE users SET email = ?, email_verified_at = ?, updated_at = ? WHERE id = ?').bind(
      row.new_email,
      now,
      now,
      row.user_id
    ),
    c.env.DB.prepare('DELETE FROM backup_emails WHERE user_id = ? AND email = ?').bind(row.user_id, row.new_email),
  ]);

  await writeAuditLog(c.env.DB, { userId: row.user_id, action: 'account.email_changed', clientIp: getClientIp(c.req.raw) });
  return c.json({ ok: true, new_email: row.new_email });
});

// ============================================================================
// Backup Emails (Add, Verify, Promote to Primary, Delete)
// ============================================================================
accountRoutes.post('/backup-emails', async (c) => {
  const user = c.get('user')!;
  const { email } = (await c.req.json().catch(() => ({}))) as { email?: string };
  const normalized = (email || '').trim().toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return c.json({ error: 'Please enter a valid backup email address.' }, 400);
  }
  if (normalized === user.email.toLowerCase()) {
    return c.json({ error: 'This address is already your primary email.' }, 400);
  }

  const primaryTaken = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(normalized).first();
  const verifiedBackupTaken = await c.env.DB.prepare(
    'SELECT id FROM backup_emails WHERE email = ? AND verified_at IS NOT NULL'
  )
    .bind(normalized)
    .first();

  if (primaryTaken || verifiedBackupTaken) {
    return c.json({ error: 'That email address is already linked to an account.' }, 409);
  }

  const countRow = await c.env.DB.prepare('SELECT COUNT(*) as c FROM backup_emails WHERE user_id = ?')
    .bind(user.id)
    .first<{ c: number }>();
  if ((countRow?.c ?? 0) >= 5) {
    return c.json({ error: 'Maximum of 5 backup emails allowed per account.' }, 400);
  }

  const backupId = crypto.randomUUID();
  await c.env.DB.prepare('INSERT INTO backup_emails (id, user_id, email) VALUES (?, ?, ?)')
    .bind(backupId, user.id, normalized)
    .run();

  const raw = randomToken(32);
  const tokenHash = await sha256Hex(raw);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60_000).toISOString();

  await c.env.DB.prepare(
    `INSERT INTO email_tokens (id, token_hash, user_id, purpose, new_email, backup_email_id, expires_at)
     VALUES (?, ?, ?, 'verify_backup_email', ?, ?, ?)`
  )
    .bind(crypto.randomUUID(), tokenHash, user.id, normalized, backupId, expiresAt)
    .run();

  const origin = getAppOrigin(c.env, c.req.url);
  const link = `${origin}/verify-backup-email?token=${encodeURIComponent(raw)}`;
  await sendMail(c.env, {
    to: normalized,
    subject: 'Verify your TI EZMenu backup email',
    text: `Verify ${normalized} as a recovery backup email on your TI EZMenu account: ${link}`,
    html: `<p>Click to verify <strong>${normalized}</strong> as a recovery backup email for TI EZMenu:</p><p><a href="${link}">${link}</a></p>`,
    actionUrl: link,
  });

  return c.json({ ok: true, id: backupId, email: normalized });
});

accountRoutes.post('/backup-emails/verify', async (c) => {
  const { token } = (await c.req.json().catch(() => ({}))) as { token?: string };
  if (!token) return c.json({ error: 'Verification token required.' }, 400);

  const tokenHash = await sha256Hex(token);
  const row = await c.env.DB.prepare(
    `SELECT id, user_id, purpose, backup_email_id, expires_at, used_at FROM email_tokens WHERE token_hash = ?`
  )
    .bind(tokenHash)
    .first<{
      id: string;
      user_id: string;
      purpose: string;
      backup_email_id: string | null;
      expires_at: string;
      used_at: string | null;
    }>();

  if (!row || row.purpose !== 'verify_backup_email' || !row.backup_email_id || row.used_at) {
    return c.json({ error: 'Invalid or already-used backup verification link.' }, 400);
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return c.json({ error: 'This verification link has expired.', expired: true }, 400);
  }

  const now = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE email_tokens SET used_at = ? WHERE id = ?').bind(now, row.id),
    c.env.DB.prepare('UPDATE backup_emails SET verified_at = ? WHERE id = ? AND user_id = ?').bind(
      now,
      row.backup_email_id,
      row.user_id
    ),
  ]);

  return c.json({ ok: true });
});

// Promote a verified backup email to Primary (and retain previous primary as verified backup!)
accountRoutes.post('/backup-emails/:id/make-primary', async (c) => {
  const user = c.get('user')!;
  const backupId = c.req.param('id');

  const backup = await c.env.DB.prepare(
    'SELECT id, email, verified_at FROM backup_emails WHERE id = ? AND user_id = ?'
  )
    .bind(backupId, user.id)
    .first<{ id: string; email: string; verified_at: string | null }>();

  if (!backup) return c.json({ error: 'Backup email not found.' }, 404);
  if (!backup.verified_at) {
    return c.json({ error: 'Verify this backup email first before making it primary.' }, 400);
  }

  const oldPrimary = user.email.toLowerCase();
  const now = new Date().toISOString();

  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET email = ?, email_verified_at = ?, updated_at = ? WHERE id = ?').bind(
      backup.email,
      now,
      now,
      user.id
    ),
    c.env.DB.prepare('UPDATE backup_emails SET email = ?, verified_at = ? WHERE id = ? AND user_id = ?').bind(
      oldPrimary,
      now,
      backup.id,
      user.id
    ),
  ]);

  await writeAuditLog(c.env.DB, {
    userId: user.id,
    action: 'account.backup_promoted_to_primary',
    clientIp: getClientIp(c.req.raw),
  });

  return c.json({ ok: true, primary_email: backup.email });
});

accountRoutes.delete('/backup-emails/:id', async (c) => {
  const user = c.get('user')!;
  const backupId = c.req.param('id');
  await c.env.DB.prepare('DELETE FROM backup_emails WHERE id = ? AND user_id = ?')
    .bind(backupId, user.id)
    .run();
  return c.json({ ok: true });
});

// Usage & Quotas
accountRoutes.get('/usage', async (c) => {
  const user = c.get('user')!;
  const fileCount = await c.env.DB.prepare(
    `SELECT COUNT(*) as c, COALESCE(SUM(size), 0) as total_bytes
     FROM assets WHERE user_id = ? AND status = 'ready'`
  )
    .bind(user.id)
    .first<{ c: number; total_bytes: number }>();

  const screenCount = await c.env.DB.prepare('SELECT COUNT(*) as c FROM screens WHERE user_id = ?')
    .bind(user.id)
    .first<{ c: number }>();

  return c.json({
    storage_used_bytes: fileCount?.total_bytes ?? 0,
    storage_quota_bytes: user.storage_quota_bytes,
    files_used: fileCount?.c ?? 0,
    file_limit: user.file_limit,
    screens_used: screenCount?.c ?? 0,
    screen_limit: user.screen_limit,
  });
});

accountRoutes.post('/sign-out-everywhere', async (c) => {
  const user = c.get('user')!;
  await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id).run();
  deleteCookie(c, 'tiezmenu_session', { path: '/' });
  await writeAuditLog(c.env.DB, { userId: user.id, action: 'account.sign_out_everywhere', clientIp: getClientIp(c.req.raw) });
  return c.json({ ok: true });
});

// Delete Account (wipes R2 media objects + D1 rows)
accountRoutes.delete('/', async (c) => {
  const user = c.get('user')!;
  const body = (await c.req.json().catch(() => ({}))) as { password?: string; confirm?: string };

  const dbUser = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?')
    .bind(user.id)
    .first<{ password_hash: string | null }>();

  if (dbUser?.password_hash) {
    const ok = await verifyPassword(body.password || '', dbUser.password_hash);
    if (!ok) return c.json({ error: 'Password is required to permanently delete your account.' }, 401);
  } else if (body.confirm !== 'DELETE') {
    return c.json({ error: 'Type DELETE to confirm permanent account deletion.' }, 400);
  }

  const assets = await c.env.DB.prepare('SELECT r2_key FROM assets WHERE user_id = ?')
    .bind(user.id)
    .all<{ r2_key: string }>();

  const keys = (assets.results ?? []).map((a) => a.r2_key).filter(Boolean);
  for (const key of keys) {
    await c.env.MEDIA.delete(key).catch(() => {});
  }

  await writeAuditLog(c.env.DB, { actorId: user.id, action: 'account.deleted', clientIp: getClientIp(c.req.raw) });
  await c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id).run();
  deleteCookie(c, 'tiezmenu_session', { path: '/' });

  return c.json({ ok: true });
});
