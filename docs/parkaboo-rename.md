# Parkaboo rename (Dec 15, 2026) 🟧

rj (Dec 15): the app is now **Parkaboo**, tagline **"Find parking fast"**, with a new web address
and the old one redirecting to it. Logo and icons by Parking App - Marketing
(`/workspace/where-to-park-marketing/parkaboo-logo/app-assets/`, copied into `assets/` and `public/`).

Status: **live on prod** (Dec 15, see 'Production rollout' at the end); merged to develop. The Play listing, Google OAuth console and the Android build are not done.

## What changed (user-visible)

| Where | Before | After |
|---|---|---|
| Android launcher label / app name (`app.json` `name`) | Where To Park | Parkaboo (next build) |
| Photos permission text | Where To Park uses photos… | Parkaboo uses photos… |
| Web tab title, description, Open Graph / Twitter tags (`public/index.html`, `src/lib/searchLink.ts`) | … \| Where To Park | … \| Parkaboo; og:url / og:image on https://parkaboo.expo.app |
| PWA manifest name / short_name | Where To Park | Parkaboo |
| robots.txt sitemap line, sitemap.xml URLs | where-to-park.expo.app | parkaboo.expo.app (first host in `web-host.json`) |
| Onboarding choice title | Welcome to Where To Park | Welcome to Parkaboo |
| Sign-in screen | rounded icon + "Where To Park" | Parkaboo wordmark (`assets/wordmark-light.png`) |
| Sidebar header (guest) | Where To Park | Parkaboo |
| Staff invite hint, Google sign-in errors | …Where To Park… | …Parkaboo… |
| Privacy policy (Application / Company) | Where To Park | Parkaboo |
| Auth emails (send-email): fallback subject, invite text, sender name (`email_delivery.from_name`, migration 0112) | Where To Park | Parkaboo |
| Photon geocoder User-Agent | WhereToPark/1.0 | Parkaboo/1.0 |
| Open Graph share image (`public/og-image.png`, regenerated) | old icon + Where To Park | new icon + Parkaboo |
| Icons and splash | Art's blue pin, #0047A0 | Parkaboo pin + car on #CCE7FE (see Assets) |

**Tagline:** "Find parking fast" did not appear anywhere in the repo before the rename, so there was
no tagline string to keep. The headline copy ("Find parking near you", "Find Parking Near You" in
titles) is unchanged. Use "Find parking fast" for the Play short description or a subtitle only if rj asks.

## Assets: swap = replace the file

Every logo is a plain file at a fixed path; nothing points at the marketing folder. To change the logo
later, overwrite these files with same-size images (native ones need a new build; web ones the next deploy):

| Repo file | From app-assets | Used for |
|---|---|---|
| `assets/icon.png` | icon-1024.png | App icon (full bleed, no alpha) |
| `assets/android-icon-foreground.png` | adaptive-icon-foreground-1024.png | Adaptive icon foreground |
| `assets/android-icon-background.png` | solid #CCE7FE (generated) | Adaptive icon background (`backgroundColor` #CCE7FE too) |
| `assets/android-icon-monochrome.png` | adaptive-icon-monochrome-1024.png | Android 13 themed icon |
| `assets/splash-icon.png` | splash-logo.png | Splash (background #CCE7FE, imageWidth 200) |
| `assets/logo.png` | icon-1024.png at 256 px | Onboarding choice screen logo |
| `assets/wordmark-light.png`, `assets/wordmark-dark.png` | same names | Sign-in logo (light); dark kept for dark backgrounds |
| `assets/favicon.png` | favicon-32.png | Expo web favicon |
| `public/favicon.ico` | favicon.ico | Browser favicon (16/32/48) |
| `public/icon-192.png`, `public/icon-512.png` | favicon-192/512.png | PWA icons |
| `public/icon-maskable-512.png` | foreground on #CCE7FE (generated) | PWA maskable icon |
| `public/apple-touch-icon.png` | icon-1024.png at 180 px | iOS home screen |
| `assets/brand/*` | icon, foreground, splash logo, wordmark SVGs | Sources; the OG image script reads `assets/icon.png` and `assets/brand/pin-transparent-cropped.png` |
| `public/og-image.png` | `npm run og:image` | Link previews |

Theme colours (#0047A0 manifest theme, #2563eb UI and notification colour) are unchanged; only the
logo-only colours (adaptive icon and splash background) moved to #CCE7FE.

## Kept with the old name on purpose

| What | Why |
|---|---|
| Android package / iOS bundle id `com.thebadcompany.wheretopark` | Play can't change a package; a new one would be a new app. |
| EAS project `where-to-park` (811e8d6d-…), slug, owner | Builds, OTA and push tokens are tied to it. |
| Deep-link scheme `wheretopark://` (and `exp+where-to-park://` for dev builds) | Installed apps and the Supabase allow-list use it for OAuth, reset and verify links. A `parkaboo://` scheme was not added (nothing would use it yet; can be added as a second scheme later). |
| Supabase projects, tables, columns, functions, `@phone.wheretopark.local` placeholder emails | DB identifiers; renaming would break existing rows and RPCs. |
| Storage keys `wheretopark.*`, `wtp-onboarding-*` | Renaming would reset dismissals and onboarding on every device. |
| SMTP `EHLO wheretopark` | Protocol greeting name, never shown to anyone. |
| Firebase project `where-to-park-513416` (`google-services.json`) | Project ids can't be renamed; push depends on it. |
| AdMob app "Where To Park" and comments in `src/lib/ads.ts` | That's the AdMob console's app name (rj can rename it there). |
| Repo name, `package.json` name, seed/test emails (`*@wheretopark.local/test`) | Internal only. |
| Historical docs and old migration files | History. |

## Web address

**Expo Hosting reserves each preview subdomain permanently. Changing a project's subdomain or deleting the
project frees nothing: the old name can never be used again** (docs.expo.dev/eas/hosting/deployments-and-aliases).
So renaming the existing project's subdomain to "parkaboo" would kill where-to-park.expo.app with no way to
redirect it. Instead:

- New EAS project **@the-bad-company/parkaboo** (id `02167cd1-0218-477b-a63e-7713b1336efb`), preview subdomain
  **parkaboo**: https://parkaboo.expo.app (prod) and https://parkaboo--staging.expo.app (staging alias).
  It is used only for web hosting. `web-host.json` → `webHostingProject`; `app.config.js` switches slug and
  projectId only when `WEB_HOSTING_DEPLOY=1` (set by `/workspace/wtp-test/deploy-web.sh`). Builds are unaffected.
- The old project keeps the **where-to-park** subdomain and serves a redirect-only deploy from `web-redirect/`:
  every path → **301** to the same path and query on the new host, except `/.well-known/assetlinks.json` and
  `/app-ads.txt`, which are served directly (200).
- A custom domain (e.g. parkaboo.app) is possible later (Expo Hosting premium; one per project, CNAME to origin.expo.app).

### Staging (done)
- https://parkaboo--staging.expo.app: the renamed site (staging Supabase).
- https://where-to-park--staging.expo.app: 301 → parkaboo--staging (path and query kept); assetlinks.json and app-ads.txt 200.
- Staging Auth allow-list now also has `https://parkaboo.expo.app/**` and `https://parkaboo--*.expo.app/**`.
- Migration 0112 applied on staging (`from_name` = Parkaboo); send-email redeployed on staging.

### Production steps (need rj's OK; branch merged first)
1. Merge the branch to develop (and main per the usual flow).
2. Prod Supabase Auth: add `https://parkaboo.expo.app/**` to `uri_allow_list` (keep the old entries) and set
   `site_url` to `https://parkaboo.expo.app`. Reversible.
3. Apply migration `20241029000112_parkaboo_email_from_name.sql` on prod (backup first) and redeploy
   `send-email` on prod. Reversible (set `from_name` back).
4. `/workspace/wtp-test/deploy-web.sh` (prod) → deploys the renamed site to the **parkaboo** project's
   production: https://parkaboo.expo.app. The old site keeps working until step 5. Reversible.
5. Check parkaboo.expo.app (title, sign-in, Google sign-in, reset link), then
   `web-redirect/deploy.sh prod` → where-to-park.expo.app becomes the 301 redirect. Reversible: re-promote
   the previous where-to-park deployment with `eas deploy:alias --prod --id <old id>` from the repo root,
   or redeploy the site there from an older checkout.
6. Google Search Console: add the https://parkaboo.expo.app/ property, verify it (new meta token into
   `web-host.json` `googleSiteVerification` if Google gives a different one), submit the sitemap, and use
   Change of Address from the old property if Search Console allows it for these hosts.
7. Play Console: app name is already "Parkaboo - Find Parking" (in review); update the website to
   https://parkaboo.expo.app and the privacy policy URL to https://parkaboo.expo.app/privacy whenever rj wants
   (the old URLs keep working through the redirect).

**Irreversible pieces:** none of the steps above. The only irreversible actions would be renaming the
where-to-park project's preview subdomain or deleting either EAS project; both permanently burn the name.
Don't do either. 301s are cached by browsers; the redirect sends `Cache-Control: max-age=3600`.

## Impacts

- **Android App Links:** `web-host.json` hosts are now `parkaboo.expo.app` (first) and
  `where-to-park.expo.app`, so the next build's intent filters verify both. Installed 1.1.4 only verifies
  where-to-park.expo.app, and Android checks assetlinks.json without following redirects, so the redirect deploy
  serves `/.well-known/assetlinks.json` directly (200, same package and fingerprints). A link to the old host
  still opens 1.1.4; a link to the new host opens the browser on 1.1.4 (there's an "Open in the app" bar) and
  the app from the next build on. New share links use the page origin, so they carry the new host after prod step 4.
- **app-ads.txt:** AdMob crawls app-ads.txt on the Play listing's developer website host. The IAB spec allows
  following redirects only within the same root domain; where-to-park.expo.app → parkaboo.expo.app is a
  different host on a public suffix (expo.app), so a redirect could fail the check. That's why the old host keeps
  serving `/app-ads.txt` directly (200). parkaboo.expo.app serves it too, so the developer website can be
  switched later; AdMob re-crawls in about 24 hours.
- **Supabase Auth:** staging done (above). Prod: step 2. Email links built from the page origin
  (`/reset-password`, `/verify-email`, `/oauth-callback`) need the new host allow-listed before prod step 4.
- **Google OAuth web client (rj's console):** redirect URIs are the Supabase callbacks, so they don't change.
  Add `https://parkaboo.expo.app` (and optionally `https://parkaboo--staging.expo.app`) to Authorized JavaScript
  origins. OAuth consent screen: app name → Parkaboo, homepage → https://parkaboo.expo.app, privacy policy →
  https://parkaboo.expo.app/privacy, add parkaboo.expo.app as an authorized domain if prompted (expo.app may already be listed).
- **Play listing:** website and privacy policy URLs (step 7); app name already changed.
- **Not screenshot-able yet:** the Android launcher label, adaptive icon and splash change with the next EAS build.

## Production rollout (Dec 15, 2026, rj approved: "Do no. 1 only. Hold off on creating a new build")

Done, in this order. No EAS build, no version bump.

1. **Develop:** working branch merged into develop with `--no-ff` (merge `45c3ca6`, includes the 3 release commits c84ee6f, 3c50a67, 08db814 and the rename afd7cd1) and pushed.
2. **Prod Supabase Auth** (pvxtdvyrqviuhhclbije):
   - `site_url`: `https://where-to-park.expo.app` -> `https://parkaboo.expo.app`
   - `uri_allow_list`: `wheretopark://**,https://where-to-park.expo.app/**` -> same plus `,https://parkaboo.expo.app/**`
   - Undo: PATCH `/config/auth` with the two previous values above.
3. **Email sender:** fresh prod backup `/workspace/prod-backups/20261215-032223/` (47 tables). Migration 0112 reviewed (display text only: a column default, one UPDATE limited to the untouched default name, and the same `admin_set_email_delivery` body as 0105 with the blank-name fallback renamed; 0105 is the only other migration that defines it) and applied with `apply-mig-prod.sh`. `email_delivery.from_name`: "Where To Park" -> "Parkaboo" (SMTP, enabled, unchanged). `send-email` redeployed on prod. Undo: set `from_name` back through Admin or SQL.
4. **Web on prod:** `deploy-web.sh` -> https://parkaboo.expo.app (deployment `parkaboo--dxgrl4rb7n`, entry-261081591f15cbb89ccce2cb1a5ac789, built from the working branch at the rename commit). Checked: 200 on /, /privacy, /search, /app-ads.txt, /favicon.ico, /manifest.json, /og-image.png, /robots.txt, /sitemap.xml, /.well-known/assetlinks.json; title "Parkaboo | Find Parking Near You"; bundle has the prod ref and no staging ref; robots points at the parkaboo sitemap.
5. **End to end (no accounts created):** headless phone-size load of the Baguio search on parkaboo.expo.app showed the Joem Realty / Session Road / Assumption Road / F. Calderon / Happy Glen listings and talked only to the prod Supabase host. The Google sign-in start URL (`/auth/v1/authorize?provider=google&redirect_to=https://parkaboo.expo.app/oauth-callback`) returns 302 to Google with the Supabase callback as redirect_uri and our redirect_to accepted. Whether Google accepts the new web origin is not checked: rj still has to add `https://parkaboo.expo.app` as an authorized JavaScript origin.
6. **Old address:** `web-redirect/deploy.sh prod` -> https://where-to-park.expo.app is now the redirect project (deployment `where-to-park--6jy0z6lpxn`). 301 to https://parkaboo.expo.app with path and query kept (/, /location/abc?q=1, /search?..., /privacy); /.well-known/assetlinks.json and /app-ads.txt return 200 directly, byte-identical to `public/`.

**Rollback of the old address:** the previous where-to-park production deployment was `where-to-park--51f8jkzbbk` (the 1.1.4-era full site, built from 08db814 against prod Supabase). Re-promote it with `eas deploy:alias --prod --id 51f8jkzbbk` from the repo root (original project: do not set WEB_HOSTING_DEPLOY). The parkaboo site's previous production deployment is none (first one).

**Still for rj:** Google Cloud OAuth: add `https://parkaboo.expo.app` as an authorized JavaScript origin and rename the consent screen to Parkaboo; Play Console website and privacy policy URLs; Search Console property for the new host; AdMob app name. The next Android build (not started) is what changes the launcher name and icon on phones.
