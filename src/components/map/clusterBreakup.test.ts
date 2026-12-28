import assert from 'node:assert/strict'
import test from 'node:test'
import {
  breakupCamera,
  breakupFrame,
  breakupLngLat,
  breakupPieces,
  breakupProgress,
  breakupZoom,
  leafIds,
} from './clusterBreakup.ts'

test('the split eases out and ends on the children', () => {
  assert.equal(breakupProgress(0), 0)
  assert.equal(breakupProgress(10_000), 1)
  assert.ok(breakupProgress(275) > 0.5)
  assert.deepEqual(breakupLngLat([120, 16], [121, 17], 0), [120, 16])
  assert.deepEqual(breakupLngLat([120, 16], [121, 17], 1), [121, 17])
  const mid = breakupLngLat([120, 16], [122, 18], 0.5)
  assert.equal(mid[0], 121)
  assert.equal(mid[1], 17)
})

test('a cluster breaks into pins and smaller clusters', () => {
  const pieces = breakupPieces([
    {
      properties: { cluster: true, cluster_id: 4, point_count: 3, trackedSlots: 12, untracked: 0 },
      geometry: { coordinates: [120.6, 16.42] },
    },
    {
      properties: { id: 'lot', pinLabel: 'P', isFull: 0, isStale: 1 },
      geometry: { coordinates: [120.59, 16.41] },
    },
  ])
  assert.deepEqual(
    pieces.map((piece) => piece.kind),
    ['cluster', 'pin']
  )
  assert.equal(pieces[0].properties.trackedSlots, 12)
  assert.equal(pieces[0].properties.untracked, 0)
  assert.equal(pieces[1].properties.pinLabel, 'P')
  const frame = breakupFrame([120.5, 16.4], pieces, 0)
  assert.deepEqual(frame[0].geometry, { type: 'Point', coordinates: [120.5, 16.4] })
  assert.deepEqual(leafIds([{ properties: { id: 'a' } }, { properties: { id: 2 } }]), ['a', '2'])
})

test('the camera stops at the view that keeps every child on the map', () => {
  assert.equal(breakupZoom(16, 12), 12)
  assert.equal(breakupZoom(14, 16), 16)
  assert.equal(breakupZoom(14, null), 14)
  assert.deepEqual(
    breakupCamera(16, { center: [120.6, 16.41], zoom: 12 }, [120.5, 16.4]),
    { center: [120.6, 16.41], zoom: 12 }
  )
  assert.deepEqual(breakupCamera(14, null, [120.5, 16.4]), { center: [120.5, 16.4], zoom: 14 })
})
