import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DISTANCE_KM,
  SEARCH_START_ZOOM,
  centerToCornerMeters,
  zoomForCornerMeters,
  distanceAfterSearch,
  fitDistanceToMax,
  formatDistanceKm,
  kmToPosition,
  positionToKm,
  parseSearchCapKm,
  roundDistanceKm,
  searchCapKm,
  searchLimitMessage,
  sliderMaxKm,
  stepDistanceKm,
} from './distance.ts';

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

test('slider max follows the farthest visible edge, rounded up, min 0.5 km', () => {
  assert.equal(sliderMaxKm(1230), 1.5);
  assert.equal(sliderMaxKm(1500), 1.5);
  assert.equal(sliderMaxKm(120), 0.5);
  assert.equal(sliderMaxKm(12_300), 13);
  assert.equal(sliderMaxKm(400_000), 50, 'hard cap');
  assert.equal(sliderMaxKm(400_000, 80), 80, 'admin cap');
  assert.equal(sliderMaxKm(12_300, 80), 13);
  assert.equal(searchCapKm(null), 50);
  assert.equal(searchCapKm(0), 50);
});

test('a wider map names the cap; a fitting map does not', () => {
  assert.equal(searchLimitMessage(12_300), null);
  assert.equal(searchLimitMessage(50_000), null);
  assert.equal(searchLimitMessage(80_000), 'Search limited to 50 km.');
  assert.equal(searchLimitMessage(80_000, 30), 'Search limited to 30 km.');
  assert.equal(searchLimitMessage(80_000, 80), null);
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
  assert.ok(sliderMaxKm(typical) >= DEFAULT_DISTANCE_KM);
  const small = centerToCornerMeters(360, 580, SEARCH_START_ZOOM, lat);
  assert.ok(sliderMaxKm(small) >= DEFAULT_DISTANCE_KM, `small phone corner ${Math.round(small)} m`);
  assert.equal(fitDistanceToMax(DEFAULT_DISTANCE_KM, sliderMaxKm(typical)), 1.5);
  // The zoom is just wide enough for 3 km: a quarter zoom closer falls short on a small phone.
  assert.ok(sliderMaxKm(centerToCornerMeters(360, 580, SEARCH_START_ZOOM + 0.25, lat)) < 3);
});

test('a new search starts at 1.5 km; Search this area uses the visible map', () => {
  assert.equal(distanceAfterSearch('start', 8, 4.5), 1.5);
  assert.equal(distanceAfterSearch('start', 12, 12), 1.5);
  assert.equal(distanceAfterSearch('start', 50, 1), 1);
  assert.equal(distanceAfterSearch('start', 50, 0.5), 0.5);
  assert.equal(distanceAfterSearch('visible', 1, 4.5), 4.5);
  assert.equal(distanceAfterSearch('visible', 1, sliderMaxKm(400_000)), 50);
  assert.equal(distanceAfterSearch('visible', 8, 0.5), 0.5);
  // same search, filter/sort changed: the slid-down value stays
  assert.equal(distanceAfterSearch('keep', 1.5, 4.5), 1.5);
  // ...but never above the max
  assert.equal(distanceAfterSearch('keep', 8, 4.5), 4.5);
  // stable: re-running with the max as current value keeps it
  assert.equal(distanceAfterSearch('keep', 4.5, 4.5), 4.5);
});
