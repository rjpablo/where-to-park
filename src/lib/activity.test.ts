import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVITY_TYPES,
  activityLabel,
  isActivityType,
  listingViewSource,
  normalizeLocationId,
  normalizePlatform,
  normalizeSource,
  sanitizeMetadata,
  withListingSource,
} from './activity.ts';

test('ACTIVITY_TYPES contains all 25 tracked activity types with labels', () => {
  assert.equal(ACTIVITY_TYPES.length, 25);
  assert.equal(activityLabel('app_install'), 'App installed');
  for (const t of ACTIVITY_TYPES) {
    assert.equal(isActivityType(t), true);
    assert.ok(activityLabel(t).length > 0);
    assert.notEqual(activityLabel(t), t);
  }
  assert.equal(isActivityType('made_up_event'), false);
  assert.equal(activityLabel('made_up_event'), 'made_up_event');
});

test('normalizePlatform maps android/web/ios and defaults others to unknown', () => {
  assert.equal(normalizePlatform('android'), 'android');
  assert.equal(normalizePlatform('WEB'), 'web');
  assert.equal(normalizePlatform('ios'), 'ios');
  assert.equal(normalizePlatform('windows'), 'unknown');
  assert.equal(normalizePlatform(undefined), 'unknown');
});

test('normalizeSource lowercases, strips invalid chars, caps at 40 chars', () => {
  assert.equal(normalizeSource('Map_Pin'), 'map_pin');
  assert.equal(normalizeSource('  list-row  '), 'list-row');
  assert.equal(normalizeSource(''), null);
  assert.equal(normalizeSource(null), null);
  assert.equal(normalizeSource('a'.repeat(60))?.length, 40);
});

test('normalizeLocationId accepts only valid UUIDs', () => {
  const id = '123e4567-e89b-12d3-a456-426614174000';
  assert.equal(normalizeLocationId(id), id);
  assert.equal(normalizeLocationId('not-a-uuid'), null);
  assert.equal(normalizeLocationId(null), null);
});

test('sanitizeMetadata strips undefined/NaN and drops oversized objects', () => {
  assert.deepEqual(
    sanitizeMetadata({ nav_app: 'waze', bad: undefined, n: Number.NaN, ok: 3 }),
    { nav_app: 'waze', ok: 3 }
  );
  assert.deepEqual(sanitizeMetadata({ huge: 'x'.repeat(5000) }), {});
  assert.deepEqual(sanitizeMetadata(null), {});
});

test('listingViewSource and withListingSource handle ?from= cleanly', () => {
  assert.equal(listingViewSource('map_pin'), 'map_pin');
  assert.equal(listingViewSource(['shortcut', 'other']), 'shortcut');
  assert.equal(listingViewSource(undefined), 'direct');
  assert.equal(listingViewSource(undefined, 'shared_link'), 'shared_link');

  assert.equal(
    withListingSource('/location/abc-123', 'notification'),
    '/location/abc-123?from=notification'
  );
  assert.equal(
    withListingSource('/location/abc-123?foo=1', 'shortcut'),
    '/location/abc-123?foo=1&from=shortcut'
  );
  assert.equal(
    withListingSource('/location/abc-123?from=map_pin', 'shortcut'),
    '/location/abc-123?from=map_pin'
  );
  assert.equal(withListingSource('/operator/hub/abc', 'notification'), '/operator/hub/abc');
});
