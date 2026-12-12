# 🟧 Plan: first-launch onboarding screens (PAD-20, not built)

Plan only (rj t286u, 13 Dec 2026). Nothing here is built. It is based on the app on
`cursor/where-to-park-android-50c5` (`8fd1097`), the code behind 1.1.3 (24) on Google Play.

Items marked **Suggestion (optional)** go beyond "show the main features on first open".

## 1. Goals

- On the first open on a device, show in a few screens what Where To Park does for drivers and for
  parking space owners, in plain, friendly words.
- Get out of the way fast: **Skip** on every screen, and at most 4 screens.
- Explain why the app asks for location before Android's own permission dialog appears, so more
  people allow it.
- Keep guest use as it is today: searching, the map, listing details, rates and Navigate work
  without an account.

## 2. What the app does today (checked in the code)

| Area | Today |
|---|---|
| Start | `app/index.tsx` redirects to `/search` (Find Parking). Shared search links keep their parameters. |
| Startup order | `app/_layout.tsx` waits for the saved session (`initialized`), then shows the Stack. On the website, the **Open in app** bar sits above every screen. |
| Guests | Can use the map and results sheet, place search, filters (vehicle, rate type, Free parking, ⚡ EV Charging, Show Full), sort, listing details (photos, rates, reviews), ETAs, Navigate, and shortcuts on the device. |
| Signed-in drivers | Saved vehicles, reviews, reports, listing chat, reservation requests (where the owner allows them; `/reserve/...` sends guests to Sign in and back), Sessions, Notifications. |
| Owners / staff | **List your parking space** in the sidebar (a guest is asked to sign in first), listings, areas, rates, availability, staff, walk-in check-in, sessions, payments and fees. |
| Location permission | `src/hooks/useUserLocation.ts` asks **once, as soon as Find Parking opens**, if the answer is still undecided. After a denial it asks again only when ◎ is tapped. The pin picker on List Your Space / Edit listing uses the same hook. |
| Notifications | `registerPushToken()` asks **only after sign-in**, never for guests, and never again after "Don't allow". |
| Stored flags | AsyncStorage (on web it uses `localStorage`), e.g. the shortcuts merge prompt and the password-reset cooldown. The Open in app bar uses `sessionStorage`. |
| Toasts | One app-wide toast at the top (`showToast`). |
| Ads | AdMob banner on Android at the bottom of Find Parking, Listing details, Notifications, Sessions and Availability. |
| Analytics | None in the app (no analytics SDK in `package.json`). |

## 3. When it shows

- **First launch per device.** A flag `wtp-onboarding-seen` = `1` is written to AsyncStorage when the
  user finishes or skips. It is read once at startup, next to the session restore, so the first
  screen does not flash.
- **Reinstall / cleared data:** the flag is gone, so onboarding shows again. That is expected.
- **Existing users updating to the version that adds onboarding:** they have no flag, so they would
  see it once. **Suggestion (optional):** treat a device that already has app data (saved shortcuts,
  saved accounts, a signed-in session) as "seen" and skip onboarding for it.
- **Android and web:** show on both, with the same screens. On web, the first visit to the site counts
  as the first open. The website's **Open in app** bar is hidden while onboarding is showing, so the
  two don't stack.
- **Opened from a shared link or deep link** (a listing, a shared search, a notification):
  **Suggestion (optional):** skip onboarding for that launch and show it on the next normal open, so a
  shared listing opens straight away. Default in this plan: onboarding shows first, then the app
  continues to the linked page.
- **Skip:** a **Skip** text button at the top right of every screen. It marks onboarding as seen and
  goes to Find Parking. The Android Back button on the first screen does the same; on later screens it
  goes back one screen.
- **See it again later:** **Suggestion (optional):** a "How Where To Park works" item in the sidebar
  (for guests too) that opens the same screens without changing the flag.

## 4. Proposed screens (4)

Swipe left/right or tap **Next**. Dots show progress. The last screen has the finish buttons.

| # | Title | Body (one line) | Visual idea |
|---|---|---|---|
| 1 | **Find parking near you** | See parking lots and driveways around you, with how many spots are open right now. | App logo / pin artwork (`assets/brand/`) over a simple map drawing with green pins showing free spots. |
| 2 | **Check spots, rates and EV charging** | Tap a pin for photos, rates in pesos and reviews, and filter for free parking or EV chargers. | Mock result card with a green "3 spots" badge, "₱50 / hour" and the ⚡ EV badge. |
| 3 | **Reserve ahead and get directions** | Where the owner allows it, request a spot for later, then navigate with Google Maps or Waze. | Mock listing details with a "Reserve a spot" button and a "Navigate" button. |
| 4 | **Have a space to rent out?** | List your parking space, set your rates, and let staff check vehicles in and out. | Mock "My listings" card, then the location explanation and buttons (below). |

Screen 4 ends with the location priming text and the buttons:

- Text: **Allow location to find parking near you.** "We use your location to show parking around you
  and how far away it is. You can also search for a place instead."
- Primary button: **Allow location and start**. Shows Android's location dialog if it hasn't been
  answered yet, then opens Find Parking.
- Secondary text button: **Not now**. Opens Find Parking without asking.
- Small link: **Sign in**. Opens the Sign in screen, then Find Parking. Guests can always sign in
  later from the sidebar.

## 5. Permissions and sign-in

- **Location:** today the OS dialog appears as soon as Find Parking opens, with no explanation. With
  onboarding, the first-launch request moves to screen 4's **Allow location and start** button, and
  Find Parking does not ask by itself on that first launch. If the user taps **Skip** or **Not now**,
  Find Parking asks as it does today. After onboarding, nothing about location changes.
  - If permission was already answered (allowed or denied), screen 4 leaves out the location text and
    shows **Get started** instead.
  - On web the browser asks when the page requests location; the same buttons work.
- **Notifications:** unchanged. Still asked only after sign-in, so onboarding does not ask.
  **Suggestion (optional):** a short explanation before that first notification prompt after sign-in.
- **Guest vs sign-in:** onboarding ends as a guest on Find Parking by default. Sign-in is offered as a
  small link, not required, because search works without an account.

## 6. Design and navigation

- **Look:** white background, `theme.colors.primary` (#2563eb) for buttons and active dots, text
  colours from `theme.colors.text`, spacing from `theme.spacing`. Titles use `typography.h2`, body
  uses `typography.body`. Buttons use the existing `Button` component (`primary` / `outline`).
- **Visuals:** drawn mock cards built from the app's own styles (result card, badges), not
  screenshots, so they stay sharp and follow later design changes. The app logo from `assets/brand/`.
- **Layout:** full screen, no header. Illustration on top, title and body below, dots, then
  **Next** / **Get started**. Honours the top and bottom safe areas (`useBottomInset`). Works on small
  phones and in landscape by scrolling if needed.
- **Pager:** a horizontal `FlatList` with `pagingEnabled`, like `ImageCarousel`. No new dependency.
- **Accessibility:** each screen announces "Screen 2 of 4"; dots are hidden from screen readers;
  buttons have labels and at least 48 dp touch targets; text follows the system font size; swipe is
  not the only way to move (Next / Back).
- **Ads:** no banner on the onboarding screens.

### Where it hooks in

- Route `app/onboarding.tsx` (header hidden), added to the Stack in `app/_layout.tsx`.
- `app/index.tsx`: if onboarding has not been seen, redirect to `/onboarding` (keeping any shared
  search parameters to pass on afterwards); otherwise `/search` as today.
- `src/lib/onboarding.ts`: read / write the flag, and the pure rule "show or not" (unit tested).
- `src/screens/OnboardingScreen.tsx` and `src/components/onboarding/*`: the pager and slides.
- `src/hooks/useUserLocation.ts`: on the first launch, don't auto-ask while onboarding is showing
  (e.g. a small shared "location asked by onboarding" state), so the OS dialog waits for screen 4.

## 7. Analytics

The app has no analytics today, so none is planned. **Suggestion (optional):** if analytics is added
later, record onboarding started, skipped (and on which screen), finished, and whether location was
allowed from screen 4.

## 8. Effort, tests, rollout

- **Effort:** about 1–1.5 days for the basic version (4 screens, flag, Skip, location priming), plus
  about half a day for the optional items if rj wants them.
- **Unit tests** (`npm run test:unit`): the show/skip rule (first launch, flag set, existing-user data
  if chosen), Skip / finish write the flag, and the screen list content.
- **Typecheck and lint.**
- **Staging check on a development build** (no screenshots): fresh install shows onboarding; swipe,
  Next, Back and Skip; **Allow location and start** shows the OS dialog once; **Not now** and Skip
  leave Find Parking to ask as today; reopening does not show onboarding; reinstall shows it again;
  a shared listing link; web first visit, with the Open in app bar hidden during onboarding; signed-in
  user after update.
- **Rollout:** one commit on the working branch, tested against staging. It ships with the next
  version rj asks to cut. No build or version bump for the plan.

## 9. Open questions for rj

1. **How many screens?** Recommend **4** (above). 3 is possible by merging screens 2 and 3.
2. **Show on the website too?** Recommend **yes**, same screens, first visit per browser.
3. **Existing users after the update:** show onboarding once, or skip it for devices that already
   used the app? Recommend **skip it for existing users** (optional item).
4. **Shared links / notifications on first open:** show onboarding first, or open the link straight
   away? Recommend **open the link straight away** and show onboarding on the next normal open
   (optional item).
5. **Location priming:** move the first location request to the last onboarding screen? Recommend
   **yes**, with **Not now** as the alternative.
6. **Sign-in at the end:** offer a small **Sign in** link, or end straight on Find Parking as a guest?
   Recommend the **small Sign in link**, guest by default.
7. **See it again later** from the sidebar? Recommend **yes**, as an optional item.
