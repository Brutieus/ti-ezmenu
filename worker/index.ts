import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { cors } from 'hono/cors';
import type { AppContext, AuthUser } from './types';
import { sha256Hex } from './lib/crypto';
import { authRoutes } from './routes/auth';
import { accountRoutes } from './routes/account';
import { assetsRoutes } from './routes/assets';
import { screensRoutes } from './routes/screens';
import { deviceRoutes, tvRuntimeRoutes } from './routes/device';
import { adminRoutes } from './routes/admin';

const app = new Hono<AppContext>();

// Security headers
app.use('*', async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
});

// Any-origin CORS for Samsung Tizen .wgt (file:// or wgt:// origin) on TV & Device endpoints
app.use(
  '/api/tv/*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'If-None-Match'],
    exposeHeaders: ['ETag'],
  })
);
app.use(
  '/api/device/*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  })
);
app.use(
  '/api/auth/*',
  cors({
    origin: (origin) => origin || '*',
    credentials: true,
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  })
);

// Session resolution middleware
app.use('/api/*', async (c, next) => {
  c.set('user', null);
  c.set('sessionTokenHash', null);

  const rawToken = getCookie(c, 'tiezmenu_session');
  if (rawToken) {
    const tokenHash = await sha256Hex(rawToken);
    const adminGoogleEmail = (c.env.ADMIN_GOOGLE_EMAIL || 'slyguy133@sbcglobal.com').trim().toLowerCase();
    const row = await c.env.DB.prepare(
      `SELECT s.expires_at, s.auth_method,
              u.id, u.email, u.email_verified_at, u.password_hash IS NOT NULL as has_password,
              u.full_name, u.phone, u.role, u.status, u.screen_limit,
              u.storage_quota_bytes, u.storage_used_bytes, u.file_limit, u.created_at,
              EXISTS (
                SELECT 1 FROM auth_identities ai
                WHERE ai.user_id = u.id
                  AND ai.provider = 'google'
                  AND LOWER(ai.provider_email) = ?
              ) as has_admin_google
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
      .bind(adminGoogleEmail, tokenHash)
      .first<any>();

    if (row && new Date(row.expires_at).getTime() > Date.now() && row.status === 'active') {
      const isOwnerGoogleAdmin = row.auth_method === 'google' && Boolean(row.has_admin_google);
      const authUser: AuthUser = {
        id: row.id,
        email: row.email,
        email_verified_at: row.email_verified_at,
        has_password: Boolean(row.has_password),
        full_name: row.full_name || '',
        phone: row.phone || '',
        role: isOwnerGoogleAdmin ? 'admin' : 'user',
        status: row.status,
        screen_limit: row.screen_limit,
        storage_quota_bytes: row.storage_quota_bytes,
        storage_used_bytes: row.storage_used_bytes,
        file_limit: row.file_limit,
        created_at: row.created_at,
      };
      c.set('user', authUser);
      c.set('sessionTokenHash', tokenHash);
    }
  }

  return next();
});

// Health endpoint (fail-closed check for D1 + R2 bindings)
app.get('/api/health', async (c) => {
  if (!c.env.DB || !c.env.MEDIA) {
    return c.json({ ok: false, error: 'Missing required D1 or R2 binding' }, 500);
  }
  await c.env.DB.prepare('SELECT 1').first();
  return c.json({ ok: true, service: 'ti-ezmenu', time: new Date().toISOString() });
});

// Public abuse report endpoint
app.post('/api/reports', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    asset_id?: string;
    reason?: string;
    note?: string;
  };
  const reason = (body.reason || '').trim().slice(0, 120);
  if (!reason) return c.json({ error: 'Reason is required.' }, 400);

  await c.env.DB.prepare(
    `INSERT INTO reports (id, asset_id, reason, reporter_note)
     VALUES (?, ?, ?, ?)`
  )
    .bind(crypto.randomUUID(), body.asset_id || null, reason, (body.note || '').trim().slice(0, 500))
    .run();

  return c.json({ ok: true });
});

// Mount API route groups
app.route('/api/auth', authRoutes);
app.route('/api/account', accountRoutes);
app.route('/api/assets', assetsRoutes);
app.route('/api/screens', screensRoutes);
app.route('/api/device', deviceRoutes);
app.route('/api/tv', tvRuntimeRoutes);
app.route('/api/admin', adminRoutes);

// Stream R2 media (/media/:key) with HTTP Range support for smooth TV & browser video playback
app.get('/media/*', async (c) => {
  const key = c.req.path.replace(/^\/media\//, '');
  if (!key || key.startsWith('pending/')) {
    return c.notFound();
  }

  const rangeHeader = c.req.header('Range');
  if (rangeHeader && rangeHeader.startsWith('bytes=')) {
    const head = await c.env.MEDIA.head(key);
    if (!head) return c.notFound();
    const total = head.size;
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (match) {
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(total - 1, parseInt(match[2], 10)) : total - 1;
      if (start >= 0 && start <= end && start < total) {
        const length = end - start + 1;
        const obj = await c.env.MEDIA.get(key, { range: { offset: start, length } });
        if (!obj || !obj.body) return c.notFound();
        return new Response(obj.body, {
          status: 206,
          headers: {
            'Content-Type': head.httpMetadata?.contentType || 'application/octet-stream',
            'Content-Length': String(length),
            'Content-Range': `bytes ${start}-${end}/${total}`,
            'Accept-Ranges': 'bytes',
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'public, max-age=31536000, immutable',
          },
        });
      }
    }
  }

  const obj = await c.env.MEDIA.get(key);
  if (!obj || !obj.body) return c.notFound();

  return new Response(obj.body, {
    status: 200,
    headers: {
      'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream',
      'Content-Length': String(obj.size),
      'Accept-Ranges': 'bytes',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
});

// Serve dedicated Vanilla TS TV Player at /tv
app.get('/tv', async (c) => {
  const url = new URL(c.req.url);
  url.pathname = '/tv/index.html';
  return c.env.ASSETS.fetch(new Request(url.toString(), c.req.raw));
});

app.get('/tv/*', async (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

// Fallback to React SPA static assets
app.all('*', async (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
