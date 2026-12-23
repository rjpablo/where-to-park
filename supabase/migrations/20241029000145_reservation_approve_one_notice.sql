-- When a reservation is approved for payment, the driver gets one notification.
-- If the unpaid window is 5 minutes or less, that same notice also says the
-- stay will be cancelled if the fee is not paid in time.

CREATE OR REPLACE FUNCTION public.approve_reservation(p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_s parking_sessions%ROWTYPE;
  v_conflict jsonb;
  v_name text;
  v_minutes integer;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;
  SELECT * INTO v_s FROM parking_sessions WHERE id = p_session_id FOR UPDATE;
  IF v_s.id IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF NOT can_work_location(v_s.location_id, v_uid) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF v_s.approval_status IS DISTINCT FROM 'pending'
     OR v_s.cancelled_at IS NOT NULL
     OR NOT COALESCE(v_s.is_reservation, false) THEN
    RETURN jsonb_build_object('error', 'not_pending');
  END IF;
  v_conflict := reservation_same_plate_conflict(
    v_s.location_id, v_s.plate, v_s.started_at, v_s.scheduled_end_at, v_s.id
  );
  IF v_conflict IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'same_plate_overlap', 'plate', v_conflict->>'plate');
  END IF;
  SELECT COALESCE(unpaid_cancel_minutes, 5) INTO v_minutes
    FROM location_policies WHERE location_id = v_s.location_id;
  v_minutes := COALESCE(v_minutes, 5);

  UPDATE parking_sessions
     SET approval_status = 'approved',
         payment_due_at = now() + make_interval(mins => v_minutes),
         unpaid_reminder_sent_at = CASE WHEN v_minutes <= 5 THEN now() ELSE unpaid_reminder_sent_at END,
         updated_at = now()
   WHERE id = p_session_id;
  INSERT INTO booking_events (session_id, from_status, to_status, action, actor)
  VALUES (p_session_id, 'pending', 'approved', 'approve_reservation', v_uid);

  IF v_s.driver_id IS NOT NULL THEN
    SELECT name INTO v_name FROM locations WHERE id = v_s.location_id;
    INSERT INTO notifications (recipient_id, type, title, body, ref_type, ref_id, data)
    VALUES (
      v_s.driver_id, 'reservation_decision', 'Reservation approved for payment',
      'Your reservation at ' || COALESCE(v_name, 'the listing')
        || ' was approved. Pay the reservation fee within the payment window.'
        || CASE WHEN v_minutes <= 5
                THEN ' It will be cancelled if the fee is not paid in time.'
                ELSE '' END,
      'session', p_session_id,
      jsonb_build_object('location_id', v_s.location_id, 'audience', 'driver')
    );
    PERFORM post_system_chat_event(
      v_s.location_id, v_s.driver_id, 'Reservation approved for payment',
      'reservation_approved', p_session_id
    );
  END IF;
  RETURN jsonb_build_object('success', true, 'session_id', p_session_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.request_reservation(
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
  v_skip boolean;
  v_minutes integer;
  v_conflict jsonb;
  v_approval text;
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
  SELECT NULLIF(btrim(COALESCE(reservation_note, '')), ''),
         COALESCE(reservation_skip_approval, false),
         COALESCE(unpaid_cancel_minutes, 5)
    INTO v_note, v_skip, v_minutes
    FROM location_policies
   WHERE location_id = p_location_id;
  v_skip := COALESCE(v_skip, false);
  v_minutes := COALESCE(v_minutes, 5);
  v_approval := CASE WHEN v_skip THEN 'approved' ELSE 'pending' END;

  IF v_skip THEN
    v_conflict := reservation_same_plate_conflict(
      p_location_id, v_check->>'plate', v_start, p_end_at, NULL
    );
    IF v_conflict IS NOT NULL THEN
      RETURN jsonb_build_object('error', 'same_plate_overlap', 'plate', v_conflict->>'plate');
    END IF;
  END IF;

  INSERT INTO parking_sessions (
    location_id, area_id, driver_id, plate, vehicle_type,
    started_at, requested_start_at, scheduled_end_at, billed_end_at,
    status, approval_status, rate_auto, rate_snapshot,
    is_reservation, start_asap, reservation_fee, payment_due_at,
    unpaid_reminder_sent_at
  ) VALUES (
    p_location_id, (v_check->>'area_id')::uuid, v_uid, v_check->>'plate', v_type,
    v_start, v_start, p_end_at, p_end_at,
    'active', v_approval, true, v_check->'price',
    true, COALESCE(p_start_asap, false), (v_check->>'reservation_fee')::numeric,
    CASE WHEN v_skip THEN now() + make_interval(mins => v_minutes) ELSE NULL END,
    CASE WHEN v_skip AND v_minutes <= 5 THEN now() ELSE NULL END
  ) RETURNING id INTO v_session;

  INSERT INTO folios (operator_id, location_id, session_id, status)
  VALUES (v_operator, p_location_id, v_session, 'open');

  INSERT INTO availability_events (location_id, area_id, change, actor)
  VALUES (p_location_id, (v_check->>'area_id')::uuid, 'reservation_requested', v_uid);

  INSERT INTO booking_events (session_id, from_status, to_status, action, actor)
  VALUES (v_session, NULL, v_approval, 'request_reservation', v_uid);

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
  IF v_skip THEN
    INSERT INTO notifications (recipient_id, type, title, body, ref_type, ref_id, data)
    VALUES (
      v_uid, 'reservation_decision', 'Pay the reservation fee',
      'Your reservation at ' || COALESCE(v_name, 'the listing')
        || ' is ready for payment. Pay the reservation fee within the payment window.'
        || CASE WHEN v_minutes <= 5
                THEN ' It will be cancelled if the fee is not paid in time.'
                ELSE '' END,
      'session', v_session,
      jsonb_build_object('location_id', p_location_id, 'audience', 'driver')
    );
    PERFORM post_system_chat_event(
      p_location_id, v_uid, 'Reservation approved for payment',
      'reservation_approved', v_session
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'session_id', v_session,
    'amount', v_check->'amount',
    'reservation_fee', v_check->'reservation_fee',
    'driver_note', v_note,
    'approval_status', v_approval
  );
END;
$$;

NOTIFY pgrst, 'reload schema';
