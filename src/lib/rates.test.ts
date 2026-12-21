import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cardRateText,
  resultRateParts,
  defaultRateParams,
  rateSummary,
  invalidDefaultRateField,
  LISTING_RATE_TYPES,
  RATE_TYPES,
  validateDefaultRate,
  type DefaultRateInput,
} from './rates.ts';
import { formatPeso } from '../utils/formatters.ts';

const base: DefaultRateInput = {
  rateType: 'hourly',
  hourly: '50',
  daily: '',
  monthly: '',
  firstHours: '3',
  firstAmount: '',
  succeeding: '',
};

test('List Your Space starts with flat then hourly', () => {
  assert.equal(LISTING_RATE_TYPES[0], 'flat_then_hourly');
  assert.deepEqual([...LISTING_RATE_TYPES].sort(), [...RATE_TYPES].sort());
});

test('hourly rate needs an hourly amount', () => {
  assert.equal(validateDefaultRate(base), null);
  assert.equal(invalidDefaultRateField(base), null);
  assert.match(String(validateDefaultRate({ ...base, hourly: '' })), /Hourly/);
  assert.equal(invalidDefaultRateField({ ...base, hourly: '' }), 'hourly');
});

test('daily and monthly need their own amounts', () => {
  assert.match(String(validateDefaultRate({ ...base, rateType: 'daily' })), /Daily/);
  assert.equal(validateDefaultRate({ ...base, rateType: 'daily', daily: '300' }), null);
  assert.equal(validateDefaultRate({ ...base, rateType: 'monthly', monthly: '3500' }), null);
});

test('flat then hourly needs hours, flat amount and succeeding amount', () => {
  const flat = { ...base, rateType: 'flat_then_hourly' as const };
  assert.ok(validateDefaultRate(flat));
  assert.equal(validateDefaultRate({ ...flat, firstAmount: '100', succeeding: '30' }), null);
  assert.ok(
    validateDefaultRate({ ...flat, firstHours: '0', firstAmount: '100', succeeding: '30' })
  );
  assert.equal(
    invalidDefaultRateField({ ...flat, firstHours: '0', firstAmount: '100', succeeding: '30' }),
    'firstHours'
  );
  assert.equal(
    invalidDefaultRateField({ ...flat, firstHours: '3', firstAmount: '', succeeding: '30' }),
    'firstAmount'
  );
  assert.equal(
    invalidDefaultRateField({ ...flat, firstHours: '3', firstAmount: '100', succeeding: '' }),
    'succeeding'
  );
});

test('params only carry the chosen type amounts', () => {
  const p = defaultRateParams({ ...base, rateType: 'daily', daily: '300' });
  assert.equal(p.p_rate_type, 'daily');
  assert.equal(p.p_daily_amount, 300);
  assert.equal(p.p_hourly_amount, null);
  assert.equal(p.p_first_hours, null);
});

test('canBeDefault: any type, but no dates, no days, active, not already default', async () => {
  const { canBeDefault } = await import('./rates.ts');
  assert.equal(canBeDefault({ rate_type: 'hourly' }), true);
  assert.equal(canBeDefault({ rate_type: 'monthly' }), true);
  assert.equal(canBeDefault({ rate_type: 'flat_then_hourly', days_of_week: [] }), true);
  assert.equal(canBeDefault({ rate_type: 'hourly', is_default: true }), false);
  assert.equal(canBeDefault({ rate_type: 'hourly', effective_from: '2026-12-24' }), false);
  assert.equal(canBeDefault({ rate_type: 'hourly', effective_to: '2026-12-26' }), false);
  assert.equal(canBeDefault({ rate_type: 'hourly', days_of_week: [0, 6] }), false);
  assert.equal(canBeDefault({ rate_type: 'hourly', active: false }), false);
});

test('rateErrorMessage maps codes, passes others through', async () => {
  const { rateErrorMessage } = await import('./rates.ts');
  assert.match(rateErrorMessage('cannot_delete_default'), /default rate can't be deleted/);
  assert.match(rateErrorMessage('Permission denied'), /owner or a manager/);
  assert.equal(rateErrorMessage('some other error'), 'some other error');
  assert.equal(rateErrorMessage(undefined), 'Something went wrong. Try again.');
});

test('the default is always applicable: no vehicle, area or spot (0047)', async () => {
  const { canBeDefault, rateErrorMessage } = await import('./rates.ts');
  const base = { rate_type: 'hourly', active: true };
  assert.equal(canBeDefault({ ...base }), true);
  assert.equal(canBeDefault({ ...base, vehicle_type: 'suv' }), false);
  assert.equal(canBeDefault({ ...base, area_id: 'a' }), false);
  assert.equal(canBeDefault({ ...base, slot_id: 's' }), false);
  assert.match(rateErrorMessage('default_cannot_have_vehicle'), /every vehicle/);
});

test('rate status errors: in-use count, default, archive (0048)', async () => {
  const { rateStatusErrorMessage, rateErrorMessage } = await import('./rates.ts');
  assert.match(
    rateStatusErrorMessage({ error: 'rate_in_use', sessions: 1 }),
    /^1 open session \(active or upcoming\) uses this rate/
  );
  assert.match(
    rateStatusErrorMessage({ error: 'rate_in_use', sessions: 3 }),
    /^3 open sessions .* use this rate. End them or pick another rate for them/
  );
  assert.match(
    rateStatusErrorMessage({ error: 'cannot_deactivate_default' }),
    /can't be deactivated/
  );
  assert.match(rateErrorMessage('archive_needs_inactive'), /Deactivate the rate/);
  assert.match(rateErrorMessage('rate_assigned'), /assigned to an area/);
});

test('rateSummary: Rates screen wording for every type; null only when amounts are missing', () => {
  const s = (r: any) => rateSummary(r, formatPeso);
  assert.equal(
    s({
      rate_type: 'flat_then_hourly',
      first_hours: 3,
      first_amount: '100.00',
      succeeding_hourly_amount: '40.00',
    }),
    '₱100 first 3h then ₱40/h'
  );
  assert.equal(s({ rate_type: 'hourly', hourly_amount: 50 }), '₱50/h');
  assert.equal(s({ rate_type: 'hourly', hourly_amount: 0 }), '₱0/h');
  assert.equal(s({ rate_type: 'hourly', hourly_amount: 50.5 }), '₱50.50/h');
  assert.equal(s({ rate_type: 'daily', daily_amount: '300' }), '₱300/day');
  assert.equal(s({ rate_type: 'monthly', monthly_amount: 3000 }), '₱3,000/mo');
  assert.equal(s({ rate_type: 'flat_then_hourly', first_hours: 3, first_amount: 100 }), null);
  assert.equal(
    s({
      rate_type: 'flat_then_hourly',
      first_hours: null,
      first_amount: 1,
      succeeding_hourly_amount: 2,
    }),
    null
  );
  assert.equal(s({ rate_type: 'hourly', hourly_amount: null }), null);
  assert.equal(s({ rate_type: 'daily', daily_amount: '' }), null);
  assert.equal(s({ rate_type: 'weird' }), null);
});

test('resultRateParts: base price in the box, follow-on rate after it', () => {
  const parts = (i: any) => resultRateParts(i, formatPeso);
  assert.deepEqual(parts({ is_free: true, starting_rate: '0' }), { base: 'Free', extra: null });
  assert.deepEqual(
    parts({ starting_rate: null, starting_rate_info: { rate_type: 'daily', daily_amount: 50 } }),
    { base: '₱50/day', extra: null }
  );
  assert.deepEqual(
    parts({
      starting_rate: null,
      starting_rate_info: {
        rate_type: 'flat_then_hourly',
        first_hours: 2,
        first_amount: 50,
        succeeding_hourly_amount: 10,
      },
    }),
    { base: '₱50 for 2h', extra: 'then ₱10 per succ. hour' }
  );
  assert.deepEqual(
    parts({ starting_rate: '20.00', starting_rate_info: { rate_type: 'daily', daily_amount: 1 } }),
    { base: '₱20/h', extra: null }
  );
});

test('cardRateText: hourly first, then the other rate, else See rates', () => {
  const c = (i: any) => cardRateText(i, formatPeso);
  assert.equal(c({ is_free: true, starting_rate: '0' }), 'Free');
  assert.equal(
    c({ starting_rate: '20.00', starting_rate_info: { rate_type: 'daily', daily_amount: 1 } }),
    '₱20/h'
  );
  assert.equal(
    c({
      starting_rate: null,
      starting_rate_info: {
        rate_type: 'flat_then_hourly',
        first_hours: 3,
        first_amount: 100,
        succeeding_hourly_amount: 40,
      },
    }),
    '₱100 for 3h then ₱40 per succ. hour'
  );
  assert.equal(
    c({ starting_rate: null, starting_rate_info: { rate_type: 'monthly', monthly_amount: null } }),
    'See rates'
  );
  assert.equal(c({}), 'See rates');
});

test('resultRateParts shows active overnight fee unless the listing is free', () => {
  const peso = (n: number | string) => `₱${Number(n).toLocaleString('en-US')}`;
  assert.deepEqual(
    resultRateParts(
      {
        is_free: false,
        starting_rate: 50,
        overnight_active: true,
        overnight_amount: 150,
      },
      peso
    ),
    { base: '₱150 overnight', extra: null }
  );
  assert.deepEqual(
    resultRateParts(
      {
        is_free: false,
        starting_rate: 50,
        overnight_active: false,
        overnight_amount: 150,
      },
      peso
    ),
    { base: '₱50/h', extra: null }
  );
  assert.deepEqual(
    resultRateParts(
      {
        is_free: true,
        starting_rate: null,
        overnight_active: true,
        overnight_amount: 150,
      },
      peso
    ),
    { base: 'Free', extra: null }
  );
});
