import { sha256Hex } from './crypto';

export async function checkRateLimit(
  db: D1Database,
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const nowSec = Math.floor(Date.now() / 1000);
  const existing = await db
    .prepare('SELECT window_start, count FROM rate_limits WHERE key = ?')
    .bind(key)
    .first<{ window_start: number; count: number }>();

  if (!existing || nowSec - existing.window_start >= windowSeconds) {
    await db
      .prepare(
        `INSERT INTO rate_limits (key, window_start, count)
         VALUES (?, ?, 1)
         ON CONFLICT(key) DO UPDATE SET window_start = excluded.window_start, count = 1`
      )
      .bind(key, nowSec)
      .run();
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, windowSeconds - (nowSec - existing.window_start)),
    };
  }

  await db
    .prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?')
    .bind(key)
    .run();

  return { allowed: true, retryAfterSeconds: 0 };
}

export async function writeAuditLog(
  db: D1Database,
  params: {
    userId?: string | null;
    actorId?: string | null;
    action: string;
    detail?: Record<string, unknown>;
    clientIp?: string | null;
  }
): Promise<void> {
  const ipHash = params.clientIp ? (await sha256Hex(params.clientIp)).slice(0, 24) : null;
  await db
    .prepare(
      `INSERT INTO audit_log (id, user_id, actor_id, action, detail, ip_hash)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(
      crypto.randomUUID(),
      params.userId ?? null,
      params.actorId ?? null,
      params.action,
      JSON.stringify(params.detail ?? {}),
      ipHash
    )
    .run();
}
