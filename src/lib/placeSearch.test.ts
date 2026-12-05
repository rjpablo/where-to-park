import assert from 'node:assert/strict';
import { test } from 'node:test';
import { followUpForMapMove, resultsSheetForSearch } from './placeSearch.ts';

test('choosing a place searches it; a pan or the location button only offers Search this area', () => {
  assert.equal(followUpForMapMove('place'), 'search');
  assert.equal(followUpForMapMove('gesture'), 'offer');
  assert.equal(followUpForMapMove('recenter'), 'offer');
  assert.equal(followUpForMapMove('camera'), 'none');
});

test('choosing a place minimizes the results sheet; other searches open Normal', () => {
  assert.equal(resultsSheetForSearch(true), 'minimized');
  assert.equal(resultsSheetForSearch(false), 'normal');
});
