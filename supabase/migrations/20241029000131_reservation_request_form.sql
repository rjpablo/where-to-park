-- ASAP start, optional End, and reservation fee on request and quote.

DROP FUNCTION IF EXISTS public.reservation_check(uuid, vehicle_type, text, timestamptz, timestamptz, boolean);
CREATE FUNCTION public.reservation_check(
  p_location_id uuid,
  p_vehicle_type vehicle_type,
  p_plate text,
  p_started_at timestamptz,
  p_end_at timestamptz,
  p_require_enabled boolean,
  p_start_asap boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_plate text := upper(btrim(COALESCE(p_plate, '')));
  v_err text;
  v_area uuid;
  v_price jsonb;
  v_end_required boolean;
  v_fee numeric;
  v_start timestamptz := CASE WHEN COALESCE(p_start_asap, false) THEN now() ELSE p_started_at END;
  v_rate rates%ROWTYPE;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM locations WHERE id = p_location_id AND deleted_at IS NULL
  ) THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF p_require_enabled AND NOT COALESCE(
    (SELECT reservations_enabled FROM location_policies WHERE location_id = p_location_id),
    false
  ) THEN
    RETURN jsonb_build_object('error', 'reservations_disabled');
  END IF;
  IF v_start IS NULL THEN
    RETURN jsonb_build_object('error', 'start_required');
  END IF;
  IF NOT COALESCE(p_start_asap, false) AND v_start <= now() THEN
    RETURN jsonb_build_object('error', 'start_not_future');
  END IF;
  SELECT COALESCE(reservation_end_required, false), reservation_fee
    INTO v_end_required, v_fee
    FROM location_policies WHERE location_id = p_location_id;
  IF p_end_at IS NULL AND COALESCE(v_end_required, false) THEN
    RETURN jsonb_build_object('error', 'end_required');
  END IF;
  v_area := reservation_area_id(p_location_id, p_vehicle_type);
  IF v_area IS NULL THEN
    RETURN jsonb_build_object('error', 'no_area');
  END IF;
  v_err := walk_in_input_error(p_location_id, p_vehicle_type, v_plate, v_start, p_end_at, NULL, v_area);
  IF v_err IS NOT NULL THEN
    RETURN jsonb_build_object('error', v_err);
  END IF;
  IF p_end_at IS NOT NULL THEN
    v_price := session_price(p_location_id, p_vehicle_type, v_start, p_end_at, NULL, v_area);
    IF v_price ? 'error' THEN
      RETURN jsonb_build_object('error', 'no_applicable_rate');
    END IF;
  ELSE
    SELECT * INTO v_rate FROM rates
     WHERE id = walk_in_auto_rate(p_location_id, p_vehicle_type, v_start, v_area);
    IF v_rate.id IS NULL THEN
      RETURN jsonb_build_object('error', 'no_applicable_rate');
    END IF;
    v_price := jsonb_build_object(
      'amount', NULL,
      'rate_id', v_rate.id,
      'rate_name', v_rate.name,
      'rate_type', v_rate.rate_type,
      'hourly_amount', v_rate.hourly_amount,
      'daily_amount', v_rate.daily_amount,
      'monthly_amount', v_rate.monthly_amount
    );
  END IF;
  RETURN jsonb_build_object(
    'plate', v_plate,
    'area_id', v_area,
    'started_at', v_start,
    'price', v_price,
    'amount', v_price->'amount',
    'reservation_fee', v_fee
  );
END;
$$;

DROP FUNCTION IF EXISTS public.reservation_quote(uuid, vehicle_type, timestamptz, timestamptz);
CREATE FUNCTION public.reservation_quote(
  p_location_id uuid,
  p_vehicle_type vehicle_type,
  p_started_at timestamptz,
  p_end_at timestamptz DEFAULT NULL,
  p_start_asap boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_check jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;
  v_check := reservation_check(
    p_location_id, p_vehicle_type, 'QUOTE', p_started_at, p_end_at, false, p_start_asap
  );
  IF v_check ? 'error' THEN
    RETURN v_check;
  END IF;
  RETURN jsonb_build_object(
    'success', true,
    'amount', v_check->'amount',
    'price', v_check->'price',
    'reservation_fee', v_check->'reservation_fee',
    'started_at', v_check->'started_at'
  );
END;
$$;

DROP FUNCTION IF EXISTS public.request_reservation(uuid, vehicle_type, text, timestamptz, timestamptz, uuid, text);
CREATE FUNCTION public.request_reservation(
  p_location_id uuid,
  p_vehicle_type vehicle_type,
  p_plate text,
  p_started_at timestamptz,
  p_end_at timestamptz,
  p_vehicle_id uuid DEFAULT NULL,
  p_save_nickname text DEFAULT NULL,
  p_start_asap boolean DEFAULT false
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
  v_start timestamptz;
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
    p_location_id, v_type, v_choice->>'plate', p_started_at, p_end_at, true, p_start_asap
  );
  IF v_check ? 'error' THEN
    RETURN v_check;
  END IF;
  v_start := (v_check->>'started_at')::timestamptz;

  SELECT operator_id, name INTO v_operator, v_name FROM locations WHERE id = p_location_id;
  SELECT NULLIF(btrim(COALESCE(reservation_note, '')), '')
    INTO v_note
    FROM location_policies
   WHERE location_id = p_location_id;

  INSERT INTO parking_sessions (
    location_id, area_id, driver_id, plate, vehicle_type,
    started_at, requested_start_at, scheduled_end_at, billed_end_at,
    status, approval_status, rate_auto, rate_snapshot,
    is_reservation, start_asap, reservation_fee
  ) VALUES (
    p_location_id, (v_check->>'area_id')::uuid, v_uid, v_check->>'plate', v_type,
    v_start, v_start, p_end_at, p_end_at,
    'active', 'pending', true, v_check->'price',
    true, COALESCE(p_start_asap, false), (v_check->>'reservation_fee')::numeric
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
    'reservation_fee', v_check->'reservation_fee',
    'driver_note', v_note
  );
END;
$$;

DROP FUNCTION IF EXISTS public.update_reservation_request(uuid, vehicle_type, text, timestamptz, timestamptz, uuid, text);
CREATE FUNCTION public.update_reservation_request(
  p_session_id uuid,
  p_vehicle_type vehicle_type,
  p_plate text,
  p_started_at timestamptz,
  p_end_at timestamptz,
  p_vehicle_id uuid DEFAULT NULL,
  p_save_nickname text DEFAULT NULL,
  p_start_asap boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_s parking_sessions%ROWTYPE;
  v_choice jsonb;
  v_check jsonb;
  v_type vehicle_type;
  v_start timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;
  SELECT * INTO v_s FROM parking_sessions WHERE id = p_session_id FOR UPDATE;
  IF v_s.id IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF v_s.driver_id IS DISTINCT FROM v_uid THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF v_s.approval_status IS DISTINCT FROM 'pending'
     OR v_s.cancelled_at IS NOT NULL
     OR v_s.status NOT IN ('active', 'overdue')
     OR NOT COALESCE(v_s.is_reservation, false) THEN
    RETURN jsonb_build_object('error', 'not_pending');
  END IF;
  v_choice := reservation_vehicle(p_vehicle_id, p_vehicle_type, p_plate, p_save_nickname);
  IF v_choice ? 'error' THEN
    RETURN v_choice;
  END IF;
  v_type := (v_choice->>'vehicle_type')::vehicle_type;
  v_check := reservation_check(
    v_s.location_id, v_type, v_choice->>'plate', p_started_at, p_end_at, false, p_start_asap
  );
  IF v_check ? 'error' THEN
    RETURN v_check;
  END IF;
  v_start := (v_check->>'started_at')::timestamptz;

  UPDATE parking_sessions
     SET vehicle_type = v_type,
         plate = v_check->>'plate',
         started_at = v_start,
         requested_start_at = v_start,
         start_asap = COALESCE(p_start_asap, false),
         scheduled_end_at = p_end_at,
         billed_end_at = p_end_at,
         area_id = (v_check->>'area_id')::uuid,
         rate_id = NULL,
         rate_auto = true,
         rate_snapshot = v_check->'price',
         reservation_fee = (v_check->>'reservation_fee')::numeric,
         updated_at = now()
   WHERE id = p_session_id;

  INSERT INTO booking_events (session_id, action, actor, details)
  VALUES (p_session_id, 'edit_reservation', v_uid, jsonb_build_object(
    'plate', v_check->>'plate', 'vehicle_type', v_type,
    'started_at', v_start, 'end_at', p_end_at
  ));
  PERFORM post_system_chat_event(
    v_s.location_id, v_uid, 'Reservation updated', 'reservation_updated', p_session_id
  );

  RETURN jsonb_build_object('success', true, 'session_id', p_session_id, 'amount', v_check->'amount');
END;
$$;

CREATE OR REPLACE FUNCTION public.session_parking_quote(p_session_id uuid)
RETURNS numeric
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_s parking_sessions%ROWTYPE;
  v_q jsonb;
BEGIN
  SELECT * INTO v_s FROM parking_sessions WHERE id = p_session_id;
  IF NOT FOUND THEN
    RETURN 0;
  END IF;
  IF COALESCE(v_s.is_reservation, false) AND v_s.scheduled_end_at IS NULL THEN
    RETURN 0;
  END IF;
  v_q := session_price(v_s.location_id, v_s.vehicle_type, v_s.started_at,
    COALESCE(v_s.billed_end_at, v_s.scheduled_end_at, v_s.ended_at, now()),
    CASE WHEN v_s.rate_auto THEN NULL ELSE v_s.rate_id END, v_s.area_id);
  RETURN COALESCE(NULLIF(v_q->>'amount', '')::numeric, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.reservation_check(uuid, vehicle_type, text, timestamptz, timestamptz, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reservation_check(uuid, vehicle_type, text, timestamptz, timestamptz, boolean, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reservation_quote(uuid, vehicle_type, timestamptz, timestamptz, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reservation_quote(uuid, vehicle_type, timestamptz, timestamptz, boolean) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.request_reservation(uuid, vehicle_type, text, timestamptz, timestamptz, uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_reservation(uuid, vehicle_type, text, timestamptz, timestamptz, uuid, text, boolean) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.update_reservation_request(uuid, vehicle_type, text, timestamptz, timestamptz, uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_reservation_request(uuid, vehicle_type, text, timestamptz, timestamptz, uuid, text, boolean) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
