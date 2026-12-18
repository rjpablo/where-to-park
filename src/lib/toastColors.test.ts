import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toastAppearance } from './toastColors.ts';

test('toast backgrounds use the red-orange, yellow, and green from the palette', () => {
  assert.deepEqual(toastAppearance('error'), { backgroundColor: '#CC3300', color: '#ffffff' });
  assert.deepEqual(toastAppearance('info'), { backgroundColor: '#FFCC00', color: '#111827' });
  assert.deepEqual(toastAppearance('success'), { backgroundColor: '#339900', color: '#111827' });
});
