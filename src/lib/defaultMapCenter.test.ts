import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultCenterPlaceLabel,
  mapCenterWhenLocationDenied,
  parseDefaultMapCenter,
} from './defaultMapCenter.ts';

const BAGUIO = { lat: 16.412, lng: 120.597 };

test('parseDefaultMapCenter accepts a coordinate and rejects the rest', () => {
  assert.deepEqual(parseDefaultMapCenter({ lat: 16.412, lng: 120.597 }), BAGUIO);
  assert.deepEqual(parseDefaultMapCenter({ lat: '14.6', lng: '120.98' }), {
    lat: 14.6,
    lng: 120.98,
  });
  assert.equal(parseDefaultMapCenter(null), null);
  assert.equal(parseDefaultMapCenter({}), null);
  assert.equal(parseDefaultMapCenter({ lat: 91, lng: 0 }), null);
  assert.equal(parseDefaultMapCenter({ lat: 0, lng: 181 }), null);
  assert.equal(parseDefaultMapCenter({ lat: 'north', lng: 120 }), null);
});

test('a denied map uses the saved centre only when nothing else is open', () => {
  assert.deepEqual(mapCenterWhenLocationDenied('denied', BAGUIO, false), BAGUIO);
  assert.deepEqual(mapCenterWhenLocationDenied('blocked', BAGUIO, false), BAGUIO);
  assert.equal(mapCenterWhenLocationDenied('denied', BAGUIO, true), null);
  assert.equal(mapCenterWhenLocationDenied('unavailable', BAGUIO, false), null);
  assert.equal(mapCenterWhenLocationDenied('unknown', BAGUIO, false), null);
  assert.equal(mapCenterWhenLocationDenied('granted', BAGUIO, false), null);
  assert.equal(mapCenterWhenLocationDenied('denied', null, false), null);
});

test('defaultCenterPlaceLabel names the place, then the coordinates', () => {
  assert.equal(defaultCenterPlaceLabel(null, null), 'No default location is set.');
  assert.equal(defaultCenterPlaceLabel('Baguio, Benguet', BAGUIO), 'Baguio, Benguet');
  assert.equal(defaultCenterPlaceLabel('  ', BAGUIO), '16.41200, 120.59700');
});
