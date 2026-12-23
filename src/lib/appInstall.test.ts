import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planInstallLog } from './appInstall.ts';

test('planInstallLog records a new native install and retries a pending one', () => {
  assert.equal(
    planInstallLog({ platform: 'android', logged: false, pending: false, hasDeviceId: false }),
    'record'
  );
  assert.equal(
    planInstallLog({ platform: 'ios', logged: false, pending: true, hasDeviceId: true }),
    'record'
  );
  assert.equal(
    planInstallLog({ platform: 'android', logged: true, pending: false, hasDeviceId: false }),
    'skip'
  );
});

test('planInstallLog leaves an existing install unmarked as new', () => {
  assert.equal(
    planInstallLog({ platform: 'android', logged: false, pending: false, hasDeviceId: true }),
    'mark_existing'
  );
  assert.equal(
    planInstallLog({ platform: 'web', logged: false, pending: false, hasDeviceId: false }),
    'skip'
  );
});
