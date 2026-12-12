# 🟧 First-launch onboarding with two paths (PAD-20, built)

Plan only (rj t286u, 13 Dec 2026). **Revised for rj t287u:** "What about having two paths? Begin by
asking whether the user is looking for parking or owns a parking space." Nothing here is built. It is
based on the app on `cursor/where-to-park-android-50c5` (`bcc5b7a`), the code behind 1.1.3 (24) on
Google Play plus the web `app-ads.txt`.

**Status: built (rj t289u, 13 Dec 2026), not yet in a release (version stays 1.1.3 (24)).** rj accepted the
defaults in section 10 except **#10**: **there is no sidebar item to see onboarding again, and the
"How Where To Park works" suggestion in section 3 is dropped.** The suggestions in sections 3, 5 and 6
that rj accepted (existing users skip it, links and notifications go straight to their target, the
driver's location request moves to D3, the choice is saved but unused) are built as written. The plan
text below is kept as the design record.

### As built, and differences from the plan

- **Where it runs:** `app/index.tsx` (the start route `/`) checks once, after the saved session is
  restored: seen flag, signed-in user, earlier app data, or shared-search parameters on the start URL.
  `/onboarding` replaces `/` when it shows.
- **Earlier app data** means the storage keys `wtp-accounts`, `wtp-shortcuts`, `wtp-shortcuts-asked`
  or a key starting `sb-wtp-auth-token` (the saved session). Such a device is marked seen and never
  asked. Keys any first visit can write (viewer device id, push markers) don't count, so a first open
  from a link doesn't hide onboarding on the next open.
- **Links and notifications:** they open their own screen and never pass through `/`, so they go
  straight to the target without touching the seen flag. A shared link that lands on `/` with search
  parameters does the same. Onboarding shows on the next normal open.
- **`useUserLocation.ts` is unchanged.** Find Parking is not mounted while onboarding shows, so nothing
  asks early. D3 **Allow location and start** shows the system dialog; after that, **Not now** or
  **Skip**, Find Parking asks as today.
- **Swiping back past the first screen** of a path does not return to the choice screen (not built).
  The back arrow and Android Back do.
- **Skip inside a path** marks it seen and saves no path. The path is saved when D3 / O3 is finished
  with any of its buttons (including **Sign in** and **List my space**).
- **List my space** for a signed-in user (not expected on a first launch, since a signed-in user skips
  onboarding) repeats the sidebar's steps: make the account an operator, check the email, then
  `/verify-email` or listing setup.
- **Bug fix (flagged):** the web Open in the app bar judged the page by `window.location.href`, which
  can still hold the previous page when the bar re-checks after an in-app navigation. After
  onboarding, the bar stayed hidden on Find Parking until a reload. It now builds the URL from the
  router's path.
- **Files:** `app/onboarding.tsx`, `app/index.tsx`, `app/_layout.tsx` (new Stack screen),
  `src/lib/onboarding.ts` (+ test), `src/lib/onboardingStorage.ts`, `src/hooks/useOnboardingGate.ts`,
  `src/screens/OnboardingScreen.tsx`, `src/components/onboarding/{Visuals,ProgressDots}.tsx`,
  `src/components/OpenInAppPrompt.web.tsx` (hidden on `/onboarding`).

Items marked **Suggestion (optional)** go beyond the ask.

## 1. Goals

- On the first open on a device, ask what brings the person here, then show the main features for
  that choice: drivers looking for parking, or owners with a parking space.
- Keep it short: the choice screen plus 3 screens per path. **Skip** on every screen.
- Explain why the app asks for location before Android's own dialog appears.
- Keep guest use as it is today: searching, the map, listing details, rates and Navigate work
  without an account.

## 2. What the app does today (checked in the code)

| Area | Today |
|---|---|
| Start | `app/index.tsx` redirects to `/search` (Find Parking). Shared search links keep their parameters. |
| Startup order | `app/_layout.tsx` waits for the saved session (`initialized`), then shows the Stack. On the website, the **Open in app** bar sits above every screen. |
| Guests | Map and results sheet, place search, filters (vehicle, rate type, Free parking, ⚡ EV Charging, Show Full), sort, listing details (photos, rates, reviews), ETAs, Navigate, shortcuts on the device. |
| Signed-in drivers | Saved vehicles, reviews, reports, listing chat, reservation requests (where the owner allows them; `/reserve/...` sends guests to Sign in and back), Sessions, Notifications. |
| Listing a space | Sidebar **List your parking space**: a guest goes to Sign in / create account with the prompt "Sign in or create an account to list your parking space" (`listSpaceSignInRoute()`), then to `/operator/onboarding`. A signed-in user whose email is not verified is sent to `/verify-email` first (`listSpaceRoute(verified)`); the listing form also checks again on submit. A new listing "stays hidden until an admin publishes it". |
| Owner tools | Listings with pin, photos, rules and EV chargers; areas with their own spot counts; rates (hourly, daily, first hours then hourly, monthly, free parking, overnight); availability; staff invites; staff walk-in check-in and check-out, sessions, cash payments, extra fees. |
| Location permission | `src/hooks/useUserLocation.ts` asks **once, as soon as Find Parking opens**, if undecided. After a denial it asks again only when ◎ is tapped. The pin picker on List Your Space / Edit listing uses the same hook, so opening listing setup also asks. |
| Notifications | `registerPushToken()` asks **only after sign-in**, never for guests. |
| Stored flags | AsyncStorage (on web it uses `localStorage`). |
| Analytics | None in the app. |

## 3. When it shows

- **First launch per device.** `wtp-onboarding-seen` = `1` in AsyncStorage when the user finishes or
  skips. It is read once at startup, next to the session restore, so nothing flashes.
- **Reinstall / cleared data:** the flag is gone, so onboarding shows again.
- **Existing users updating:** **Suggestion (optional):** treat a device that already has app data
  (saved shortcuts, saved accounts, a signed-in session) as "seen".
- **Android and web:** both, same screens. On web the first visit counts. The **Open in app** bar is
  hidden while onboarding shows.
- **Opened from a shared link or notification:** **Suggestion (optional):** open the link straight
  away and show onboarding on the next normal open.
- **Skip:** top right on every screen, including the choice screen. Marks onboarding as seen and
  opens Find Parking.
- **Back:** a back arrow at the top left of the first screen of either path returns to the choice
  screen. Android Back does the same. Inside a path, Back goes to the previous screen of that path.
  On the choice screen, Back leaves onboarding like Skip.
- **See it again later:** dropped (rj t289u). There is no sidebar item for it.

## 4. Screens

### Screen 1: choice (everyone)

- Title: **Welcome to Where To Park**
- Body: **What brings you here?**
- Two big choice cards:
  - **I'm looking for parking** (car icon) → driver path
  - **I have a parking space** (pin / home icon) → owner path
- **Skip** at the top right. Visual: the app logo / pin artwork (`assets/brand/`).

### Driver path (3 screens)

| # | Title | Body (one line) | Visual idea |
|---|---|---|---|
| D1 | **Find parking near you** | See parking lots and driveways around you, with how many spots are open right now. | Simple map drawing with green pins showing free spots. |
| D2 | **Check spots, rates and EV charging** | Tap a pin for photos, rates in pesos and reviews, and filter for free parking or EV chargers. | Mock result card with a green "3 spots" badge, "₱50 / hour" and the ⚡ EV badge. |
| D3 | **Reserve ahead and get directions** | Where the owner allows it, request a spot for later, then navigate with Google Maps or Waze. | Mock listing details with "Reserve a spot" and "Navigate". |

D3 ends with the location priming and buttons:

- Text: **Allow location to find parking near you.** "We use your location to show parking around you
  and how far away it is. You can also search for a place instead."
- Primary: **Allow location and start**. Shows Android's location dialog if undecided, then opens
  Find Parking as a guest.
- Secondary: **Not now**. Opens Find Parking without asking.
- Small link: **Sign in**. Opens Sign in, then Find Parking.

### Owner path (3 screens)

| # | Title | Body (one line) | Visual idea |
|---|---|---|---|
| O1 | **List your parking space** | Add a commercial lot or a spare driveway, with a map pin, photos and rules. | Mock "List Your Space" form with the pin on a small map. |
| O2 | **Set rates, areas and availability** | Set hourly, daily or monthly rates, split your listing into areas, and keep open spots up to date. | Mock Rates screen with an hourly and a monthly rate, and an availability count. |
| O3 | **Check vehicles in and out** | Invite staff to check vehicles in, track sessions and record payments. | Mock staff Session card with "Check In" and a balance. |

O3 ends with buttons (no location priming on this path, see section 5):

- Primary: **List my space**. Goes where the sidebar's **List your parking space** goes today:
  - guest → Sign in / create account ("Sign in or create an account to list your parking space"),
    then `/operator/onboarding`;
  - signed in but email not verified → `/verify-email`, then listing setup;
  - signed in and verified → `/operator/onboarding`.
- Secondary: **Explore first**. Opens Find Parking as a guest, so owners can see how drivers see
  listings.
- Small note under the buttons: "You'll need an account with a verified email to list a space."

### Progress dots

Each path shows its own dots (3). The choice screen has none.

## 5. Permissions and sign-in

- **Location, driver path:** the first-launch request moves from Find Parking to D3's **Allow
  location and start**. Find Parking does not ask by itself during onboarding. After **Skip**, **Not
  now**, or finishing, later behaviour is unchanged. If permission was already answered, D3 shows
  **Get started** instead.
- **Location, owner path:** no location prompt in onboarding. If the owner taps **List my space**, the
  listing setup's pin picker asks when it opens, as today. If the owner taps **Explore first**, Find
  Parking asks as today.
- **Web:** the browser asks when the page requests location; the same buttons work.
- **Notifications:** unchanged, only after sign-in. **Suggestion (optional):** a short explanation
  before that first prompt.
- **Accounts:** the driver path ends as a guest with a Sign in link. The owner path offers sign-in /
  sign-up through **List my space**, because listing needs an account and a verified email.

## 6. Remembering the choice

- Save the choice as `wtp-onboarding-path` = `driver` | `owner` in AsyncStorage when a path is
  finished. Skip on the choice screen saves nothing. Going back and picking the other path replaces it.
- It is not needed for onboarding itself. **Suggestion (optional)** later uses:
  - owners: show **List your parking space** more prominently, e.g. a card on Find Parking or at the
    top of the sidebar, until they have a listing;
  - after an owner signs up from **List my space**, nothing else changes; the account type stays as
    the app sets it today.

## 7. Design and navigation

- **Look:** white background, `theme.colors.primary` (#2563eb) for buttons, active dots and the
  choice cards' borders; text from `theme.colors.text`; `Button` (`primary` / `outline`). Choice
  cards: large touch targets (at least 72 dp tall), icon, bold label, optional one-line hint.
- **Visuals:** mock cards drawn with the app's styles, not screenshots.
- **Layout:** full screen, no header; back arrow and Skip in a top row; safe areas respected
  (`useBottomInset`); scrolls on small screens.
- **Pager:** one horizontal `FlatList` with `pagingEnabled` per path (like `ImageCarousel`), or one
  list whose slides depend on the chosen path. No new dependency. Swiping back past the first screen
  of a path returns to the choice screen.
- **Accessibility:** cards are buttons with labels; each screen announces e.g. "Screen 2 of 3";
  Next / Back buttons as well as swipe; 48 dp targets; system font size.
- **Ads:** no banner during onboarding.

### Files likely touched

- `app/onboarding.tsx` (new, header hidden), added to the Stack in `app/_layout.tsx`.
- `app/index.tsx`: redirect to `/onboarding` when not seen, keeping shared search parameters.
- `src/lib/onboarding.ts` (new): flags, the show/skip rule, the path lists (unit tested).
- `src/screens/OnboardingScreen.tsx`, `src/components/onboarding/*` (new): choice screen, paths.
- `src/hooks/useUserLocation.ts`: don't auto-ask while onboarding is showing.
- `src/lib/sidebar.ts`: reuse `listSpaceSignInRoute()` / `LIST_SPACE_PATH`; `src/lib/listingEmail.ts`
  `listSpaceRoute(verified)` for signed-in users.

## 8. Analytics

None in the app. **Suggestion (optional):** if added later, record the chosen path, skips per screen,
finishes, location allowed from D3, and "List my space" taps.

## 9. Effort, tests, rollout

- **Effort:** about 2 days for the two-path version (choice screen, two paths, flags, location
  priming, owner routing), plus about half a day for the optional items.
- **Unit tests** (`npm run test:unit`): show/skip rule; path selection and back to choice; flags
  written on finish / skip; the owner destination for guest, unverified and verified users (reusing
  the existing route helpers).
- **Typecheck and lint.**
- **Staging check on a development build** (no screenshots): fresh install shows the choice; each
  path forwards, back within a path, back arrow to the choice, switching paths; Skip on each screen;
  D3 **Allow location and start** shows the dialog once, **Not now** doesn't; owner **List my space**
  as guest → sign-in prompt → after sign-in and verification → listing setup; **Explore first** →
  Find Parking; reopening doesn't show onboarding; reinstall does; web first visit; shared link.
- **Rollout:** one commit on the working branch, tested against staging; ships with the next version
  rj asks to cut. No build or version bump for the plan.

## 10. Open questions for rj

1. **Screens per path:** 3 each, after the choice screen? Recommend **3 + 3**.
2. **Owner path ending:** **List my space** (sign-in / sign-up, then email verification, then listing
   setup) plus **Explore first** (Find Parking)? Recommend **yes**.
3. **Location prompt on the owner path:** ask in onboarding, or leave it to listing setup / Find
   Parking as today? Recommend **leave it to today**, no prompt in the owner path.
4. **Remember the choice?** Recommend **save it**, and only use it later as an optional suggestion
   (e.g. a more prominent **List your parking space** for owners).
5. **Show on the website too?** Recommend **yes**, first visit per browser.
6. **Existing users after the update:** skip onboarding for devices that already used the app?
   Recommend **yes** (optional item).
7. **Shared links / notifications on first open:** open the link straight away and show onboarding
   next time? Recommend **yes** (optional item).
8. **Driver path location priming:** move the first location request to D3? Recommend **yes**, with
   **Not now**.
9. **Driver path sign-in:** end as a guest with a small **Sign in** link? Recommend **yes**.
10. **See it again later** from the sidebar? Recommend **yes** (optional item). **rj: no. Dropped.**

Answers (rj t289u): 1–9 accepted as recommended; 10 dropped.
