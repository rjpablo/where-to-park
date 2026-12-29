import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  overviewPinnedCards,
  parsePinnedActivityTypes,
  togglePinnedActivityType,
} from './activityTypePins.ts';

const known = ['listing_view', 'listing_navigate', 'sign_in', 'parking_search'];

test('pinned activity types keep known names and drop the rest', () => {
  assert.deepEqual(parsePinnedActivityTypes(null, known), []);
  assert.deepEqual(
    parsePinnedActivityTypes(['sign_in', 'nope', 'sign_in', 'listing_view'], known),
    ['sign_in', 'listing_view']
  );
});

test('a pin tap pins a type, and a second tap unpins it', () => {
  assert.deepEqual(togglePinnedActivityType([], 'listing_navigate', known), ['listing_navigate']);
  assert.deepEqual(
    togglePinnedActivityType(['listing_navigate', 'sign_in'], 'listing_navigate', known),
    ['sign_in']
  );
  assert.deepEqual(togglePinnedActivityType(['sign_in'], 'missing', known), ['sign_in']);
});

test('pinned types become Overview cards in pin order', () => {
  const rows = [
    { activityType: 'parking_search', total: 38, uniqueActors: 5 },
    { activityType: 'listing_view', total: 10, uniqueActors: 4 },
    { activityType: 'listing_navigate', total: 5, uniqueActors: 2 },
  ];
  assert.deepEqual(overviewPinnedCards([], rows), []);
  assert.deepEqual(overviewPinnedCards(['listing_navigate', 'sign_in'], rows), [
    { activityType: 'listing_navigate', total: 5, uniqueActors: 2 },
    { activityType: 'sign_in', total: 0, uniqueActors: 0 },
  ]);
});
