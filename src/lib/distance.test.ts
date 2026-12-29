import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DISTANCE_KM,
  DISTANCE_SLIDER_SETTLE_MS,
  LISTING_FOCUS_RADIUS_M,
  PLACE_PICK_RADIUS_M,
  SEARCH_START_ZOOM,
  distanceFilterStep,
  centerToCornerMeters,
  zoomForCornerMeters,
  distanceAfterSearch,
  fitDistanceToMax,
  formatDistanceKm,
  kmToPosition,
  positionToKm,
  parseSearchCapKm,
  resultsInBounds,
  resultsWithinKm,
  roundDistanceKm,
  placePickRadiusM,
  searchCapKm,
  searchFetchRadiusM,
  searchLimitMessage,
  visibleDistanceKm,
  visibleMapExceedsCap,
  stepDistanceKm,
} from './distance.ts';

test('a picked place searches a 1.5 km circle and the map shows that circle', () => {
  assert.equal(PLACE_PICK_RADIUS_M, 1500);
  assert.equal(placePickRadiusM(50), 1500);
  assert.equal(placePickRadiusM(undefined), 1500);
  assert.equal(placePickRadiusM(1), 1000);
  const lat = 16.41;
  const radius = placePickRadiusM(50);
  const zoom = zoomForCornerMeters(412, 800, radius, lat);
  assert.ok(zoom != null);
  const corner = centerToCornerMeters(412, 800, zoom!, lat);
  assert.ok(Math.abs(corner - radius) < 30, `corner ${Math.round(corner)} m`);
});

test('showing a listing on the map uses a 0.5 km radius', () => {
  assert.equal(LISTING_FOCUS_RADIUS_M, 500);
  const lat = 16.41;
  const zoom = zoomForCornerMeters(412, 800, LISTING_FOCUS_RADIUS_M, lat);
  assert.ok(zoom != null);
  const corner = centerToCornerMeters(412, 800, zoom!, lat);
  assert.ok(Math.abs(corner - 500) < 1);
});

test('a dragged distance waits, and a released one applies now', () => {
  assert.equal(distanceFilterStep(3, 3, null, false).action, 'skip');
  assert.equal(distanceFilterStep(1.5, 3, null, false).action, 'wait');
  assert.equal(distanceFilterStep(1.5, 3, 1.5, false).action, 'keep');
  assert.equal(distanceFilterStep(2, 3, 1.5, false).action, 'wait');
  assert.equal(distanceFilterStep(1.5, 3, 1.5, true).action, 'apply');
  assert.equal(distanceFilterStep(3, 3, 1.5, false).action, 'skip');
  assert.ok(DISTANCE_SLIDER_SETTLE_MS >= 100);
});

test('slider ends map to the range limits', () => {
  assert.equal(positionToKm(0), 0.5);
  assert.equal(positionToKm(1), 50);
  assert.equal(positionToKm(-1), 0.5);
  assert.equal(positionToKm(2), 50);
});

test('position and km round-trip on the default', () => {
  assert.equal(positionToKm(kmToPosition(DEFAULT_DISTANCE_KM)), DEFAULT_DISTANCE_KM);
  assert.ok(kmToPosition(5) > 0.4 && kmToPosition(5) < 0.6, 'log scale puts 5 km mid-track');
  assert.equal(DEFAULT_DISTANCE_KM, 1.5);
});

test('rounding and steps', () => {
  assert.equal(roundDistanceKm(3.26), 3.5);
  assert.equal(roundDistanceKm(12.4), 12);
  assert.equal(roundDistanceKm(0.1), 0.5);
  assert.equal(stepDistanceKm(5, 1), 5.5);
  assert.equal(stepDistanceKm(10, 1), 11);
  assert.equal(stepDistanceKm(10, -1), 9.5);
  assert.equal(stepDistanceKm(50, 1), 50);
});

test('formatting', () => {
  assert.equal(formatDistanceKm(0.5), '0.5 km');
  assert.equal(formatDistanceKm(5), '5 km');
  assert.equal(formatDistanceKm(12), '12 km');
});

test('visible distance follows the farthest corner, rounded up, and stops at the cap', () => {
  assert.equal(visibleDistanceKm(1230), 1.5);
  assert.equal(visibleDistanceKm(1500), 1.5);
  assert.equal(visibleDistanceKm(120), 0.5);
  assert.equal(visibleDistanceKm(12_300), 13);
  assert.equal(visibleDistanceKm(400_000), 50, 'wider than the default cap');
  assert.equal(visibleDistanceKm(400_000, 80), 80, 'admin cap');
  assert.equal(visibleDistanceKm(12_300, 80), 13);
  assert.equal(searchCapKm(null), 50);
  assert.equal(searchCapKm(0), 50);
});

test('refresh on move searches the visible map past the cap', () => {
  assert.equal(searchFetchRadiusM(400_000, 50, false), 50_000);
  assert.equal(searchFetchRadiusM(400_000, 50, true), 400_000);
  assert.equal(searchFetchRadiusM(1230, 50, true), 1500);
});

test('a map wider than the search limit is the one that zooms in', () => {
  assert.equal(visibleMapExceedsCap(80_000, 50), true);
  assert.equal(visibleMapExceedsCap(50_000, 50), false);
  assert.equal(visibleMapExceedsCap(12_300, 50), false);
  assert.equal(visibleMapExceedsCap(6_000, 5), true);
  assert.equal(visibleMapExceedsCap(4_000, 5), false);
  assert.equal(searchLimitMessage(12_300), null);
  assert.equal(searchLimitMessage(50_000), null);
  assert.equal(searchLimitMessage(80_000), 'Search limited to 50 km.');
  assert.equal(searchLimitMessage(6_000, 5), 'Search limited to 5 km.');
  assert.equal(searchLimitMessage(6_000, 80), null);
});

test('the slider hides results farther than its value', () => {
  const rows = [{ distance_m: 400 }, { distance_m: 1500 }, { distance_m: 1600 }];
  assert.deepEqual(
    resultsWithinKm(rows, 1.5).map((row) => row.distance_m),
    [400, 1500]
  );
  assert.equal(resultsWithinKm([{ distance_m: Number.NaN }], 5).length, 0);
});

test('refresh on move keeps listings inside the visible map', () => {
  const rows = [
    { id: 'in', latitude: 16.41, longitude: 120.59 },
    { id: 'north', latitude: 16.5, longitude: 120.59 },
    { id: 'edge', latitude: 16.42, longitude: 120.6 },
    { id: 'missing', latitude: null, longitude: 120.59 },
  ];
  const bounds = {
    ne: { latitude: 16.42, longitude: 120.6 },
    sw: { latitude: 16.4, longitude: 120.58 },
  };
  assert.deepEqual(
    resultsInBounds(rows, bounds).map((row) => row.id),
    ['in', 'edge']
  );
  assert.deepEqual(
    resultsInBounds(rows, null).map((row) => row.id),
    ['in', 'north', 'edge', 'missing']
  );
});

test('zooming to the search cap puts that distance at the farthest corner', () => {
  const lat = 16.4023;
  const zoom = zoomForCornerMeters(412, 638, 50_000, lat);
  assert.ok(zoom != null);
  const back = centerToCornerMeters(412, 638, zoom, lat);
  assert.ok(Math.abs(back - 50_000) < 1, `corner ${back}`);
  const wider = zoomForCornerMeters(412, 638, 80_000, lat);
  assert.ok(wider != null && zoom > wider);
  assert.equal(zoomForCornerMeters(0, 638, 50_000, lat), null);
});

test('an admin search cap is a whole number of kilometres from 1 to 500', () => {
  assert.deepEqual(parseSearchCapKm('50'), { km: 50 });
  assert.deepEqual(parseSearchCapKm(' 80 '), { km: 80 });
  assert.ok('error' in parseSearchCapKm(''));
  assert.ok('error' in parseSearchCapKm('0'));
  assert.ok('error' in parseSearchCapKm('0.5'));
  assert.ok('error' in parseSearchCapKm('501'));
});

test('preferred/default distance is kept only when it fits under the max', () => {
  assert.equal(fitDistanceToMax(5, 13), 5);
  assert.equal(fitDistanceToMax(5, 1.5), 1.5);
  assert.equal(fitDistanceToMax(20, 13), 13);
});

test('slider scale ends at the dynamic max', () => {
  assert.equal(positionToKm(1, 1.5), 1.5);
  assert.equal(positionToKm(0, 1.5), 0.5);
  assert.equal(positionToKm(1, 0.5), 0.5);
  assert.equal(kmToPosition(1.5, 1.5), 1);
  assert.ok(roundDistanceKm(14, 13) <= 13);
});

test('opening zoom keeps at least 3 km of map in view, so the 1.5 km start fits', () => {
  const lat = 16.4023; // Baguio
  const typical = centerToCornerMeters(412, 800, SEARCH_START_ZOOM, lat);
  assert.ok(typical >= 3000, `typical phone corner ${Math.round(typical)} m`);
  assert.ok(visibleDistanceKm(typical) >= DEFAULT_DISTANCE_KM);
  const small = centerToCornerMeters(360, 580, SEARCH_START_ZOOM, lat);
  assert.ok(
    visibleDistanceKm(small) >= DEFAULT_DISTANCE_KM,
    `small phone corner ${Math.round(small)} m`
  );
  assert.equal(fitDistanceToMax(DEFAULT_DISTANCE_KM, visibleDistanceKm(typical)), 1.5);
  // The zoom is just wide enough for 3 km: a quarter zoom closer falls short on a small phone.
  assert.ok(visibleDistanceKm(centerToCornerMeters(360, 580, SEARCH_START_ZOOM + 0.25, lat)) < 3);
});

test('a new search uses the visible map inside the cap, and keeps a chosen slider value', () => {
  assert.equal(distanceAfterSearch('area', 8, 4.5, 50), 4.5);
  assert.equal(distanceAfterSearch('area', 8, 80, 50), 50);
  assert.equal(distanceAfterSearch('area', 50, 1, 50), 1);
  assert.equal(distanceAfterSearch('area', 50, 0.5, 30), 0.5);
  assert.equal(distanceAfterSearch('area', 1, visibleDistanceKm(400_000, 80), 80), 80);
  // same search, filter/sort changed: the slid-down value stays
  assert.equal(distanceAfterSearch('keep', 1.5, 4.5, 50), 1.5);
  // ...but never above the configured maximum
  assert.equal(distanceAfterSearch('keep', 40, 4.5, 30), 30);
  assert.equal(distanceAfterSearch('keep', 4.5, 4.5, 50), 4.5);
});
