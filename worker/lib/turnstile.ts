import type { Bindings } from '../types';

export async function verifyTurnstileToken(
  env: Bindings,
  token: string | undefined,
  expectedAction: string,
  clientIp: string | undefined
): Promise<{ ok: boolean; error?: string }> {
  // In local dev without TURNSTILE_SECRET configured, allow only if DEV_AUTH_MODE=true
  if (!env.TURNSTILE_SECRET) {
    if (env.DEV_AUTH_MODE === 'true') {
      return { ok: true };
    }
    return { ok: false, error: 'Turnstile secret not configured (fail-closed)' };
  }

  const expectedHostnames = new Set(
    (env.TURNSTILE_HOSTNAMES ?? env.PRODUCTION_DOMAIN ?? '')
      .split(',')
      .map((h) => h.trim())
      .filter(Boolean)
  );

  if (typeof token !== 'string' || token.length === 0 || token.length > 2048 || expectedHostnames.size === 0) {
    return { ok: false, error: 'Please complete the security check.' };
  }

  try {
    const body = new URLSearchParams({
      secret: env.TURNSTILE_SECRET,
      response: token,
    });
    if (clientIp) body.set('remoteip', clientIp);

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10_000),
      body,
    });

    if (!res.ok) {
      return { ok: false, error: 'Security verification service unavailable.' };
    }

    const result = (await res.json()) as {
      success?: boolean;
      action?: string;
      hostname?: string;
    };

    if (!result.success || result.action !== expectedAction || !result.hostname || !expectedHostnames.has(result.hostname)) {
      return { ok: false, error: 'Security verification failed. Please try again.' };
    }

    return { ok: true };
  } catch {
    return { ok: false, error: 'Security verification timed out.' };
  }
}
