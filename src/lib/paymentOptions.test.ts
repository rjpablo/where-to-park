import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  parsePaymentOptionType,
  parsePaymentOptions,
  paymentOptionFormError,
  paymentOptionQrFilename,
  paymentOptionTypeLabel,
} from './paymentOptions.ts';

test('payment option type labels are GCash and Maya', () => {
  assert.equal(paymentOptionTypeLabel('gcash'), 'GCash');
  assert.equal(paymentOptionTypeLabel('maya'), 'Maya');
  assert.equal(parsePaymentOptionType('gcash'), 'gcash');
  assert.equal(parsePaymentOptionType('cash'), null);
});

test('a payment option form requires every field', () => {
  assert.equal(
    paymentOptionFormError({
      type: 'gcash',
      accountName: 'Parkaboo',
      accountNo: '09171234567',
      hasQr: true,
    }),
    null
  );
  assert.equal(paymentOptionFormError({}), 'Choose GCash or Maya.');
  assert.equal(
    paymentOptionFormError({ type: 'maya', accountName: '  ', accountNo: '0917', hasQr: true }),
    'Enter the account name.'
  );
  assert.equal(
    paymentOptionFormError({
      type: 'maya',
      accountName: 'Parkaboo',
      accountNo: '0917-123',
      hasQr: true,
    }),
    'Enter the account number.'
  );
  assert.equal(
    paymentOptionFormError({
      type: 'gcash',
      accountName: 'Parkaboo',
      accountNo: '09171234567',
      hasQr: false,
    }),
    'Add a QR code.'
  );
});

test('saved payment options keep complete rows only', () => {
  assert.deepEqual(
    parsePaymentOptions([
      {
        id: 'opt-1',
        type: 'gcash',
        account_name: ' Parkaboo ',
        account_no: '09171234567',
        qr_path: 'opt-1/qr.jpg',
      },
      { id: 'opt-2', type: 'cash', account_name: 'Skip', account_no: '1', qr_path: 'x' },
    ]),
    [
      {
        id: 'opt-1',
        type: 'gcash',
        account_name: 'Parkaboo',
        account_no: '09171234567',
        qr_path: 'opt-1/qr.jpg',
      },
    ]
  );
  assert.equal(paymentOptionQrFilename('maya', '09171234567'), 'maya-09171234567-qr.jpg');
});
