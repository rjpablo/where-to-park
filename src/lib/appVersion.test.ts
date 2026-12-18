import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  compareAppVersions,
  isValidAppVersion,
  parseMinAppVersion,
  parseMinAppVersionInput,
  updateRequired,
} from './appVersion.ts';

test('compareAppVersions compares parts numerically (1.10.0 > 1.9.0)', () => {
  assert.ok(compareAppVersions('1.10.0', '1.9.0') > 0);
  assert.ok(compareAppVersions('1.9.0', '1.10.0') < 0);
  assert.ok(compareAppVersions('2.0.0', '1.99.99') > 0);
  assert.ok(compareAppVersions('1.1.4', '1.1.5') < 0);
  assert.equal(compareAppVersions('1.1.5', '1.1.5'), 0);
});

test('compareAppVersions treats missing parts as 0', () => {
  assert.equal(compareAppVersions('1.1', '1.1.0'), 0);
  assert.equal(compareAppVersions('1', '1.0.0'), 0);
  assert.ok(compareAppVersions('1.1.1', '1.1') > 0);
});

test('isValidAppVersion accepts version names and rejects junk', () => {
  for (const v of ['1', '1.1', '1.1.5', '1.10.0', ' 1.2.3 '])
    assert.equal(isValidAppVersion(v), true, v);
  for (const v of ['', 'v1.1.5', '1.1.5-beta', '1..5', '.5', '1.', '1.2.3.4.5', 'abc', '1,2'])
    assert.equal(isValidAppVersion(v), false, v);
  assert.equal(isValidAppVersion(null), false);
  assert.equal(isValidAppVersion(115), false);
});

test('parseMinAppVersion returns null when unset, empty or invalid', () => {
  assert.equal(parseMinAppVersion(null), null);
  assert.equal(parseMinAppVersion(undefined), null);
  assert.equal(parseMinAppVersion(''), null);
  assert.equal(parseMinAppVersion('   '), null);
  assert.equal(parseMinAppVersion('latest'), null);
  assert.equal(parseMinAppVersion(1.5), null);
  assert.equal(parseMinAppVersion('1.2.0'), '1.2.0');
  assert.equal(parseMinAppVersion(' 1.2.0 '), '1.2.0');
});

test('updateRequired blocks only native builds older than a set minimum', () => {
  const android = (installedVersion: string | null, minVersion: unknown) =>
    updateRequired({ platform: 'android', installedVersion, minVersion });
  assert.equal(android('1.1.5', '1.2.0'), true);
  assert.equal(android('1.9.0', '1.10.0'), true);
  assert.equal(android('1.1.5', '1.1.5'), false); // equal is allowed
  assert.equal(android('1.2.0', '1.1.5'), false);
  assert.equal(android('1.10.0', '1.9.0'), false);
});

test('updateRequired skips the check when no minimum is set', () => {
  for (const min of [null, undefined, '', '  ', 'invalid']) {
    assert.equal(
      updateRequired({ platform: 'android', installedVersion: '0.0.1', minVersion: min }),
      false,
      String(min)
    );
  }
});

test('updateRequired never blocks the web app', () => {
  assert.equal(
    updateRequired({ platform: 'web', installedVersion: '1.0.0', minVersion: '9.9.9' }),
    false
  );
});

test('updateRequired applies on iOS like other native platforms', () => {
  assert.equal(
    updateRequired({ platform: 'ios', installedVersion: '1.0.0', minVersion: '1.1.0' }),
    true
  );
});

test('updateRequired does not block when the installed version is unknown', () => {
  assert.equal(
    updateRequired({ platform: 'android', installedVersion: null, minVersion: '9.0.0' }),
    false
  );
  assert.equal(
    updateRequired({ platform: 'android', installedVersion: 'dev', minVersion: '9.0.0' }),
    false
  );
});

test('parseMinAppVersionInput: empty clears, valid versions pass, junk is rejected', () => {
  assert.deepEqual(parseMinAppVersionInput(''), { version: null });
  assert.deepEqual(parseMinAppVersionInput('   '), { version: null });
  assert.deepEqual(parseMinAppVersionInput(' 1.1.5 '), { version: '1.1.5' });
  assert.ok('error' in parseMinAppVersionInput('1.1.5b'));
  assert.ok('error' in parseMinAppVersionInput('one'));
});
