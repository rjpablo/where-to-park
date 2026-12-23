import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LISTING_TYPES, listingTypeLabel } from './listingType.ts';

test('listing types are Commercial, Residential, and Public', () => {
  assert.deepEqual(listingTypeLabel('commercial'), 'Commercial');
  assert.deepEqual(listingTypeLabel('residential'), 'Residential');
  assert.deepEqual(listingTypeLabel('public'), 'Public');
  assert.equal(listingTypeLabel('other'), '');
  assert.deepEqual([...LISTING_TYPES], ['commercial', 'residential', 'public']);
});
