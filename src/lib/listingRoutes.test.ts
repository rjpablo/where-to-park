import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listingLandingRoute, listingMenuRoute } from './listingRoutes.ts';

test('the listing landing route is Availability for that listing', () => {
  assert.deepEqual(listingLandingRoute('abc-123'), {
    pathname: '/operator/availability',
    params: { locationId: 'abc-123' },
  });
});

test('the listing menu route is the operator hub for that listing', () => {
  assert.deepEqual(listingMenuRoute('abc-123'), {
    pathname: '/operator/hub/[id]',
    params: { id: 'abc-123' },
  });
});

test('List Your Space opens Availability, replacing the form, on every submit path', () => {
  const src = readFileSync(new URL('../../app/operator/onboarding.tsx', import.meta.url), 'utf8');
  assert.match(src, /router\.replace\(listingLandingRoute\(locationId\)\)/);
  assert.doesNotMatch(src, /\/location\/\$\{/);
  assert.doesNotMatch(src, /router\.push\(/);
  // Submit, "Open listing" after an error, and "Continue without photo" all go through openListing.
  assert.equal((src.match(/openListing\(/g) ?? []).length, 3);
});

test('My listings opens Availability for the chosen listing', () => {
  const src = readFileSync(new URL('../../app/operator/listings.tsx', import.meta.url), 'utf8');
  assert.match(src, /router\.push\(listingLandingRoute\(loc\.id\)\)/);
  assert.doesNotMatch(src, /\/operator\/hub\/\[id\]/);
});

test('Availability hamburger opens the listing menu, which has no Availability option', () => {
  const availability = readFileSync(
    new URL('../../app/operator/availability.tsx', import.meta.url),
    'utf8'
  );
  assert.match(availability, /testID="availability-listing-menu"/);
  assert.match(availability, /router\.push\(listingMenuRoute\(location\.id\)\)/);
  const hub = readFileSync(new URL('../../app/operator/hub/[id].tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(hub, /hub-availability/);
  assert.doesNotMatch(hub, /title="Availability"/);
});
