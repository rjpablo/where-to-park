-- Confirm payment and extend Valid until.

CREATE OR REPLACE FUNCTION public.confirm_reservation_payment(p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_s parking_sessions%ROWTYPE;
  v_minutes integer;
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
  IF v_s.payment_submitted_at IS NULL THEN
    RETURN jsonb_build_object('error', 'payment_required');
  END IF;
  IF v_s.payment_confirmed_at IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'payment_confirmed');
  END IF;
  IF v_s.cancelled_at IS NOT NULL AND v_s.auto_cancelled_at IS NULL THEN
    RETURN jsonb_build_object('error', 'session_not_active');
  END IF;
  SELECT COALESCE(validity_minutes, 30) INTO v_minutes
    FROM location_policies WHERE location_id = v_s.location_id;
  v_minutes := COALESCE(v_minutes, 30);

  IF v_s.cancelled_at IS NOT NULL THEN
    UPDATE parking_sessions
       SET status = 'active', ended_at = NULL, ended_by = NULL,
           cancelled_at = NULL, cancelled_by = NULL
     WHERE id = p_session_id;
    UPDATE folios SET status = 'open' WHERE session_id = p_session_id;
  END IF;

  UPDATE parking_sessions
     SET payment_confirmed_at = now(),
         valid_until = now() + make_interval(mins => v_minutes),
         validity_reminder_sent_at = CASE WHEN v_minutes <= 5 THEN now() ELSE NULL END,
         auto_cancelled_at = NULL,
         is_reservation = true,
         updated_at = now()
   WHERE id = p_session_id;

  IF v_s.driver_id IS NOT NULL THEN
    SELECT name INTO v_name FROM locations WHERE id = v_s.location_id;
    INSERT INTO notifications (recipient_id, type, title, body, ref_type, ref_id, data)
    VALUES (
      v_s.driver_id, 'reservation_decision', 'Reservation payment confirmed',
      'Check in before the reservation at ' || COALESCE(v_name, 'the listing')
        || ' expires, or it will be cancelled.',
      'session', p_session_id,
      jsonb_build_object('location_id', v_s.location_id, 'audience', 'driver')
    );
    PERFORM post_system_chat_event(
      v_s.location_id, v_s.driver_id, 'Payment confirmed', 'reservation_payment_confirmed', p_session_id
    );
    IF v_minutes <= 5 THEN
      INSERT INTO notifications (recipient_id, type, title, body, ref_type, ref_id, data)
      VALUES (
        v_s.driver_id, 'reservation_decision', 'Check in soon',
        'Your reservation at ' || COALESCE(v_name, 'the listing')
          || ' will be cancelled if it is not converted in time.',
        'session', p_session_id,
        jsonb_build_object('location_id', v_s.location_id, 'audience', 'driver')
      );
    END IF;
  END IF;
  RETURN jsonb_build_object('success', true, 'session_id', p_session_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.extend_reservation_validity(
  p_session_id uuid,
  p_valid_until timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_s parking_sessions%ROWTYPE;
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
  IF v_s.payment_confirmed_at IS NULL OR v_s.valid_until IS NULL THEN
    RETURN jsonb_build_object('error', 'payment_required');
  END IF;
  IF NOT COALESCE(v_s.is_reservation, false) OR v_s.cancelled_at IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'session_not_active');
  END IF;
  IF p_valid_until IS NULL OR p_valid_until <= v_s.valid_until THEN
    RETURN jsonb_build_object('error', 'valid_until_not_extended');
  END IF;
  UPDATE parking_sessions
     SET valid_until = p_valid_until,
         validity_reminder_sent_at = NULL,
         updated_at = now()
   WHERE id = p_session_id;
  IF v_s.driver_id IS NOT NULL THEN
    PERFORM post_system_chat_event(
      v_s.location_id, v_s.driver_id, 'Reservation validity extended',
      'reservation_validity_extended', p_session_id
    );
  END IF;
  RETURN jsonb_build_object('success', true, 'valid_until', p_valid_until);
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_reservation_payment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_reservation_payment(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.extend_reservation_validity(uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.extend_reservation_validity(uuid, timestamptz) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
