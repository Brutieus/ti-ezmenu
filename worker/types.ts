export interface Bindings {
  DB: D1Database;
  MEDIA: R2Bucket;
  ASSETS: Fetcher;
  APP_NAME?: string;
  PRODUCTION_DOMAIN?: string;
  APP_ORIGIN?: string;
  MEDIA_PUBLIC_BASE?: string;
  DEV_AUTH_MODE?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET?: string;
  TURNSTILE_HOSTNAMES?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  X_CLIENT_ID?: string;
  X_CLIENT_SECRET?: string;
  RP_ID?: string;
  RP_NAME?: string;
  ADMIN_GOOGLE_EMAIL?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  email_verified_at: string | null;
  has_password: boolean;
  full_name: string;
  phone: string;
  role: 'user' | 'admin';
  status: 'active' | 'suspended';
  screen_limit: number;
  storage_quota_bytes: number;
  storage_used_bytes: number;
  file_limit: number;
  created_at: string;
}

export interface Variables {
  user: AuthUser | null;
  sessionTokenHash: string | null;
}

export type AppContext = {
  Bindings: Bindings;
  Variables: Variables;
};
