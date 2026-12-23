import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkInClock, checkInClockParts } from './checkInClock.ts';

const due = '2026-12-23T03:10:00.000Z';
const dueMs = new Date(due).getTime();

test('check-in clock shows minutes and seconds', () => {
  assert.equal(
    checkInClock(due, dueMs - 125_000),
    'Please check in within 2:05 to avoid forfeiting your reservation.'
  );
  assert.equal(
    checkInClock(due, dueMs - 60_000),
    'Please check in within 1:00 to avoid forfeiting your reservation.'
  );
  assert.deepEqual(checkInClockParts(due, dueMs - 125_000), {
    prefix: 'Please check in within ',
    time: '2:05',
    suffix: ' to avoid forfeiting your reservation.',
  });
});

test('check-in clock keeps minutes and seconds under one minute', () => {
  assert.equal(
    checkInClock(due, dueMs - 59_000),
    'Please check in within 0:59 to avoid forfeiting your reservation.'
  );
  assert.equal(
    checkInClock(due, dueMs - 1_000),
    'Please check in within 0:01 to avoid forfeiting your reservation.'
  );
});

test('check-in clock is hidden without a deadline or at zero', () => {
  assert.equal(checkInClock(null), null);
  assert.equal(checkInClock(''), null);
  assert.equal(checkInClock('not-a-date'), null);
  assert.equal(checkInClock(due, dueMs), null);
  assert.equal(checkInClock(due, dueMs + 5_000), null);
});
