import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canDecreaseFreeSpots, freeSpotsShown, stepFreeSpots } from './freeSpots.ts';

test('free spots: shown count is never below 0', () => {
  assert.equal(freeSpotsShown(7), 7);
  assert.equal(freeSpotsShown(0), 0);
  assert.equal(freeSpotsShown(null), 0);
  assert.equal(freeSpotsShown(undefined), 0);
});

test('free spots: + goes above the total, - stops at 0', () => {
  assert.equal(stepFreeSpots(20, 1), 21);
  assert.equal(stepFreeSpots(1, -1), 0);
  assert.equal(stepFreeSpots(0, -1), 0);
  assert.equal(canDecreaseFreeSpots(0), false);
  assert.equal(canDecreaseFreeSpots(1), true);
});
