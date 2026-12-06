import { Hono } from 'hono';
import type { AppContext, Bindings } from '../types';
import {
  inspectR2Asset,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
} from '../lib/media-inspector';
import { checkRateLimit, writeAuditLog } from '../lib/rate-limit';

export const assetsRoutes = new Hono<AppContext>();

function buildMediaUrl(env: Bindings, r2Key: string): string {
  const base = (env.MEDIA_PUBLIC_BASE || '/media').replace(/\/$/, '');
  return `${base}/${r2Key}`;
}

async function bumpScreensUsingAsset(db: D1Database, assetId: string): Promise<void> {
  const now = new Date().toISOString();
  await db
    .prepare(
      `UPDATE screens
       SET content_version = content_version + 1, updated_at = ?
       WHERE id IN (SELECT screen_id FROM screen_items WHERE asset_id = ?)`
    )
    .bind(now, assetId)
    .run();
}

// Require logged-in user; mutations require verified email
assetsRoutes.use('*', async (c, next) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Authentication required.' }, 401);
  if (c.req.method !== 'GET' && !user.email_verified_at) {
    return c.json(
      { error: 'Please verify your email address before uploading or modifying menus.', code: 'email_unverified' },
      403
    );
  }
  return next();
});

assetsRoutes.get('/', async (c) => {
  const user = c.get('user')!;
  const rows = await c.env.DB.prepare(
    `SELECT id, name, kind, mime, status, reject_code, reject_reason, warnings, size,
            width, height, duration, fps, codec, r2_key, version, sort_order, created_at, updated_at
     FROM assets
     WHERE user_id = ? AND status = 'ready'
     ORDER BY sort_order ASC, created_at DESC`
  )
    .bind(user.id)
    .all();

  const items = (rows.results ?? []).map((r: any) => ({
    ...r,
    warnings: JSON.parse(r.warnings || '[]'),
    media_url: buildMediaUrl(c.env, r.r2_key),
  }));

  return c.json({ assets: items });
});

// Step 1 of upload: reserve pending asset row + check preliminary limits
assetsRoutes.post('/init', async (c) => {
  const user = c.get('user')!;
  const rl = await checkRateLimit(c.env.DB, `upload_init:${user.id}`, 30, 300);
  if (!rl.allowed) return c.json({ error: 'Too many uploads started. Please wait a moment.' }, 429);

  const body = (await c.req.json().catch(() => ({}))) as {
    name?: string;
    mime?: string;
    size?: number;
    replace_asset_id?: string;
  };

  const size = Number(body.size || 0);
  const mime = (body.mime || '').toLowerCase();
  const isVideo = mime.startsWith('video/') || mime.endsWith('mp4');
  const isImage = mime === 'image/png' || mime === 'image/jpeg' || mime === 'image/jpg';

  if (!isVideo && !isImage) {
    return c.json({ error: 'Only PNG, JPEG, and H.264 MP4 files are supported.', code: 'bad_mime' }, 400);
  }
  if (size <= 0) {
    return c.json({ error: 'File is empty.', code: 'empty_file' }, 400);
  }
  if (isImage && size > MAX_IMAGE_BYTES) {
    return c.json({ error: 'Images must be 10 MB or smaller.', code: 'image_size' }, 413);
  }
  if (isVideo && size > MAX_VIDEO_BYTES) {
    return c.json({ error: 'Videos must be 95 MB or smaller.', code: 'video_size' }, 413);
  }

  // Clean up stale pending uploads older than 1 hour for this user
  const oneHourAgo = new Date(Date.now() - 3600_000).toISOString();
  const stale = await c.env.DB.prepare(
    `SELECT id, r2_key FROM assets WHERE user_id = ? AND status = 'pending' AND created_at < ?`
  )
    .bind(user.id, oneHourAgo)
    .all<{ id: string; r2_key: string }>();
  for (const s of stale.results ?? []) {
    await c.env.MEDIA.delete(s.r2_key).catch(() => {});
    await c.env.DB.prepare('DELETE FROM assets WHERE id = ?').bind(s.id).run();
  }

  const usage = await c.env.DB.prepare(
    `SELECT COUNT(*) as files, COALESCE(SUM(size), 0) as used_bytes
     FROM assets WHERE user_id = ? AND status = 'ready'`
  )
    .bind(user.id)
    .first<{ files: number; used_bytes: number }>();

  let replacedBytes = 0;
  if (body.replace_asset_id) {
    const rep = await c.env.DB.prepare('SELECT size FROM assets WHERE id = ? AND user_id = ? AND status = ?')
      .bind(body.replace_asset_id, user.id, 'ready')
      .first<{ size: number }>();
    if (!rep) return c.json({ error: 'Menu item to replace was not found.' }, 404);
    replacedBytes = rep.size;
  } else if ((usage?.files ?? 0) >= user.file_limit) {
    return c.json({ error: `Account file limit reached (${user.file_limit} files max).`, code: 'file_limit' }, 409);
  }

  if ((usage?.used_bytes ?? 0) - replacedBytes + size > user.storage_quota_bytes) {
    return c.json({ error: 'Account storage quota (1 GB) exceeded.', code: 'quota_exceeded' }, 409);
  }

  const maxSort = await c.env.DB.prepare(
    `SELECT COALESCE(MAX(sort_order), -1) as m FROM assets WHERE user_id = ? AND status = 'ready'`
  )
    .bind(user.id)
    .first<{ m: number }>();

  const assetId = crypto.randomUUID();
  const pendingKey = `pending/${assetId}`;
  const cleanName = (body.name || 'Untitled Menu').trim().slice(0, 120) || 'Untitled Menu';

  await c.env.DB.prepare(
    `INSERT INTO assets (id, user_id, name, kind, mime, status, size, r2_key, sort_order)
     VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?)`
  )
    .bind(
      assetId,
      user.id,
      cleanName,
      isVideo ? 'video' : 'image',
      isVideo ? 'video/mp4' : mime === 'image/png' ? 'image/png' : 'image/jpeg',
      size,
      pendingKey,
      (maxSort?.m ?? -1) + 1
    )
    .run();

  return c.json({
    id: assetId,
    upload_url: `/api/assets/${assetId}/content`,
    finalize_url: `/api/assets/${assetId}/finalize`,
  });
});

// Step 2 of upload: stream raw bytes directly into R2 pending/<id>
assetsRoutes.put('/:id/content', async (c) => {
  const user = c.get('user')!;
  const assetId = c.req.param('id');

  const asset = await c.env.DB.prepare(
    `SELECT id, kind, status, r2_key FROM assets WHERE id = ? AND user_id = ?`
  )
    .bind(assetId, user.id)
    .first<{ id: string; kind: string; status: string; r2_key: string }>();

  if (!asset || asset.status !== 'pending') {
    return c.json({ error: 'Pending upload not found.' }, 404);
  }

  const contentLenHeader = c.req.header('Content-Length');
  const maxAllowed = asset.kind === 'video' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (contentLenHeader && Number(contentLenHeader) > maxAllowed) {
    await c.env.DB.prepare(`UPDATE assets SET status = 'rejected', reject_code = ? WHERE id = ?`)
      .bind(asset.kind === 'video' ? 'video_size' : 'image_size', assetId)
      .run();
    return c.json(
      { error: `File exceeds ${asset.kind === 'video' ? '95 MB' : '10 MB'} limit.`, code: asset.kind === 'video' ? 'video_size' : 'image_size' },
      413
    );
  }

  if (!c.req.raw.body) {
    return c.json({ error: 'Empty upload body.' }, 400);
  }

  await c.env.MEDIA.put(asset.r2_key, c.req.raw.body);
  return c.json({ ok: true });
});

// Step 3 of upload: authoritative server-side inspection & promotion to immutable key
assetsRoutes.post('/:id/finalize', async (c) => {
  const user = c.get('user')!;
  const assetId = c.req.param('id');
  const body = (await c.req.json().catch(() => ({}))) as { replace_asset_id?: string };

  const pending = await c.env.DB.prepare(
    `SELECT id, name, status, r2_key, sort_order FROM assets WHERE id = ? AND user_id = ?`
  )
    .bind(assetId, user.id)
    .first<{ id: string; name: string; status: string; r2_key: string; sort_order: number }>();

  if (!pending || pending.status !== 'pending') {
    return c.json({ error: 'Upload session not found or already finalized.' }, 404);
  }

  const inspect = await inspectR2Asset(c.env.MEDIA, pending.r2_key);
  if (!inspect.ok || !inspect.kind || !inspect.mime) {
    await c.env.MEDIA.delete(pending.r2_key).catch(() => {});
    await c.env.DB.prepare(
      `UPDATE assets SET status = 'rejected', reject_code = ?, reject_reason = ?, updated_at = ? WHERE id = ?`
    )
      .bind(
        inspect.rejectCode || 'corrupt_media',
        inspect.rejectReason || 'Media validation failed.',
        new Date().toISOString(),
        assetId
      )
      .run();

    return c.json(
      {
        error: inspect.rejectReason || 'Media validation failed.',
        code: inspect.rejectCode || 'corrupt_media',
      },
      422
    );
  }

  // Authoritative quota & file-count re-check against real stored size
  const usage = await c.env.DB.prepare(
    `SELECT COUNT(*) as files, COALESCE(SUM(size), 0) as used_bytes
     FROM assets WHERE user_id = ? AND status = 'ready'`
  )
    .bind(user.id)
    .first<{ files: number; used_bytes: number }>();

  let replaceTarget: { id: string; r2_key: string; size: number; version: number } | null = null;
  if (body.replace_asset_id) {
    replaceTarget = await c.env.DB.prepare(
      `SELECT id, r2_key, size, version FROM assets WHERE id = ? AND user_id = ? AND status = 'ready'`
    )
      .bind(body.replace_asset_id, user.id)
      .first();
    if (!replaceTarget) {
      await c.env.MEDIA.delete(pending.r2_key).catch(() => {});
      return c.json({ error: 'Target menu item to replace no longer exists.' }, 404);
    }
  } else if ((usage?.files ?? 0) >= user.file_limit) {
    await c.env.MEDIA.delete(pending.r2_key).catch(() => {});
    await c.env.DB.prepare(`DELETE FROM assets WHERE id = ?`).bind(assetId).run();
    return c.json({ error: `Account file limit (${user.file_limit}) exceeded.`, code: 'file_limit' }, 409);
  }

  const projectedBytes = (usage?.used_bytes ?? 0) - (replaceTarget?.size ?? 0) + inspect.size;
  if (projectedBytes > user.storage_quota_bytes) {
    await c.env.MEDIA.delete(pending.r2_key).catch(() => {});
    await c.env.DB.prepare(`DELETE FROM assets WHERE id = ?`).bind(assetId).run();
    return c.json({ error: 'Account storage quota (1 GB) exceeded.', code: 'quota_exceeded' }, 409);
  }

  // Promote from pending/<id> to immutable UUID key media/<uuid>.<ext>
  const ext = inspect.mime === 'video/mp4' ? 'mp4' : inspect.mime === 'image/png' ? 'png' : 'jpg';
  const finalKey = `${crypto.randomUUID()}.${ext}`;
  const srcObj = await c.env.MEDIA.get(pending.r2_key);
  if (!srcObj || !srcObj.body) {
    return c.json({ error: 'Stored upload stream missing.' }, 500);
  }

  await c.env.MEDIA.put(finalKey, srcObj.body, {
    httpMetadata: {
      contentType: inspect.mime,
      cacheControl: 'public, max-age=31536000, immutable',
    },
  });
  await c.env.MEDIA.delete(pending.r2_key).catch(() => {});

  const now = new Date().toISOString();
  const warningsJson = JSON.stringify(inspect.warnings);

  if (replaceTarget) {
    await c.env.MEDIA.delete(replaceTarget.r2_key).catch(() => {});
    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE assets
         SET kind = ?, mime = ?, status = 'ready', reject_code = NULL, reject_reason = NULL,
             warnings = ?, size = ?, width = ?, height = ?, duration = ?, fps = ?, codec = ?,
             r2_key = ?, version = version + 1, updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).bind(
        inspect.kind,
        inspect.mime,
        warningsJson,
        inspect.size,
        inspect.width ?? null,
        inspect.height ?? null,
        inspect.duration ?? null,
        inspect.fps ?? null,
        inspect.codec ?? null,
        finalKey,
        now,
        replaceTarget.id,
        user.id
      ),
      c.env.DB.prepare('DELETE FROM assets WHERE id = ?').bind(assetId),
      c.env.DB.prepare('UPDATE users SET storage_used_bytes = ?, updated_at = ? WHERE id = ?').bind(
        projectedBytes,
        now,
        user.id
      ),
    ]);

    await bumpScreensUsingAsset(c.env.DB, replaceTarget.id);
    const updated = await c.env.DB.prepare('SELECT * FROM assets WHERE id = ?').bind(replaceTarget.id).first<any>();
    return c.json({
      ok: true,
      asset: {
        ...updated,
        warnings: inspect.warnings,
        media_url: buildMediaUrl(c.env, finalKey),
      },
    });
  }

  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE assets
       SET kind = ?, mime = ?, status = 'ready', warnings = ?, size = ?,
           width = ?, height = ?, duration = ?, fps = ?, codec = ?, r2_key = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).bind(
      inspect.kind,
      inspect.mime,
      warningsJson,
      inspect.size,
      inspect.width ?? null,
      inspect.height ?? null,
      inspect.duration ?? null,
      inspect.fps ?? null,
      inspect.codec ?? null,
      finalKey,
      now,
      assetId,
      user.id
    ),
    c.env.DB.prepare('UPDATE users SET storage_used_bytes = ?, updated_at = ? WHERE id = ?').bind(
      projectedBytes,
      now,
      user.id
    ),
  ]);

  await writeAuditLog(c.env.DB, {
    userId: user.id,
    action: 'asset.uploaded',
    detail: { assetId, kind: inspect.kind, size: inspect.size },
  });

  const created = await c.env.DB.prepare('SELECT * FROM assets WHERE id = ?').bind(assetId).first<any>();
  return c.json({
    ok: true,
    asset: {
      ...created,
      warnings: inspect.warnings,
      media_url: buildMediaUrl(c.env, finalKey),
    },
  });
});

// Rename Menu
assetsRoutes.patch('/:id', async (c) => {
  const user = c.get('user')!;
  const assetId = c.req.param('id');
  const { name } = (await c.req.json().catch(() => ({}))) as { name?: string };
  const cleanName = (name || '').trim().slice(0, 120);
  if (!cleanName) return c.json({ error: 'Menu name cannot be empty.' }, 400);

  const existing = await c.env.DB.prepare(
    `SELECT id FROM assets WHERE id = ? AND user_id = ? AND status = 'ready'`
  )
    .bind(assetId, user.id)
    .first();
  if (!existing) return c.json({ error: 'Menu not found.' }, 404);

  await c.env.DB.prepare('UPDATE assets SET name = ?, updated_at = ? WHERE id = ?')
    .bind(cleanName, new Date().toISOString(), assetId)
    .run();
  await bumpScreensUsingAsset(c.env.DB, assetId);

  return c.json({ ok: true, name: cleanName });
});

// Reorder Menus in Library
assetsRoutes.post('/reorder', async (c) => {
  const user = c.get('user')!;
  const { ordered_ids } = (await c.req.json().catch(() => ({}))) as { ordered_ids?: string[] };
  if (!Array.isArray(ordered_ids)) return c.json({ error: 'ordered_ids array required.' }, 400);

  const stmts = ordered_ids.map((id, index) =>
    c.env.DB.prepare('UPDATE assets SET sort_order = ? WHERE id = ? AND user_id = ?').bind(index, id, user.id)
  );
  if (stmts.length > 0) {
    await c.env.DB.batch(stmts);
  }
  return c.json({ ok: true });
});

// Preview single menu item
assetsRoutes.get('/:id/preview', async (c) => {
  const user = c.get('user')!;
  const assetId = c.req.param('id');
  const row = await c.env.DB.prepare(
    `SELECT * FROM assets WHERE id = ? AND user_id = ? AND status = 'ready'`
  )
    .bind(assetId, user.id)
    .first<any>();

  if (!row) return c.json({ error: 'Menu not found.' }, 404);
  return c.json({
    asset: {
      ...row,
      warnings: JSON.parse(row.warnings || '[]'),
      media_url: buildMediaUrl(c.env, row.r2_key),
    },
  });
});

// Delete Menu (wipes R2 object, removes from screens, bumps content_version)
assetsRoutes.delete('/:id', async (c) => {
  const user = c.get('user')!;
  const assetId = c.req.param('id');

  const asset = await c.env.DB.prepare(
    `SELECT id, r2_key, size FROM assets WHERE id = ? AND user_id = ? AND status = 'ready'`
  )
    .bind(assetId, user.id)
    .first<{ id: string; r2_key: string; size: number }>();

  if (!asset) return c.json({ error: 'Menu not found.' }, 404);

  await bumpScreensUsingAsset(c.env.DB, assetId);
  await c.env.MEDIA.delete(asset.r2_key).catch(() => {});

  const now = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM screen_items WHERE asset_id = ?').bind(assetId),
    c.env.DB.prepare('DELETE FROM assets WHERE id = ? AND user_id = ?').bind(assetId, user.id),
    c.env.DB.prepare(
      'UPDATE users SET storage_used_bytes = MAX(0, storage_used_bytes - ?), updated_at = ? WHERE id = ?'
    ).bind(asset.size, now, user.id),
  ]);

  await writeAuditLog(c.env.DB, { userId: user.id, action: 'asset.deleted', detail: { assetId } });
  return c.json({ ok: true });
});
