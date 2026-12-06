# TI EZMenu (`tiezmenu.com`)

Full-stack digital menu board platform for **Samsung Smart TVs (2018+ / Tizen 4.0+)** and any web browser (`/tv`), built on **Cloudflare Workers + Static Assets, Hono, D1 (SQLite), and R2**.

---

## Cloudflare Deployment Instructions (For Bot / CI / Production Setup)

This project deploys as **one Cloudflare Worker with Static Assets** (`wrangler.jsonc`) serving the React SPA (`dist/`), the Vanilla TS ES2015 TV player (`dist/tv/` at `/tv`), the Hono API (`/api/*`), and R2 media (`/media/*` with HTTP Range support).

### 1. Install & Build
```bash
npm install
npm run build
```
- `npm run build` runs `vite build` (outputs React SPA to `dist/`) **and** `node scripts/build-tv.mjs` (outputs ES2015 TV player to `dist/tv/` and `samsung-tizen/app/`, verified with `acorn --ecma2015` and `< 300 KB` gzipped).
- Optional Samsung package build: `npm run build:wgt` generates Seller Office icons and `samsung-tizen/dist/TIEZMenu-unsigned.wgt`.

### 2. Provision Cloudflare D1 & R2 Resources
```bash
# 1. Create the D1 database and copy the returned database_id into wrangler.jsonc
npx wrangler d1 create ti-ezmenu-db

# 2. Apply SQL migrations to the remote D1 database
npx wrangler d1 migrations apply ti-ezmenu-db --remote

# 3. Create the R2 media bucket
npx wrangler r2 bucket create ti-ezmenu-media
```
> **Important:** Update `d1_databases[0].database_id` in [`wrangler.jsonc`](wrangler.jsonc) from the placeholder `00000000-0000-0000-0000-000000000000` to the real D1 UUID returned by `wrangler d1 create ti-ezmenu-db`.

### 3. Configure Production Secrets & Environment Variables
Set these via `npx wrangler secret put <NAME>` (never commit secrets to git):

| Variable | Required in Prod? | Example / Notes |
| --- | --- | --- |
| `APP_ORIGIN` | **Yes** | `https://tiezmenu.com` (used for email links, QR pairing URLs, and OAuth callbacks) |
| `MEDIA_PUBLIC_BASE` | **Yes** | `/media` (served through Worker with HTTP Range support) OR `https://media.tiezmenu.com` (if R2 custom domain is attached) |
| `DEV_AUTH_MODE` | **Yes** | Set to `false` in production (disables local dev email outbox & mock OAuth consent screen) |
| `RP_ID` | **Yes** | `tiezmenu.com` (WebAuthn Passkey Relying Party domain — must match HTTPS hostname) |
| `RP_NAME` | Recommended | `TI EZMenu` |
| `RESEND_API_KEY` | **Yes** | Resend API key for verification, backup-email, and password-reset emails |
| `EMAIL_FROM` | **Yes** | `TI EZMenu <noreply@tiezmenu.com>` (domain must be verified in Resend with SPF/DKIM) |
| `TURNSTILE_SITE_KEY` | **Yes** | Cloudflare Turnstile widget site key (domains: `tiezmenu.com`, `www.tiezmenu.com`) |
| `TURNSTILE_SECRET` | **Yes** | Cloudflare Turnstile widget secret key |
| `TURNSTILE_HOSTNAMES` | **Yes** | `tiezmenu.com,www.tiezmenu.com` (do NOT include `localhost` in production) |
| `GOOGLE_CLIENT_ID` | Optional | Google OAuth 2.0 Web Client ID — Authorized Redirect URI: `https://tiezmenu.com/api/auth/oauth/google/callback` |
| `GOOGLE_CLIENT_SECRET` | Optional | Google OAuth 2.0 Web Client Secret |
| `X_CLIENT_ID` | Optional | X (Twitter) OAuth 2.0 Client ID — Callback URI: `https://tiezmenu.com/api/auth/oauth/x/callback` |
| `X_CLIENT_SECRET` | Optional | X (Twitter) OAuth 2.0 Client Secret |

### 4. Deploy & Verify
```bash
npx wrangler deploy
```
Then bind custom domain `tiezmenu.com` (and `www.tiezmenu.com` if desired) to the `ti-ezmenu` Worker in Cloudflare Dashboard → Workers & Pages → `ti-ezmenu` → Settings → Domains & Routes.

Verify live deployment:
- `GET https://tiezmenu.com/api/health` → `{ "ok": true, "service": "ti-ezmenu" }`
- `GET https://tiezmenu.com/` → Digital Menus homepage
- `GET https://tiezmenu.com/tv` → Full-screen TV Pairing & Player screen with QR code

---

## Local Development

```bash
npm install
npm run db:migrate:local
npm run dev:worker
```
- Website & Dashboard: `http://localhost:8788`
- Live Browser TV Player: `http://localhost:8788/tv`
- Phone / Web Pairing: `http://localhost:8788/activate`

## Tests & Checks
- `npm test` — Vitest suite (PBKDF2-100k, WebAuthn ECDSA P-256 passkeys, 3-layer PNG/JPEG/MP4 media inspector)
- `npm run typecheck` — TypeScript check across frontend and Worker backend
- `npm run scan:secrets` — Scans repository for leaked credentials and verifies `.gitignore`

## Samsung Smart TV App (`samsung-tizen/`)
- Locked Tizen IDs: Package `Tiezmenu00`, Application `Tiezmenu00.TIEZMenu`, Widget `https://tiezmenu.com`, `required_version="4.0"` (2018+ Chromium M56).
- See [`samsung-tizen/README-SAMSUNG.md`](samsung-tizen/README-SAMSUNG.md) for Tizen Studio signing and Seller Office submission steps.
