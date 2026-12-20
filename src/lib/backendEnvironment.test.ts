import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isNonProductionBuild,
  parseBackendEnvironment,
  showsProductionBackendWarning,
} from './backendEnvironment.ts';

test('a missing backend environment is production', () => {
  assert.equal(parseBackendEnvironment('staging'), 'staging');
  assert.equal(parseBackendEnvironment('production'), 'production');
  assert.equal(parseBackendEnvironment(null), 'production');
  assert.equal(parseBackendEnvironment('local'), 'production');
});

test('a non-production build warns when the backend is production', () => {
  assert.equal(isNonProductionBuild(true, undefined), true);
  assert.equal(isNonProductionBuild(false, 'preview'), true);
  assert.equal(isNonProductionBuild(false, 'development'), true);
  assert.equal(isNonProductionBuild(false, 'production'), false);
  assert.equal(isNonProductionBuild(false, undefined), false);
  assert.equal(showsProductionBackendWarning(true, undefined, 'production'), true);
  assert.equal(showsProductionBackendWarning(false, 'preview', 'production'), true);
  assert.equal(showsProductionBackendWarning(true, undefined, 'staging'), false);
  assert.equal(showsProductionBackendWarning(false, 'production', 'production'), false);
});
