import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parsePendingSpotCheck,
  rememberSpotCheck,
  spotAnswerSaved,
  spotCheckActivity,
  spotCheckQuestion,
} from './spotCheck.ts';

const LISTING = '30000000-0000-0000-0000-000000000005';

test('the question names the listing', () => {
  assert.equal(spotCheckQuestion('Porta Vaga'), 'Did you get a spot at Porta Vaga?');
  assert.equal(spotCheckQuestion('  '), 'Did you get a spot?');
});

test('Yes and It was full are saved, and I did not go is not', () => {
  assert.equal(spotAnswerSaved('yes'), true);
  assert.equal(spotAnswerSaved('full'), true);
  assert.equal(spotAnswerSaved('skipped'), false);
});

test('every spot answer is one activity, with the choice in metadata', () => {
  assert.deepEqual(spotCheckActivity('yes'), { response: 'yes' });
  assert.deepEqual(spotCheckActivity('full'), { response: 'full' });
  assert.deepEqual(spotCheckActivity('skipped'), { response: 'skipped' });
});

test('Navigate remembers the latest listing and drops a bad id', () => {
  const first = rememberSpotCheck(null, LISTING, '  Burnham   Park ');
  assert.deepEqual(first, { locationId: LISTING, name: 'Burnham Park' });
  const other = 'de33e9db-c3bd-4a7d-98c4-6fef2d2c8d4c';
  assert.equal(rememberSpotCheck(first, other, 'Porta Vaga')?.locationId, other);
  assert.equal(rememberSpotCheck(first, 'nope', 'Somewhere'), first);
  assert.equal(rememberSpotCheck(null, 'nope', 'Somewhere'), null);
});

test('a saved check round-trips and junk is dropped', () => {
  const pending = { locationId: LISTING, name: 'Burnham Park' };
  assert.deepEqual(parsePendingSpotCheck(JSON.stringify(pending)), pending);
  assert.equal(parsePendingSpotCheck(null), null);
  assert.equal(parsePendingSpotCheck('nope'), null);
  assert.equal(parsePendingSpotCheck(JSON.stringify({ locationId: 'x' })), null);
});
