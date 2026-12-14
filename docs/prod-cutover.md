# Production cutover notes (PAD-16)

rj approved moving the production app to the prod Supabase project `pvxtdvyrqviuhhclbije` (t266u, 12 Dec 2026). Work done 12 Dec 2026, 00:30–00:55 PHT, through the Management API and Supabase CLI 2.x with the prod token from the box env (never written to files or the repo).

## Prod starting state (before any change)
- Postgres 17 (17.11.0.003), region ap-northeast-1, ACTIVE_HEALTHY. Created 28 Oct 2026.
- Migration history: 33 rows, 0001–0033. **0007 (`auth_uid`) is recorded in prod's history**, but `auth.uid()` on prod is Supabase's stock definition (lowercase `select coalesce(...)` from Supabase, not the repo file's), so 0007 was recorded, not run. Nothing depends on the difference. Staging does not have 0007 recorded. Left as is.
- Extensions: pg_cron, pg_stat_statements, pgcrypto, plpgsql, postgis, supabase_vault, uuid-ossp. No pg_net yet.
- Buckets: location-photos (public), chat-images (private).
- Edge functions: get-etas only. Vault: empty. Cron jobs: none.
- **Data is demo/test only**: 4 auth users (all phone-provider test accounts, created 29 Oct; last sign-in 30 Oct), 4 profiles, 5 operators, 11 locations (9 published demo Baguio listings + 2 deleted "ZZ Delete Test" rows), 13 rates, 3 areas, 4 sessions (2 open), 1 reservation, 2 reviews, 3 chat messages, 10 notifications, 0 payments, 2 vehicles, 0 push tokens, 3 storage objects, 134 eta_cache rows. No activity after 30 Oct 2026 (the live app points at staging). So the data-changing migrations below touched demo rows only.

## Backup
- Location: `/workspace/prod-backups/20261212-003356/` on the box (1.5 MB, 57 files; data files mode 600, they hold password hashes and phone numbers). Not in the repo.
- Supabase-side: **no backups listed and PITR off** for this project (`walg_enabled` true, `backups` []). The export above is the only copy.
- Contents: every row of every public table plus auth.users, auth.identities, storage.buckets, storage.objects metadata, migration history and cron.job as JSON (`data/`), a schema catalog (`schema/`: function definitions, columns, constraints, indexes, policies, triggers, views, enums, grants, RLS flags, extensions, publications), the 2 public listing photos (`storage/`), and `restore-data.sql`. The 1 private chat image was not downloaded.
- `restore-data.sql` was test-run on prod inside a transaction that was rolled back (it ran cleanly).
- Restore: schema = repo migrations 0001–0033 (skip 0007). Full rollback: rebuild from those migrations, then run `restore-data.sql` as postgres (SQL editor or psql), and re-upload the photos to location-photos at the same paths. Data only: run `restore-data.sql`; existing rows (same primary key) are skipped. Details in the backup's README.md.

## Review of migrations 0034–0106 (73 files)
No migration hardcodes a project ref, function URL, test account or email. No `DROP TABLE`, `DROP COLUMN`, `TRUNCATE` or column type change. `DROP FUNCTION` lines only replace functions with new signatures. 0072 reads the push URL and secret from Vault (skips pushes if absent). 0007 was not applied.

Migrations that change existing rows when they run (all checked: prod held demo data only, so none needed rj's approval):

| Migration | What it changes |
|---|---|
| 0039 | Unsets extra default rates, keeping the oldest per listing. |
| 0047 | Clears vehicle/area/spot limits and reactivates default rates that broke the new rule. |
| 0054, 0056, 0057 | Backfill rate fields on open sessions (0056 moves them off inactive rates). |
| 0064 | Recomputes `locations.available_count`. |
| 0066 | Open/Full listings become count mode; Full ones get `marked_full`. Drops `set_open_status`. |
| 0067 | Creates a Main area per listing (prod areas 3 → 14) and assigns sessions to it. |
| 0069 | `profiles.onboarded = false` for unfinished onboarding; triggers on `auth.identities`. |
| 0077 | Copies Google avatars into empty `profiles.avatar_url` (no Google users on prod). |
| 0081 | Deletes `chat_message` notification rows. |
| 0085, 0087 | Rebuild stored quotes of unstarted reservations. |
| 0093 | Search radius cap row in `system_settings`. |
| 0096 | Listing-wide non-default rates move to the Main area. |
| 0098 | Clears `rates.vehicle_type`. |
| 0105 | `email_delivery` row, disabled, provider resend. |

## Applied
All 73 (0034–0106) applied in order, one at a time, each recorded in `supabase_migrations.schema_migrations` (script `/workspace/apply-mig-prod.sh`, logs `/workspace/apply-log-prod/`). No errors. Prod history now has **106** rows = every `.sql` file in the repo (0001–0106; 0007 recorded but not run, as above). Staging has 109 because rj's CLI pushes recorded 0099–0106 a second time under timestamp versions.

Checks after:
- Anon `search_nearby` around Baguio (5 km) returns the 9 demo listings.
- Buckets now: avatars, chat-images, contact-images, location-photos, review-photos (same as staging).
- Extensions pg_net and pg_cron present. Cron jobs: `refresh-overdue` (every minute), `session-ending-soon` (every minute), `push-receipts` (every 15 min), all active, runs succeeding.

## Edge functions (deployed with `supabase@2 functions deploy --use-api`)
| Function | verify_jwt | Secrets it reads | Set on prod |
|---|---|---|---|
| send-push | off | PUSH_WEBHOOK_SECRET, EXPO_ACCESS_TOKEN (optional), SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY | PUSH_WEBHOOK_SECRET (new, prod-only). EXPO_ACCESS_TOKEN not set: staging doesn't set it either. |
| send-email | off | SEND_EMAIL_HOOK_SECRET | SEND_EMAIL_HOOK_SECRET (new, prod-only, `v1,whsec_…` format) |
| get-etas | on | OPENROUTE_SERVICE_API_KEY | **Not set** (rj to provide) |
| notify | on | SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (built in) | nothing needed; the app doesn't call it |

SUPABASE_* secrets are provided by Supabase automatically.

Vault (prod): `push_webhook_secret` (same new value as PUSH_WEBHOOK_SECRET) and `push_function_url` = `https://pvxtdvyrqviuhhclbije.supabase.co/functions/v1/send-push`. The DB → send-push call was tested: `push_webhook_post({"action":"receipts"})` got HTTP 200. Wrong secret → 401; send-email without a signature → 401 invalid_signature.

The two new secrets are kept on the box only, mode 600: `/workspace/.prod-push-webhook-secret` and `/workspace/.prod-send-email-hook-secret`. The Send Email hook must use the **same** value as `SEND_EMAIL_HOOK_SECRET` (paste it when adding the hook instead of generating a new one, or generate one and replace the function secret with it).

## Update, 12 Dec 2026 (after rj's answers t267u/t268u)

### Auth settings (mirrored from staging; staging's values read from `GET /v1/projects/<ref>/config/auth`)
Set on prod: email sign-in on, `mailer_autoconfirm` on, `password_min_length` 8, phone provider **off**, manual account linking on, `rate_limit_email_sent` 100 (was 2), Google on with staging's client ids and the client secret from `/workspace/.google-oauth-web.json`, Send Email hook on (`…/functions/v1/send-email`, secret = the prod `SEND_EMAIL_HOOK_SECRET`). Email templates and subjects were already identical to staging (no staging URLs in them).
Differences from staging, on purpose: Site URL is `https://where-to-park.expo.app` (staging has the localhost default); the redirect list is `wheretopark://**` and `https://where-to-park.expo.app/**` only. Left out of prod: staging's `https://where-to-park--*.expo.app/**` (EAS preview deployments) and `http://localhost:19006/**` (local dev). Add them if a preview or dev build should sign in against prod.
rj added `https://pvxtdvyrqviuhhclbije.supabase.co/auth/v1/callback` to the Google web client (t268u). Not yet tested with a real Google sign-in.

### Email route (same as staging)
Staging uses the **Send Email hook + `email_delivery` row** (built-in auth SMTP is empty). Prod now matches: row `default` = provider `smtp`, host `smtp.gmail.com`, port 465, user and from address `noreply.wheretopark@gmail.com`, from name `Where To Park`, enabled. The Gmail app password was copied from staging's row to prod's row inside the database (never printed). Check: a correctly signed request to prod's `send-email` is accepted (reaches the "incomplete email" check, no mail sent); an unsigned one gets 401. **No real email was sent**, because no prod account exists yet. Send the first test (Forgot password) once rj has signed up on prod.

### OpenRouteService key: not found
Looked in: box `.env*` files (only `.env.example`), `/workspace`, rj's laptop `C:\Development\where-to-park\.env` (its `OPENROUTE_SERVICE_API_KEY` is the placeholder `your-ors-api-key-here`; no `.env.local`, `supabase/.env` or `supabase/functions/.env`), staging Vault (only the two push entries) and `system_settings` (only `search_radius_cap_km`). Supabase never returns function secret values. Staging's ETA cache has 854 rows, so a key is set there. rj has to give the key (from his OpenRouteService account dashboard). Until `OPENROUTE_SERVICE_API_KEY` is set on prod, ETAs won't work.

### Admin account
Nobody was created. After rj signs up on prod (email or Google) run, in the prod SQL editor or through the bot:
```sql
update public.profiles set is_admin = true
 where id = (select id from auth.users where lower(email) = lower('<rj email>'));
-- check: select id, display_name, is_admin from public.profiles where is_admin;
```
Note: the demo account "RJ (Admin)" (id `810ef211-aa77-49d1-9175-90b7068317ae`, phone ending 0004) is already `is_admin = true` on prod. Phone sign-in is now off, so nobody can use it, but delete or demote it (the delete script below removes it, and refuses to run until another admin exists).

## Delete before launch (demo data kept on prod for now)
Everything below was created 29–30 Oct 2026 and is also in the backup (`/workspace/prod-backups/20261212-003356/`).

**Demo users** (all phone test accounts; phone shown as last 4 digits)
| id | name | phone |
|---|---|---|
| `acb8de97-95fa-4174-b69f-2e4770ebba6a` | Sarah Chen (Demo Driver) | …0001 |
| `6d3e0df0-87b9-417a-9263-c419c27fa4e7` | Juan dela Cruz (Demo Operator) | …0002 |
| `55df5e71-2db1-4fcc-a986-55179e1b5d7f` | Ana Staff (Demo) | …0003 |
| `810ef211-aa77-49d1-9175-90b7068317ae` | RJ (Admin), **is_admin = true** | …0004 |

**Demo operators** (5): `10000000-0000-0000-0000-000000000001` SM City Baguio Parking; `…0002` Session Road Park n Ride (Juan owner, Ana staff); `…0003` Casa Vallejo Valet; `…0004` Pine Ridge Driveway Parking; `3099cfd5-4efb-46e5-abf4-adc12f069b0b` Badihoy Parking (owner Sarah).

**Demo listings** (9 live): `30000000-0000-0000-0000-000000000001` SM City Baguio Main Parking; `…0002` Session Road Park n Ride; `…0003` Casa Vallejo Hotel Valet; `…0004` Pine Ridge Driveway; `…0005` Burnham Park Street Parking; `35794b07-5ab7-4a75-87d1-e365bfad59f5` Jose's Parking Space; `edb447d9-2bab-4f03-9e57-2c53d28548d5` Jose's Parking Lot; `813f3a62-f84a-4aff-bf59-dee82a068084` and `f0c4268e-518c-41ea-b0a9-157767119647` Badihoy Parking (two listings, same name).
**Already soft-deleted test rows** (2): `90b780f3-b65b-4d5d-b164-558f623fcf87` ZZ Delete Test 108; `83e74952-f2b6-4de2-8714-67c7c0091d76` ZZ Delete UI Test 108.

**Rows that hang off them** (removed by the script through foreign keys, counts as of 12 Dec): 14 areas, 13 rates, 4 parking sessions (`e4ac4567-3aba-45c5-bc41-44ac42916e9b` overdue at Session Road, `3898a4e8-6779-4d8b-82e1-37be81de9ecc` active at Badihoy, `61c258d6-7551-4381-8bac-4c50a7f16fab` and `be71894c-adb9-43bd-ae78-e1eb16c7dcd0` ended at the ZZ rows), 4 folios and 4 fee charges, 3 fee presets, 2 booking events, 5 availability events, 1 cancelled reservation (`09d204ae-4a25-4697-a39a-441b71ea0124`), 2 reviews by Sarah (`bf4ce705-8f53-403d-b72f-a268e5117d72`, `1a7c1c44-fc2b-40b6-ac09-fcc3fb1b4a4b`), 2 chat threads (`d6016687-f2f4-4b0c-a967-f98c6f9d4db4`, `a52ebc4d-0087-4a78-80ed-3804489b2f64`) with 3 messages, 10 notifications, 2 vehicles, 4 listing photo rows, 10 listing policies, 134 ETA cache rows. No payments, reports, push tokens or contact messages.
**Storage files** (the SQL leaves these behind; remove them with the Storage API or the dashboard): `location-photos/35794b07-5ab7-4a75-87d1-e365bfad59f5/facility.jpg`, `location-photos/edb447d9-2bab-4f03-9e57-2c53d28548d5/facility.jpg`, `chat-images/a52ebc4d-0087-4a78-80ed-3804489b2f64/photo.jpg`.

### Delete script (reviewed, **not executed**)
Fails closed: it stops (and rolls back) if no other admin exists, if a non-demo account is attached to a demo operator, or if a non-demo driver has a session, review, reservation or chat at a demo listing. Foreign keys do the cascading: deleting a listing removes its areas, rates, sessions, folios, charges, payments, policies, photos rows, events, reviews, chat threads and messages, ETA cache; deleting an operator removes its members; deleting the auth users removes their profiles, identities, vehicles, notifications and shortcuts. The `areas_guard` trigger allows the Main area to go with its listing. Take a fresh backup first, and run it as postgres in the SQL editor.
```sql
begin;

create temp table _demo_users(id uuid primary key) on commit drop;
insert into _demo_users values
  ('acb8de97-95fa-4174-b69f-2e4770ebba6a'), ('6d3e0df0-87b9-417a-9263-c419c27fa4e7'),
  ('55df5e71-2db1-4fcc-a986-55179e1b5d7f'), ('810ef211-aa77-49d1-9175-90b7068317ae');
create temp table _demo_ops(id uuid primary key) on commit drop;
insert into _demo_ops values
  ('10000000-0000-0000-0000-000000000001'), ('10000000-0000-0000-0000-000000000002'),
  ('10000000-0000-0000-0000-000000000003'), ('10000000-0000-0000-0000-000000000004'),
  ('3099cfd5-4efb-46e5-abf4-adc12f069b0b');
create temp table _demo_locs(id uuid primary key) on commit drop;
insert into _demo_locs select id from public.locations where operator_id in (select id from _demo_ops);

-- Guards
do $$
begin
  if not exists (select 1 from public.profiles where is_admin and id not in (select id from _demo_users)) then
    raise exception 'abort: no non-demo admin exists yet';
  end if;
  if exists (select 1 from public.operator_members where operator_id in (select id from _demo_ops)
             and profile_id not in (select id from _demo_users)) then
    raise exception 'abort: a non-demo user is a member of a demo operator';
  end if;
  if exists (select 1 from public.locations where operator_id not in (select id from _demo_ops)
             and id in (select id from _demo_locs)) then
    raise exception 'abort: location list mismatch';
  end if;
  if exists (select 1 from public.parking_sessions where location_id in (select id from _demo_locs)
             and driver_id is not null and driver_id not in (select id from _demo_users))
     or exists (select 1 from public.reviews where location_id in (select id from _demo_locs)
             and author_id not in (select id from _demo_users))
     or exists (select 1 from public.reservations where location_id in (select id from _demo_locs)
             and driver_id is not null and driver_id not in (select id from _demo_users))
     or exists (select 1 from public.chat_threads where location_id in (select id from _demo_locs)
             and driver_id not in (select id from _demo_users)) then
    raise exception 'abort: a real user has activity at a demo listing, review before deleting';
  end if;
end $$;

-- Rows that point at demo rows without a foreign key (reports and notifications use plain ids)
delete from public.reports
 where reporter_id in (select id from _demo_users)
    or (target_type = 'location' and target_id in (select id from _demo_locs))
    or (target_type = 'review' and target_id in (select id from public.reviews where location_id in (select id from _demo_locs)))
    or (target_type = 'chat_message' and target_id in (select m.id from public.chat_messages m
         join public.chat_threads t on t.id = m.thread_id where t.location_id in (select id from _demo_locs)));
delete from public.notifications
 where recipient_id in (select id from _demo_users)
    or (ref_type = 'location' and ref_id in (select id from _demo_locs));

-- Listings (includes the 2 soft-deleted ZZ rows), then operators, then the users
delete from public.locations where id in (select id from _demo_locs);
delete from public.operators where id in (select id from _demo_ops);
delete from auth.users where id in (select id from _demo_users);

-- Post-checks: all must be 0
do $$
declare n int;
begin
  select count(*) into n from public.locations where operator_id in (select id from _demo_ops) or id in (select id from _demo_locs);
  if n <> 0 then raise exception 'locations left: %', n; end if;
  select count(*) into n from public.operators where id in (select id from _demo_ops);
  if n <> 0 then raise exception 'operators left: %', n; end if;
  select count(*) into n from auth.users where id in (select id from _demo_users);
  if n <> 0 then raise exception 'users left: %', n; end if;
  select count(*) into n from public.profiles where id in (select id from _demo_users);
  if n <> 0 then raise exception 'profiles left: %', n; end if;
end $$;

commit;
```
After it runs: delete the 3 storage files above, check `select count(*) from public.locations;` is 0 (plus anything real), and compare with the backup.

## App and web switch, 12 Dec 2026 (rj t270u, "Yes")
- `eas.json`: the `production` profile now uses prod's URL and anon key; `preview` stays on staging (`development` has no env and the dev server sets staging). No EAS dashboard environment variables exist. No version bump, no build.
- Web: https://where-to-park.expo.app now serves the bundle built against **prod**. A new stable staging web is at https://where-to-park--staging.expo.app (EAS alias `staging`), built against staging. Deploy script `/workspace/wtp-test/deploy-web.sh [prod|staging]`.
- OpenRouteService: staging never had `OPENROUTE_SERVICE_API_KEY` either, so ETAs use the straight-line fallback on both. Nothing to do.

## Not done (by design)
Versions and builds: see the release below.

## Remaining checklist
1. **OpenRouteService key**: optional; neither staging nor prod has one, both use the straight-line fallback.
2. **Sign up on prod** (rj, on https://where-to-park.expo.app, email or Google) so the admin SQL above can run, then send the first test email (Forgot password) and test Google sign-in end to end.
3. **Check the first real email** arrives (Gmail SMTP, 100/hour limit set; Gmail's own daily cap applies).
4. **Delete demo data** before launch with the script above, plus the 3 storage files.
5. **Build**: versionCode 23 production build (points at prod now) when rj asks, then test sign-in, search, listing creation, push and email on the build.
6. Optional: add staging's preview-deploy and localhost redirect URLs to prod if needed; compare `platform_settings` and `push_settings` with staging.

## Release 1.1.2 (23), 12 Dec 2026 (rj t273u)
- Bump commit `c25a7fc` "Release 1.1.2 (23)" on `cursor/where-to-park-android-50c5` (`app.json` only, as rj's 1.1.0 and 1.1.1 bumps).
- EAS production build [9591f4ae-182e-48f5-b727-bb2b779772d8](https://expo.dev/accounts/the-bad-company/projects/where-to-park/builds/9591f4ae-182e-48f5-b727-bb2b779772d8): FINISHED 03:05 PHT. [AAB](https://expo.dev/artifacts/eas/0Bqb7rpNmSViuNxC9zhJBiBOtfd1wTKODC_peCQCt2E.aab).
- **First build against prod.** In the downloaded AAB: version 1.1.2, versionCode 23, `supabaseUrl` = `https://pvxtdvyrqviuhhclbije.supabase.co`, no staging ref in the JS bundle.
- Not submitted to Play (no `eas submit`).
- Prod checks so far: rj signed up on prod with Google (`rjpablo.dev@gmail.com`) and was made admin; the prod password-reset email arrived.

## Release 1.1.4 (25), 13 Dec 2026 (rj t300u)
- Merged `origin/develop` (`97ab016`, fast-forward) into `cursor/where-to-park-android-50c5`, bump commit `3c50a67` "Release 1.1.4 (25)" (`app.json` only).
- **Duplicate migration number fixed:** develop had two 0109 files (`free_spots_adjust` and `public_listing_type`). `public_listing_type` was renumbered to `20241029000111_public_listing_type.sql` (commit `c84ee6f`); staging already records it under its CLI timestamp version, and `free_spots_adjust` keeps 0109 on both.
- **Backup first:** `/workspace/prod-backups/20261213-080149/` (box only, mode 600; made with `/workspace/prod-backup.py`), same contents as the 12 Dec backup plus column grants; `restore-data.sql` verified on prod inside a rolled-back transaction.
- **Review of 0107–0111:** no DROP TABLE/COLUMN, TRUNCATE, type change or data deletion. 0107 seeds `map_provider` = `"maplibre"` (ON CONFLICT DO NOTHING), adds a CHECK allowing only maplibre/google under that key, `get_map_provider()` (anon) and admin-only `admin_set_map_provider`. 0108 adds `locations.open_all_day/opens_at/closes_at` and `set_listing_hours` (operator admins). 0109 adds `areas.free_adjust` (default 0, client writes revoked), `adjust_area_free_spots`, two trim triggers (no-ops while every adjustment is 0) and replaces `area_counted_spaces`, `set_area_counts`, `claim_capacity` to include the adjustment. 0110 widens the contact category CHECK to add `inquiry`. 0111 adds enum value `listing_type.public`.
- **Applied** in order with `/workspace/apply-mig-prod.sh`, no errors. Prod history: 111 rows (0001–0111; 0007 recorded but never run). Checked after: new columns, functions and triggers exist; `map_provider` = `"maplibre"` and anon `get_map_provider` returns `maplibre`; `listing_type` = commercial, residential, public; 0 areas with an adjustment; 3 cron jobs active.
- Edge functions and cron: unchanged since 12 Dec (no `supabase/functions` changes in 82d1401..HEAD); nothing redeployed.
- EAS production build `8df32f1c-4157-4cab-afd6-0e9ff2ee749f`, see eas-build.md. Not uploaded to Play by the build step.

## Demo data removed Dec 13, 2026 (rj approved, t305u)
- rj: keep rjpablo.dev@gmail.com and everything that belongs to it; Joem Realty and all listings added on 12 Dec (including the soft-deleted Cedar Peak) are real launch listings and stay; everything else can be deleted.
- **Backup first:** `/workspace/prod-backups/20261213-162741/` (box only; made with `/workspace/prod-backup.py`). The backup script skips private objects, so the demo chat image was saved separately to `storage-chat-image-photo.jpg` in that folder before deletion.
- Inventory reviewed by rj: `/workspace/prod-cleanup/inventory-20261213-162240.md`. Plan: `/workspace/prod-cleanup/delete-plan.sql`, block A only (block B not run). Dry run with ROLLBACK matched the inventory, then block A ran with COMMIT (about 16:30 PHT).
- **Removed:** 5 test accounts (the 4 demo phone accounts Sarah, Juan, Ana, demo RJ (Admin), and `rj.admin@wheretopark.test`), with their profiles, identities, sessions, vehicles (5), push tokens (2) and 1 recovery token; 5 demo operators and 6 memberships; 11 demo/test listings (9 Baguio demo + 2 soft-deleted ZZ rows) with 14 areas, 13 rates, 10 policies, 4 photo rows, 4 sessions, 4 folios, 4 charges, 3 fee presets, 2 booking events, 5 availability events, 1 reservation, 2 reviews, 2 rating stats, 2 chat threads, 3 chat messages, 150 ETA cache rows; 3 test contact messages; 1 password-reset record; 22 notifications. Storage (Storage API): `location-photos/35794b07-…/facility.jpg`, `location-photos/edb447d9-…/facility.jpg`, `chat-images/a52ebc4d-…/photo.jpg`.
- **After:** Joem Realty operator and its 6 listings unchanged (Cedar Peak still soft-deleted); anon `search_nearby` around Baguio returns the 5 live Joem listings only. A new account (rj***@yahoo.com, the same address as rj's secondary account on staging) signed up at 16:31 PHT, after the cleanup; it was not touched.

## Parkaboo rename on prod (Dec 15, 2026) 🟧

Web moved to https://parkaboo.expo.app; https://where-to-park.expo.app 301-redirects there (assetlinks.json and app-ads.txt served directly). Prod Auth: Site URL now https://parkaboo.expo.app (was https://where-to-park.expo.app); allow-list gained https://parkaboo.expo.app/**. Migration 0112 applied on prod (email sender name "Parkaboo"); send-email redeployed. Backup before: /workspace/prod-backups/20261215-032223/. Rollback ids and verification: [parkaboo-rename.md](./parkaboo-rename.md).

## Release 1.1.5 (26), 15 Dec 2026 (rj t318u) 🟧
- Pulled `origin/develop` (`bcd75b7`, fast-forward) into `cursor/where-to-park-android-50c5`. It brought in the search fixes `0ae5153`.
- **Duplicate migration number fixed:** develop had rj's `20241029000112_admin_listing_release.sql`, the same number as `20241029000112_parkaboo_email_from_name.sql`, which is already on prod as 0112. rj's file was renamed to `20241029000113_admin_listing_release.sql`. Staging already records it under its CLI timestamp version `20261213092506`, so it was not re-applied there. No other duplicate numbers.
- **Backup first:** `/workspace/prod-backups/20261215-062242/` (box only; made with `/workspace/prod-backup.py`).
- **Review of 0113:** replaces `create_location` (drops the old 13-argument signature and creates a 15-argument one with `p_publish` and `p_verify`, both default false). The new flags only count when the caller is an admin. Older app versions that call the 13-argument form still work through the defaults. No table, column or data changes. EXECUTE stays with authenticated and service_role, not anon.
- **Applied** with `/workspace/apply-mig-prod.sh`. Prod history: 113 rows, latest `20241029000113 admin_listing_release`; 0007 is recorded but was never run. Checked after: only the 15-argument `create_location` exists, SECURITY DEFINER, anon cannot execute it, authenticated can; `map_provider` = `"maplibre"` and `get_map_provider()` returns `maplibre`.
- Edge functions: `send-email` was redeployed on prod on Dec 15 at 03:25 PHT with the Parkaboo texts, after its last change (`afd7cd1`). Nothing else changed. Nothing redeployed for this release.
- Version bump: `app.json` 1.1.4 (25) -> 1.1.5 (26).

