import test from 'node:test';
import assert from 'node:assert/strict';
import {
  listingReleaseForSubmit,
  listingReleaseNote,
  listingSubmitTitle,
} from './listingRelease.ts';

test('only an admin can publish or verify a new listing, and both start off', () => {
  assert.deepEqual(listingReleaseForSubmit(false, true, true), { publish: false, verify: false });
  assert.deepEqual(listingReleaseForSubmit(true, false, false), { publish: false, verify: false });
  assert.deepEqual(listingReleaseForSubmit(true, true, false), { publish: true, verify: false });
  assert.deepEqual(listingReleaseForSubmit(true, false, true), { publish: false, verify: true });
  assert.deepEqual(listingReleaseForSubmit(true, true, true), { publish: true, verify: true });
});

test('the review note follows publish and verify', () => {
  const hidden = listingReleaseNote({ publish: false, verify: false });
  assert.match(hidden, /stays hidden until an admin publishes it/);
  assert.doesNotMatch(hidden, /go live before it is verified/);
  assert.match(
    listingReleaseNote({ publish: true, verify: false }),
    /published and stay unverified/
  );
  assert.match(
    listingReleaseNote({ publish: false, verify: true }),
    /verified and stay hidden until it is published/
  );
  assert.match(listingReleaseNote({ publish: true, verify: true }), /verified and published/);
});

test('Publish now changes the submit button', () => {
  assert.equal(listingSubmitTitle(false), 'Submit for review');
  assert.equal(listingSubmitTitle(true), 'Publish now');
});
