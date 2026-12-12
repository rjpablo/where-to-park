import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  compactFiltersOnScroll,
  readonlyFilterSummary,
  showSortAndDistanceNote,
  searchFilterParams,
  type SearchFilters,
} from './searchFilters.ts';

const base: SearchFilters = {
  vehicleType: null,
  rateType: null,
  showFull: false,
  freeOnly: false,
  evOnly: false,
  distanceKm: 3,
};

test('scrolling down collapses the filters; scrolling up or the top restores them', () => {
  assert.equal(compactFiltersOnScroll(false, 40, 20), true);
  assert.equal(compactFiltersOnScroll(true, 20, 40), false);
  assert.equal(compactFiltersOnScroll(true, 2, 30), false);
  assert.equal(compactFiltersOnScroll(false, 30, 28), false);
  assert.equal(compactFiltersOnScroll(true, 48, 44), true);
});

test('an empty result list hides sort and the distance note', () => {
  assert.equal(showSortAndDistanceNote(0), false);
  assert.equal(showSortAndDistanceNote(3), true);
});

test('the collapsed filters are one read-only line of the current values', () => {
  assert.equal(
    readonlyFilterSummary({
      vehicle: 'All vehicles',
      rate: 'All rate types',
      freeOnly: false,
      evOnly: false,
      showFull: false,
      distance: '3 km',
      sort: 'distance',
    }),
    'All vehicles · All rate types · 3 km · Sort by: distance'
  );
  assert.equal(
    readonlyFilterSummary({
      vehicle: 'Car',
      rate: 'Hourly',
      freeOnly: true,
      evOnly: true,
      showFull: true,
      distance: '1.5 km',
      sort: 'price',
    }),
    'Car · Hourly · Free parking · EV chargers · Show Full · 1.5 km · Sort by: price'
  );
});

test('full listings are hidden unless Show Full is on', () => {
  assert.equal(searchFilterParams(base).p_hide_full, true);
  assert.equal(searchFilterParams({ ...base, showFull: true }).p_hide_full, false);
});

test('free parking filter is off until it is turned on', () => {
  assert.equal(searchFilterParams(base).p_free_only, false);
  assert.equal(searchFilterParams({ ...base, freeOnly: true }).p_free_only, true);
});

test('EV chargers filter (PAD-9) is off until it is turned on', () => {
  assert.equal(searchFilterParams(base).p_ev_only, false);
  assert.equal(searchFilterParams({ ...base, evOnly: true }).p_ev_only, true);
});

test("vehicle dropdown: 'All vehicles' plus every vehicle type; All = no filter", async () => {
  const { VEHICLE_FILTER_OPTIONS, optionLabel } = await import('./searchFilters.ts');
  assert.deepEqual(
    VEHICLE_FILTER_OPTIONS.map((o) => o.label),
    ['All vehicles', 'Car', 'SUV', 'Van', 'Motorcycle', 'Truck']
  );
  assert.equal(VEHICLE_FILTER_OPTIONS[0].value, null);
  assert.equal(searchFilterParams({ ...base, vehicleType: null }).p_vehicle_type, null);
  assert.equal(searchFilterParams({ ...base, vehicleType: 'suv' }).p_vehicle_type, 'suv');
  assert.equal(optionLabel(VEHICLE_FILTER_OPTIONS, 'motorcycle'), 'Motorcycle');
  assert.equal(optionLabel(VEHICLE_FILTER_OPTIONS, null), 'All vehicles');
});

test('vehicle dropdown default: own default vehicle type, else All', async () => {
  const { defaultVehicleFilter } = await import('./searchFilters.ts');
  assert.equal(defaultVehicleFilter(true, 'van'), 'van');
  assert.equal(defaultVehicleFilter(true, null), null);
  assert.equal(defaultVehicleFilter(true, 'boat'), null);
  assert.equal(defaultVehicleFilter(false, 'van'), null);
});

test("sort: 'availability' is labelled 'open spots' (lowercase like the others) and comes last; others unchanged", async () => {
  const { SORT_LABELS, SORT_OPTIONS } = await import('./searchFilters.ts');
  assert.equal(SORT_LABELS.availability, 'open spots');
  assert.deepEqual([...SORT_OPTIONS], ['distance', 'price', 'rating', 'eta', 'availability']);
  assert.equal(SORT_OPTIONS[SORT_OPTIONS.length - 1], 'availability');
  assert.equal(SORT_LABELS.distance, 'distance');
});

test("rate dropdown: 'All rate types' plus every rate type; All = no rate filter", async () => {
  const { RATE_FILTER_OPTIONS } = await import('./rates.ts');
  assert.deepEqual(
    RATE_FILTER_OPTIONS.map((o) => [o.value, o.label]),
    [
      [null, 'All rate types'],
      ['hourly', 'Hourly'],
      ['daily', 'Daily'],
      ['flat_then_hourly', 'Flat then hourly'],
      ['monthly', 'Monthly'],
    ]
  );
  assert.equal(searchFilterParams(base).p_rate_type, null);
  assert.equal(searchFilterParams({ ...base, rateType: 'daily' }).p_rate_type, 'daily');
  assert.equal(searchFilterParams({ ...base, rateType: 'monthly' }).p_monthly_only, false);
});
