-- A note the operator shows drivers who request a reservation (for example, how
-- to pay the reservation fee). The app only offers the field while requests are
-- on. After a driver sends a request, the app alerts them with the note, and
-- the same text is posted in that driver's chat with the listing.

ALTER TABLE public.location_policies
  ADD COLUMN IF NOT EXISTS reservation_note text;

ALTER TABLE public.location_policies
  DROP CONSTRAINT IF EXISTS location_policies_reservation_note_len;
ALTER TABLE public.location_policies
  ADD CONSTRAINT location_policies_reservation_note_len
  CHECK (reservation_note IS NULL OR char_length(reservation_note) <= 500);

-- p_note NULL leaves the saved note (older app versions omit it). An empty
-- string clears it.
DROP FUNCTION IF EXISTS public.set_reservation_requests(uuid, boolean);

CREATE FUNCTION public.set_reservation_requests(
  p_location_id uuid,
  p_enabled boolean,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_operator uuid;
  v_note text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;
  SELECT operator_id INTO v_operator FROM locations WHERE id = p_location_id AND deleted_at IS NULL;
  IF v_operator IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF NOT is_operator_admin(v_uid, v_operator) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF p_note IS NOT NULL THEN
    v_note := NULLIF(btrim(p_note), '');
    IF v_note IS NOT NULL AND char_length(v_note) > 500 THEN
      RETURN jsonb_build_object('error', 'note_too_long');
    END IF;
  END IF;
  INSERT INTO location_policies (location_id, reservations_enabled, reservation_note)
  VALUES (
    p_location_id,
    COALESCE(p_enabled, false),
    CASE WHEN p_note IS NULL THEN NULL ELSE v_note END
  )
  ON CONFLICT (location_id) DO UPDATE
    SET reservations_enabled = EXCLUDED.reservations_enabled,
        reservation_note = CASE
          WHEN p_note IS NULL THEN location_policies.reservation_note
          ELSE EXCLUDED.reservation_note
        END;
  RETURN jsonb_build_object(
    'success', true,
    'reservations_enabled', COALESCE(p_enabled, false)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.request_reservation(
  p_location_id uuid,
  p_vehicle_type vehicle_type,
  p_plate text,
  p_started_at timestamptz,
  p_end_at timestamptz,
  p_vehicle_id uuid DEFAULT NULL,
  p_save_nickname text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_choice jsonb;
  v_check jsonb;
  v_type vehicle_type;
  v_session uuid;
  v_operator uuid;
  v_name text;
  v_note text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;
  v_choice := reservation_vehicle(p_vehicle_id, p_vehicle_type, p_plate, p_save_nickname);
  IF v_choice ? 'error' THEN
    RETURN v_choice;
  END IF;
  v_type := (v_choice->>'vehicle_type')::vehicle_type;
  v_check := reservation_check(
    p_location_id, v_type, v_choice->>'plate', p_started_at, p_end_at, true
  );
  IF v_check ? 'error' THEN
    RETURN v_check;
  END IF;

  SELECT operator_id, name INTO v_operator, v_name FROM locations WHERE id = p_location_id;
  SELECT NULLIF(btrim(COALESCE(reservation_note, '')), '')
    INTO v_note
    FROM location_policies
   WHERE location_id = p_location_id;

  INSERT INTO parking_sessions (
    location_id, area_id, driver_id, plate, vehicle_type,
    started_at, scheduled_end_at, billed_end_at,
    status, approval_status, rate_auto, rate_snapshot
  ) VALUES (
    p_location_id, (v_check->>'area_id')::uuid, v_uid, v_check->>'plate', v_type,
    p_started_at, p_end_at, p_end_at,
    'active', 'pending', true, v_check->'price'
  ) RETURNING id INTO v_session;

  INSERT INTO folios (operator_id, location_id, session_id, status)
  VALUES (v_operator, p_location_id, v_session, 'open');

  INSERT INTO availability_events (location_id, area_id, change, actor)
  VALUES (p_location_id, (v_check->>'area_id')::uuid, 'reservation_requested', v_uid);

  INSERT INTO booking_events (session_id, from_status, to_status, action, actor)
  VALUES (v_session, NULL, 'pending', 'request_reservation', v_uid);

  PERFORM notify_session_staff(
    v_session,
    'reservation_request',
    'New reservation request',
    v_check->>'plate' || ' requested a reservation at ' || COALESCE(v_name, 'your listing')
  );
  PERFORM post_system_chat_event(
    p_location_id, v_uid, 'Reservation made', 'reservation_made', v_session
  );
  IF v_note IS NOT NULL THEN
    PERFORM post_system_chat_event(
      p_location_id, v_uid, v_note, 'reservation_note', v_session
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'session_id', v_session,
    'amount', v_check->'amount',
    'driver_note', v_note
  );
END;
$$;

REVOKE ALL ON FUNCTION public.set_reservation_requests(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_reservation_requests(uuid, boolean, text) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
