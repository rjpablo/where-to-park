import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  filterListingStays,
  listingHasRecordedReservations,
  listingStayIsActive,
  listingStayIsReservation,
} from './listingSessions.ts';

const now = Date.parse('2026-12-23T00:00:00Z');

test('open stays are active; ended stays are not', () => {
  assert.equal(listingStayIsActive({ status: 'active' }), true);
  assert.equal(listingStayIsActive({ status: 'overdue' }), true);
  assert.equal(listingStayIsActive({ status: 'ended' }), false);
  assert.equal(listingStayIsActive(null), false);
});

test('a cancelled reservation stays on the Reservations tab', () => {
  assert.equal(listingStayIsReservation({ is_reservation: true, status: 'ended' }, now), true);
  assert.equal(
    listingStayIsReservation(
      { is_reservation: true, status: 'ended', auto_cancelled_at: '2026-12-22T00:00:00Z' },
      now
    ),
    true
  );
  assert.equal(listingStayIsReservation({ is_reservation: false, status: 'ended' }, now), false);
});

test('recorded reservations include ended and cancelled stays', () => {
  assert.equal(listingHasRecordedReservations([]), false);
  assert.equal(
    listingHasRecordedReservations([{ status: 'ended', is_reservation: false }], now),
    false
  );
  assert.equal(
    listingHasRecordedReservations([{ status: 'ended', is_reservation: true }], now),
    true
  );
});

test('Show active only hides ended stays; the plate filter still applies', () => {
  const rows = [
    { id: '1', status: 'active', is_reservation: false, plate: 'ABC 1234' },
    { id: '2', status: 'ended', is_reservation: false, plate: 'ABC 9999' },
    { id: '3', status: 'ended', is_reservation: true, plate: 'ABC 1234' },
    { id: '4', status: 'active', is_reservation: true, plate: 'XYZ 1' },
  ];
  assert.deepEqual(
    filterListingStays(rows, { reservations: false, activeOnly: false }).map((r) => r.id),
    ['1', '2']
  );
  assert.deepEqual(
    filterListingStays(rows, { reservations: false, activeOnly: true }).map((r) => r.id),
    ['1']
  );
  assert.deepEqual(
    filterListingStays(rows, { reservations: true, activeOnly: false, plate: 'abc1234' }).map(
      (r) => r.id
    ),
    ['3']
  );
});
