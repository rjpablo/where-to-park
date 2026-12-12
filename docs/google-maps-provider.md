# 🟧 Google Maps as a second map provider (PAD-17)

The app can draw its maps with **MapLibre** (the default: OpenFreeMap / OpenStreetMap tiles)
or **Google Maps**. One database setting picks the provider for everyone. Nothing else in
the app changes: every screen uses the same `<Map>` component (`src/components/map/Map.tsx`),
which hands the same props and handle to whichever adapter is on.

| | Android | Web |
|---|---|---|
| MapLibre (default) | `@maplibre/maplibre-react-native` (`MapLibreMap.tsx`) | `maplibre-gl` (`MapLibreMap.web.tsx`) |
| Google | `react-native-maps` with `PROVIDER_GOOGLE` (`GoogleMap.tsx`) | Maps JavaScript API (`GoogleMap.web.tsx`) |

## The setting

Row `map_provider` in `public.system_settings` (migration `20241029000107_map_provider.sql`).

- Values: `"maplibre"` (default) or `"google"` (JSON strings). A check constraint rejects anything else.
- Anyone, guests too, reads it through `get_map_provider()` (returns `'maplibre'` when the row is missing).
- Only an admin can change it: `admin_set_map_provider('google' | 'maplibre')`, or SQL in the dashboard.
  The table itself stays closed to `anon` / `authenticated` (like `search_radius_cap_km`).
- Applied on **staging** (12 Dec 2026). Not on prod yet.

Switch it (Supabase SQL editor, as the project owner):

```sql
-- Use Google Maps
UPDATE public.system_settings SET value = '"google"', updated_at = now() WHERE key = 'map_provider';
-- Back to MapLibre
UPDATE public.system_settings SET value = '"maplibre"', updated_at = now() WHERE key = 'map_provider';
-- Check
SELECT public.get_map_provider();
```

Or, signed in as an admin in the app's client: `supabase.rpc('admin_set_map_provider', { p_provider: 'google' })`.
There is no admin screen toggle (suggestion only: a row on the admin settings screen next to the
search radius cap).

### How the app reads it

`src/stores/mapProviderStore.ts` loads once at startup (`app/_layout.tsx`):

1. the last value cached on the device (AsyncStorage `wtp-map-provider`), so the first map opens with it;
2. then `get_map_provider()` from the server (8 s timeout); the new value is cached and maps switch to it.

On any error the cached value stays, else MapLibre. A change made in the database reaches an open app
the next time it starts.

### Fallbacks to MapLibre

The setting is only a request. The app still draws MapLibre when:

- the build has no Google Maps key (`EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` empty);
- **Android:** the build has no `react-native-maps` native code, i.e. any APK / dev client built before
  PAD-17 (checked with `UIManager.hasViewManagerConfig('AIRMap')`, react-native-maps' Android view manager);
- **web:** the Maps JavaScript API fails to load, or Google rejects the key (`gm_authFailure`);
- the Google map throws while drawing (error boundary; MapLibre for the rest of the session).

## The API key

Never committed, printed, or written into docs.

- **EAS builds:** EAS project environment variable `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`
  (visibility *sensitive*, environments development, preview, production). `app.config.js` puts it in
  `android.config.googleMaps.apiKey` (the native SDK's manifest entry) and `extra.googleMapsApiKey`.
- **Local dev server and web exports:** a gitignored `.env.local` in the repo root with
  `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY=...`. Expo CLI loads it for `expo start` and `expo export`
  (so `deploy-web.sh` picks it up).

The key is a browser/app key: it ends up inside the web bundle and the APK by design. Protect it with
restrictions instead.

### Key restrictions to set (Google Cloud Console → APIs & Services → Credentials)

Enable these APIs on the key's project: **Maps SDK for Android** and **Maps JavaScript API**.

Application restrictions. One key can only have one restriction type, so the cleanest setup is
**two keys** (one Android, one web). With a single key, leave the application restriction off and
restrict by API only.

- **Android apps:** package `com.thebadcompany.wheretopark` with these SHA-1 fingerprints:
  - EAS upload keystore ("where-to-park-preview (default)"), which signs dev, preview and the AAB
    uploaded to Play: `B4:03:43:93:6C:AC:95:EB:7E:DB:BA:36:EA:B2:C1:26:94:60:FF:68`
    (read from the signing certificate of dev build `cfbc89f8`).
  - **Play App Signing key**: copy its SHA-1 from Play Console → Test and release → App integrity →
    App signing. Builds installed from Play are re-signed with it, so Google Maps stays blank there
    without it.
- **Websites (HTTP referrers):** `https://where-to-park.expo.app/*`, `https://where-to-park--*.expo.app/*`
  (staging and other aliases), and for local testing `http://localhost:*/*`.
- **API restrictions:** Maps SDK for Android, Maps JavaScript API.

## What works on each provider

| Feature | MapLibre (Android / web) | Google Android | Google web |
|---|---|---|---|
| Listing pins (teardrop, open / stale / full colours, number label) | ✅ | ✅ (marker views with the same PNGs) | ✅ (DOM markers, same canvas pins) |
| Pin tap → listing | ✅ | ✅ | ✅ |
| Clustering with summed free spots, tap to zoom to all leaves | ✅ (GeoJSON clusters) | ✅ (supercluster) | ✅ (supercluster) |
| Map tap (pin picker) | ✅ | ✅ | ✅ |
| User location puck | ✅ | ✅ | ✅ |
| `focus` / `nudge` / `settle` / `readViewport`, viewport reports with user-gesture flag ('Search this area') | ✅ | ✅ (`isGesture`) | ✅ |
| Camera animation | fly / ease | animated | instant jumps (no fly animation) |
| Directions / ETA | not drawn on the map (ETAs are text; navigation opens Google Maps / Waze) | same | same |

Zooms: the app's zoom numbers are MapLibre zooms (512 px tiles). Google is one level higher for the
same view; the adapters convert (`googleClusters.ts`).

Tested on staging web (local export, setting forced to Google in the browser): pins, a 475-spot
cluster that expands on tap, pin tap to Listing details, and 'Search this area' after a drag.
MapLibre still loads when the setting is `maplibre`. Google on Android is not tested yet: it needs the
new dev client.

## Native Google Maps needs a new build

`react-native-maps` is native code. Expo Go cannot run this app, and dev clients / APKs built before
PAD-17 do not contain it (they fall back to MapLibre). Install a dev client or build made from this
branch or later.
