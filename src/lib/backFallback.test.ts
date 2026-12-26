import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backFallback, BACK_FALLBACK_ROUTES } from './backFallback.ts';

const L = 'loc-1';

test('listing subpages fall back to that listing menu', () => {
  for (const r of [
    'operator/areas',
    'operator/rates',
    'operator/fees',
    'operator/staff',
    'operator/sessions',
    'staff/checkin',
  ]) {
    assert.equal(backFallback(r, { locationId: L }), `/operator/hub/${L}`, r);
    assert.equal(backFallback(r, {}), '/operator/listings', `${r} without a listing`);
  }
  assert.equal(backFallback('operator/edit/[id]', { id: L }), `/operator/hub/${L}`);
  assert.equal(backFallback('operator/rates', { locationId: [L, 'x'] }), `/operator/hub/${L}`);
});

test('Availability falls back to My listings', () => {
  assert.equal(backFallback('operator/availability', { locationId: L }), '/operator/listings');
  assert.equal(backFallback('operator/availability', {}), '/operator/listings');
});

test('New / Edit rate falls back to the Rates list', () => {
  assert.equal(
    backFallback('operator/rate-edit', { locationId: L, rateId: 'r' }),
    `/operator/rates?locationId=${L}`
  );
  assert.equal(backFallback('operator/rate-edit', {}), '/operator/listings');
});

test('Reports falls back to Find Parking, and Collections to Reports', () => {
  assert.equal(backFallback('operator/reports/index'), '/search');
  assert.equal(
    backFallback('operator/reports/collections', { operatorId: 'op-1' }),
    '/operator/reports?operatorId=op-1'
  );
  assert.equal(backFallback('operator/reports/collections', {}), '/operator/reports');
});

test('Reservation earnings falls back to Reports, and payment details to Reservation earnings', () => {
  assert.equal(
    backFallback('operator/reports/reservation-fees', { operatorId: 'op-1' }),
    '/operator/reports?operatorId=op-1'
  );
  assert.equal(backFallback('operator/reports/reservation-fees', {}), '/operator/reports');
  assert.equal(
    backFallback('operator/reports/reservation-fee/[id]', { operatorId: 'op-1' }),
    '/operator/reports/reservation-fees?operatorId=op-1'
  );
  assert.equal(
    backFallback('operator/reports/reservation-fee/[id]', {}),
    '/operator/reports/reservation-fees'
  );
});

test('listing menu falls back to Availability, List Your Space to My listings, My listings to search', () => {
  assert.equal(backFallback('verify-email'), '/operator/listings');
  assert.equal(backFallback('operator/onboarding'), '/operator/listings');
  assert.equal(
    backFallback('operator/hub/[id]', { id: L }),
    `/operator/availability?locationId=${L}`
  );
  assert.equal(backFallback('operator/hub/[id]', {}), '/operator/listings');
  assert.equal(backFallback('operator/listings'), '/search');
});

test('Reserve a spot falls back to the listing', () => {
  assert.equal(backFallback('reserve/[locationId]', { locationId: L }), `/location/${L}`);
  assert.equal(backFallback('reserve/[locationId]/index', { locationId: L }), `/location/${L}`);
  assert.equal(backFallback('reserve/[locationId]/review', { locationId: L }), `/reserve/${L}`);
  assert.equal(
    backFallback('reserve/[locationId]/review', { locationId: L, session: 's1' }),
    `/reserve/${L}?session=s1`
  );
});

test('messages and chat', () => {
  assert.equal(backFallback('operator/inbox', { locationId: L }), `/operator/hub/${L}`);
  assert.equal(backFallback('operator/inbox', {}), '/search');
  assert.equal(backFallback('chat/[locationId]', { locationId: L }), `/location/${L}`);
  assert.equal(
    backFallback('chat/[locationId]', { locationId: L, driverId: 'd' }),
    '/operator/inbox'
  );
});

test('driver reservation screens fall back one level', () => {
  assert.equal(backFallback('sessions/index'), '/search');
  assert.equal(backFallback('sessions/[id]'), '/sessions');
  assert.equal(backFallback('sessions/[id]/index'), '/sessions');
  assert.equal(backFallback('sessions/pay/[id]', { id: 's1' }), '/sessions/s1');
  assert.equal(backFallback('reserve/[locationId]', { locationId: L }), `/location/${L}`);
});

test('driver and admin screens fall back to search', () => {
  for (const r of [
    'auth',
    'profile',
    'notifications',
    'vehicles',
    'location/[id]',
    'admin/verify',
    'admin/reports',
  ])
    assert.equal(backFallback(r), '/search', r);
});

test('screens without Back have no fallback', () => {
  assert.equal(backFallback('search'), null);
  assert.equal(backFallback('index'), null);
  assert.ok(!BACK_FALLBACK_ROUTES.includes('search'));
});

test('a session falls back to Availability (Session board dropped)', () => {
  assert.equal(
    backFallback('staff/session', { locationId: L, id: 's' }),
    `/operator/availability?locationId=${L}`
  );
  assert.equal(backFallback('staff/session', {}), '/operator/listings');
});

test('Shortcuts falls back to Search', async () => {
  const { backFallback } = await import('./backFallback.ts');
  assert.equal(backFallback('shortcuts', {}), '/search');
});

test('session edit / pay go back to their session page; session from Availability', () => {
  assert.equal(
    backFallback('staff/session-edit', { id: 's1', locationId: 'L' }),
    '/staff/session?id=s1&locationId=L'
  );
  assert.equal(
    backFallback('staff/session-pay', { id: 's1', locationId: 'L', from: 'availability' }),
    '/staff/session?id=s1&locationId=L&from=availability'
  );
  assert.equal(backFallback('staff/session-pay', {}), '/operator/listings');
  assert.equal(
    backFallback('staff/session', { id: 's', locationId: 'L', from: 'availability' }),
    '/operator/availability?locationId=L'
  );
  assert.equal(
    backFallback('staff/session', { id: 's', locationId: 'L', from: 'listing-sessions' }),
    '/operator/sessions?locationId=L'
  );
});

test('Add fee goes back to its session page', () => {
  assert.equal(
    backFallback('staff/session-fee', { id: 's1', locationId: 'L' }),
    '/staff/session?id=s1&locationId=L'
  );
});

test('Available slots editor goes back to Availability', () => {
  assert.equal(
    backFallback('operator/slots-editor', { locationId: 'L' }),
    '/operator/availability?locationId=L'
  );
});

test('area screens go back to Areas / the same area (rj t139u)', () => {
  assert.equal(
    backFallback('operator/slots-editor', { locationId: 'L', areaId: 'A' }),
    '/operator/availability?locationId=L&areaId=A'
  );
  assert.equal(
    backFallback('operator/area-edit', { locationId: 'L', areaId: 'A' }),
    '/operator/areas?locationId=L'
  );
  assert.equal(backFallback('operator/area-edit', {}), '/operator/listings');
  assert.equal(
    backFallback('operator/area-rates', { locationId: 'L', areaId: 'A' }),
    '/operator/area-edit?locationId=L&areaId=A'
  );
});

test('admin activity routes fall back cleanly', () => {
  assert.equal(backFallback('admin/activity/index'), '/search');
  assert.equal(backFallback('admin/activity/[locationId]'), '/admin/activity');
  assert.equal(backFallback('admin/user/[userId]'), '/admin/activity');
  assert.equal(backFallback('admin/guest/[deviceId]'), '/admin/activity');
});
