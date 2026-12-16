import assert from 'node:assert/strict';
import test from 'node:test';
import {
  RATES_FEES_NOTE,
  RATES_STEP_NOTE,
  listingRateDaysLabel,
  listingRateIssue,
  listingRateIssues,
  newListingRate,
  nextListingRateInput,
  rateVehicleTypes,
  assignAreasToRegularRate,
  regularListingRate,
  syncListingRateAreas,
} from './listingRates.ts';

const main = { key: 'main', name: 'Main', vehicleTypes: ['car'] };
const valet = { key: 'valet', name: 'Valet', vehicleTypes: ['car', 'motorcycle'] };

test('a new listing starts with Regular Rate on every area', () => {
  const rate = regularListingRate(['main', 'valet']);
  assert.equal(rate.name, 'Regular Rate');
  assert.deepEqual(rate.areaKeys, ['main', 'valet']);
  assert.equal(rate.rateType, 'flat_then_hourly');
  assert.deepEqual(rate.days, [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(rate.hourly, '');
  assert.equal(rate.firstHours, '');
  assert.equal(rate.firstAmount, '');
  assert.equal(rate.succeeding, '');
  assert.match(RATES_STEP_NOTE, /areas from the previous step/);
  assert.match(RATES_FEES_NOTE, /Discounts and other fees can be added later/);
  assert.equal(newListingRate('rate-1', ['main']).name, 'Custom Rate');
});

test('Regular Rate takes every area once, and later areas are not added', () => {
  const regular = regularListingRate(['main']);
  const custom = newListingRate('rate-1', ['main']);
  const withValet = syncListingRateAreas([regular, custom], ['main', 'valet']);
  assert.deepEqual(withValet[0].areaKeys, ['main']);
  assert.deepEqual(withValet[1].areaKeys, ['main']);
  const assigned = assignAreasToRegularRate(withValet, ['main', 'valet']);
  assert.deepEqual(assigned[0].areaKeys, ['main', 'valet']);
  assert.deepEqual(assigned[1].areaKeys, ['main']);
  const removed = syncListingRateAreas(assigned, ['valet']);
  assert.deepEqual(removed[0].areaKeys, ['valet']);
  assert.deepEqual(removed[1].areaKeys, []);
});

test('a rate applies to the vehicles of the areas it is linked to', () => {
  assert.deepEqual(rateVehicleTypes(['main'], [main, valet]), ['car']);
  assert.deepEqual(rateVehicleTypes(['main', 'valet'], [main, valet]), ['car', 'motorcycle']);
  assert.deepEqual(rateVehicleTypes([], [main]), []);
});

test('every area needs a rate on every day', () => {
  const weekday = { ...regularListingRate(['main']), days: [1, 2, 3, 4, 5] };
  const gaps = listingRateIssues([weekday], [main, valet]);
  assert.equal(
    gaps.at(-1)?.message,
    "Main has no rate on Sat, Sun.\nValet doesn't have a rate."
  );
  const weekend = { ...newListingRate('weekend', ['main', 'valet']), days: [6, 0] };
  const valetWeek = { ...newListingRate('valet-week', ['valet']), days: [1, 2, 3, 4, 5] };
  assert.equal(
    listingRateIssues([weekday, weekend, valetWeek], [main, valet]).some((issue) =>
      issue.message.includes('has no rate')
    ),
    false
  );
  const ready = {
    ...regularListingRate(['main', 'valet']),
    firstHours: '3',
    firstAmount: '100',
    succeeding: '30',
  };
  assert.equal(listingRateIssues([ready], [main, valet]).length, 0);
});

test('a full week, weekdays, and weekends use a short days label', () => {
  assert.equal(listingRateDaysLabel([0, 1, 2, 3, 4, 5, 6]), 'Any day');
  assert.equal(listingRateDaysLabel([1, 2, 3, 4, 5]), 'Weekdays');
  assert.equal(listingRateDaysLabel([6, 0]), 'Weekends');
  assert.equal(listingRateDaysLabel([1, 3, 0]), 'Mon, Wed, Sun');
});

test('Next moves from the name through the amount fields for the chosen type', () => {
  assert.equal(nextListingRateInput('flat_then_hourly', 'name'), 'firstHours');
  assert.equal(nextListingRateInput('flat_then_hourly', 'firstHours'), 'firstAmount');
  assert.equal(nextListingRateInput('flat_then_hourly', 'firstAmount'), 'succeeding');
  assert.equal(nextListingRateInput('flat_then_hourly', 'succeeding'), null);
  assert.equal(nextListingRateInput('hourly', 'name'), 'hourly');
  assert.equal(nextListingRateInput('hourly', 'hourly'), null);
  assert.equal(nextListingRateInput('daily', 'daily'), null);
  assert.equal(nextListingRateInput('monthly', 'name'), 'monthly');
});

test('a rate needs a name, an area, and the amounts for its type', () => {
  const areas = ['main'];
  const rate = regularListingRate(areas);
  assert.equal(listingRateIssue({ ...rate, name: '  ' }, areas)?.message, 'Give the rate a name.');
  assert.match(
    listingRateIssue({ ...rate, areaKeys: [] }, areas)?.message ?? '',
    /Choose at least one area/
  );
  assert.match(
    listingRateIssue(
      { ...rate, days: [], firstHours: '3', firstAmount: '100', succeeding: '30' },
      areas
    )?.message ?? '',
    /Choose at least one day/
  );
  assert.match(
    listingRateIssue({ ...rate, firstHours: '3', firstAmount: '', succeeding: '30' }, areas)
      ?.message ?? '',
    /Flat amount is required/
  );
});
