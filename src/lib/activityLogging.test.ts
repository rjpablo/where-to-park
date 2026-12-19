import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activityLabel } from './activity.ts';
import {
  activityLogStored,
  activityLoggingOrder,
  activityLoggingSummary,
  enabledActivityTypes,
  isActivityLoggingEnabled,
  parseDisabledActivityTypes,
  withActivityLogging,
} from './activityLogging.ts';

const known = ['listing_view', 'sign_in', 'app_install'] as const;

test('no saved setting enables every activity type', () => {
  assert.deepEqual(parseDisabledActivityTypes(null, known), []);
  assert.deepEqual(parseDisabledActivityTypes({}, known), []);
  assert.equal(isActivityLoggingEnabled('listing_view', []), true);
  assert.equal(isActivityLoggingEnabled('app_install', []), true);
});

test('a disabled type is off and unknown names are ignored', () => {
  const disabled = parseDisabledActivityTypes(
    { disabled: ['listing_view', 'listing_view', 'not_a_type', 3] },
    known
  );
  assert.deepEqual(disabled, ['listing_view']);
  assert.equal(isActivityLoggingEnabled('listing_view', disabled), false);
  assert.equal(isActivityLoggingEnabled('sign_in', disabled), true);
  assert.deepEqual(enabledActivityTypes(known, disabled), ['sign_in', 'app_install']);
});

test('activity logging switches are listed by label', () => {
  assert.deepEqual(
    activityLoggingOrder(['sign_in', 'app_install', 'listing_chat_open'], activityLabel),
    ['app_install', 'listing_chat_open', 'sign_in']
  );
});

test('the settings summary counts enabled types out of every type', () => {
  assert.equal(activityLoggingSummary(0, 25), '25 of 25 enabled');
  assert.equal(activityLoggingSummary(1, 25), '24 of 25 enabled');
  assert.equal(activityLoggingSummary(25, 25), '0 of 25 enabled');
});

test('turning a type off and back on updates only that type', () => {
  const off = withActivityLogging([], 'sign_in', false);
  assert.deepEqual(off, ['sign_in']);
  assert.deepEqual(withActivityLogging(off, 'app_install', false), ['sign_in', 'app_install']);
  assert.deepEqual(withActivityLogging(['sign_in', 'app_install'], 'sign_in', true), ['app_install']);
});

test('activityLogStored accepts a stored event and rejects a skipped one', () => {
  assert.equal(activityLogStored({ ok: true }), true);
  assert.equal(activityLogStored({ ok: true, deduplicated: true }), true);
  assert.equal(activityLogStored({ ok: true, skipped: true }), false);
  assert.equal(activityLogStored({ ok: false, error: 'disabled' }), false);
  assert.equal(activityLogStored(null), false);
});
