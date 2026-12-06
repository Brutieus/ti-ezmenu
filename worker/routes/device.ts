import { Hono } from 'hono';
import type { AppContext, Bindings } from '../types';
import { randomToken, randomUserCode, sha256Hex } from '../lib/crypto';
import { checkRateLimit, writeAuditLog } from '../lib/rate-limit';

export const deviceRoutes = new Hono<AppContext>();
export const tvRuntimeRoutes = new Hono<AppContext>();

function getAppOrigin(env: Bindings, reqUrl: string): string {
  if (env.APP_ORIGIN) return env.APP_ORIGIN.replace(/\/$/, '');
  const u = new URL(reqUrl);
  return `${u.protocol}//${u.host}`;
}

function buildAbsoluteMediaUrl(env: Bindings, reqUrl: string, r2Key: string): string {
  const base = (env.MEDIA_PUBLIC_BASE || '/media').replace(/\/$/, '');
  if (base.startsWith('http://') || base.startsWith('https://')) {
    return `${base}/${r2Key}`;
  }
  return `${getAppOrigin(env, reqUrl)}${base}/${r2Key}`;
}

function getClientIp(req: Request): string {
  return req.headers.get('CF-Connecting-IP') || req.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() || '127.0.0.1';
}

// ============================================================================
// RFC 8628 Device Flow (/api/device/*)
// ============================================================================
deviceRoutes.post('/code', async (c) => {
  const ip = getClientIp(c.req.raw);
  const rl = await checkRateLimit(c.env.DB, `device_code:${ip}`, 20, 300);
  if (!rl.allowed) return c.json({ error: 'slow_down', error_description: 'Too many pairing codes requested.' }, 429);

  const body = (await c.req.json().catch(() => ({}))) as {
    platform?: string;
    app_version?: string;
  };

  const deviceCode = randomToken(32);
  const deviceCodeHash = await sha256Hex(deviceCode);
  let userCode = randomUserCode();

  // Ensure uniqueness of readable user_code
  for (let attempt = 0; attempt < 5; attempt++) {
    const clash = await c.env.DB.prepare('SELECT id FROM device_codes WHERE user_code = ?').bind(userCode).first();
    if (!clash) break;
    userCode = randomUserCode();
  }

  const expiresIn = 600; // 10 minutes
  const interval = 5;
  const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();
  const origin = getAppOrigin(c.env, c.req.url);
  const verificationUri = `${origin}/activate`;
  const verificationUriComplete = `${verificationUri}?code=${encodeURIComponent(userCode)}`;

  await c.env.DB.prepare(
    `INSERT INTO device_codes (id, device_code_hash, user_code, status, platform, app_version, interval_seconds, expires_at)
     VALUES (?, ?, ?, 'pending', ?, ?, ?, ?)`
  )
    .bind(
      crypto.randomUUID(),
      deviceCodeHash,
      userCode,
      (body.platform || 'web').slice(0, 32),
      (body.app_version || '1.0.0').slice(0, 32),
      interval,
      expiresAt
    )
    .run();

  return c.json({
    device_code: deviceCode,
    user_code: userCode,
    verification_uri: verificationUri,
    verification_uri_complete: verificationUriComplete,
    expires_in: expiresIn,
    interval,
  });
});

deviceRoutes.post('/token', async (c) => {
  const { device_code } = (await c.req.json().catch(() => ({}))) as { device_code?: string };
  if (!device_code) return c.json({ error: 'invalid_request' }, 400);

  const hash = await sha256Hex(device_code);
  const row = await c.env.DB.prepare(
    `SELECT id, status, screen_id, raw_screen_token, interval_seconds, last_polled_at, expires_at
     FROM device_codes WHERE device_code_hash = ?`
  )
    .bind(hash)
    .first<{
      id: string;
      status: string;
      screen_id: string | null;
      raw_screen_token: string | null;
      interval_seconds: number;
      last_polled_at: string | null;
      expires_at: string;
    }>();

  if (!row) return c.json({ error: 'expired_token' }, 400);
  if (new Date(row.expires_at).getTime() < Date.now() || row.status === 'expired' || row.status === 'consumed') {
    return c.json({ error: 'expired_token' }, 400);
  }
  if (row.status === 'denied') {
    return c.json({ error: 'access_denied' }, 400);
  }

  // Enforce polling interval (RFC 8628 slow_down if polled faster than interval - 1s jitter allowance)
  const nowMs = Date.now();
  if (row.last_polled_at) {
    const elapsedSec = (nowMs - new Date(row.last_polled_at).getTime()) / 1000;
    if (elapsedSec < Math.max(1, row.interval_seconds - 1.2)) {
      const nextInterval = row.interval_seconds + 2;
      await c.env.DB.prepare('UPDATE device_codes SET interval_seconds = ?, last_polled_at = ? WHERE id = ?')
        .bind(nextInterval, new Date(nowMs).toISOString(), row.id)
        .run();
      return c.json({ error: 'slow_down', interval: nextInterval }, 400);
    }
  }

  if (row.status === 'pending') {
    await c.env.DB.prepare('UPDATE device_codes SET last_polled_at = ? WHERE id = ?')
      .bind(new Date(nowMs).toISOString(), row.id)
      .run();
    return c.json({ error: 'authorization_pending' }, 400);
  }

  if (row.status === 'approved' && row.raw_screen_token) {
    const token = row.raw_screen_token;
    await c.env.DB.prepare(
      `UPDATE device_codes SET status = 'consumed', raw_screen_token = NULL, last_polled_at = ? WHERE id = ?`
    )
      .bind(new Date(nowMs).toISOString(), row.id)
      .run();

    return c.json({
      access_token: token,
      token_type: 'Bearer',
      screen_id: row.screen_id,
    });
  }

  return c.json({ error: 'expired_token' }, 400);
});

// Phone / Web lookup & approval endpoints (require logged-in session)
deviceRoutes.get('/lookup', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Authentication required.' }, 401);

  const rawCode = (c.req.query('code') || '').trim().toUpperCase();
  const normalized = rawCode.length === 8 && !rawCode.includes('-') ? `${rawCode.slice(0, 4)}-${rawCode.slice(4)}` : rawCode;

  const ip = getClientIp(c.req.raw);
  const rl = await checkRateLimit(c.env.DB, `device_lookup:${ip}`, 20, 300);
  if (!rl.allowed) return c.json({ error: 'Too many code lookups. Please wait.' }, 429);

  const row = await c.env.DB.prepare(
    `SELECT id, user_code, status, platform, app_version, expires_at
     FROM device_codes WHERE user_code = ?`
  )
    .bind(normalized)
    .first<{
      id: string;
      user_code: string;
      status: string;
      platform: string;
      app_version: string;
      expires_at: string;
    }>();

  if (!row || row.status !== 'pending' || new Date(row.expires_at).getTime() < Date.now()) {
    return c.json({ error: 'Invalid or expired TV pairing code.' }, 404);
  }

  const screens = await c.env.DB.prepare(
    `SELECT id, name, play_mode, token_hash IS NOT NULL as is_paired FROM screens WHERE user_id = ? ORDER BY created_at ASC`
  )
    .bind(user.id)
    .all();

  return c.json({
    code: row.user_code,
    platform: row.platform,
    app_version: row.app_version,
    screens: screens.results ?? [],
    screen_limit: user.screen_limit,
  });
});

deviceRoutes.post('/approve', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Authentication required.' }, 401);
  if (!user.email_verified_at) {
    return c.json({ error: 'Please verify your email address before pairing a TV.', code: 'email_unverified' }, 403);
  }

  const body = (await c.req.json().catch(() => ({}))) as {
    user_code?: string;
    screen_id?: string;
    screen_name?: string;
  };

  const rawCode = (body.user_code || '').trim().toUpperCase();
  const normalized = rawCode.length === 8 && !rawCode.includes('-') ? `${rawCode.slice(0, 4)}-${rawCode.slice(4)}` : rawCode;

  const dc = await c.env.DB.prepare(
    `SELECT id, status, platform, app_version, expires_at FROM device_codes WHERE user_code = ?`
  )
    .bind(normalized)
    .first<{ id: string; status: string; platform: string; app_version: string; expires_at: string }>();

  if (!dc || dc.status !== 'pending' || new Date(dc.expires_at).getTime() < Date.now()) {
    return c.json({ error: 'Pairing code expired or invalid.' }, 404);
  }

  const rawScreenToken = randomToken(32);
  const screenTokenHash = await sha256Hex(rawScreenToken);
  const now = new Date().toISOString();

  let screenId = body.screen_id;
  let screenName = (body.screen_name || '').trim();

  if (screenId) {
    const existing = await c.env.DB.prepare('SELECT id, name FROM screens WHERE id = ? AND user_id = ?')
      .bind(screenId, user.id)
      .first<{ id: string; name: string }>();
    if (!existing) return c.json({ error: 'Selected screen not found.' }, 404);
    screenName = existing.name;

    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE screens SET token_hash = ?, paired_at = ?, last_seen_at = ?, platform = ?, app_version = ?, updated_at = ?
         WHERE id = ?`
      ).bind(screenTokenHash, now, now, dc.platform, dc.app_version, now, screenId),
      c.env.DB.prepare(
        `UPDATE device_codes SET status = 'approved', user_id = ?, screen_id = ?, raw_screen_token = ? WHERE id = ?`
      ).bind(user.id, screenId, rawScreenToken, dc.id),
    ]);
  } else {
    const cnt = await c.env.DB.prepare('SELECT COUNT(*) as c FROM screens WHERE user_id = ?')
      .bind(user.id)
      .first<{ c: number }>();
    if ((cnt?.c ?? 0) >= user.screen_limit) {
      return c.json(
        { error: `Maximum of ${user.screen_limit} TV screens reached. Pick an existing screen slot.`, code: 'screen_limit' },
        409
      );
    }

    screenId = crypto.randomUUID();
    screenName = screenName || `Menu TV ${(cnt?.c ?? 0) + 1}`;

    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO screens (id, user_id, name, token_hash, paired_at, last_seen_at, platform, app_version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(screenId, user.id, screenName, screenTokenHash, now, now, dc.platform, dc.app_version),
      c.env.DB.prepare(
        `UPDATE device_codes SET status = 'approved', user_id = ?, screen_id = ?, raw_screen_token = ? WHERE id = ?`
      ).bind(user.id, screenId, rawScreenToken, dc.id),
    ]);
  }

  await writeAuditLog(c.env.DB, {
    userId: user.id,
    action: 'screen.paired_qr',
    detail: { screenId, platform: dc.platform },
    clientIp: getClientIp(c.req.raw),
  });

  return c.json({ ok: true, screen_id: screenId, screen_name: screenName });
});

deviceRoutes.post('/deny', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Authentication required.' }, 401);
  const { user_code } = (await c.req.json().catch(() => ({}))) as { user_code?: string };
  if (user_code) {
    await c.env.DB.prepare(`UPDATE device_codes SET status = 'denied' WHERE user_code = ?`)
      .bind(user_code.trim().toUpperCase())
      .run();
  }
  return c.json({ ok: true });
});

// ============================================================================
// TV Player Runtime Routes (/api/tv/* — Authenticated with Bearer Screen Token)
// ============================================================================
async function resolveScreenFromBearer(c: any) {
  const auth = c.req.header('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;
  const raw = auth.slice(7).trim();
  if (!raw) return null;
  const hash = await sha256Hex(raw);

  const screen = await c.env.DB.prepare(
    `SELECT s.*, u.status as user_status
     FROM screens s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`
  )
    .bind(hash)
    .first();

  if (!screen || screen.user_status !== 'active') return null;
  return screen;
}

tvRuntimeRoutes.get('/manifest', async (c) => {
  const screen = await resolveScreenFromBearer(c);
  if (!screen) {
    return c.json({ error: 'Screen token revoked or invalid.', code: 'revoked' }, 401);
  }

  const etag = `"v${screen.content_version}-${screen.id.slice(0, 8)}"`;
  const ifNoneMatch = c.req.header('If-None-Match');

  // Update last_seen_at quietly
  await c.env.DB.prepare('UPDATE screens SET last_seen_at = ? WHERE id = ?')
    .bind(new Date().toISOString(), screen.id)
    .run();

  if (ifNoneMatch && ifNoneMatch === etag) {
    return new Response(null, {
      status: 304,
      headers: {
        ETag: etag,
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Expose-Headers': 'ETag',
      },
    });
  }

  const itemsRes = await c.env.DB.prepare(
    `SELECT si.position, si.duration_seconds,
            a.id as asset_id, a.name, a.kind, a.mime, a.width, a.height, a.duration, a.r2_key, a.version
     FROM screen_items si
     JOIN assets a ON a.id = si.asset_id
     WHERE si.screen_id = ? AND a.status = 'ready'
     ORDER BY si.position ASC`
  )
    .bind(screen.id)
    .all<any>();

  const allItems = (itemsRes.results ?? []).map((it: any) => ({
    asset_id: it.asset_id,
    name: it.name,
    kind: it.kind,
    mime: it.mime,
    width: it.width,
    height: it.height,
    video_duration: it.duration,
    duration_seconds: it.duration_seconds,
    version: it.version,
    url: buildAbsoluteMediaUrl(c.env, c.req.url, it.r2_key),
  }));

  // In Static Image mode, only the top image (or top item if none are images) is served to the TV
  const items =
    screen.play_mode === 'static'
      ? (() => {
          const topImage = allItems.find((it: any) => it.kind === 'image') || allItems[0];
          return topImage ? [topImage] : [];
        })()
      : allItems;

  c.header('ETag', etag);
  c.header('Access-Control-Expose-Headers', 'ETag');
  c.header('Cache-Control', 'no-cache');

  return c.json({
    screen: {
      id: screen.id,
      name: screen.name,
      play_mode: screen.play_mode,
      rotation: screen.rotation,
      fit_mode: screen.fit_mode,
      bg_color: screen.bg_color,
      crossfade: screen.play_mode === 'static' ? false : Boolean(screen.crossfade),
      content_version: screen.content_version,
    },
    poll_interval_seconds: 30,
    items,
  });
});

tvRuntimeRoutes.post('/heartbeat', async (c) => {
  const screen = await resolveScreenFromBearer(c);
  if (!screen) return c.json({ error: 'revoked' }, 401);

  const body = (await c.req.json().catch(() => ({}))) as {
    platform?: string;
    app_version?: string;
  };
  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE screens SET last_seen_at = ?, platform = COALESCE(?, platform), app_version = COALESCE(?, app_version) WHERE id = ?`
  )
    .bind(now, body.platform ?? null, body.app_version ?? null, screen.id)
    .run();

  return c.json({ ok: true, content_version: screen.content_version });
});

// In-TV Sign Out ("Sign out of this TV" — required by Samsung QA login/logout rules)
tvRuntimeRoutes.post('/unpair', async (c) => {
  const screen = await resolveScreenFromBearer(c);
  if (!screen) return c.json({ ok: true });

  await c.env.DB.prepare(
    `UPDATE screens SET token_hash = NULL, paired_at = NULL, last_seen_at = NULL, updated_at = ? WHERE id = ?`
  )
    .bind(new Date().toISOString(), screen.id)
    .run();

  await writeAuditLog(c.env.DB, {
    userId: screen.user_id,
    action: 'screen.unpaired_tv',
    detail: { screenId: screen.id },
  });

  return c.json({ ok: true });
});
