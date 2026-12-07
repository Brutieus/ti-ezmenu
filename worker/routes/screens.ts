import { Hono } from 'hono';
import type { AppContext, Bindings } from '../types';
import { writeAuditLog } from '../lib/rate-limit';

export const screensRoutes = new Hono<AppContext>();

function buildMediaUrl(env: Bindings, r2Key: string): string {
  const base = (env.MEDIA_PUBLIC_BASE || '/media').replace(/\/$/, '');
  return `${base}/${r2Key}`;
}

function isOnline(lastSeenAt: string | null): boolean {
  if (!lastSeenAt) return false;
  return Date.now() - new Date(lastSeenAt).getTime() <= 90_000;
}

screensRoutes.use('*', async (c, next) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Authentication required.' }, 401);
  if (c.req.method !== 'GET' && !user.email_verified_at) {
    return c.json({ error: 'Verify your email address before managing TV screens.', code: 'email_unverified' }, 403);
  }
  return next();
});

screensRoutes.get('/', async (c) => {
  const user = c.get('user')!;
  const screensRes = await c.env.DB.prepare(
    `SELECT id, name, play_mode, rotation, fit_mode, bg_color, crossfade,
            content_version, token_hash IS NOT NULL as is_paired, paired_at, last_seen_at, platform, app_version, created_at
     FROM screens
     WHERE user_id = ?
     ORDER BY created_at ASC`
  )
    .bind(user.id)
    .all<any>();

  const screens = screensRes.results ?? [];
  const enriched = [];

  for (const s of screens) {
    const itemsRes = await c.env.DB.prepare(
      `SELECT si.id, si.asset_id, si.position, si.duration_seconds,
              a.name, a.kind, a.mime, a.width, a.height, a.duration, a.r2_key, a.version
       FROM screen_items si
       JOIN assets a ON a.id = si.asset_id
       WHERE si.screen_id = ? AND a.status = 'ready'
       ORDER BY si.position ASC`
    )
      .bind(s.id)
      .all<any>();

    enriched.push({
      ...s,
      is_paired: Boolean(s.is_paired),
      crossfade: Boolean(s.crossfade),
      online: Boolean(s.is_paired) && isOnline(s.last_seen_at),
      items: (itemsRes.results ?? []).map((it: any) => ({
        ...it,
        media_url: buildMediaUrl(c.env, it.r2_key),
      })),
    });
  }

  return c.json({
    screens: enriched,
    screen_limit: user.screen_limit,
  });
});

// Create Screen (atomic screen_limit check -> 409 screen_limit when limit reached)
screensRoutes.post('/', async (c) => {
  const user = c.get('user')!;
  const body = (await c.req.json().catch(() => ({}))) as {
    name?: string;
    play_mode?: 'loop' | 'browse' | 'static';
    rotation?: number;
    fit_mode?: 'contain' | 'cover';
    bg_color?: string;
    crossfade?: boolean;
  };

  const countRow = await c.env.DB.prepare('SELECT COUNT(*) as c FROM screens WHERE user_id = ?')
    .bind(user.id)
    .first<{ c: number }>();

  if ((countRow?.c ?? 0) >= user.screen_limit) {
    return c.json(
      { error: `Maximum of ${user.screen_limit} screens allowed per account.`, code: 'screen_limit' },
      409
    );
  }

  const id = crypto.randomUUID();
  const name = (body.name || `Screen ${(countRow?.c ?? 0) + 1}`).trim().slice(0, 80) || 'Menu Screen';
  const playMode = body.play_mode === 'browse' || body.play_mode === 'static' ? body.play_mode : 'loop';
  const rotation = body.rotation === 90 || body.rotation === 270 ? body.rotation : 0;
  const fitMode = body.fit_mode === 'cover' ? 'cover' : 'contain';
  const bgColor = /^#[0-9A-Fa-f]{6}$/.test(body.bg_color || '') ? body.bg_color! : '#0D0B09';
  const crossfade = body.crossfade === false ? 0 : 1;

  await c.env.DB.prepare(
    `INSERT INTO screens (id, user_id, name, play_mode, rotation, fit_mode, bg_color, crossfade)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(id, user.id, name, playMode, rotation, fitMode, bgColor, crossfade)
    .run();

  return c.json({ ok: true, id, name }, 201);
});

// Update Screen settings (name, loop/browse, 90° portrait rotation, contain/cover, bg_color, crossfade)
screensRoutes.patch('/:id', async (c) => {
  const user = c.get('user')!;
  const screenId = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT * FROM screens WHERE id = ? AND user_id = ?')
    .bind(screenId, user.id)
    .first<any>();

  if (!existing) return c.json({ error: 'Screen not found.' }, 404);

  const body = (await c.req.json().catch(() => ({}))) as {
    name?: string;
    play_mode?: 'loop' | 'browse' | 'static';
    rotation?: number;
    fit_mode?: 'contain' | 'cover';
    bg_color?: string;
    crossfade?: boolean;
  };

  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) || existing.name : existing.name;
  const playMode =
    body.play_mode === 'browse' || body.play_mode === 'loop' || body.play_mode === 'static'
      ? body.play_mode
      : existing.play_mode;
  const rotation =
    body.rotation === 0 || body.rotation === 90 || body.rotation === 270 ? body.rotation : existing.rotation;
  const fitMode = body.fit_mode === 'cover' || body.fit_mode === 'contain' ? body.fit_mode : existing.fit_mode;
  const bgColor =
    typeof body.bg_color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(body.bg_color)
      ? body.bg_color
      : existing.bg_color;
  const crossfade = typeof body.crossfade === 'boolean' ? (body.crossfade ? 1 : 0) : existing.crossfade;
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `UPDATE screens
     SET name = ?, play_mode = ?, rotation = ?, fit_mode = ?, bg_color = ?, crossfade = ?,
         content_version = content_version + 1, updated_at = ?
     WHERE id = ? AND user_id = ?`
  )
    .bind(name, playMode, rotation, fitMode, bgColor, crossfade, now, screenId, user.id)
    .run();

  return c.json({ ok: true });
});

// Replace assigned items & per-image durations (3 to 300s) for a screen
screensRoutes.put('/:id/items', async (c) => {
  const user = c.get('user')!;
  const screenId = c.req.param('id');

  const screen = await c.env.DB.prepare('SELECT id FROM screens WHERE id = ? AND user_id = ?')
    .bind(screenId, user.id)
    .first();
  if (!screen) return c.json({ error: 'Screen not found.' }, 404);

  const body = (await c.req.json().catch(() => ({}))) as {
    items?: { asset_id: string; duration_seconds?: number }[];
  };
  const items = Array.isArray(body.items) ? body.items : [];

  // Verify every asset belongs to this user and is ready
  for (const it of items) {
    const owned = await c.env.DB.prepare(
      `SELECT id FROM assets WHERE id = ? AND user_id = ? AND status = 'ready'`
    )
      .bind(it.asset_id, user.id)
      .first();
    if (!owned) {
      return c.json({ error: 'One or more selected menu items do not belong to your account.' }, 403);
    }
  }

  const now = new Date().toISOString();
  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare('DELETE FROM screen_items WHERE screen_id = ?').bind(screenId),
  ];

  const seen = new Set<string>();
  let pos = 0;
  for (const it of items) {
    if (seen.has(it.asset_id)) continue;
    seen.add(it.asset_id);
    const dur = Math.min(300, Math.max(3, Math.round(Number(it.duration_seconds) || 10)));
    stmts.push(
      c.env.DB.prepare(
        `INSERT INTO screen_items (id, screen_id, asset_id, position, duration_seconds)
         VALUES (?, ?, ?, ?, ?)`
      ).bind(crypto.randomUUID(), screenId, it.asset_id, pos++, dur)
    );
  }

  stmts.push(
    c.env.DB.prepare(
      'UPDATE screens SET content_version = content_version + 1, updated_at = ? WHERE id = ?'
    ).bind(now, screenId)
  );

  await c.env.DB.batch(stmts);
  return c.json({ ok: true });
});

// Remote Refresh Screen button (bumps content_version so TV reloads within ~40s)
screensRoutes.post('/:id/refresh', async (c) => {
  const user = c.get('user')!;
  const screenId = c.req.param('id');
  const res = await c.env.DB.prepare(
    `UPDATE screens SET content_version = content_version + 1, updated_at = ? WHERE id = ? AND user_id = ?`
  )
    .bind(new Date().toISOString(), screenId, user.id)
    .run();

  if (!res.meta.changes) return c.json({ error: 'Screen not found.' }, 404);
  return c.json({ ok: true });
});

// Unpair TV from web (clears token_hash -> TV receives 401 on next poll and returns to pairing!)
screensRoutes.post('/:id/unpair', async (c) => {
  const user = c.get('user')!;
  const screenId = c.req.param('id');
  const res = await c.env.DB.prepare(
    `UPDATE screens
     SET token_hash = NULL, paired_at = NULL, last_seen_at = NULL, platform = NULL, updated_at = ?
     WHERE id = ? AND user_id = ?`
  )
    .bind(new Date().toISOString(), screenId, user.id)
    .run();

  if (!res.meta.changes) return c.json({ error: 'Screen not found.' }, 404);
  await writeAuditLog(c.env.DB, { userId: user.id, action: 'screen.unpaired_web', detail: { screenId } });
  return c.json({ ok: true });
});

screensRoutes.delete('/:id', async (c) => {
  const user = c.get('user')!;
  const screenId = c.req.param('id');
  const res = await c.env.DB.prepare('DELETE FROM screens WHERE id = ? AND user_id = ?')
    .bind(screenId, user.id)
    .run();
  if (!res.meta.changes) return c.json({ error: 'Screen not found.' }, 404);
  return c.json({ ok: true });
});
