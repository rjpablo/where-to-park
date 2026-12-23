-- Confirm a submitted reservation payment automatically 5 minutes after proof
-- arrives, unless staff confirm or reject it first.

CREATE OR REPLACE FUNCTION public.apply_reservation_payment_confirmation(
  p_session_id uuid,
  p_actor uuid,
  p_automatic boolean DEFAULT false
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_s parking_sessions%ROWTYPE;
  v_minutes integer;
  v_name text;
BEGIN
  SELECT * INTO v_s FROM parking_sessions WHERE id = p_session_id FOR UPDATE;
  IF v_s.id IS NULL
     OR v_s.payment_submitted_at IS NULL
     OR v_s.payment_confirmed_at IS NOT NULL
     OR v_s.cancelled_at IS NOT NULL
     OR NOT COALESCE(v_s.is_reservation, false) THEN
    RETURN false;
  END IF;

  SELECT COALESCE(validity_minutes, 30) INTO v_minutes
    FROM location_policies WHERE location_id = v_s.location_id;
  v_minutes := COALESCE(v_minutes, 30);

  UPDATE parking_sessions
     SET payment_confirmed_at = now(),
         valid_until = now() + make_interval(mins => v_minutes),
         validity_reminder_sent_at = CASE WHEN v_minutes <= 5 THEN now() ELSE NULL END,
         is_reservation = true,
         updated_at = now()
   WHERE id = p_session_id;

  INSERT INTO booking_events (session_id, from_status, to_status, action, actor)
  VALUES (
    p_session_id,
    'payment_submitted',
    'payment_confirmed',
    CASE WHEN p_automatic THEN 'auto_confirm_reservation_payment' ELSE 'confirm_reservation_payment' END,
    p_actor
  );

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
      v_s.location_id,
      v_s.driver_id,
      CASE WHEN p_automatic THEN 'Payment confirmed automatically' ELSE 'Payment confirmed' END,
      'reservation_payment_confirmed',
      p_session_id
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

  IF p_automatic THEN
    PERFORM notify_session_staff(
      p_session_id,
      'fee_paid',
      'Payment confirmed automatically',
      COALESCE(v_s.plate, 'A reservation')
        || ' was confirmed automatically because the proof was not reviewed in time.'
    );
  END IF;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_reservation_payment_confirmation(uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_reservation_payment_confirmation(uuid, uuid, boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.confirm_reservation_payment(p_session_id uuid)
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
  IF v_s.payment_submitted_at IS NULL THEN
    RETURN jsonb_build_object('error', 'payment_required');
  END IF;
  IF v_s.payment_confirmed_at IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'payment_confirmed');
  END IF;
  IF v_s.cancelled_at IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'session_not_active');
  END IF;
  IF NOT apply_reservation_payment_confirmation(p_session_id, v_uid, false) THEN
    RETURN jsonb_build_object('error', 'session_not_active');
  END IF;
  RETURN jsonb_build_object('success', true, 'session_id', p_session_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_reservation_payment(p_session_id uuid)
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
  IF v_s.cancelled_at IS NOT NULL OR NOT COALESCE(v_s.is_reservation, false) THEN
    RETURN jsonb_build_object('error', 'session_not_active');
  END IF;

  DELETE FROM payments p
   USING payment_receipts r
   WHERE r.payment_id = p.id
     AND r.session_id = p_session_id;

  SELECT COALESCE(unpaid_cancel_minutes, 5) INTO v_minutes
    FROM location_policies WHERE location_id = v_s.location_id;
  v_minutes := COALESCE(v_minutes, 5);

  UPDATE parking_sessions
     SET payment_submitted_at = NULL,
         payment_due_at = CASE
           WHEN payment_due_at IS NULL OR payment_due_at < now()
             THEN now() + make_interval(mins => v_minutes)
           ELSE payment_due_at
         END,
         unpaid_reminder_sent_at = NULL,
         updated_at = now()
   WHERE id = p_session_id;

  INSERT INTO booking_events (session_id, from_status, to_status, action, actor)
  VALUES (p_session_id, 'payment_submitted', 'approved', 'reject_reservation_payment', v_uid);

  IF v_s.driver_id IS NOT NULL THEN
    SELECT name INTO v_name FROM locations WHERE id = v_s.location_id;
    INSERT INTO notifications (recipient_id, type, title, body, ref_type, ref_id, data)
    VALUES (
      v_s.driver_id, 'reservation_decision', 'Payment proof rejected',
      'The listing rejected the payment proof for your reservation at '
        || COALESCE(v_name, 'the listing') || '. Submit proof again.',
      'session', p_session_id,
      jsonb_build_object('location_id', v_s.location_id, 'audience', 'driver')
    );
    PERFORM post_system_chat_event(
      v_s.location_id, v_s.driver_id, 'Payment proof rejected',
      'reservation_payment_rejected', p_session_id
    );
  END IF;
  RETURN jsonb_build_object('success', true, 'session_id', p_session_id);
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_reservation_payment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_reservation_payment(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.reject_reservation_payment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reject_reservation_payment(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.expire_reservations()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  n integer := 0;
  r parking_sessions%ROWTYPE;
  v_name text;
BEGIN
  FOR r IN
    SELECT * FROM parking_sessions
     WHERE COALESCE(is_reservation, false)
       AND cancelled_at IS NULL
       AND status IN ('active', 'overdue')
       AND approval_status = 'approved'
       AND payment_submitted_at IS NULL
       AND payment_due_at IS NOT NULL
       AND payment_due_at <= now() + interval '5 minutes'
       AND payment_due_at > now()
       AND unpaid_reminder_sent_at IS NULL
  LOOP
    UPDATE parking_sessions SET unpaid_reminder_sent_at = now() WHERE id = r.id;
    IF r.driver_id IS NOT NULL THEN
      SELECT name INTO v_name FROM locations WHERE id = r.location_id;
      INSERT INTO notifications (recipient_id, type, title, body, ref_type, ref_id, data)
      VALUES (
        r.driver_id, 'reservation_decision', 'Pay the reservation fee soon',
        'Your reservation at ' || COALESCE(v_name, 'the listing')
          || ' will be cancelled if the fee is not paid in time.',
        'session', r.id,
        jsonb_build_object('location_id', r.location_id, 'audience', 'driver')
      );
    END IF;
  END LOOP;

  FOR r IN
    SELECT * FROM parking_sessions
     WHERE COALESCE(is_reservation, false)
       AND cancelled_at IS NULL
       AND status IN ('active', 'overdue')
       AND payment_confirmed_at IS NOT NULL
       AND valid_until IS NOT NULL
       AND valid_until <= now() + interval '5 minutes'
       AND valid_until > now()
       AND validity_reminder_sent_at IS NULL
  LOOP
    UPDATE parking_sessions SET validity_reminder_sent_at = now() WHERE id = r.id;
    IF r.driver_id IS NOT NULL THEN
      SELECT name INTO v_name FROM locations WHERE id = r.location_id;
      INSERT INTO notifications (recipient_id, type, title, body, ref_type, ref_id, data)
      VALUES (
        r.driver_id, 'reservation_decision', 'Check in soon',
        'Your reservation at ' || COALESCE(v_name, 'the listing')
          || ' will be cancelled if it is not converted in time.',
        'session', r.id,
        jsonb_build_object('location_id', r.location_id, 'audience', 'driver')
      );
    END IF;
  END LOOP;

  FOR r IN
    SELECT * FROM parking_sessions
     WHERE COALESCE(is_reservation, false)
       AND cancelled_at IS NULL
       AND status IN ('active', 'overdue')
       AND payment_submitted_at IS NOT NULL
       AND payment_confirmed_at IS NULL
       AND payment_submitted_at <= now() - interval '5 minutes'
     FOR UPDATE
  LOOP
    IF apply_reservation_payment_confirmation(r.id, NULL, true) THEN
      n := n + 1;
    END IF;
  END LOOP;

  FOR r IN
    SELECT * FROM parking_sessions
     WHERE COALESCE(is_reservation, false)
       AND cancelled_at IS NULL
       AND status IN ('active', 'overdue')
       AND approval_status = 'approved'
       AND payment_submitted_at IS NULL
       AND payment_due_at IS NOT NULL
       AND payment_due_at <= now()
     FOR UPDATE
  LOOP
    PERFORM close_reservation(r.id, r.driver_id, 'Payment window ended', 'expire_unpaid_reservation', NULL);
    n := n + 1;
    SELECT name INTO v_name FROM locations WHERE id = r.location_id;
    IF r.driver_id IS NOT NULL THEN
      INSERT INTO notifications (recipient_id, type, title, body, ref_type, ref_id, data)
      VALUES (
        r.driver_id, 'reservation_decision', 'Reservation cancelled',
        'Your reservation at ' || COALESCE(v_name, 'the listing')
          || ' was cancelled because the fee was not paid in time.',
        'session', r.id,
        jsonb_build_object('location_id', r.location_id, 'audience', 'driver')
      );
      PERFORM post_system_chat_event(
        r.location_id, r.driver_id, 'Reservation cancelled: payment window ended',
        'reservation_unpaid_expired', r.id
      );
    END IF;
    PERFORM notify_session_staff(
      r.id, 'reservation_decision', 'Reservation cancelled',
      COALESCE(r.plate, 'A reservation') || ' was cancelled because the fee was not paid in time.'
    );
  END LOOP;

  FOR r IN
    SELECT * FROM parking_sessions
     WHERE COALESCE(is_reservation, false)
       AND cancelled_at IS NULL
       AND status IN ('active', 'overdue')
       AND payment_confirmed_at IS NOT NULL
       AND valid_until IS NOT NULL
       AND valid_until <= now()
     FOR UPDATE
  LOOP
    PERFORM close_reservation(r.id, r.driver_id, 'Reservation validity ended', 'expire_reservation_validity', NULL);
    n := n + 1;
    SELECT name INTO v_name FROM locations WHERE id = r.location_id;
    IF r.driver_id IS NOT NULL THEN
      INSERT INTO notifications (recipient_id, type, title, body, ref_type, ref_id, data)
      VALUES (
        r.driver_id, 'reservation_decision', 'Reservation cancelled',
        'Your reservation at ' || COALESCE(v_name, 'the listing')
          || ' was cancelled because it was not converted in time.',
        'session', r.id,
        jsonb_build_object('location_id', r.location_id, 'audience', 'driver')
      );
      PERFORM post_system_chat_event(
        r.location_id, r.driver_id, 'Reservation cancelled: validity ended',
        'reservation_validity_expired', r.id
      );
    END IF;
    PERFORM notify_session_staff(
      r.id, 'reservation_decision', 'Reservation cancelled',
      COALESCE(r.plate, 'A reservation') || ' was cancelled because it was not converted in time.'
    );
  END LOOP;

  RETURN n;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_reservations() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_reservations() TO service_role;

NOTIFY pgrst, 'reload schema';
