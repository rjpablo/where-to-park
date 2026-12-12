import assert from 'node:assert/strict';
import test from 'node:test';
import { describeListingHours, listingClock, listingHoursIssue } from './listingHours.ts';

test('listing hours default to a start and end, and all day clears them', () => {
  assert.deepEqual(listingHoursIssue(false, '', ''), {
    field: 'opens',
    message: 'Choose an opening time',
  });
  assert.equal(listingHoursIssue(false, '08:00', '')?.field, 'closes');
  assert.equal(listingHoursIssue(false, '08:00', '18:30'), null);
  assert.equal(listingHoursIssue(true, '', ''), null);
  assert.equal(describeListingHours(false, '08:00', '18:00'), '8:00 AM – 6:00 PM');
  assert.equal(describeListingHours(false, '00:15', '12:00'), '12:15 AM – 12:00 PM');
  assert.equal(describeListingHours(true, null, null), 'Open all day');
  assert.equal(describeListingHours(false, null, null), '');
  assert.equal(listingClock('8:05:00'), '08:05');
});
