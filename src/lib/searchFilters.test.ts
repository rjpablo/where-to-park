import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  filterSummaryOpacity,
  readonlyFilterSummary,
  sheetFilterOrder,
  showSortAndDistanceNote,
  searchFilterParams,
  type SearchFilters,
} from './searchFilters.ts';

const base: SearchFilters = {
  vehicleType: null,
  rateType: null,
  showFull: false,
  includeClosed: false,
  freeOnly: false,
  evOnly: false,
  reservationsOnly: false,
  distanceKm: 3,
};

test('the filter summary fades in as the full block scrolls past it', () => {
  assert.equal(filterSummaryOpacity(0, 200, 40), 0);
  assert.equal(filterSummaryOpacity(160, 200, 40), 0);
  assert.equal(filterSummaryOpacity(180, 200, 40), 0.5);
  assert.equal(filterSummaryOpacity(200, 200, 40), 1);
  assert.equal(filterSummaryOpacity(240, 200, 40), 1);
  assert.equal(filterSummaryOpacity(180, 200, 40), 0.5);
  assert.equal(filterSummaryOpacity(-8, 200, 40), 0);
  assert.equal(filterSummaryOpacity(40, 0, 40), 0);
  assert.equal(filterSummaryOpacity(40, 200, 0), 0);
});

test('the vehicle filter stays first and selected filters move in front', () => {
  assert.deepEqual(
    sheetFilterOrder({ rate: false, free: false, ev: false, full: false, closed: false }),
    ['vehicle', 'rate', 'reservations', 'ev', 'free', 'full', 'closed']
  );
  assert.deepEqual(
    sheetFilterOrder({ rate: false, free: true, ev: true, full: false, closed: false }),
    ['vehicle', 'ev', 'free', 'rate', 'reservations', 'full', 'closed']
  );
  assert.deepEqual(
    sheetFilterOrder({
      rate: false,
      reservations: true,
      free: false,
      ev: true,
      full: true,
      closed: true,
    }),
    ['vehicle', 'reservations', 'ev', 'full', 'closed', 'rate', 'free']
  );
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
      reservationsOnly: false,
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
      reservationsOnly: true,
      showFull: true,
      distance: '1.5 km',
      sort: 'price',
    }),
    'Car · Hourly · Reservations allowed · Free parking · EV chargers · Show Full · 1.5 km · Sort by: price'
  );
  assert.equal(
    readonlyFilterSummary({
      vehicle: 'Car',
      rate: 'Hourly',
      freeOnly: false,
      evOnly: false,
      showFull: false,
      distance: '1.5 km',
      showDistance: false,
      sort: 'distance',
    }),
    'Car · Hourly · Sort by: distance'
  );
});

test('full listings are hidden unless Show Full is on', () => {
  assert.equal(searchFilterParams(base).p_hide_full, true);
  assert.equal(searchFilterParams({ ...base, showFull: true }).p_hide_full, false);
});

test('closed listings are excluded unless Include closed is on', () => {
  assert.equal(searchFilterParams(base).p_include_closed, false);
  assert.equal(searchFilterParams({ ...base, includeClosed: true }).p_include_closed, true);
  assert.equal(
    readonlyFilterSummary({
      vehicle: 'Car',
      rate: 'All rate types',
      freeOnly: false,
      evOnly: false,
      showFull: false,
      includeClosed: true,
      distance: '3 km',
      sort: 'distance',
    }),
    'Car · All rate types · Include closed · 3 km · Sort by: distance'
  );
});

test('free parking filter is off until it is turned on', () => {
  assert.equal(searchFilterParams(base).p_free_only, false);
  assert.equal(searchFilterParams({ ...base, freeOnly: true }).p_free_only, true);
});

test('EV chargers filter (PAD-9) is off until it is turned on', () => {
  assert.equal(searchFilterParams(base).p_ev_only, false);
  assert.equal(searchFilterParams({ ...base, evOnly: true }).p_ev_only, true);
});

test('Reservations allowed is off until it is turned on', () => {
  assert.equal(searchFilterParams(base).p_reservations_only, false);
  assert.equal(searchFilterParams({ ...base, reservationsOnly: true }).p_reservations_only, true);
  assert.equal(
    readonlyFilterSummary({
      vehicle: 'Car',
      rate: 'All rate types',
      freeOnly: false,
      evOnly: false,
      reservationsOnly: true,
      showFull: false,
      distance: '3 km',
      sort: 'distance',
    }),
    'Car · All rate types · Reservations allowed · 3 km · Sort by: distance'
  );
});

test('vehicle type labels still include All vehicles and each type', async () => {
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
