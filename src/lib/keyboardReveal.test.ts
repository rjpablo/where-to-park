import assert from 'node:assert/strict';
import test from 'node:test';
import { scrollDeltaToReveal } from './keyboardReveal.ts';

test('a field under the visible area scrolls up by the overflow', () => {
  assert.equal(scrollDeltaToReveal(500, 40, 100, 300), 500 + 40 - (100 + 300 - 12));
});

test('a field already visible does not scroll', () => {
  assert.equal(scrollDeltaToReveal(150, 40, 100, 300), 0);
});

test('a field above the visible area scrolls down', () => {
  assert.equal(scrollDeltaToReveal(20, 40, 100, 300), 20 - (100 + 12));
});
