import assert from 'node:assert/strict';
import test from 'node:test';
import {
  currentSavedVehicle,
  currentVehicleDelete,
  nextVehicleName,
  orderSavedVehicles,
  vehicleToMakeCurrent,
  vehicleTypeIcon,
} from './savedVehicles.ts';

test('the next vehicle name is Vehicle N, skipping names already used', () => {
  assert.equal(nextVehicleName([]), 'Vehicle 1');
  assert.equal(nextVehicleName(['Vehicle 1', 'My car']), 'Vehicle 2');
  assert.equal(nextVehicleName(['vehicle 1', 'Vehicle 2']), 'Vehicle 3');
});

test('the current vehicle is listed first', () => {
  const ordered = orderSavedVehicles([
    { id: 'a', nickname: 'Bike', is_default: false },
    { id: 'b', nickname: 'Car', is_default: true },
    { id: 'c', nickname: 'Van', is_default: false },
  ]);
  assert.deepEqual(
    ordered.map((vehicle) => vehicle.id),
    ['b', 'a', 'c']
  );
  assert.equal(currentSavedVehicle(ordered)?.id, 'b');
  assert.equal(currentSavedVehicle([{ id: 'a', is_default: false }]), null);
});

test('a list with no current vehicle marks the first one', () => {
  assert.equal(vehicleToMakeCurrent([]), null);
  assert.equal(
    vehicleToMakeCurrent([
      { id: 'a', is_default: false },
      { id: 'b', is_default: true },
    ]),
    null
  );
  assert.equal(
    vehicleToMakeCurrent([
      { id: 'a', is_default: false },
      { id: 'b', is_default: false },
    ]),
    'a'
  );
});

test('each vehicle type has its own icon', () => {
  assert.equal(vehicleTypeIcon('car'), 'car');
  assert.equal(vehicleTypeIcon('suv'), 'car-estate');
  assert.equal(vehicleTypeIcon('van'), 'van-passenger');
  assert.equal(vehicleTypeIcon('motorcycle'), 'motorbike');
  assert.equal(vehicleTypeIcon('truck'), 'truck');
  assert.equal(vehicleTypeIcon('other'), 'car');
});

test('deleting the current vehicle asks for another when one exists', () => {
  assert.equal(currentVehicleDelete(false, 2), 'delete');
  assert.equal(currentVehicleDelete(true, 2), 'choose');
  assert.equal(currentVehicleDelete(true, 0), 'keep');
});
