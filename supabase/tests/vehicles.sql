BEGIN;
SELECT plan(11);

SELECT ok(
  EXISTS (
    SELECT 1 FROM vehicles
    WHERE driver_id = '20000000-0000-0000-0000-000000000003'
      AND is_default AND vehicle_type = 'car' AND nickname = 'My Car'
  ),
  'Sarah seeded default vehicle is a car'
);

SET LOCAL "request.jwt.claim.sub" TO '20000000-0000-0000-0000-000000000003';
SET LOCAL "request.jwt.claim.role" TO 'authenticated';
SET LOCAL "request.jwt.claims" TO '{"sub":"20000000-0000-0000-0000-000000000003","role":"authenticated"}';
SET LOCAL ROLE authenticated;

SELECT is(
  (upsert_vehicle('Scooter', 'motorcycle', 'SCT 1', NULL, true)->>'success')::BOOLEAN,
  true,
  'Sarah can save a motorcycle and mark it default'
);

RESET ROLE;

SELECT is(
  (SELECT COUNT(*)::INTEGER FROM vehicles
    WHERE driver_id = '20000000-0000-0000-0000-000000000003' AND is_default),
  1,
  'Only one default vehicle per driver'
);

SELECT is(
  (SELECT vehicle_type FROM vehicles
    WHERE driver_id = '20000000-0000-0000-0000-000000000003' AND is_default),
  'motorcycle'::vehicle_type,
  'Default vehicle type is now motorcycle'
);

SET LOCAL "request.jwt.claim.sub" TO '20000000-0000-0000-0000-000000000002';
SET LOCAL "request.jwt.claim.role" TO 'authenticated';
SET LOCAL "request.jwt.claims" TO '{"sub":"20000000-0000-0000-0000-000000000002","role":"authenticated"}';
SET LOCAL ROLE authenticated;

SELECT is(
  (SELECT COUNT(*)::INTEGER FROM vehicles WHERE driver_id = '20000000-0000-0000-0000-000000000003'),
  0,
  'Juan cannot read Sarah vehicles'
);

RESET ROLE;

SET LOCAL "request.jwt.claim.sub" TO '20000000-0000-0000-0000-000000000003';
SET LOCAL "request.jwt.claim.role" TO 'authenticated';
SET LOCAL "request.jwt.claims" TO '{"sub":"20000000-0000-0000-0000-000000000003","role":"authenticated"}';
SET LOCAL ROLE authenticated;

SELECT is(
  (delete_vehicle((
    SELECT id FROM vehicles
    WHERE driver_id = '20000000-0000-0000-0000-000000000003' AND nickname = 'Scooter'
  ))->>'error'),
  'choose_current',
  'Deleting the current vehicle asks for another current vehicle'
);

SELECT is(
  (set_default_vehicle((
    SELECT id FROM vehicles
    WHERE driver_id = '20000000-0000-0000-0000-000000000003' AND nickname = 'My Car'
  ))->>'success')::BOOLEAN,
  true,
  'Sarah can mark another vehicle current'
);

SELECT is(
  (delete_vehicle((
    SELECT id FROM vehicles
    WHERE driver_id = '20000000-0000-0000-0000-000000000003' AND nickname = 'Scooter'
  ))->>'success')::BOOLEAN,
  true,
  'Sarah can delete a vehicle that is not current'
);

RESET ROLE;

SELECT is(
  (SELECT deleted_at IS NOT NULL AND NOT is_default FROM vehicles
    WHERE driver_id = '20000000-0000-0000-0000-000000000003' AND nickname = 'Scooter'),
  true,
  'Deleting a vehicle keeps the row and clears the default'
);

SET LOCAL "request.jwt.claim.sub" TO '20000000-0000-0000-0000-000000000003';
SET LOCAL "request.jwt.claim.role" TO 'authenticated';
SET LOCAL "request.jwt.claims" TO '{"sub":"20000000-0000-0000-0000-000000000003","role":"authenticated"}';
SET LOCAL ROLE authenticated;

SELECT is(
  (SELECT COUNT(*)::INTEGER FROM vehicles WHERE nickname = 'Scooter'),
  0,
  'A deleted vehicle is hidden from its driver'
);

RESET ROLE;

SELECT cmp_ok(
  (SELECT COUNT(*) FROM search_nearby(16.4023, 120.5960, 5000, 'motorcycle')),
  '>=',
  1::bigint,
  'search_nearby accepts the default vehicle type as a filter'
);

SELECT * FROM finish();
ROLLBACK;
