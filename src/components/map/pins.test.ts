import assert from 'node:assert/strict';
import test from 'node:test';
import { PIN_COLORS, PIN_IMAGE_EXPRESSION, pinImageName } from './pins.ts';

test('a listing pin is blue unless the listing is full', () => {
  assert.equal(PIN_COLORS['pin-open'], '#2563eb');
  assert.equal(PIN_COLORS['pin-full'], '#6b7280');
  assert.equal(pinImageName({ isFull: false, isStale: false }), 'pin-open');
  assert.equal(pinImageName({ isFull: false, isStale: true }), 'pin-open');
  assert.equal(pinImageName({ isFull: true, isStale: true }), 'pin-full');
  assert.deepEqual(PIN_IMAGE_EXPRESSION, [
    'case',
    ['==', ['to-boolean', ['get', 'isFull']], true],
    'pin-full',
    'pin-open',
  ]);
});
