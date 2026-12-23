import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  paymentProofPath,
  reservationFeeListedInCharges,
  reservationParkingFeeNote,
  appliedRateLabel,
  runningAmountLabel,
  sessionAmountDue,
  sessionDetailInfoTitle,
  appliedRateCard,
  sessionAppliedRateLabel,
  sessionOtherFeesLabel,
  sessionParkingFeeLabel,
  sessionReservedByTitle,
  showOtherFees,
  showReservationValidUntil,
  sessionStayRunning,
  sessionStatusTone,
  sessionUserLabel,
  staffSessionStatusLabel,
  driverStayInstruction,
  staffPaymentReviewNote,
  staffStayInstructions,
} from './sessionDetail.ts';

test('info section title follows reservation or session', () => {
  assert.equal(sessionDetailInfoTitle(true), 'Reservation info');
  assert.equal(sessionDetailInfoTitle(false), 'Session info');
});

test('customer info is the section under stay info', () => {
  assert.equal(sessionReservedByTitle(), 'Customer Info');
});

test('computation labels the parking amount and other fees', () => {
  assert.equal(sessionParkingFeeLabel(), 'Parking fee');
  assert.equal(sessionAppliedRateLabel(), 'Applied rate');
  assert.equal(sessionOtherFeesLabel(), 'Other fees');
  assert.equal(showOtherFees([{ type: 'additional_fee' }]), true);
  assert.equal(showOtherFees([]), false);
  assert.equal(showOtherFees(null), false);
});

test('valid until shows only for a reservation that has one', () => {
  assert.equal(showReservationValidUntil(true, '2026-12-22T07:25:00Z'), true);
  assert.equal(showReservationValidUntil(false, '2026-12-22T07:25:00Z'), false);
  assert.equal(showReservationValidUntil(true, null), false);
});

test('parking fee note shows under Amount due until the reservation is converted', () => {
  assert.equal(reservationParkingFeeNote(true), 'Parking fee will be added upon check-in');
  assert.equal(reservationParkingFeeNote(false), null);
  assert.equal(reservationParkingFeeNote(null), null);
});

test('user label prefers the name, then Walk-in or Driver', () => {
  assert.equal(sessionUserLabel('Ana', false), 'Ana');
  assert.equal(sessionUserLabel('  ', true), 'Walk-in');
  assert.equal(sessionUserLabel(null, false), 'Driver');
});

test('status tone follows reservation and stay state', () => {
  assert.equal(
    sessionStatusTone({ reservation: true, approvalStatus: 'pending' }),
    'waiting'
  );
  assert.equal(
    sessionStatusTone({ reservation: true, approvalStatus: 'approved' }),
    'approved'
  );
  assert.equal(
    sessionStatusTone({
      reservation: true,
      approvalStatus: 'approved',
      paymentSubmittedAt: '2026-12-23T00:00:00Z',
    }),
    'submitted'
  );
  assert.equal(
    sessionStatusTone({
      reservation: true,
      approvalStatus: 'approved',
      paymentConfirmedAt: '2026-12-23T00:00:00Z',
    }),
    'ready'
  );
  assert.equal(sessionStatusTone({ reservation: false, status: 'active' }), 'active');
  assert.equal(sessionStatusTone({ reservation: false, status: 'overdue' }), 'overdue');
  assert.equal(sessionStatusTone({ reservation: false, status: 'ended' }), 'ended');
  assert.equal(
    sessionStatusTone({
      reservation: true,
      approvalStatus: 'approved',
      cancelledAt: '2026-12-23T00:00:00Z',
    }),
    'cancelled'
  );
  assert.equal(sessionStatusTone({ approvalStatus: 'rejected' }), 'cancelled');
});

test('a payment proof path is kept only when it is a non-empty string', () => {
  assert.equal(paymentProofPath('receipts/a.jpg'), 'receipts/a.jpg');
  assert.equal(paymentProofPath('  '), null);
  assert.equal(paymentProofPath(null), null);
});

test('reservation fee under extra fees is detected from the charge list', () => {
  assert.equal(reservationFeeListedInCharges([{ type: 'reservation_fee' }]), true);
  assert.equal(reservationFeeListedInCharges([{ type: 'additional_fee' }]), false);
  assert.equal(reservationFeeListedInCharges([]), false);
});

test('stay instructions sit with the status for payment and check-in', () => {
  assert.equal(
    driverStayInstruction({
      kind: 'approved',
      paymentDueText: '23 Dec 2026, 8:00 AM',
    }),
    'Pay the reservation fee by 23 Dec 2026, 8:00 AM. The rest is paid at the parking location.'
  );
  assert.equal(
    driverStayInstruction({ kind: 'payment_submitted' }),
    'Proof of payment was sent. The listing can confirm or reject it. If they do neither, it is confirmed automatically within 5 minutes.'
  );
  assert.equal(driverStayInstruction({ kind: 'ready' }), null);
  assert.equal(
    driverStayInstruction({ kind: 'waiting' }),
    'You can pay the reservation fee once the operator has approved the reservation.'
  );
  assert.equal(
    staffPaymentReviewNote(),
    'The driver will have 5 minutes to submit a payment. Once they do, you will have 5 minutes ' +
      'to confirm or reject it, or it will be automatically confirmed and the driver will be ' +
      'allowed to check in.'
  );
  assert.deepEqual(staffStayInstructions({ pendingApproval: true }), [staffPaymentReviewNote()]);
  assert.deepEqual(staffStayInstructions({ paymentDueText: '23 Dec 2026, 8:00 AM' }), [
    'Pay by 23 Dec 2026, 8:00 AM',
  ]);
  assert.deepEqual(
    staffStayInstructions({
      paymentDueText: '23 Dec 2026, 8:00 AM',
      paymentSubmittedAt: '2026-12-23T00:00:00Z',
    }),
    ['Confirm or reject this payment within 5 minutes, or it is confirmed automatically.']
  );
  assert.deepEqual(staffStayInstructions({ autoCancelled: true }), [
    'This reservation was cancelled automatically. The fee was not confirmed, so it cannot be checked in.',
  ]);
  assert.deepEqual(
    staffStayInstructions({
      autoCancelled: true,
      paymentConfirmedAt: '2026-12-23T00:00:00Z',
    }),
    ['This reservation was cancelled automatically. Check in to start the session.']
  );
});

test('staff status labels omit the date', () => {
  assert.equal(staffSessionStatusLabel({ status: 'ended' }), 'Ended');
  assert.equal(staffSessionStatusLabel({ status: 'active' }), 'Active');
  assert.equal(
    staffSessionStatusLabel({ approvalStatus: 'rejected', cancelledAt: '2026-12-22T07:03:00Z' }),
    'Reservation rejected'
  );
  assert.equal(
    staffSessionStatusLabel({
      reservation: true,
      approvalStatus: 'approved',
      cancelledAt: '2026-12-22T07:03:00Z',
    }),
    'Reservation cancelled'
  );
});

test('running label is only for a started stay with no End', () => {
  const now = Date.parse('2026-12-23T04:00:00Z');
  assert.equal(
    sessionStayRunning({
      reservation: false,
      status: 'active',
      startedAt: '2026-12-23T03:00:00Z',
      now,
    }),
    true
  );
  assert.equal(
    sessionStayRunning({
      reservation: false,
      status: 'overdue',
      startedAt: '2026-12-23T03:00:00Z',
      now,
    }),
    true
  );
  assert.equal(
    sessionStayRunning({
      reservation: false,
      status: 'active',
      startedAt: '2026-12-23T03:00:00Z',
      endAt: '2026-12-23T05:00:00Z',
      now,
    }),
    false
  );
  assert.equal(
    sessionStayRunning({
      reservation: false,
      status: 'active',
      startedAt: '2026-12-23T05:00:00Z',
      now,
    }),
    false
  );
  assert.equal(
    sessionStayRunning({
      reservation: true,
      status: 'active',
      startedAt: '2026-12-23T03:00:00Z',
      now,
    }),
    false
  );
  assert.equal(
    sessionStayRunning({
      reservation: false,
      status: 'ended',
      startedAt: '2026-12-23T03:00:00Z',
      endedAt: '2026-12-23T03:30:00Z',
      now,
    }),
    false
  );
  assert.equal(runningAmountLabel('₱50', true), '₱50 (running)');
  assert.equal(runningAmountLabel('₱50', false), '₱50');
});

test('applied rate shows the name and the rate card', () => {
  assert.equal(
    appliedRateLabel({
      name: 'Standard Rate',
      rate: { rate_type: 'hourly', hourly_amount: 50 },
    }),
    'Standard Rate (₱50/h)'
  );
  assert.equal(
    appliedRateLabel({
      name: 'Regular Rate',
      rate: {
        rate_type: 'flat_then_hourly',
        first_hours: 3,
        first_amount: 50,
        succeeding_hourly_amount: 20,
      },
    }),
    'Regular Rate (₱50 first 3h, then ₱20/h)'
  );
  assert.equal(appliedRateLabel({ name: 'Weekend' }), 'Weekend');
  assert.equal(appliedRateLabel({}), '');
});

test('applied rate card prefers the set rate amounts over a price with only a type', () => {
  const card = appliedRateCard({
    setRateName: 'Standard Rate',
    price: { rate_name: 'Standard Rate', rate_type: 'flat_then_hourly' },
    setRate: {
      name: 'Standard Rate',
      rate_type: 'flat_then_hourly',
      first_hours: 3,
      first_amount: 50,
      succeeding_hourly_amount: 20,
    },
  });
  assert.equal(appliedRateLabel(card), 'Standard Rate (₱50 first 3h, then ₱20/h)');
  assert.equal(
    appliedRateLabel(
      appliedRateCard({
        setRateName: 'Standard Rate',
        price: { rate_name: 'Standard Rate', rate_type: 'flat_then_hourly' },
      })
    ),
    'Standard Rate'
  );
});

test('unpaid reservation fee is the amount due until proof or cancel', () => {
  assert.equal(
    sessionAmountDue({
      reservation: true,
      reservationFee: 20,
      balance: 0,
    }),
    20
  );
  assert.equal(
    sessionAmountDue({
      reservation: true,
      reservationFee: 20,
      paymentSubmittedAt: '2026-12-23T00:00:00Z',
      balance: 0,
    }),
    0
  );
  assert.equal(
    sessionAmountDue({
      reservation: true,
      reservationFee: 20,
      cancelledAt: '2026-12-23T00:00:00Z',
      balance: 0,
    }),
    0
  );
  assert.equal(
    sessionAmountDue({
      reservation: false,
      reservationFee: 20,
      balance: 75,
    }),
    75
  );
});
