import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  unpaidPaymentWindowExpired,
  unpaidReleaseClock,
  unpaidReleaseClockParts,
  unpaidReleaseClockTone,
} from './unpaidReleaseClock.ts';

const due = '2026-12-23T03:10:00.000Z';
const dueMs = new Date(due).getTime();

test('unpaid release clock shows minutes and seconds', () => {
  assert.equal(unpaidReleaseClock(due, dueMs - 125_000), 'Your spot will be released in 2:05');
  assert.equal(unpaidReleaseClock(due, dueMs - 60_000), 'Your spot will be released in 1:00');
  assert.deepEqual(unpaidReleaseClockParts(due, dueMs - 125_000), {
    prefix: 'Your spot will be released in ',
    time: '2:05',
    suffix: '',
    tone: 'normal',
  });
});

test('unpaid release clock uses seconds under one minute', () => {
  assert.equal(
    unpaidReleaseClock(due, dueMs - 59_000),
    'Your spot will be released if unpaid in 59s.'
  );
  assert.equal(
    unpaidReleaseClock(due, dueMs - 1_000),
    'Your spot will be released if unpaid in 1s.'
  );
  assert.deepEqual(unpaidReleaseClockParts(due, dueMs - 59_000), {
    prefix: 'Your spot will be released if unpaid in ',
    time: '59s',
    suffix: '.',
    tone: 'warning',
  });
});

test('unpaid release clock turns orange under a minute and red under 10 seconds', () => {
  assert.equal(unpaidReleaseClockTone(60), 'normal');
  assert.equal(unpaidReleaseClockTone(59), 'warning');
  assert.equal(unpaidReleaseClockTone(10), 'warning');
  assert.equal(unpaidReleaseClockTone(9), 'danger');
  assert.equal(unpaidReleaseClockTone(1), 'danger');
});

test('unpaid release clock is hidden without a deadline or at zero', () => {
  assert.equal(unpaidReleaseClock(null), null);
  assert.equal(unpaidReleaseClock(''), null);
  assert.equal(unpaidReleaseClock('not-a-date'), null);
  assert.equal(unpaidReleaseClock(due, dueMs), null);
  assert.equal(unpaidReleaseClock(due, dueMs + 5_000), null);
});

test('unpaid payment window expires at zero unless proof was sent', () => {
  assert.equal(unpaidPaymentWindowExpired(due, null, dueMs), true);
  assert.equal(unpaidPaymentWindowExpired(due, null, dueMs - 1_000), false);
  assert.equal(unpaidPaymentWindowExpired(due, '2026-12-23T03:09:00.000Z', dueMs), false);
  assert.equal(unpaidPaymentWindowExpired(null, null, dueMs), false);
});
