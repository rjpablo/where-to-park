-- Approve for payment, reject, cancel, and close a reservation.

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
        || ' was approved. Pay the reservation fee within the payment window.',
      'session', p_session_id,
      jsonb_build_object('location_id', v_s.location_id, 'audience', 'driver')
    );
    PERFORM post_system_chat_event(
      v_s.location_id, v_s.driver_id, 'Reservation approved for payment',
      'reservation_approved', p_session_id
    );
    IF v_minutes <= 5 THEN
      INSERT INTO notifications (recipient_id, type, title, body, ref_type, ref_id, data)
      VALUES (
        v_s.driver_id, 'reservation_decision', 'Pay the reservation fee soon',
        'Your reservation at ' || COALESCE(v_name, 'the listing')
          || ' will be cancelled if the fee is not paid in time.',
        'session', p_session_id,
        jsonb_build_object('location_id', v_s.location_id, 'audience', 'driver')
      );
    END IF;
  END IF;
  RETURN jsonb_build_object('success', true, 'session_id', p_session_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.close_reservation(
  p_session_id uuid,
  p_uid uuid,
  p_reason text,
  p_action text,
  p_approval text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_status text;
BEGIN
  SELECT status INTO v_status FROM parking_sessions WHERE id = p_session_id;
  UPDATE folio_charges SET voided_at = now()
   WHERE folio_id IN (SELECT id FROM folios WHERE session_id = p_session_id)
     AND type = 'parking_fee' AND voided_at IS NULL;
  INSERT INTO folio_charges (folio_id, type, description, amount, added_by)
  SELECT id, 'parking_fee',
         CASE WHEN p_action = 'reject_reservation'
              THEN 'Parking fee (reservation rejected)'
              ELSE 'Parking fee (reservation cancelled)' END,
         0, p_uid
    FROM folios WHERE session_id = p_session_id;
  UPDATE parking_sessions
     SET status = 'ended', ended_at = now(), ended_by = p_uid,
         cancelled_at = now(), cancelled_by = p_uid,
         approval_status = COALESCE(p_approval, approval_status),
         auto_cancelled_at = CASE
           WHEN p_action IN ('expire_unpaid_reservation', 'expire_reservation_validity')
           THEN now() ELSE auto_cancelled_at END,
         override_reason = COALESCE(NULLIF(btrim(COALESCE(p_reason, '')), ''), override_reason)
   WHERE id = p_session_id;
  UPDATE folios SET status = 'settled' WHERE session_id = p_session_id;
  INSERT INTO booking_events (session_id, from_status, to_status, action, actor)
  VALUES (p_session_id, v_status, 'ended', p_action, p_uid);
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_reservation(p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_s parking_sessions%ROWTYPE;
  v_name text;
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
  PERFORM close_reservation(p_session_id, v_uid, NULL, 'reject_reservation', 'rejected');
  IF v_s.driver_id IS NOT NULL THEN
    SELECT name INTO v_name FROM locations WHERE id = v_s.location_id;
    INSERT INTO notifications (recipient_id, type, title, body, ref_type, ref_id, data)
    VALUES (
      v_s.driver_id, 'reservation_decision', 'Reservation rejected',
      'Your reservation at ' || COALESCE(v_name, 'the listing') || ' was rejected',
      'session', p_session_id,
      jsonb_build_object('location_id', v_s.location_id, 'audience', 'driver')
    );
    PERFORM post_system_chat_event(
      v_s.location_id, v_s.driver_id, 'Reservation rejected', 'reservation_rejected', p_session_id
    );
  END IF;
  RETURN jsonb_build_object('success', true, 'session_id', p_session_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.set_reservation_area(p_session_id uuid, p_area_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_s parking_sessions%ROWTYPE;
  v_area areas%ROWTYPE;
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
  IF v_s.cancelled_at IS NOT NULL OR v_s.status NOT IN ('active', 'overdue') THEN
    RETURN jsonb_build_object('error', 'session_not_active');
  END IF;
  IF NOT COALESCE(v_s.is_reservation, false) THEN
    RETURN jsonb_build_object('error', 'already_started');
  END IF;
  SELECT * INTO v_area FROM areas WHERE id = p_area_id AND location_id = v_s.location_id;
  IF v_area.id IS NULL THEN
    RETURN jsonb_build_object('error', 'area_not_found');
  END IF;
  IF NOT area_allows_vehicle(v_area.vehicle_types, v_s.vehicle_type) THEN
    RETURN jsonb_build_object('error', 'vehicle_not_allowed', 'area', v_area.name);
  END IF;
  UPDATE parking_sessions SET area_id = v_area.id, updated_at = now() WHERE id = p_session_id;
  INSERT INTO booking_events (session_id, action, actor, details)
  VALUES (p_session_id, 'set_reservation_area', v_uid, jsonb_build_object('area_id', v_area.id));
  RETURN jsonb_build_object('success', true, 'area_id', v_area.id, 'area_name', v_area.name);
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_reservation_session(p_session_id uuid, p_reason text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_s parking_sessions%ROWTYPE;
  v_staff boolean;
  v_name text;
BEGIN
  SELECT * INTO v_s FROM parking_sessions WHERE id = p_session_id FOR UPDATE;
  IF v_s.id IS NULL THEN
    RETURN jsonb_build_object('error', 'Session not found');
  END IF;
  v_staff := can_work_location(v_s.location_id, v_uid);
  IF NOT v_staff AND v_s.driver_id IS DISTINCT FROM v_uid THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF v_s.status NOT IN ('active', 'overdue') OR v_s.cancelled_at IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'session_not_active');
  END IF;
  IF NOT COALESCE(v_s.is_reservation, false) THEN
    RETURN jsonb_build_object('error', 'already_started');
  END IF;
  IF v_s.approval_status = 'rejected' THEN
    RETURN jsonb_build_object('error', 'session_not_active');
  END IF;

  PERFORM close_reservation(p_session_id, v_uid, p_reason, 'cancel_reservation', NULL);

  SELECT name INTO v_name FROM locations WHERE id = v_s.location_id;
  IF v_s.driver_id IS NOT NULL THEN
    PERFORM post_system_chat_event(
      v_s.location_id, v_s.driver_id, 'Reservation cancelled', 'reservation_cancelled', p_session_id
    );
  END IF;
  IF v_staff AND v_s.driver_id IS NOT NULL AND v_s.driver_id IS DISTINCT FROM v_uid THEN
    INSERT INTO notifications (recipient_id, type, title, body, ref_type, ref_id, data)
    VALUES (
      v_s.driver_id, 'reservation_decision', 'Reservation cancelled',
      'Your reservation at ' || COALESCE(v_name, 'the listing') || ' was cancelled',
      'session', p_session_id,
      jsonb_build_object('location_id', v_s.location_id, 'audience', 'driver')
    );
  ELSIF NOT v_staff THEN
    PERFORM notify_session_staff(
      p_session_id,
      'reservation_decision',
      'Reservation cancelled',
      COALESCE(v_s.plate, 'A driver') || ' cancelled a reservation at ' || COALESCE(v_name, 'your listing')
    );
  END IF;
  RETURN jsonb_build_object('success', true, 'session_id', p_session_id);
END;
$$;

REVOKE ALL ON FUNCTION public.close_reservation(uuid, uuid, text, text, text) FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
