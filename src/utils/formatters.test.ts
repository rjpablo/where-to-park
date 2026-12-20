import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatPeso } from './formatters.ts';

test('a whole peso omits .00 and a fractional peso keeps two decimals', () => {
  assert.equal(formatPeso(50), '₱50');
  assert.equal(formatPeso('50.00'), '₱50');
  assert.equal(formatPeso(0), '₱0');
  assert.equal(formatPeso(null), '₱0');
  assert.equal(formatPeso(3000), '₱3,000');
  assert.equal(formatPeso(50.5), '₱50.50');
  assert.equal(formatPeso(10.1), '₱10.10');
  assert.equal(formatPeso(1234.56), '₱1,234.56');
  assert.equal(formatPeso(-50), '₱-50');
});
