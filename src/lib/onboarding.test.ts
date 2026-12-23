import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DRIVER_SLIDES,
  OWNER_SLIDES,
  ONBOARDING_PATH_KEY,
  ONBOARDING_SEEN_KEY,
  PRIOR_USE_KEYS,
  hasPriorUse,
  onboardingBack,
  onboardingDecision,
  parseOnboardingPath,
  slidesFor,
} from './onboarding.ts';
import { ACCOUNTS_INDEX_KEY } from './accounts.ts';
import { GUEST_SHORTCUTS_ASKED_KEY, GUEST_SHORTCUTS_KEY } from './shortcuts.ts';
import { LIST_SPACE_PATH, listSpaceSignInRoute } from './sidebar.ts';
import { listSpaceRoute } from './listingEmail.ts';

const fresh = { seen: false, signedIn: false, priorUse: false, hasLinkParams: false };

test('a fresh device on a normal open shows onboarding', () => {
  assert.deepEqual(onboardingDecision(fresh), { show: true, markSeen: false });
});

test('already seen never shows again', () => {
  assert.deepEqual(onboardingDecision({ ...fresh, seen: true }), { show: false, markSeen: false });
  assert.equal(onboardingDecision({ ...fresh, seen: true, hasLinkParams: true }).show, false);
});

test('a first open from a shared search link skips it without marking it seen', () => {
  assert.deepEqual(onboardingDecision({ ...fresh, hasLinkParams: true }), {
    show: false,
    markSeen: false,
  });
});

test('an existing session or earlier app data skips it and marks it seen', () => {
  assert.deepEqual(onboardingDecision({ ...fresh, signedIn: true }), {
    show: false,
    markSeen: true,
  });
  assert.deepEqual(onboardingDecision({ ...fresh, priorUse: true }), {
    show: false,
    markSeen: true,
  });
});

test('prior use is read from the real storage keys', () => {
  assert.deepEqual(
    [...PRIOR_USE_KEYS].sort(),
    [ACCOUNTS_INDEX_KEY, GUEST_SHORTCUTS_ASKED_KEY, GUEST_SHORTCUTS_KEY].sort()
  );
  assert.equal(hasPriorUse([]), false);
  assert.equal(hasPriorUse(['wtp-viewer-device-id', 'wtp-push-last-handled']), false);
  assert.equal(hasPriorUse(['wtp-viewer-device-id', GUEST_SHORTCUTS_KEY]), true);
  assert.equal(hasPriorUse([ACCOUNTS_INDEX_KEY]), true);
  assert.equal(hasPriorUse(['sb-wtp-auth-token']), true);
  assert.equal(hasPriorUse(['sb-wtp-auth-token-code-verifier']), true);
  assert.equal(hasPriorUse([ONBOARDING_SEEN_KEY, ONBOARDING_PATH_KEY]), false);
});

test('path values', () => {
  assert.equal(parseOnboardingPath('driver'), 'driver');
  assert.equal(parseOnboardingPath('owner'), 'owner');
  assert.equal(parseOnboardingPath('x'), null);
  assert.equal(parseOnboardingPath(null), null);
});

test('each path has 3 screens with the plan copy', () => {
  assert.equal(slidesFor('driver'), DRIVER_SLIDES);
  assert.equal(slidesFor('owner'), OWNER_SLIDES);
  assert.deepEqual(
    DRIVER_SLIDES.map((s) => s.title),
    [
      'Find parking near you',
      'Check spots, rates and EV charging',
      'Reserve ahead and get directions',
    ]
  );
  assert.deepEqual(
    OWNER_SLIDES.map((s) => s.title),
    ['List your parking space', 'Set rates, areas and availability', 'Check vehicles in and out']
  );
  for (const s of [...DRIVER_SLIDES, ...OWNER_SLIDES]) assert.ok(s.body.length > 0);
});

test('Back: previous inside a path, choice from its first screen, leave from the choice', () => {
  assert.equal(onboardingBack('driver', 2), 'previous');
  assert.equal(onboardingBack('owner', 1), 'previous');
  assert.equal(onboardingBack('driver', 0), 'choice');
  assert.equal(onboardingBack('owner', 0), 'choice');
  assert.equal(onboardingBack(null, 0), 'leave');
});

test('List my space goes where the sidebar item goes', () => {
  // The screen uses the sidebar's helpers: guest → sign-in then listing setup; signed in →
  // /verify-email until the email is verified, then listing setup.
  assert.equal(listSpaceSignInRoute(), `/auth?next=${encodeURIComponent(LIST_SPACE_PATH)}`);
  assert.equal(listSpaceRoute(false), '/verify-email');
  assert.equal(listSpaceRoute(true), LIST_SPACE_PATH);
});
