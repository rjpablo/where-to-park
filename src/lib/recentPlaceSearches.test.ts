import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  RECENT_PLACE_SEARCHES_MAX,
  addRecentPlaceSearch,
  parseRecentPlaceSearches,
} from './recentPlaceSearches.ts';

const p = (id: string, name = id.toUpperCase(), detail = 'Baguio') => ({
  id,
  name,
  detail,
  coordinate: { latitude: 16.41, longitude: 120.59 },
  zoom: 15,
});
const ids = (l: { id: string }[]) => l.map((x) => x.id);

test('keeps the 3 most recent, newest first', () => {
  assert.equal(RECENT_PLACE_SEARCHES_MAX, 3);
  let l = addRecentPlaceSearch([], p('a'));
  l = addRecentPlaceSearch(l, p('b'));
  l = addRecentPlaceSearch(l, p('c'));
  assert.deepEqual(ids(l), ['c', 'b', 'a']);
  l = addRecentPlaceSearch(l, p('d'));
  assert.deepEqual(ids(l), ['d', 'c', 'b']);
});

test('picking an existing place moves it to the top without duplicating', () => {
  let l = [p('c'), p('b'), p('a')];
  l = addRecentPlaceSearch(l, p('a'));
  assert.deepEqual(ids(l), ['a', 'c', 'b']);
  // Same name and detail with another provider id counts as the same place.
  l = addRecentPlaceSearch(l, p('a2', 'A'));
  assert.deepEqual(ids(l), ['a2', 'c', 'b']);
  // Same name but a different detail is a different place.
  l = addRecentPlaceSearch(l, p('a3', 'A', 'Manila'));
  assert.deepEqual(ids(l), ['a3', 'a2', 'c']);
});

test('stored data round-trips, including bounds', () => {
  const withBounds = {
    ...p('a'),
    bounds: { ne: { latitude: 16.5, longitude: 120.6 }, sw: { latitude: 16.3, longitude: 120.5 } },
  };
  const l = parseRecentPlaceSearches(JSON.stringify([withBounds, p('b')]));
  assert.deepEqual(l, [withBounds, p('b')]);
});

test('corrupt or missing data counts as no history', () => {
  assert.deepEqual(parseRecentPlaceSearches(null), []);
  assert.deepEqual(parseRecentPlaceSearches(''), []);
  assert.deepEqual(parseRecentPlaceSearches('{not json'), []);
  assert.deepEqual(parseRecentPlaceSearches('{"a":1}'), []);
  assert.deepEqual(parseRecentPlaceSearches('"text"'), []);
});

test('bad entries are dropped, duplicates and extras trimmed', () => {
  const raw = JSON.stringify([
    p('a'),
    null,
    42,
    { id: 'x', name: 'No coordinate', zoom: 10 },
    { ...p('y'), coordinate: { latitude: 'x', longitude: 1 } },
    { ...p('z'), name: '' },
    p('a'),
    { ...p('b'), bounds: { ne: null } },
    p('c'),
    p('d'),
  ]);
  const l = parseRecentPlaceSearches(raw);
  assert.deepEqual(ids(l), ['a', 'b', 'c']);
  assert.equal(l[1].bounds, undefined);
});
