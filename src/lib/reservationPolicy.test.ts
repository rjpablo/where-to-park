import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  durationError,
  durationToMinutes,
  minutesToDuration,
  parseReservationFee,
  reservationFeeError,
  reservationPolicyError,
} from './reservationPolicy.ts';

test('reservation fee is whole pesos of at least 1', () => {
  assert.equal(reservationFeeError(''), 'Enter a reservation fee.');
  assert.equal(reservationFeeError('0'), 'The reservation fee must be at least ₱1.');
  assert.equal(reservationFeeError('10.5'), 'Enter the reservation fee in whole pesos.');
  assert.equal(reservationFeeError('50'), null);
  assert.equal(parseReservationFee('50'), 50);
});

test('duration windows are at least 1 minute', () => {
  assert.equal(durationToMinutes('5', 'minutes'), 5);
  assert.equal(durationToMinutes('2', 'hours'), 120);
  assert.equal(durationToMinutes('1', 'days'), 1440);
  assert.equal(durationError('0', 'minutes', 'the unpaid cancel window'), 'Enter the unpaid cancel window as at least 1 minute.');
  assert.deepEqual(minutesToDuration(5), { amount: '5', unit: 'minutes' });
  assert.deepEqual(minutesToDuration(30), { amount: '30', unit: 'minutes' });
  assert.deepEqual(minutesToDuration(120), { amount: '2', unit: 'hours' });
});

test('enabling reservations needs a fee and refuses free parking', () => {
  assert.equal(
    reservationPolicyError({
      enabled: true,
      freeParking: true,
      fee: '50',
      unpaidAmount: '5',
      unpaidUnit: 'minutes',
      validityAmount: '30',
      validityUnit: 'minutes',
    }),
    'Free parking cannot take reservation requests.'
  );
  assert.equal(
    reservationPolicyError({
      enabled: false,
      freeParking: true,
      fee: '',
      unpaidAmount: '',
      unpaidUnit: 'minutes',
      validityAmount: '',
      validityUnit: 'minutes',
    }),
    null
  );
});
