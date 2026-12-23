# Parkaboo (formerly Where To Park) — documentation

All documentation asked for during development lives in this folder
(`docs/` in the repo). On a Windows checkout that is
`C:\Development\where-to-park\docs`. Copies are sometimes also placed under
`C:\Users\RJ\Downloads\where-to-park-docs` for quick reading without opening the repo.

| File | What it is |
|---|---|
| [spec.md](./spec.md) | App product/spec. Changes since 1.0.8 are marked 🟧. |
| [api.md](./api.md) | Server calls (RPCs, tables, policies) the app uses. |
| [eas-build.md](./eas-build.md) | EAS project, build profiles, staging vs prod env, package id, keystore notes. |
| [google-sign-in.md](./google-sign-in.md) | Google OAuth clients, redirect URLs, auth config on staging/prod. 🟧 Forgot password: reset redirects and the Recovery template. Mail setup is in [email-delivery.md](./email-delivery.md). |
| [email-delivery.md](./email-delivery.md) | Auth mail (reset and verification): the `email_delivery` row, the `send-email` function, and the Send Email hook. Staging is done. Production steps are in that file. |
| [push-notifications.md](./push-notifications.md) | Push setup steps and the Firebase / EAS / Supabase identifiers used. Secrets stay off the repo. |
| [deep-links.md](./deep-links.md) | 🟧 Shared search links: URL format (🟧 now with `ev`, the EV chargers filter), how the website and the Android app (App Links, `wheretopark://`) open them, assetlinks.json and the Play signing fingerprint to add, search page SEO tags. |
| [seo.md](./seo.md) | 🟧 Search engines and link previews: robots.txt, the generated sitemap.xml (popular places and listing areas), the reviewed popular-places list with coordinates, the Open Graph share image, Google Search Console steps. |
| [admob.md](./admob.md) | AdMob banner and native ads: App ID and ad unit IDs, where to swap them, which screens show ads, Play Console ads / advertising ID / Data safety steps, app-ads.txt. |
| [play-store-listing.md](./play-store-listing.md) | Google Play store listing copy for search ranking: suggested title, short and full description with alternates, and a Play Console checklist. |
| [plan-onboarding.md](./plan-onboarding.md) | 🟧 First-launch onboarding with two paths (PAD-20, built): the plan and the built behaviour: when it shows, the screens and their copy, Skip and Back, location priming, owner routing, design, tests, and the answers to the open questions. |
| [plan-closed-reports-and-last-checkin.md](./plan-closed-reports-and-last-checkin.md) | 🟧 Plan (PAD-15, not built): driver reports that a listing is actually closed (preset reasons on Report listing, limits, admin grouping, auto-flag options) and a "Last check-in" / "Last admittance" line on Listing details. Lists what exists today and the decisions for rj. |
| [applying-migrations.md](./applying-migrations.md) | How to apply `supabase/migrations/` to staging (and later prod): Management API method used by the bot, CLI alternative, 0007 exclusion, verification and failure rules. |
| [google-maps-provider.md](./google-maps-provider.md) | 🟧 Google Maps as a second map provider (PAD-17): the `map_provider` setting and the SQL to switch it, fallbacks to MapLibre, the API key (EAS env var, `.env.local`), key restrictions (package + SHA-1, web referrers), what works on each provider, and the new build native Google Maps needs. |
| [parkaboo-rename.md](./parkaboo-rename.md) | 🟧 Rename to Parkaboo (Dec 15): every string and asset changed, what keeps the old name and why, the asset files to replace for a logo swap, the new web address (parkaboo.expo.app) and the old-address redirect, staging status, the production steps and their risks, and App Links / app-ads.txt / Supabase / Google OAuth / Play impacts. |
| [prod-cutover.md](./prod-cutover.md) | 🟧 Production Supabase cutover (PAD-16): prod's starting state, the backup and how to restore it, the migration review, what was applied and deployed, and the remaining checklist. |

## Related (not in this folder)

- Repo root [README.md](../README.md) — project overview and local Docker setup.
- Private credentials file on the laptop (not in git):
  `C:\Users\RJ\Downloads\push-credentials-private.txt`
  (FCM service account JSON path notes, webhook secret, etc.).

## Environments (short)

| | Staging | Production |
|---|---|---|
| Ref | `ckspplijrygjlencrduw` | `pvxtdvyrqviuhhclbije` |
| Web | 🟧 https://parkaboo--staging.expo.app (old https://where-to-park--staging.expo.app redirects) | https://where-to-park.expo.app (🟧 moves to https://parkaboo.expo.app; see parkaboo-rename.md) |
| Token env var (name only) | `SUPABASE_STAGING_ACCESS_TOKEN` | `SUPABASE_ACCESS_TOKEN` |

Testing and writes go to staging. Never apply migration
`20241029000007_auth_uid.sql` to a hosted project. Prod migrations and push
setup wait until Play closed testing is done and you say to proceed.
