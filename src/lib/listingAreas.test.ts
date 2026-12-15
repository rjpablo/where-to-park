import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AREAS_STEP_NOTE,
  defaultListingAreas,
  listingAreaIssues,
  listingCreateCapacity,
  newListingArea,
} from './listingAreas.ts';

test('a new listing starts with one Main area', () => {
  const areas = defaultListingAreas();
  assert.equal(areas.length, 1);
  assert.equal(areas[0].name, 'Main');
  assert.equal(areas[0].isMain, true);
  assert.equal(areas[0].trackCapacity, false);
  assert.equal(areas[0].vehicleTypes.length > 0, true);
  assert.match(AREAS_STEP_NOTE, /cars and motorcycles/);
  assert.match(AREAS_STEP_NOTE, /valet/);
});

test('at least one area is required, and a tracked area needs a whole capacity of 1 or more', () => {
  assert.equal(listingAreaIssues([])[0].message, 'Add at least one area');
  const main = defaultListingAreas()[0];
  assert.equal(
    listingAreaIssues([{ ...main, vehicleTypes: [] }])[0].message,
    'Choose at least one vehicle type'
  );
  assert.equal(
    listingAreaIssues([{ ...main, trackCapacity: true, capacity: '0' }])[0].message,
    'Capacity must be at least 1'
  );
  assert.equal(listingAreaIssues([{ ...main, trackCapacity: false, capacity: '0' }]).length, 0);
  const extra = newListingArea('Main', 'a2');
  assert.equal(listingAreaIssues([main, extra])[0].message, 'Area names must be different');
  assert.equal(
    listingAreaIssues([main, { ...extra, name: '  ' }])[0].message,
    'Area name is required'
  );
});

test('create_location uses the Main area capacity only when that area tracks spots', () => {
  const main = defaultListingAreas()[0];
  assert.deepEqual(listingCreateCapacity([main]), { capacity: 1, monitored: false });
  assert.deepEqual(listingCreateCapacity([{ ...main, trackCapacity: true, capacity: '12' }]), {
    capacity: 12,
    monitored: true,
  });
});
