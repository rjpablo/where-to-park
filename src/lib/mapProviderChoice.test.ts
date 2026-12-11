import { test } from 'node:test';
import assert from 'node:assert/strict';
import { effectiveMapProvider, parseMapProvider } from './mapProviderChoice.ts';

test('parseMapProvider accepts only google, else maplibre', () => {
  assert.equal(parseMapProvider('google'), 'google');
  assert.equal(parseMapProvider(' Google '), 'google');
  assert.equal(parseMapProvider('maplibre'), 'maplibre');
  assert.equal(parseMapProvider('bing'), 'maplibre');
  assert.equal(parseMapProvider(null), 'maplibre');
  assert.equal(parseMapProvider(undefined), 'maplibre');
  assert.equal(parseMapProvider({ provider: 'google' }), 'maplibre');
});

test('effectiveMapProvider falls back to maplibre without a key or native module', () => {
  const ok = { hasKey: true, nativeAvailable: true };
  assert.equal(effectiveMapProvider('google', ok), 'google');
  assert.equal(effectiveMapProvider('maplibre', ok), 'maplibre');
  assert.equal(effectiveMapProvider('google', { ...ok, hasKey: false }), 'maplibre');
  assert.equal(effectiveMapProvider('google', { ...ok, nativeAvailable: false }), 'maplibre');
});
