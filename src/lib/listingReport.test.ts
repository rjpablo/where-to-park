import { test } from 'node:test';
import assert from 'node:assert/strict';
import { showListingReport } from './listingReport.ts';

const here = 'loc-1';

test('guests and the people who run a listing cannot report it', () => {
  assert.equal(showListingReport(false, null, here), false);
  assert.equal(showListingReport(true, null, here), true);
  assert.equal(showListingReport(true, { role: 'owner', locationIds: [] }, here), false);
  assert.equal(showListingReport(true, { role: 'manager', locationIds: [] }, here), false);
  assert.equal(showListingReport(true, { role: 'staff', locationIds: [] }, here), false);
  assert.equal(showListingReport(true, { role: 'staff', locationIds: [here] }, here), false);
  assert.equal(
    showListingReport(true, { role: 'staff', locationIds: ['other'] }, here),
    true
  );
});
