# TI EZMenu — Samsung Smart TV (Tizen 4.0+) Package & Submission Guide

## Locked Identifiers (Dec 5, 2026 Build Plan)
- **Seller Office Group Name:** `TI EZMenu`
- **Application Title (`<name>`):** `TI EZMenu`
- **Package ID:** `Tiezmenu00` (10 characters)
- **Application ID:** `Tiezmenu00.TIEZMenu`
- **Widget ID:** `https://tiezmenu.com`
- **Target TVs:** 2018 and newer Samsung Smart TVs (`required_version="4.0"`, Chromium M56 / ES2015 bundle)
- **Seller Type:** Individual (`Brad` placeholder — update legal contact & support email before Seller Office submission)

## Building & Validating the Package
```bash
# Compiles ES2015 bundle, verifies syntax with acorn (ecmaVersion 2015), and creates Seller Office artwork + .wgt
npm run build:wgt
```
This outputs:
- `samsung-tizen/app/` — Self-contained local HTML/CSS/ES2015 JS player (`https://tiezmenu.com` API origin)
- `samsung-tizen/icon.png` — `512x423` 24-bit RGB PNG (`< 300 KB`)
- `samsung-tizen/seller-assets/logo-1920x1080.png` — `1920x1080` 32-bit RGBA PNG with transparency
- `samsung-tizen/seller-assets/icon-bg-1920x1080.png` — `1920x1080` 24-bit RGB PNG (`< 300 KB`)
- `samsung-tizen/seller-assets/detail-bg-1920x1080.jpg` — `1920x1080` background (`< 2 MB`, right-weighted composition)
- `samsung-tizen/dist/TIEZMenu-unsigned.wgt` — Ready to sign with Tizen Studio CLI

## Signing with Your Tizen Author & Distributor Certificates
Certificates (`.p12`) and passwords stay **strictly outside git**. Once you create a certificate profile in Tizen Studio Certificate Manager (with the Samsung Certificate Extension):

```powershell
$env:TIZEN_CERT_PROFILE = "your-profile-name"
tizen package -t wgt -s $env:TIZEN_CERT_PROFILE -- .\samsung-tizen\dist\TIEZMenu-unsigned.wgt
```
Keep a secure backup of your original author `.p12` certificate—Samsung requires future updates to `Tiezmenu00` to be signed with the same author certificate even if you later upgrade from Individual to Company seller.

## Seller Office Compliance Highlights Built In
1. **Terms 5.6(a) (No Read-Only Companion App):** Ships **In-TV Email Sign-Up and Sign-In** using native `<input>` fields and the documented Samsung IME (`65376` Done / `65385` Cancel) in addition to **QR Code Pairing**.
2. **Login & Logout:** Includes in-app **Sign Out of This TV** (`POST /api/tv/unpair`) and immediate return to pairing on `401` token revocation.
3. **Return & Exit Key Policy:** `Back` (`10009`) navigates back from Fullscreen/Forms to Home/Welcome, and at the root screen opens an **Exit Confirmation** dialog (`Stay` / `Exit`). `Exit` key is never intercepted.
4. **Screensaver Management:** Calls `webapis.appcommon.setScreenSaver(SCREEN_SAVER_OFF)` during active playback and restores `SCREEN_SAVER_ON` when paused, stopped, or on pairing screens.
5. **Network Disconnect Handling:** Listens to `offline` / `webapis.network` events, displays a clear notice banner while continuing cached playback, and automatically resumes live polling on reconnect.
