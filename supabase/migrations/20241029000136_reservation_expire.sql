-- Auto-cancel unpaid reservations and reservations past Valid until, with reminders.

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

SELECT cron.schedule('expire-reservations', '* * * * *', $cron$SELECT public.expire_reservations()$cron$);

NOTIFY pgrst, 'reload schema';
