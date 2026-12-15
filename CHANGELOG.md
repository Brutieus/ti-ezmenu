# Changelog

## 2026-12-14

- 2026-12-14: Billing & Plans page now always shows "2 Active TV Screens" for the beta plan; existing accounts keep their current screen limits.
- Deployed the Billing & Plans page from commit 68621e9 ("Add Billing & Plans page for free beta launch and upcoming subscription tiers"). New public routes `/billing` and `/app/billing`, a "Billing" link in the signed-in nav, a "Billing & Plans" footer link, and a "View Billing & Future Plans" button on the Account page (plan label now reads "Beta Launch Tier (Free)"). The page states the beta is free with no card required, shows the account's screen, upload and storage limits, and lists upcoming Pro & Multi-Screen plans as "Pricing TBA". No payment collection.

## 2026-12-07

- Added a Korean translation of the Privacy Policy at `/privacy/ko` (https://tiezmenu.com/privacy/ko) for the Samsung Seller Office Korean privacy policy URL field. The English policy at `/privacy` remains the governing version; the Korean page links to it, and the English page includes a short “한국어” link. Facts, effective date (December 6, 2026), and contact details are unchanged.
- Added a show/hide password eye toggle on every website password field (sign-up, sign-in, reset password, and Account page change/confirm/delete password fields). The control has an accessible `aria-label` and `aria-pressed` state.
- Added the same remote-friendly password eye on the Samsung TV / `/tv` sign-in and sign-up screens. The toggle is in the D-pad focus order next to the password field, and OK shows or hides the password. Layout uses table + flex fallbacks for Chromium 56 (2018 Tizen 4.0) TVs.
- The "Your Name or Restaurant Name" field is now required on web and TV email sign-up. It is enforced in the browser/TV UI and by `POST /api/auth/signup` (trimmed, non-empty, max 100 characters, HTTP 400 with a clear error). Existing accounts without a name are unchanged. Google/X sign-up is not blocked if the provider omits a name; the account is created with the provider display name when available (or an empty name) and the user can add one later on the Account page.
