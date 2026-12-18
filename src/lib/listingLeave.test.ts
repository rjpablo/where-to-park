import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LISTING_LEAVE_BODY,
  LISTING_LEAVE_TITLE,
  leaveWhenDirty,
  listingLeaveAction,
} from './listingLeave.ts';

test('closing a listing form asks first, and a finished save does not', () => {
  assert.equal(listingLeaveAction(false), 'confirm');
  assert.equal(listingLeaveAction(true), 'leave');
  assert.equal(LISTING_LEAVE_TITLE, 'Leave this form?');
  assert.match(LISTING_LEAVE_BODY, /not be saved/);
});

test('the Area editor asks only when something changed', () => {
  assert.equal(leaveWhenDirty(false, false), 'leave');
  assert.equal(leaveWhenDirty(true, false), 'confirm');
  assert.equal(leaveWhenDirty(true, true), 'leave');
});
