-- Convert a confirmed reservation into a session.

CREATE OR REPLACE FUNCTION public.convert_reservation(p_session_id uuid)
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
  IF v_s.payment_confirmed_at IS NULL THEN
    RETURN jsonb_build_object('error', 'payment_required');
  END IF;
  IF v_s.cancelled_at IS NOT NULL AND v_s.auto_cancelled_at IS NULL THEN
    RETURN jsonb_build_object('error', 'session_not_active');
  END IF;
  IF v_s.cancelled_at IS NULL AND NOT COALESCE(v_s.is_reservation, false) THEN
    RETURN jsonb_build_object('error', 'already_started');
  END IF;

  IF v_s.cancelled_at IS NOT NULL THEN
    UPDATE folios SET status = 'open' WHERE session_id = p_session_id;
    UPDATE folio_charges SET voided_at = now()
     WHERE folio_id IN (SELECT id FROM folios WHERE session_id = p_session_id)
       AND type = 'parking_fee' AND voided_at IS NULL AND amount = 0;
  END IF;

  UPDATE parking_sessions
     SET is_reservation = false,
         started_at = now(),
         status = 'active',
         ended_at = NULL,
         ended_by = NULL,
         cancelled_at = NULL,
         cancelled_by = NULL,
         auto_cancelled_at = NULL,
         updated_at = now()
   WHERE id = p_session_id;

  INSERT INTO booking_events (session_id, from_status, to_status, action, actor)
  VALUES (p_session_id, v_s.status, 'active', 'convert_reservation', v_uid);

  IF v_s.driver_id IS NOT NULL THEN
    SELECT name INTO v_name FROM locations WHERE id = v_s.location_id;
    INSERT INTO notifications (recipient_id, type, title, body, ref_type, ref_id, data)
    VALUES (
      v_s.driver_id, 'reservation_decision', 'Reservation converted',
      'Your reservation at ' || COALESCE(v_name, 'the listing') || ' is now a session.',
      'session', p_session_id,
      jsonb_build_object('location_id', v_s.location_id, 'audience', 'driver')
    );
    PERFORM post_system_chat_event(
      v_s.location_id, v_s.driver_id, 'Reservation converted to a session',
      'reservation_converted', p_session_id
    );
  END IF;
  RETURN jsonb_build_object('success', true, 'session_id', p_session_id);
END;
$$;

REVOKE ALL ON FUNCTION public.convert_reservation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.convert_reservation(uuid) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
