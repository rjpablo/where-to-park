import assert from 'node:assert/strict';
import test from 'node:test';
import {
  listingIssues,
  messageListingIssue,
  nameListingIssue,
  stepForListingField,
} from './listingForm.ts';

test('nameListingIssue flags a blank name and ignores a filled one', () => {
  assert.deepEqual(nameListingIssue('  '), { field: 'name', message: 'Name is required' });
  assert.equal(nameListingIssue('SM Parking'), null);
});

test('listingIssues keeps only the fields that failed, in order', () => {
  const issues = listingIssues([
    nameListingIssue(''),
    messageListingIssue('capacity', null),
    messageListingIssue('hourly', 'Hourly rate is required'),
  ]);
  assert.deepEqual(
    issues.map((issue) => issue.field),
    ['name', 'hourly']
  );
  assert.equal(stepForListingField(issues[0].field), 1);
  assert.equal(stepForListingField('opens'), 1);
  assert.equal(stepForListingField('closes'), 1);
  assert.equal(stepForListingField('vehicles'), 3);
  assert.equal(stepForListingField('capacity'), 3);
  assert.equal(stepForListingField('hourly'), 4);
  assert.equal(stepForListingField('reservationNote'), 5);
  assert.equal(stepForListingField('reservationFee'), 5);
  assert.equal(stepForListingField('overnightStart'), 4);
  assert.equal(stepForListingField('overnightEnd'), 4);
  assert.equal(stepForListingField('overnightPrice'), 4);
});
