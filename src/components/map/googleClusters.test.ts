import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PinClusterer, fromGoogleZoom, toGoogleZoom } from './googleClusters.ts';

const pin = (id: string, lat: number, lng: number, slots: number) => ({
  id,
  coordinate: { latitude: lat, longitude: lng },
  availableCount: slots,
  isStale: false,
  title: id,
});

test('zoom conversion: Google is one level above MapLibre', () => {
  assert.equal(toGoogleZoom(14.5), 15.5);
  assert.equal(fromGoogleZoom(toGoogleZoom(12.25)), 12.25);
});

test('nearby pins cluster and sum free slots; far zoom splits them', () => {
  const c = new PinClusterer({ radius: 60, maxZoom: 15 });
  c.load(
    [pin('a', 16.412, 120.596, 3), pin('b', 16.4121, 120.5961, 4), pin('c', 16.9, 121.2, 1)],
    true
  );
  const far = c.items(10);
  const cluster = far.find((i) => i.kind === 'cluster');
  assert.ok(cluster && cluster.kind === 'cluster');
  assert.equal(cluster.count, 2);
  assert.equal(cluster.slots, 7);
  assert.equal(c.leaves(cluster.clusterId).length, 2);
  assert.equal(c.children(cluster.clusterId).length, 2);
  assert.ok(c.expansionZoom(cluster.clusterId) > 0);
  const near = c.items(18);
  assert.equal(near.filter((i) => i.kind === 'pin').length, 3);
});

test('without clustering every pin is drawn', () => {
  const c = new PinClusterer();
  c.load([pin('a', 16.412, 120.596, 3), pin('b', 16.4121, 120.5961, 4)], false);
  assert.deepEqual(
    c.items(3).map((i) => i.key),
    ['a', 'b']
  );
});

test('availableSlots overrides availableCount in cluster sums', () => {
  const c = new PinClusterer();
  c.load([{ ...pin('a', 1, 1, 5), availableSlots: 0 }, { ...pin('b', 1.00001, 1.00001, 2) }], true);
  const cl = c.items(5).find((i) => i.kind === 'cluster');
  assert.ok(cl && cl.kind === 'cluster');
  assert.equal(cl.slots, 2);
  assert.equal(cl.label, '2');
});

test('untracked listings show a plus and count as one less than their number', () => {
  const c = new PinClusterer();
  const quiet = (id: string, lat: number) => ({
    ...pin(id, lat, 1, 9),
    availableSlots: 0,
    untracked: true,
  });
  c.load(
    [
      { ...pin('a', 1, 1, 4), availableSlots: 4 },
      quiet('b', 1.00001),
      quiet('c', 1.00002),
      quiet('d', 1.00003),
    ],
    true
  );
  const cl = c.items(5).find((i) => i.kind === 'cluster');
  assert.ok(cl && cl.kind === 'cluster');
  assert.equal(cl.slots, 6);
  assert.equal(cl.more, true);
  assert.equal(cl.label, '6+');
});
