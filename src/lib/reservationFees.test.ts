import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  formatReservationFeeDate,
  groupReservationFeesByDate,
  parseReservationFeePayment,
  parseReservationFeesReport,
  reservationFeeManilaDate,
  reservationFeePaymentType,
  reservationFeePayoutPeso,
  reservationFeeSessionHref,
  reservationFeeSplit,
  reservationFeeTabLabel,
  reservationFeesError,
  type ReservationFeeItem,
} from './reservationFees.ts';

test('tab labels match the four payout statuses', () => {
  assert.equal(reservationFeeTabLabel('pending_validation'), 'Pending Validation');
  assert.equal(reservationFeeTabLabel('approved'), 'Approved');
  assert.equal(reservationFeeTabLabel('paid'), 'Paid');
  assert.equal(reservationFeeTabLabel('invalid'), 'Invalid');
});

test('platform charge defaults to 20 percent of the collected fee', () => {
  assert.deepEqual(reservationFeeSplit(20), { platformCharge: 4, operatorAmount: 16 });
  assert.deepEqual(reservationFeeSplit(25, 20), { platformCharge: 5, operatorAmount: 20 });
  assert.deepEqual(reservationFeeSplit(20, 10), { platformCharge: 2, operatorAmount: 18 });
});

test('payout amounts keep two decimal places', () => {
  assert.equal(reservationFeePayoutPeso(16), '₱16.00');
  assert.equal(reservationFeePayoutPeso(64), '₱64.00');
  assert.equal(reservationFeePayoutPeso(1234.5), '₱1,234.50');
  assert.equal(reservationFeePayoutPeso(0), '₱0.00');
});

test('reservation fee payment type uses GCash or Maya when the stored method is other', () => {
  assert.equal(reservationFeePaymentType('gcash'), 'GCash');
  assert.equal(reservationFeePaymentType('maya'), 'Maya');
  assert.equal(reservationFeePaymentType('other'), 'GCash or Maya');
});

test('report parser groups items and totals by tab', () => {
  const report = parseReservationFeesReport({
    success: true,
    tabs: {
      pending_validation: {
        count: 1,
        collected: 20,
        platform_charge: 4,
        operator_amount: 16,
        items: [
          {
            payment_id: 'pay-1',
            session_id: 'ses-1',
            location_id: 'loc-1',
            listing: 'Reservation Parking',
            plate: 'JHG664',
            vehicle_type: 'car',
            started_at: '2026-12-23T04:00:00Z',
            start_asap: true,
            is_reservation: true,
            collected_at: '2026-12-23T04:38:09Z',
            amount: 20,
            platform_charge_percent: 20,
            platform_charge: 4,
            operator_amount: 16,
            payout_status: 'pending_validation',
            method: 'other',
            receipt_path: 'ses-1/receipt.jpg',
          },
        ],
      },
    },
  });
  assert.equal('error' in report, false);
  if ('error' in report) return;
  assert.equal(report.pending_validation.count, 1);
  assert.equal(report.pending_validation.collected, 20);
  assert.equal(report.pending_validation.platformCharge, 4);
  assert.equal(report.pending_validation.operatorAmount, 16);
  assert.equal(report.pending_validation.items[0]?.plate, 'JHG664');
  assert.equal(report.approved.count, 0);
  assert.equal(report.paid.items.length, 0);
});

test('payment parser reads the detail payload', () => {
  const payment = parseReservationFeePayment({
    success: true,
    payment: {
      payment_id: 'pay-1',
      session_id: 'ses-1',
      listing: 'Reservation Parking',
      plate: 'JHG664',
      payout_status: 'pending_validation',
      amount: 20,
      method: 'other',
      receipt_path: 'ses-1/receipt.jpg',
    },
  });
  assert.equal('error' in payment, false);
  if ('error' in payment) return;
  assert.equal(payment.sessionId, 'ses-1');
  assert.equal(payment.receiptPath, 'ses-1/receipt.jpg');
  assert.equal(reservationFeeSessionHref(payment.sessionId), '/staff/session?id=ses-1');
});

test('report errors stay readable', () => {
  assert.equal(reservationFeesError('Permission denied'), 'Owners and managers only.');
  const parsed = parseReservationFeesReport({ error: 'Permission denied' });
  assert.deepEqual(parsed, { error: 'Owners and managers only.' });
});

function feeItem(
  partial: Partial<ReservationFeeItem> & Pick<ReservationFeeItem, 'paymentId' | 'collectedAt'>
): ReservationFeeItem {
  return {
    sessionId: 'ses-1',
    locationId: 'loc-1',
    listing: 'Reservation Parking',
    plate: 'JHG664',
    vehicleType: 'car',
    startedAt: null,
    startAsap: true,
    reservation: true,
    amount: 20,
    platformChargePercent: 20,
    platformCharge: 4,
    operatorAmount: 16,
    payoutStatus: 'pending_validation',
    method: 'other',
    receiptPath: null,
    ...partial,
  };
}

test('collected fees group by Manila day, newest first', () => {
  assert.equal(reservationFeeManilaDate('2026-12-23T15:59:00Z'), '2026-12-23');
  assert.equal(reservationFeeManilaDate('2026-12-23T16:00:00Z'), '2026-12-24');
  assert.equal(formatReservationFeeDate('2026-12-23'), '23 Dec 2026');
  const groups = groupReservationFeesByDate([
    feeItem({ paymentId: 'pay-old', collectedAt: '2026-12-22T04:00:00Z', plate: 'AAA111' }),
    feeItem({ paymentId: 'pay-late', collectedAt: '2026-12-23T08:00:00Z', plate: 'BBB222' }),
    feeItem({ paymentId: 'pay-early', collectedAt: '2026-12-23T02:00:00Z', plate: 'CCC333' }),
  ]);
  assert.equal(groups.length, 2);
  assert.equal(groups[0]?.label, '23 Dec 2026');
  assert.deepEqual(
    groups[0]?.items.map((item) => item.paymentId),
    ['pay-late', 'pay-early']
  );
  assert.equal(groups[1]?.label, '22 Dec 2026');
  assert.equal(groups[1]?.items[0]?.paymentId, 'pay-old');
});
