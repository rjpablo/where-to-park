# EAS preview builds (Android)

> 🟧 **Parkaboo rename (Dec 15):** the app name is Parkaboo and the icons/splash are the Parkaboo logo (next build). The EAS project, slug and package id are unchanged. Web hosting uses a separate EAS project, `@the-bad-company/parkaboo`, only for `eas deploy`. See [parkaboo-rename.md](./parkaboo-rename.md).

How the Where To Park Android preview APK is built with EAS Build, starting
with 1.0.3. Earlier previews (1.0.0–1.0.2) were Gradle builds made on a cloud
agent; EAS uses the same signing key, so new builds install over them.

> No secrets live in this file. The Expo token, the keystore and its password
> are referred to by name and location only.

## Prerequisites

- Node.js (built on Node 24 with npm 11) and the repo dependencies installed (`npm ci`).
- 🟧 **Expo SDK 54** (React Native 0.81, React 19.1) since the SDK 54 upgrade. It needs
  Node **20.19.4 or newer** (Node 24 / npm 11 work). The EAS image picked for SDK 54
  already meets this, so `eas.json` needs no `node` pin.
- 🟧 The **New Architecture** is on (SDK 54 default, `newArchEnabled=true` after prebuild).
  Every native dependency must support it; MapLibre is on
  `@maplibre/maplibre-react-native` v11, which is New-Architecture-only and needs its
  config plugin (`"@maplibre/maplibre-react-native"` in `app.json` `plugins`).
- 🟧 Android is always **edge-to-edge** (`edgeToEdgeEnabled=true`); `expo-system-ui`
  is installed so `userInterfaceStyle` applies. Screens add the bottom inset themselves with `useBottomInset` (scroll
  content / bottom row), never on the navigation stack's `contentStyle`. Check a prebuild with
  `npx expo prebuild --platform android --clean` in a scratch copy (never commit
  `android/`) and `npx expo-doctor` (18/18 checks).
- `eas-cli` via `npx -y eas-cli@latest` (27.2.0 was used for 1.0.3). No global install is needed.
- An Expo account with access to the **the-bad-company** account. Builds are made
  non-interactively with an Expo access token in the `EXPO_TOKEN` environment
  variable (a robot token with the Admin role). Never commit or print it.
- Only to upload signing credentials again: the preview keystore and its password
  (see [Signing](#signing-credentials)).

## EAS project

| | |
|---|---|
| Owner (Expo account) | `the-bad-company` |
| Project | `@the-bad-company/where-to-park` |
| Project ID | `811e8d6d-6c98-4307-9cca-f82f0c767a1a` |
| Android package | 🟧 `com.thebadcompany.wheretopark` (iOS bundle id the same; was `com.wheretopark.app` up to 1.0.10) |

## Config changes

`app.json`:

- `expo.owner`: `"the-bad-company"`, needed because the build runs under a robot token.
- `expo.version`: `"1.0.3"` is the Android versionName.
- `expo.android.versionCode`: `4` (1.0.1 was 2 and 1.0.2 was 3).
- `expo.extra.eas.projectId`: `"811e8d6d-6c98-4307-9cca-f82f0c767a1a"` replaces the old
  placeholder `"where-to-park"`, which was not a valid EAS project ID.

`android/` is not committed (Continuous Native Generation), so EAS runs
`expo prebuild` and takes the version from `app.json`.

`eas.json`:

```json
{
  "cli": { "version": ">= 5.9.0", "appVersionSource": "local" },
  "build": {
    "preview": {
      "distribution": "internal",
      "android": { "buildType": "apk" },
      "env": {
        "EXPO_PUBLIC_SUPABASE_URL": "https://pvxtdvyrqviuhhclbije.supabase.co",
        "EXPO_PUBLIC_SUPABASE_ANON_KEY": "<public anon key, committed in eas.json>",
        "PUPPETEER_SKIP_DOWNLOAD": "1"
      }
    }
  }
}
```

- `appVersionSource: "local"` means the version and versionCode come from `app.json`, not EAS remote versioning.
- `distribution: internal` with `buildType: apk` produces an installable APK with an
  install link and QR code, not a Play Store bundle.
- `PUPPETEER_SKIP_DOWNLOAD=1` stops `npm ci` on the build server from downloading
  Chrome for the dev-only screenshot tooling.

`.gitignore` adds `credentials.json`, so local EAS credentials can never be committed.

## Environment variables

`app.config.js` reads `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`
and the optional `EXPO_PUBLIC_MAP_STYLE_URL` into `expo.extra`. `src/lib/supabase.ts`
reads them from there or from `process.env`. For EAS builds they come from the
`env` block of the build profile in `eas.json`.

🟧 **Which Supabase server the app uses is decided only by these two variables** (rj t275u,
12 Dec 2026). No project URL or key is hardcoded in the app code: without them the client gets a
dead placeholder (`placeholder.supabase.co`) and logs "Supabase configuration missing". Per profile:

| Where the app runs | `EXPO_PUBLIC_SUPABASE_URL` comes from | Server |
|---|---|---|
| EAS `development` profile (dev client) | `eas.json` `build.development.env` (🟧 added 12 Dec 2026; it had none before) | staging |
| EAS `preview` profile (internal APK) | `eas.json` `build.preview.env` | staging |
| EAS `production` profile (Play AAB) | `eas.json` `build.production.env` | prod |
| Dev client JS from `expo start` | the dev machine's shell or `.env` / `.env.local` (Metro serves the config) | whatever you set; use staging |
| Web deploys | `deploy-web.sh` exports them per target (`prod` / `staging`) | per target |

A dev client loads its JavaScript and config from the Metro server, so for day-to-day work the laptop's
`.env.local` wins over the values baked into the dev build. To switch a profile's server, change its
`env` block in `eas.json` and rebuild.

🟧 **EAS environment variables:** one, `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` (visibility sensitive;
development, preview and production), the Google Maps key for PAD-17
([google-maps-provider.md](./google-maps-provider.md)). EAS adds it to builds of every profile.

The anon key is public by design (JWT role `anon`) and is compiled into every APK and web
bundle; row-level security protects the data. Never put the service-role key, a Supabase
access token or any other secret in an `EXPO_PUBLIC_*` value. `EXPO_PUBLIC_MAP_STYLE_URL`
is unset, so the map uses OpenFreeMap liberty.

## Environments

| | Staging | Production |
|---|---|---|
| Supabase project | Where To Park Staging | Where To Park |
| Ref | `ckspplijrygjlencrduw` | `pvxtdvyrqviuhhclbije` |
| URL | https://ckspplijrygjlencrduw.supabase.co | https://pvxtdvyrqviuhhclbije.supabase.co |
| Region | ap-southeast-2 | ap-northeast-1 |
| EAS profile | `preview` (internal APK) and 🟧 `production` (AAB, closed testing) | `production` after closed testing |
| Web | https://where-to-park.expo.app | — |
| Management API token (env) | `SUPABASE_STAGING_ACCESS_TOKEN` | `SUPABASE_ACCESS_TOKEN` |

The anon keys are in `eas.json` (`build.preview.env` = staging). From 1.0.11 until 12 Dec 2026,
`build.production.env` also pointed at staging (rj: "use staging for now. we'll switch to prod db once
closed testing is done"). 🟧 **Since 12 Dec 2026 (rj t270u, PAD-16) `build.production.env` points at
prod** (URL `https://pvxtdvyrqviuhhclbije.supabase.co` and the prod anon key). `preview` and
`development` stay on staging. The next production build uses prod once it is built; no version bump
or build was made with the switch. Prod's database (migrations through 0111 since 1.1.4), edge functions and auth
settings are described in [prod-cutover.md](./prod-cutover.md).

- **All testing and test writes go to staging** (preview APKs, the staging web, local web runs, the dev server).
  Prod is only touched for releases.
- Staging has the same schema as prod: every migration in `supabase/migrations` in order,
  **except `20241029000007_auth_uid.sql`, which must never be applied to a hosted project**.
  Apply new migrations to staging first, then prod.
- Edge functions: `get-etas` (the same set prod has; `notify` isn't deployed on either). 🟧 Staging also has `send-push` (push notifications, migration 0072; see `docs/push-notifications.md`); prod doesn't yet.
- Auth: 🟧 email + password (auto-confirm, min 8) and Google; phone provider **off** since 1.0.11
  (it had test numbers +639170000001 to +639170000004). The 4 demo users have test emails
  (`sarah@`, `juan@`, `ana@`, `rj.admin@wheretopark.test`) with one shared password kept off the repo.
  Redirect URLs: see `docs/google-sign-in.md`.
- Demo data: a copy of prod's demo data (the same 4 test users with the same ids, operators,
  9 listings, rates, areas, policies, reviews, chat threads, notifications and the 2 listing
  photos), without agent test rows. The one chat image wasn't copied.

## Package rename (🟧 rj: `com.thebadcompany.wheretopark`)

`expo.android.package` and `expo.ios.bundleIdentifier` changed from `com.wheretopark.app` to
`com.thebadcompany.wheretopark`. The `wheretopark://` scheme is unchanged.

- Android treats it as a **new app**: it installs next to the old one (no upgrade, no data carried
  over; users sign in again). Uninstall the old `com.wheretopark.app` when done.
- **EAS credentials are per package.** EAS has keystore `where-to-park-preview` only for
  `com.wheretopark.app`, so the next `eas build -p android` finds no credentials for the new
  package and asks to generate a new keystore. To keep the same signing key (and its SHA-1
  `B4:03:43:93:6C:AC:95:EB:7E:DB:BA:36:EA:B2:C1:26:94:60:FF:68`), set it up first with
  `eas credentials -p android` → profile → Keystore → set up with the existing keystore file
  (or the `credentials.json` steps below, then delete the file). If a new keystore is generated,
  read its SHA-1 from `eas credentials -p android`.
- **Google Cloud Android OAuth client** (only needed for a future native Google Sign-In; the
  current browser flow uses the web client): package name `com.thebadcompany.wheretopark`, SHA-1
  of the keystore the build is signed with (above if reused), and for Play releases also the Play
  app-signing key's SHA-1.

## Signing credentials

The APK is signed with the existing preview keystore so it installs over 1.0.1 and 1.0.2.

| | |
|---|---|
| Type | PKCS12 |
| Key alias | `wheretopark-preview` |
| SHA-1 | `B4:03:43:93:6C:AC:95:EB:7E:DB:BA:36:EA:B2:C1:26:94:60:FF:68` |
| SHA-256 | `49:3E:FE:0F:CD:7C:72:3A:F4:D8:B9:B2:00:DC:48:1B:E0:CB:87:3A:63:85:EE:28:C4:77:E8:EC:42:45:B2:25` |
| Certificate | `CN=Where To Park Preview, OU=Preview, O=WhereToPark, L=Baguio, ST=Benguet, C=PH`, valid until 2054-03-16 |
| Keystore file | Agent store `bc-57ea3263-8c5a-51d2-acd9-44d1320450c5`, `keystore/where-to-park-preview.keystore` (on the shared box: `/cursor/stores/bc-57ea3263-8c5a-51d2-acd9-44d1320450c5/keystore/where-to-park-preview.keystore`). The bot's assets folder has a copy. |
| Password | `keystore/storepass.txt` in the same store folder. The store password and key password are the same. |
| On EAS | Uploaded as the Android build credentials **`where-to-park-preview` (Default)** for the old package `com.wheretopark.app` only (see Package rename) |

The same SHA-1 must be registered on the Android OAuth client when Google sign-in is added.

### How the credentials were set up

The keystore was **uploaded to EAS**, so builds use remote credentials and nobody
needs the keystore file to rebuild:

1. A temporary `credentials.json` (git-ignored, file mode 600) was written in the project root:

   ```json
   {
     "android": {
       "keystore": {
         "keystorePath": "/cursor/stores/bc-57ea3263-8c5a-51d2-acd9-44d1320450c5/keystore/where-to-park-preview.keystore",
         "keystorePassword": "<from storepass.txt>",
         "keyAlias": "wheretopark-preview",
         "keyPassword": "<from storepass.txt>"
       }
     }
   }
   ```

2. `npx -y eas-cli@latest credentials -p android`, then:
   - Build profile: **preview**.
   - **credentials.json: Upload/Download credentials between EAS servers and your local json**.
   - **Upload credentials from credentials.json to EAS**.
   - Name: `where-to-park-preview`.

   The CLI answered "Keystore updated". The command is interactive, so it was driven by a small
   pexpect script; running it by hand works the same way.
3. `credentials.json` was deleted straight away.
4. To check: run `npx -y eas-cli@latest credentials -p android`, choose **preview**, and confirm that the
   configuration `where-to-park-preview (Default)` shows the alias and the SHA-1/SHA-256 above.

The keystore's alias and fingerprints were read with Python `cryptography`
(`pkcs12.load_pkcs12`), because the box has no `keytool`.
`keytool -list -v -keystore where-to-park-preview.keystore` shows the same values.

## Commands run for 1.0.3

All commands were run from the repo root with `EXPO_TOKEN` set in the environment.

```bash
npx -y eas-cli@latest --version          # eas-cli/27.2.0
npx -y eas-cli@latest whoami             # robot user, account the-bad-company (Admin)

# app.json: owner, version 1.0.3, versionCode 4, and the invalid projectId removed
npx -y eas-cli@latest init --non-interactive --force
#   created project 811e8d6d-6c98-4307-9cca-f82f0c767a1a. It could not write app.config.js
#   (dynamic config), so the projectId was added to app.json by hand, then:
npx -y eas-cli@latest init --non-interactive   # "Project already linked"
npx -y eas-cli@latest project:info             # @the-bad-company/where-to-park

# eas.json preview env + credentials.json (temporary), then the upload described above
npx -y eas-cli@latest credentials -p android

git commit …   # EAS archives the git working tree, so commit first
npx -y eas-cli@latest build -p android --profile preview --non-interactive --no-wait
```

The build log confirms "Using remote Android credentials (Expo server)" and
"Using Keystore from configuration: where-to-park-preview (default)".

## Bumping the version and rebuilding

1. In `app.json`, raise `expo.version` (for example `1.0.4`) and **always** raise
   `expo.android.versionCode` by 1 (to `5`, and so on). Android refuses an update with the same
   or a lower versionCode.
2. Commit the change.
3. Run `npx -y eas-cli@latest build -p android --profile preview --non-interactive --no-wait`
   with `EXPO_TOKEN` set, or log in with `npx eas-cli login` and drop `--non-interactive`.
4. Follow the build at the printed `expo.dev/.../builds/<id>` URL, or run
   `npx -y eas-cli@latest build:list -p android --limit 5`. A build usually takes 10–25 minutes,
   depending on the free-tier queue.

You don't need to touch the credentials again. EAS signs every preview build with
`where-to-park-preview`.

## Installing on the phone

Expo Go is not needed; this is a standalone APK.


- On the phone, open the build page
  (`https://expo.dev/accounts/the-bad-company/projects/where-to-park/builds/<id>`),
  sign in to Expo with an account that has access to `the-bad-company` if asked,
  and tap **Install**. You can also scan the build page's QR code with the phone camera.
- The **Expo app** (the Expo dashboard app for Android) lists the project's builds under
  the account. Open the build and tap **Install** to download the APK.
- Android asks you to allow installs from the browser or app the first time.
  Because the signing key matches, the APK installs **over** 1.0.2 and keeps your
  sign-in and data.

## Build history

| Version | versionCode | EAS build | Notes |
|---|---|---|---|
| 1.0.3 | 4 | [0f4441a0-abd3-43c4-b380-1f694510c367](https://expo.dev/accounts/the-bad-company/projects/where-to-park/builds/0f4441a0-abd3-43c4-b380-1f694510c367) | First EAS build, from commit `0748102`. Signed with `wheretopark-preview`. The universal APK is about 119 MB because it includes all ABIs. |
| 🟧 1.0.19 | 20 | [ac4bf688-1eb5-442b-89f7-33489efec4b4](https://expo.dev/accounts/the-bad-company/projects/where-to-park/builds/ac4bf688-1eb5-442b-89f7-33489efec4b4) | Production AAB (points at staging), Nov 22, 2026, from `develop` merge `fd46f2b` (cut `3508a6b`). Share search links, App Links with the Play signing fingerprint, map fix, ads 16.3.4 (built without the Kotlin pin). [AAB](https://expo.dev/artifacts/eas/PcXBfA7jka7-H38PqAP4Jytx1akLFSz934iTrKgDlHc.aab). |
| 🟧 1.1.2 | 23 | [9591f4ae-182e-48f5-b727-bb2b779772d8](https://expo.dev/accounts/the-bad-company/projects/where-to-park/builds/9591f4ae-182e-48f5-b727-bb2b779772d8) | Production AAB, Dec 12, 2026, from `c25a7fc` on `cursor/where-to-park-android-50c5`. **First build against prod Supabase** (`pvxtdvyrqviuhhclbije`): the bundle's `supabaseUrl` is prod and has no staging ref (checked in the downloaded AAB). Not submitted to Play yet. [AAB](https://expo.dev/artifacts/eas/0Bqb7rpNmSViuNxC9zhJBiBOtfd1wTKODC_peCQCt2E.aab) |
| 🟧 1.1.2 (dev client) | 23 | [036effc5-0af0-47d5-8307-3272fd31ee45](https://expo.dev/accounts/the-bad-company/projects/where-to-park/builds/036effc5-0af0-47d5-8307-3272fd31ee45) | Development build (dev client APK), Dec 12, 2026, from `77382fc` on `feature/google-maps-provider` (PAD-17). First build with react-native-maps and the Google Maps key (EAS env var `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`; checked in the APK manifest). Staging Supabase. No version bump. |
| 🟧 1.1.3 | 24 | [ffb86ea5-8f12-475b-93c1-9dad28cdf622](https://expo.dev/accounts/the-bad-company/projects/where-to-park/builds/ffb86ea5-8f12-475b-93c1-9dad28cdf622) | Production AAB, Dec 12, 2026, from `82d1401` on `cursor/where-to-park-android-50c5`. Same code as 1.1.2 (only `app.json` changed). Points at prod Supabase: the AAB has the prod ref and no staging ref, and no Google Maps code (that work was not in this cut; it lived on `feature/google-maps-provider`). Checked: versionName 1.1.3, versionCode 24, 99,013,064 bytes. Not submitted to Play by the bot; rj uploads it. Release notes: `/workspace/release/notes-1.1.3.txt`. [AAB](https://expo.dev/artifacts/eas/ZlaEpKMj3DP5t2KyxzUTHT0M2SJXokPDoHUPxd-SqRo.aab) |
| 🟧 1.1.4 | 25 | [8df32f1c-4157-4cab-afd6-0e9ff2ee749f](https://expo.dev/accounts/the-bad-company/projects/where-to-park/builds/8df32f1c-4157-4cab-afd6-0e9ff2ee749f) | Production AAB, Dec 13, 2026 (finished 08:29 PHT), from `3c50a67` on `cursor/where-to-park-android-50c5` (develop at `97ab016` merged in). First production build with the onboarding (PAD-20), Free Spots −/+, the listing details/setup rework, listing hours and the Google Maps provider code (PAD-17; dormant on prod because prod `map_provider` = `maplibre`). Points at prod Supabase: the JS bundle has the prod ref and no staging ref. Signed with the upload key (SHA-1 B4:03:…:FF:68). EAS production env has `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`, so the manifest carries the Maps key. Checked: versionName 1.1.4, versionCode 25, 99,356,425 bytes. Prod migrations 0107–0111 applied first (see prod-cutover.md). Not submitted by `eas submit`. Release notes: `/workspace/release/notes-1.1.4.txt`. [AAB](https://expo.dev/artifacts/eas/_0sGjvrZzDUJyzszwGrtd3y4clbpRGyWU_pCvcjECZ8.aab) |

## Web deploy

The web version is hosted on EAS Hosting (free `*.expo.app` domain) for testing:

- Production URL: https://where-to-park.expo.app (dev domain `where-to-park`, set on the first deploy)
- Dashboard: https://expo.dev/projects/811e8d6d-6c98-4307-9cca-f82f0c767a1a/hosting/deployments

🟧 **Web URLs since 12 Dec 2026 (rj t270u, PAD-16):**

| Web | URL | Supabase |
|---|---|---|
| Production | https://where-to-park.expo.app | **prod** (`pvxtdvyrqviuhhclbije`) |
| Staging (testing) | https://where-to-park--staging.expo.app | staging (`ckspplijrygjlencrduw`) |

Both are deployed by `/workspace/wtp-test/deploy-web.sh` on the bot's box: with no argument it
exports with prod's URL and anon key and deploys with `eas deploy --prod`; `deploy-web.sh staging`
exports with staging's and deploys with `eas deploy --alias staging`. The script refuses to deploy if
the exported bundle contains the other project's ref. `EXPO_TOKEN` must be set in the shell; never
commit it. The staging alias is covered by staging's redirect allow-list entry
`https://where-to-park--*.expo.app/**`. After a deploy, the production URL can keep serving the
previous bundle from the edge cache for a few minutes.

```sh
# EXPO_PUBLIC_* values are the ones in eas.json → build.preview.env (staging; public, safe to embed)
export EXPO_PUBLIC_SUPABASE_URL=...        # see eas.json
export EXPO_PUBLIC_SUPABASE_ANON_KEY=...   # see eas.json
rm -rf dist && npx expo export -p web      # writes dist/ (includes public/maplibre-gl-csp-worker.js)
npx eas-cli@latest deploy --prod --non-interactive   # first deploy also passed --dev-domain where-to-park
```

Notes:

- `expo export` bakes the `EXPO_PUBLIC_*` values into the bundle, so re-export whenever they change.
- The new production URL can take up to a minute to resolve after the first deploy
  (it returns "No worker deployment was found" until then); the per-deployment URL works at once.
- Sign-in is phone OTP only, so no Supabase Auth redirect URL is needed for the web domain.
  If email or magic-link sign-in is ever added, add `https://where-to-park.expo.app/**`
  to the project's Auth redirect URLs.
- 🟧 The old web-only issue (the results sheet couldn't be collapsed after expanding,
  a reanimated `setAttribute` error) is fixed since the SDK 54 upgrade: on web the sheet
  moves between Minimized, Normal and Maximized by tapping or dragging the handle.

## Replacing the web address

The public host is the first name in `web-host.json`. Names after it are older addresses that should still open the app. `app.config.js` copies that list into the iOS associated domains and the Android link claim. Do not put the host in `app.json`. `public/.well-known/assetlinks.json` has no hostname.

1. Edit `web-host.json`. To move to `parking.example` and keep the current links working:

   ```json
   { "hosts": ["parking.example", "where-to-park.expo.app"] }
   ```

   Each entry is a hostname only: no `https://` and no path.

2. In EAS Hosting for this project, add that domain and create the DNS records Expo shows. `https://<host>/.well-known/assetlinks.json` must return 200 with `Content-Type: application/json`. A redirect to `where-to-park.expo.app` does not count.

3. On Supabase Auth, add `https://<host>/**` to the redirect allow-list, next to `https://where-to-park.expo.app/**`. Do this on staging now, and on production when the app uses it. Google's redirect URI stays the Supabase callback. `wheretopark://` does not change. See [google-sign-in.md](google-sign-in.md).

4. Install a new Android build. The claim is inside the app, so a phone that already has the app keeps the previous hosts until that install.

5. Redeploy the website (Web deploy, above) after the file change when the new export should be what the domain serves. A custom domain pointed at the current deployment already serves the current site and the association file.

6. 🟧 Update the `Sitemap:` line in `public/robots.txt` and the site URLs in `public/index.html`, and add the host in Search Console. See [seo.md](seo.md#changing-the-web-address).

iOS takes the new associated domain on the next iOS build. The Apple association file stays unpublished until `APPLE_TEAM_ID` is set in `src/lib/appLinks.ts`.

## 🟧 App icon and splash (Art's icon)

The launcher icon, adaptive icon (foreground, background, monochrome) and splash come from `app.json` and `assets/`, with Art's sources in `assets/brand/`. They are native resources, so they change only in the next EAS build. The splash uses `expo-splash-screen`, which was added as a dependency for this. The web favicon and PWA icons ship with each web deploy (`public/`, `assets/favicon.png`).
