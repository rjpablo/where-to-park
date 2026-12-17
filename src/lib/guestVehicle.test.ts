import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addGuestVehicle,
  editGuestVehicle,
  markGuestVehicleCurrent,
  parseGuestVehicles,
  removeGuestVehicle,
} from './guestVehicle.ts';

const car = {
  id: 'a',
  nickname: 'Car',
  vehicle_type: 'car' as const,
  plate: '',
  is_default: true,
};

test('an older single guest vehicle still loads as the current one', () => {
  const loaded = parseGuestVehicles(
    JSON.stringify({
      id: 'guest-vehicle',
      nickname: '  My car  ',
      vehicle_type: 'suv',
      plate: ' ABC 123 ',
    })
  );
  assert.deepEqual(loaded, [
    {
      id: 'guest-vehicle',
      nickname: 'My car',
      vehicle_type: 'suv',
      plate: 'ABC 123',
      is_default: true,
    },
  ]);
  assert.deepEqual(parseGuestVehicles(null), []);
  assert.deepEqual(parseGuestVehicles('not json'), []);
});

test('adding a guest vehicle keeps the first one current', () => {
  const first = addGuestVehicle([], { name: ' Car ', vehicleType: 'car', plate: ' ' }, 'a');
  assert.deepEqual(first, [car]);
  const both = addGuestVehicle(first!, { name: 'Bike', vehicleType: 'motorcycle', plate: 'B' }, 'b');
  assert.equal(both?.[0].is_default, true);
  assert.equal(both?.[1].nickname, 'Bike');
  assert.equal(both?.[1].is_default, false);
  assert.equal(addGuestVehicle([], { name: ' ', vehicleType: 'car', plate: '' }, 'a'), null);
  assert.equal(addGuestVehicle([], { name: 'Car', vehicleType: 'bus', plate: '' }, 'a'), null);
});

test('editing a guest vehicle keeps which one is current', () => {
  const both = addGuestVehicle([car], { name: 'Bike', vehicleType: 'motorcycle', plate: '' }, 'b')!;
  const edited = editGuestVehicle(both, 'b', {
    name: ' Scooter ',
    vehicleType: 'motorcycle',
    plate: ' ZZ ',
  });
  assert.equal(edited?.find((vehicle) => vehicle.id === 'b')?.nickname, 'Scooter');
  assert.equal(edited?.find((vehicle) => vehicle.id === 'b')?.plate, 'ZZ');
  assert.equal(edited?.find((vehicle) => vehicle.id === 'a')?.is_default, true);
  assert.equal(editGuestVehicle(both, 'missing', { name: 'X', vehicleType: 'car', plate: '' }), null);
});

test('a guest can delete a vehicle that is not the only one', () => {
  const both = addGuestVehicle([car], { name: 'Bike', vehicleType: 'motorcycle', plate: '' }, 'b')!;
  assert.equal(removeGuestVehicle([car], 'a'), 'keep');
  const left = removeGuestVehicle(both, 'b');
  assert.deepEqual(left, [car]);
  const currentMoved = removeGuestVehicle(markGuestVehicleCurrent(both, 'b'), 'b');
  assert.deepEqual(
    Array.isArray(currentMoved) ? currentMoved.map((vehicle) => vehicle.id) : [],
    ['a']
  );
  assert.equal(Array.isArray(currentMoved) && currentMoved[0].is_default, true);
});

test('marking a guest vehicle current clears the previous one', () => {
  const both = addGuestVehicle([car], { name: 'Bike', vehicleType: 'motorcycle', plate: '' }, 'b')!;
  const next = markGuestVehicleCurrent(both, 'b');
  assert.equal(next.find((vehicle) => vehicle.id === 'a')?.is_default, false);
  assert.equal(next.find((vehicle) => vehicle.id === 'b')?.is_default, true);
});
