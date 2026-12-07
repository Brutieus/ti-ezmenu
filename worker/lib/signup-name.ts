export const SIGNUP_FULL_NAME_MAX = 100;

export function parseSignupFullName(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) {
    return { ok: false, error: 'Please enter your name or restaurant name.' };
  }
  if (value.length > SIGNUP_FULL_NAME_MAX) {
    return { ok: false, error: 'Name or restaurant name must be 100 characters or fewer.' };
  }
  return { ok: true, value };
}
