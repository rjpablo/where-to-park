import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  boundsLeaveSearch,
  LISTING_FOCUS_SUPPRESS_MS,
  listingFocusActive,
  parseSearchRefreshMaxAgeInput,
  parseSearchRefreshMaxAgeMin,
  parseSearchRefreshOnMove,
  searchKeepsCamera,
  shouldRefreshAfterMove,
  type MoveBounds,
} from './searchOnMove.ts';

const now = 1_000_000_000;
const searched = { lat: 14.6, lng: 121.0, radiusM: 2000, at: now };

function box(lat: number, lng: number, dLat: number, dLng: number): MoveBounds {
  return {
    ne: { latitude: lat + dLat, longitude: lng + dLng },
    sw: { latitude: lat - dLat, longitude: lng - dLng },
  };
}

test('parseSearchRefreshOnMove is on only for true', () => {
  assert.equal(parseSearchRefreshOnMove(true), true);
  assert.equal(parseSearchRefreshOnMove(false), false);
  assert.equal(parseSearchRefreshOnMove(null), false);
  assert.equal(parseSearchRefreshOnMove('true'), false);
});

test('a view inside the last search does not leave it', () => {
  assert.equal(boundsLeaveSearch(box(14.6, 121, 0.005, 0.005), searched), false);
});

test('refresh on move searches a settled pan that leaves the last search', () => {
  const inside = box(14.6, 121, 0.005, 0.005);
  const outside = box(14.63, 121, 0.005, 0.005);
  const fresh = (bounds: MoveBounds, area = searched) =>
    shouldRefreshAfterMove(true, 'gesture', bounds, area, now, 5);
  assert.equal(shouldRefreshAfterMove(false, 'gesture', outside, searched, now, 5), false);
  assert.equal(fresh(inside), false);
  assert.equal(fresh(outside), true);
  assert.equal(shouldRefreshAfterMove(true, 'recenter', outside, searched, now, 5), true);
  assert.equal(shouldRefreshAfterMove(true, 'camera', outside, searched, now, 5), false);
  assert.equal(shouldRefreshAfterMove(true, 'place', outside, searched, now, 5), false);
  assert.equal(shouldRefreshAfterMove(true, 'gesture', outside, null, now, 5), true);
});

test('a map move searches again once the last search is older than the limit', () => {
  const inside = box(14.6, 121, 0.005, 0.005);
  const age = 5 * 60_000;
  assert.equal(shouldRefreshAfterMove(true, 'gesture', inside, searched, now + age - 1, 5), false);
  assert.equal(shouldRefreshAfterMove(true, 'gesture', inside, searched, now + age, 5), true);
  assert.equal(parseSearchRefreshMaxAgeMin(5), 5);
  assert.equal(parseSearchRefreshMaxAgeMin(null), 5);
  assert.equal(parseSearchRefreshMaxAgeMin(0), 5);
  assert.deepEqual(parseSearchRefreshMaxAgeInput('5'), { minutes: 5 });
  assert.deepEqual(parseSearchRefreshMaxAgeInput('0'), {
    error: 'Enter a time from 1 to 120 minutes',
  });
});

test('focusing a result does not refresh the search while the camera is still flying', () => {
  const until = now + LISTING_FOCUS_SUPPRESS_MS;
  assert.equal(listingFocusActive(now, until), true);
  assert.equal(listingFocusActive(until - 1, until), true);
  assert.equal(listingFocusActive(until, until), false);
  assert.equal(listingFocusActive(now, Number.NaN), false);
});

test('a refresh from moving the map leaves the camera where it settled', () => {
  assert.equal(searchKeepsCamera(true, 'map_move'), true);
  assert.equal(searchKeepsCamera(true, 'recenter'), true);
  assert.equal(searchKeepsCamera(true, 'place_pick'), false);
  assert.equal(searchKeepsCamera(true, 'search_area'), false);
  assert.equal(searchKeepsCamera(false, 'map_move'), false);
});
