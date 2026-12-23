import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  areaForVehicle,
  canDriverCancelReservation,
  canStaffCancelReservation,
  canDriverPayReservation,
  driverSessionKind,
  reservationAfterSubmitNav,
  normalizeReservationNote,
  plannedPriceDetail,
  reservationDriverNote,
  reservationNoteError,
  reservationRateLine,
  reservationReviewFeeNote,
  reservationStartLabel,
  reservationsAllowed,
  reservationsDisabledNote,
  savedVehicleNoPlateError,
  sessionScreenTitle,
} from './reservations.ts';

const now = Date.parse('2026-11-09T00:00:00Z');
const future = '2026-11-10T00:00:00Z';
const past = '2026-11-08T00:00:00Z';

test('an ASAP reservation start is labeled ASAP', () => {
  assert.equal(reservationStartLabel(true, '23 Dec 2026, 8:00 AM'), 'ASAP');
  assert.equal(reservationStartLabel(false, '23 Dec 2026, 8:00 AM'), '23 Dec 2026, 8:00 AM');
  assert.equal(reservationStartLabel(false, null), '—');
});

test('reservations are allowed only when the policy says so', () => {
  assert.equal(reservationsAllowed(null), false);
  assert.equal(reservationsAllowed({ reservations_enabled: false }), false);
  assert.equal(reservationsAllowed([{ reservations_enabled: true }]), true);
});

test('a saved vehicle with no plate cannot be used to reserve', () => {
  assert.equal(savedVehicleNoPlateError('ABC 1234'), null);
  assert.equal(
    savedVehicleNoPlateError(''),
    'The selected vehicle has no plate number. ' +
      'Edit the vehicle\'s plate number in "Saved Vehicles" or select another option'
  );
  assert.equal(savedVehicleNoPlateError(null), savedVehicleNoPlateError(''));
  assert.equal(savedVehicleNoPlateError('   '), savedVehicleNoPlateError(''));
});

test('a listing with reservations off shows the enable note', () => {
  assert.equal(reservationsDisabledNote({ reservations_enabled: true }), null);
  assert.equal(
    reservationsDisabledNote({ reservations_enabled: false }),
    'This listing is not accepting reservations. ' +
      'To start accepting them, turn on reservation requests in Edit details.'
  );
  assert.match(reservationsDisabledNote(null) || '', /not accepting reservations/);
});

test('a reservation note is trimmed, and a blank one is not shown', () => {
  assert.equal(normalizeReservationNote('  Pay the fee by GCash.  '), 'Pay the fee by GCash.');
  assert.equal(normalizeReservationNote('   '), null);
  assert.equal(reservationNoteError(''), null);
  assert.equal(reservationNoteError('x'.repeat(500)), null);
  assert.equal(reservationNoteError('x'.repeat(501)), 'Keep the note to 500 characters.');
  assert.equal(reservationDriverNote('  How to pay. '), 'How to pay.');
  assert.equal(reservationDriverNote(''), null);
  assert.equal(reservationDriverNote(null), null);
});

test('area follows main, then the rest, and empty vehicle types take every type', () => {
  const areas = [
    { id: 'side', name: 'Side', is_main: false, sort_order: 1, vehicle_types: ['motorcycle'] },
    { id: 'main', name: 'Main', is_main: true, sort_order: 0, vehicle_types: ['car'] },
    { id: 'open', name: 'Open', is_main: false, sort_order: 2, vehicle_types: [] },
  ];
  assert.equal(areaForVehicle(areas, 'car')?.id, 'main');
  assert.equal(areaForVehicle(areas, 'motorcycle')?.id, 'side');
  assert.equal(areaForVehicle(areas, 'truck')?.id, 'open');
  assert.equal(areaForVehicle(areas, null), null);
});

test('driver sessions group by approval, payment, then convert', () => {
  assert.equal(
    driverSessionKind(
      { approval_status: 'pending', status: 'active', started_at: future, is_reservation: true },
      now
    ),
    'waiting'
  );
  assert.equal(
    driverSessionKind(
      { approval_status: 'approved', status: 'active', started_at: future, is_reservation: true },
      now
    ),
    'approved'
  );
  assert.equal(
    driverSessionKind(
      {
        approval_status: 'approved',
        status: 'active',
        started_at: past,
        is_reservation: true,
        payment_submitted_at: past,
      },
      now
    ),
    'payment_submitted'
  );
  assert.equal(
    driverSessionKind(
      {
        approval_status: 'approved',
        status: 'active',
        started_at: past,
        is_reservation: true,
        payment_submitted_at: past,
        payment_confirmed_at: past,
      },
      now
    ),
    'ready'
  );
  assert.equal(
    driverSessionKind({ approval_status: null, status: 'active', started_at: future }, now),
    'approved'
  );
  assert.equal(
    driverSessionKind({ status: 'active', started_at: past, is_reservation: false }, now),
    'active'
  );
  assert.equal(driverSessionKind({ status: 'ended', started_at: past }, now), 'previous');
  assert.equal(
    driverSessionKind(
      { approval_status: 'rejected', cancelled_at: past, status: 'ended', started_at: future },
      now
    ),
    'rejected'
  );
  assert.equal(
    driverSessionKind(
      { approval_status: 'pending', cancelled_at: past, status: 'ended', started_at: future },
      now
    ),
    'cancelled'
  );
});

test('staff can cancel a reservation only before the fee is paid', () => {
  assert.equal(
    canStaffCancelReservation({
      approval_status: 'approved',
      is_reservation: true,
      status: 'active',
    }),
    true
  );
  assert.equal(
    canStaffCancelReservation({
      approval_status: 'pending',
      is_reservation: true,
      status: 'active',
    }),
    false
  );
  assert.equal(
    canStaffCancelReservation({
      approval_status: 'approved',
      is_reservation: true,
      status: 'active',
      payment_submitted_at: past,
    }),
    false
  );
  assert.equal(
    canStaffCancelReservation({
      approval_status: 'approved',
      is_reservation: true,
      status: 'active',
      payment_confirmed_at: past,
    }),
    false
  );
});

test('driver pay and cancel stay open until convert', () => {
  assert.equal(
    canDriverPayReservation({
      approval_status: 'approved',
      is_reservation: true,
      status: 'active',
    }),
    true
  );
  assert.equal(
    canDriverPayReservation({
      approval_status: 'approved',
      is_reservation: true,
      status: 'active',
      payment_confirmed_at: past,
    }),
    false
  );
  assert.equal(
    canDriverPayReservation({
      approval_status: 'approved',
      cancelled_at: past,
      auto_cancelled_at: past,
      status: 'ended',
    }),
    false
  );
  assert.equal(
    canDriverPayReservation({
      approval_status: 'approved',
      cancelled_at: past,
      is_reservation: true,
      status: 'ended',
    }),
    false
  );
  assert.equal(
    canDriverCancelReservation({
      approval_status: 'approved',
      is_reservation: true,
      status: 'active',
      payment_confirmed_at: past,
    }),
    true
  );
  assert.equal(
    canDriverCancelReservation({
      approval_status: 'approved',
      is_reservation: false,
      status: 'active',
      started_at: past,
    }),
    false
  );
});

test('planned price explains billed hours and each rate', () => {
  const detail = plannedPriceDetail({
    amount: 180,
    billed_hours: 3,
    billed_months: null,
    breakdown: [
      { rate_name: 'Day', hours: 2, months: null, amount: 100 },
      { rate_name: 'Night', hours: 1, months: null, amount: 80 },
    ],
  });
  assert.equal(detail?.amount, 180);
  assert.equal(detail?.summary, '3 hours billed');
  assert.equal(detail?.note, null);
  assert.deepEqual(detail?.lines, [
    { label: 'Day: 2h', amount: 100 },
    { label: 'Night: 1h', amount: 80 },
  ]);
  assert.equal(
    plannedPriceDetail({
      amount: 8000,
      billed_months: 2,
      breakdown: [{ rate_name: 'Monthly', months: 2, amount: 8000 }],
    })?.summary,
    '2 months billed'
  );
  assert.deepEqual(
    plannedPriceDetail({
      amount: 180,
      billed_hours: 5,
      breakdown: [
        {
          rate_name: 'Valet',
          rate_type: 'flat_then_hourly',
          hours: 5,
          amount: 180,
          first_hours: 3,
          first_amount: 100,
          succeeding_hours: 2,
          succeeding_amount: 80,
        },
      ],
    })?.lines,
    [
      { label: 'Flat for first 3h', amount: 100 },
      { label: '2 succeeding hours', amount: 80 },
    ]
  );
  assert.equal(plannedPriceDetail(null), null);
  assert.equal(plannedPriceDetail({ amount: 50 })?.lines.length, 0);
  assert.deepEqual(
    plannedPriceDetail({
      amount: 280,
      billed_hours: 2,
      breakdown: [
        { rate_name: 'Day', hours: 2, amount: 80 },
        { rate_name: 'Overnight', rate_type: 'overnight', nights: 1, hours: 8, amount: 200 },
      ],
    })?.lines,
    [
      { label: 'Day: 2h', amount: 80 },
      { label: 'Overnight: 1 night', amount: 200 },
    ]
  );
});

test('a reservation with no stay total shows the rate name and amounts', () => {
  assert.equal(
    reservationRateLine({
      rate_name: 'Regular Rate',
      rate_type: 'flat_then_hourly',
      first_hours: 3,
      first_amount: 50,
      succeeding_hourly_amount: 20,
    }),
    'Regular Rate (₱50 first 3h, then ₱20/h)'
  );
  assert.equal(
    reservationRateLine({ rate_name: 'Hourly', rate_type: 'hourly', hourly_amount: 40 }),
    'Hourly (₱40/h)'
  );
  assert.equal(reservationRateLine({ rate_name: 'Regular Rate' }), 'Regular Rate');
  assert.equal(reservationRateLine(null), null);
});

test('an unconverted reservation uses Reservation Detail as the header title', () => {
  assert.equal(sessionScreenTitle(true), 'Reservation Detail');
  assert.equal(sessionScreenTitle(false), 'Session');
});

test('after a new request, Back leaves the listing and does not reopen the form', () => {
  assert.deepEqual(reservationAfterSubmitNav('loc-1', 's1'), {
    leaveFormTo: '/location/loc-1',
    session: '/sessions/s1',
  });
});

test('the review fee note uses the listing validity and the payment timing', () => {
  assert.equal(
    reservationReviewFeeNote(false, 30),
    'PLEASE READ: The reservation fee is non-refundable. You will have 30 minutes to arrive at the location once the reservation fee has been confirmed. If you do not arrive on time, the reservation fee is forfeited. The reservation fee is paid online after the reservation is approved. The rest is paid at the parking location.'
  );
  assert.equal(
    reservationReviewFeeNote(true, 30),
    'PLEASE READ: The reservation fee is non-refundable. You will have 30 minutes to arrive at the location once the reservation fee has been confirmed. If you do not arrive on time, the reservation fee is forfeited. The reservation fee is paid online now. The rest is paid at the parking location.'
  );
  assert.match(reservationReviewFeeNote(false, 1), /You will have 1 minute /);
  assert.match(reservationReviewFeeNote(false, 60), /You will have 1 hour /);
  assert.match(reservationReviewFeeNote(false, 120), /You will have 2 hours /);
  assert.match(reservationReviewFeeNote(false, 90), /You will have 90 minutes /);
  assert.match(reservationReviewFeeNote(false, 1440), /You will have 1 day /);
  assert.match(reservationReviewFeeNote(false, 2880), /You will have 2 days /);
  assert.match(reservationReviewFeeNote(false, null), /You will have 30 minutes /);
});
