-- Staff may cancel a reservation only before the driver pays the reservation fee.
-- The driver may still cancel after payment. After payment the fee stays non-refundable.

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
  IF v_staff AND (v_s.payment_submitted_at IS NOT NULL OR v_s.payment_confirmed_at IS NOT NULL) THEN
    RETURN jsonb_build_object('error', 'fee_already_paid');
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

NOTIFY pgrst, 'reload schema';
