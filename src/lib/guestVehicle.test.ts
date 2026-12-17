import assert from 'node:assert/strict';
import test from 'node:test';
import { guestVehicleRecord, parseGuestVehicle } from './guestVehicle.ts';

test('a guest vehicle keeps the name, type, and plate', () => {
  const record = guestVehicleRecord({
    name: '  My car  ',
    vehicleType: 'suv',
    plate: ' ABC 123 ',
  });
  assert.deepEqual(record, {
    id: 'guest-vehicle',
    nickname: 'My car',
    vehicle_type: 'suv',
    plate: 'ABC 123',
  });
  assert.deepEqual(parseGuestVehicle(JSON.stringify(record)), record);
});

test('a guest vehicle needs a name and a known type', () => {
  assert.equal(guestVehicleRecord({ name: '  ', vehicleType: 'car', plate: '' }), null);
  assert.equal(guestVehicleRecord({ name: 'Car', vehicleType: 'bus', plate: '' }), null);
  assert.equal(parseGuestVehicle(null), null);
  assert.equal(parseGuestVehicle('not json'), null);
  assert.equal(parseGuestVehicle(JSON.stringify({ nickname: 'Car', vehicle_type: 'plane' })), null);
});
