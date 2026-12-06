import { Hono } from 'hono';
import type { AppContext } from '../types';
import { writeAuditLog } from '../lib/rate-limit';

export const adminRoutes = new Hono<AppContext>();

adminRoutes.use('*', async (c, next) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Authentication required.' }, 401);
  if (user.role !== 'admin') return c.json({ error: 'Admin access required.' }, 403);
  return next();
});

adminRoutes.get('/stats', async (c) => {
  const usersCount = await c.env.DB.prepare('SELECT COUNT(*) as c FROM users').first<{ c: number }>();
  const screensCount = await c.env.DB.prepare('SELECT COUNT(*) as c FROM screens').first<{ c: number }>();
  const pairedCount = await c.env.DB.prepare('SELECT COUNT(*) as c FROM screens WHERE token_hash IS NOT NULL').first<{ c: number }>();
  const assetsRow = await c.env.DB.prepare(
    `SELECT COUNT(*) as c, COALESCE(SUM(size), 0) as bytes FROM assets WHERE status = 'ready'`
  ).first<{ c: number; bytes: number }>();
  const openReports = await c.env.DB.prepare(`SELECT COUNT(*) as c FROM reports WHERE status = 'open'`).first<{ c: number }>();

  return c.json({
    users: usersCount?.c ?? 0,
    screens: screensCount?.c ?? 0,
    paired_screens: pairedCount?.c ?? 0,
    ready_assets: assetsRow?.c ?? 0,
    total_storage_bytes: assetsRow?.bytes ?? 0,
    open_reports: openReports?.c ?? 0,
  });
});

adminRoutes.get('/users', async (c) => {
  const q = (c.req.query('q') || '').trim().toLowerCase();
  const rows = q
    ? await c.env.DB.prepare(
        `SELECT id, email, full_name, phone, role, status, screen_limit, storage_used_bytes, email_verified_at, created_at
         FROM users WHERE LOWER(email) LIKE ? OR LOWER(full_name) LIKE ?
         ORDER BY created_at DESC LIMIT 100`
      )
        .bind(`%${q}%`, `%${q}%`)
        .all()
    : await c.env.DB.prepare(
        `SELECT id, email, full_name, phone, role, status, screen_limit, storage_used_bytes, email_verified_at, created_at
         FROM users ORDER BY created_at DESC LIMIT 100`
      ).all();

  return c.json({ users: rows.results ?? [] });
});

adminRoutes.post('/users/:id/suspend', async (c) => {
  const actor = c.get('user')!;
  const targetId = c.req.param('id');
  if (targetId === actor.id) return c.json({ error: 'Cannot suspend your own admin account.' }, 400);

  await c.env.DB.batch([
    c.env.DB.prepare(`UPDATE users SET status = 'suspended', updated_at = ? WHERE id = ?`).bind(
      new Date().toISOString(),
      targetId
    ),
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(targetId),
  ]);

  await writeAuditLog(c.env.DB, { userId: targetId, actorId: actor.id, action: 'admin.user_suspended' });
  return c.json({ ok: true });
});

adminRoutes.post('/users/:id/unsuspend', async (c) => {
  const actor = c.get('user')!;
  const targetId = c.req.param('id');
  await c.env.DB.prepare(`UPDATE users SET status = 'active', updated_at = ? WHERE id = ?`)
    .bind(new Date().toISOString(), targetId)
    .run();
  await writeAuditLog(c.env.DB, { userId: targetId, actorId: actor.id, action: 'admin.user_unsuspended' });
  return c.json({ ok: true });
});

adminRoutes.patch('/users/:id/screen-limit', async (c) => {
  const actor = c.get('user')!;
  const targetId = c.req.param('id');
  const { screen_limit } = (await c.req.json().catch(() => ({}))) as { screen_limit?: number };
  const limit = Math.max(1, Math.min(100, Math.round(Number(screen_limit) || 4)));
  await c.env.DB.prepare('UPDATE users SET screen_limit = ? WHERE id = ?').bind(limit, targetId).run();
  await writeAuditLog(c.env.DB, { userId: targetId, actorId: actor.id, action: 'admin.screen_limit_changed', detail: { limit } });
  return c.json({ ok: true, screen_limit: limit });
});

adminRoutes.delete('/users/:id', async (c) => {
  const actor = c.get('user')!;
  const targetId = c.req.param('id');
  if (targetId === actor.id) return c.json({ error: 'Cannot delete your own admin account.' }, 400);

  const assets = await c.env.DB.prepare('SELECT r2_key FROM assets WHERE user_id = ?')
    .bind(targetId)
    .all<{ r2_key: string }>();
  for (const a of assets.results ?? []) {
    await c.env.MEDIA.delete(a.r2_key).catch(() => {});
  }
  await c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(targetId).run();
  await writeAuditLog(c.env.DB, { userId: targetId, actorId: actor.id, action: 'admin.user_deleted' });
  return c.json({ ok: true });
});

// Takedown an asset (requires a reason and is audit logged per Build Plan)
adminRoutes.delete('/assets/:id', async (c) => {
  const actor = c.get('user')!;
  const assetId = c.req.param('id');
  const { reason } = (await c.req.json().catch(() => ({}))) as { reason?: string };
  const cleanReason = (reason || '').trim();
  if (!cleanReason) {
    return c.json({ error: 'Takedown reason is required.' }, 400);
  }

  const asset = await c.env.DB.prepare('SELECT id, user_id, r2_key, size FROM assets WHERE id = ?')
    .bind(assetId)
    .first<{ id: string; user_id: string; r2_key: string; size: number }>();
  if (!asset) return c.json({ error: 'Asset not found.' }, 404);

  await c.env.MEDIA.delete(asset.r2_key).catch(() => {});
  const now = new Date().toISOString();

  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM screen_items WHERE asset_id = ?').bind(assetId),
    c.env.DB.prepare(
      `UPDATE assets SET status = 'removed', reject_reason = ?, updated_at = ? WHERE id = ?`
    ).bind(cleanReason, now, assetId),
    c.env.DB.prepare(
      'UPDATE users SET storage_used_bytes = MAX(0, storage_used_bytes - ?) WHERE id = ?'
    ).bind(asset.size, asset.user_id),
    c.env.DB.prepare(`UPDATE reports SET status = 'resolved' WHERE asset_id = ?`).bind(assetId),
  ]);

  await writeAuditLog(c.env.DB, {
    userId: asset.user_id,
    actorId: actor.id,
    action: 'admin.asset_takedown',
    detail: { assetId, reason: cleanReason },
  });

  return c.json({ ok: true });
});

adminRoutes.get('/reports', async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT r.id, r.asset_id, r.reason, r.reporter_note, r.status, r.created_at,
            a.name as asset_name, a.kind as asset_kind, u.email as owner_email
     FROM reports r
     LEFT JOIN assets a ON a.id = r.asset_id
     LEFT JOIN users u ON u.id = a.user_id
     ORDER BY r.created_at DESC LIMIT 100`
  ).all();
  return c.json({ reports: rows.results ?? [] });
});
