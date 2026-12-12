/**
 * First-launch onboarding (PAD-20, docs/plan-onboarding.md): the show/skip rule, the two
 * storage flags, the screen copy of both paths, and where "List my space" goes.
 * Pure TypeScript with no React Native imports, so it is unit tested with node.
 */

/** AsyncStorage (localStorage on the web): '1' once onboarding is finished or skipped. */
export const ONBOARDING_SEEN_KEY = 'wtp-onboarding-seen';
/** AsyncStorage: 'driver' | 'owner', saved when a path is finished. Not used for anything yet. */
export const ONBOARDING_PATH_KEY = 'wtp-onboarding-path';

export type OnboardingPath = 'driver' | 'owner';

export function parseOnboardingPath(raw: string | null | undefined): OnboardingPath | null {
  return raw === 'driver' || raw === 'owner' ? raw : null;
}

/**
 * Storage keys that mean this device already used the app: saved accounts, saved shortcuts
 * and the shortcuts prompt answer. Must match ACCOUNTS_INDEX_KEY (accounts.ts) and
 * GUEST_SHORTCUTS_KEY / GUEST_SHORTCUTS_ASKED_KEY (shortcuts.ts); the unit test checks that.
 * Keys that any first visit can write (viewer device id, push markers) are not listed.
 */
export const PRIOR_USE_KEYS: readonly string[] = [
  'wtp-accounts',
  'wtp-shortcuts',
  'wtp-shortcuts-asked',
];
/** Supabase's saved session (and its sign-in helper entries) all start with this. */
export const SESSION_KEY_PREFIX = 'sb-wtp-auth-token';

/** Does the list of stored keys show earlier use of the app on this device? */
export function hasPriorUse(storedKeys: readonly string[]): boolean {
  return storedKeys.some((k) => PRIOR_USE_KEYS.includes(k) || k.startsWith(SESSION_KEY_PREFIX));
}

export type OnboardingDecision = {
  /** Redirect to /onboarding. */
  show: boolean;
  /** Also store the seen flag now (an existing user, so it is never asked again). */
  markSeen: boolean;
};

/**
 * Show onboarding on the first normal open of a device:
 * - already seen → no;
 * - opened from a shared search link (parameters on the start URL) → no, and not marked seen,
 *   so the next normal open shows it. Links and notifications that open another screen never
 *   go through the start route at all;
 * - a restored session or earlier app data (an existing user) → no, and marked seen;
 * - otherwise → yes.
 */
export function onboardingDecision(input: {
  seen: boolean;
  signedIn: boolean;
  priorUse: boolean;
  hasLinkParams: boolean;
}): OnboardingDecision {
  if (input.seen) return { show: false, markSeen: false };
  if (input.hasLinkParams) return { show: false, markSeen: false };
  if (input.signedIn || input.priorUse) return { show: false, markSeen: true };
  return { show: true, markSeen: false };
}

export type OnboardingVisual =
  'map' | 'result_card' | 'listing_details' | 'list_form' | 'rates' | 'session';

export type OnboardingSlide = {
  id: string;
  title: string;
  body: string;
  visual: OnboardingVisual;
};

export const CHOICE_TITLE = 'Welcome to Where To Park';
export const CHOICE_BODY = 'What brings you here?';
export const CHOICE_DRIVER_LABEL = "I'm looking for parking";
export const CHOICE_OWNER_LABEL = 'I have a parking space';

export const DRIVER_SLIDES: readonly OnboardingSlide[] = [
  {
    id: 'D1',
    title: 'Find parking near you',
    body: 'See parking lots and driveways around you, with how many spots are open right now.',
    visual: 'map',
  },
  {
    id: 'D2',
    title: 'Check spots, rates and EV charging',
    body: 'Tap a pin for photos, rates in pesos and reviews, and filter for free parking or EV chargers.',
    visual: 'result_card',
  },
  {
    id: 'D3',
    title: 'Reserve ahead and get directions',
    body: 'Where the owner allows it, request a spot for later, then navigate with Google Maps or Waze.',
    visual: 'listing_details',
  },
];

export const OWNER_SLIDES: readonly OnboardingSlide[] = [
  {
    id: 'O1',
    title: 'List your parking space',
    body: 'Add a commercial lot or a spare driveway, with a map pin, photos and rules.',
    visual: 'list_form',
  },
  {
    id: 'O2',
    title: 'Set rates, areas and availability',
    body: 'Set hourly, daily or monthly rates, split your listing into areas, and keep open spots up to date.',
    visual: 'rates',
  },
  {
    id: 'O3',
    title: 'Check vehicles in and out',
    body: 'Invite staff to check vehicles in, track sessions and record payments.',
    visual: 'session',
  },
];

export function slidesFor(path: OnboardingPath): readonly OnboardingSlide[] {
  return path === 'driver' ? DRIVER_SLIDES : OWNER_SLIDES;
}

/** D3's location priming and buttons. */
export const LOCATION_PRIMING = {
  title: 'Allow location to find parking near you.',
  body: 'We use your location to show parking around you and how far away it is. You can also search for a place instead.',
  allow: 'Allow location and start',
  later: 'Not now',
  signIn: 'Sign in',
  /** When the permission was already answered. */
  getStarted: 'Get started',
};

/** O3's buttons and note. */
export const OWNER_ENDING = {
  list: 'List my space',
  explore: 'Explore first',
  note: "You'll need an account with a verified email to list a space.",
};

export type OnboardingBack = 'previous' | 'choice' | 'leave';

/**
 * What Back (the arrow or Android Back) does: inside a path, the previous screen; from the
 * first screen of a path, the choice screen; from the choice screen, leave like Skip.
 */
export function onboardingBack(path: OnboardingPath | null, index: number): OnboardingBack {
  if (!path) return 'leave';
  return index > 0 ? 'previous' : 'choice';
}
