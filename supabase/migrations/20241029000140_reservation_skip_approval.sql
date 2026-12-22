-- Owners may skip approval so the payment window starts at request.
-- A cancelled reservation cannot take a driver payment.
-- Convert of an auto-cancelled reservation still needs a confirmed fee.

ALTER TABLE public.location_policies
  ADD COLUMN IF NOT EXISTS reservation_skip_approval boolean NOT NULL DEFAULT false;

DROP FUNCTION IF EXISTS public.set_reservation_requests(uuid, boolean, text, numeric, integer, integer, boolean);
CREATE FUNCTION public.set_reservation_requests(
  p_location_id uuid,
  p_enabled boolean,
  p_note text DEFAULT NULL,
  p_fee numeric DEFAULT NULL,
  p_unpaid_cancel_minutes integer DEFAULT NULL,
  p_validity_minutes integer DEFAULT NULL,
  p_end_required boolean DEFAULT NULL,
  p_skip_approval boolean DEFAULT NULL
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
  v_free boolean;
  v_fee numeric;
  v_unpaid integer;
  v_valid integer;
  v_end boolean;
  v_skip boolean;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;
  SELECT operator_id, is_free INTO v_operator, v_free
    FROM locations WHERE id = p_location_id AND deleted_at IS NULL;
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
  SELECT reservation_fee, unpaid_cancel_minutes, validity_minutes, reservation_end_required,
         reservation_skip_approval
    INTO v_fee, v_unpaid, v_valid, v_end, v_skip
    FROM location_policies WHERE location_id = p_location_id;
  IF p_fee IS NOT NULL THEN
    v_fee := p_fee;
  END IF;
  IF p_unpaid_cancel_minutes IS NOT NULL THEN
    v_unpaid := p_unpaid_cancel_minutes;
  END IF;
  IF p_validity_minutes IS NOT NULL THEN
    v_valid := p_validity_minutes;
  END IF;
  IF p_end_required IS NOT NULL THEN
    v_end := p_end_required;
  END IF;
  IF p_skip_approval IS NOT NULL THEN
    v_skip := p_skip_approval;
  END IF;
  v_unpaid := COALESCE(v_unpaid, 5);
  v_valid := COALESCE(v_valid, 30);
  v_end := COALESCE(v_end, false);
  v_skip := COALESCE(v_skip, false);
  IF COALESCE(p_enabled, false) THEN
    IF COALESCE(v_free, false) THEN
      RETURN jsonb_build_object('error', 'free_no_reservations');
    END IF;
    IF v_fee IS NULL OR v_fee < 1 OR v_fee <> trunc(v_fee) THEN
      RETURN jsonb_build_object('error', 'reservation_fee_required');
    END IF;
    IF v_unpaid < 1 OR v_valid < 1 THEN
      RETURN jsonb_build_object('error', 'reservation_window_invalid');
    END IF;
  END IF;
  INSERT INTO location_policies (
    location_id, reservations_enabled, reservation_note, reservation_fee,
    unpaid_cancel_minutes, validity_minutes, reservation_end_required,
    reservation_skip_approval
  ) VALUES (
    p_location_id,
    COALESCE(p_enabled, false),
    CASE WHEN p_note IS NULL THEN NULL ELSE v_note END,
    v_fee, v_unpaid, v_valid, v_end, v_skip
  )
  ON CONFLICT (location_id) DO UPDATE
    SET reservations_enabled = EXCLUDED.reservations_enabled,
        reservation_note = CASE
          WHEN p_note IS NULL THEN location_policies.reservation_note
          ELSE EXCLUDED.reservation_note
        END,
        reservation_fee = COALESCE(EXCLUDED.reservation_fee, location_policies.reservation_fee),
        unpaid_cancel_minutes = EXCLUDED.unpaid_cancel_minutes,
        validity_minutes = EXCLUDED.validity_minutes,
        reservation_end_required = EXCLUDED.reservation_end_required,
        reservation_skip_approval = EXCLUDED.reservation_skip_approval;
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
        || ' is ready for payment. Pay the reservation fee within the payment window.',
      'session', v_session,
      jsonb_build_object('location_id', p_location_id, 'audience', 'driver')
    );
    PERFORM post_system_chat_event(
      p_location_id, v_uid, 'Reservation approved for payment',
      'reservation_approved', v_session
    );
    IF v_minutes <= 5 THEN
      INSERT INTO notifications (recipient_id, type, title, body, ref_type, ref_id, data)
      VALUES (
        v_uid, 'reservation_decision', 'Pay the reservation fee soon',
        'Your reservation at ' || COALESCE(v_name, 'the listing')
          || ' will be cancelled if the fee is not paid in time.',
        'session', v_session,
        jsonb_build_object('location_id', p_location_id, 'audience', 'driver')
      );
    END IF;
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

CREATE OR REPLACE FUNCTION public.submit_reservation_payment(
  p_session_id uuid,
  p_filename text,
  p_content_type text DEFAULT 'image/jpeg'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_s parking_sessions%ROWTYPE;
  v_folio uuid;
  v_payment uuid;
  v_path text;
  v_name text;
  v_fee numeric;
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
  IF v_s.approval_status IS DISTINCT FROM 'approved' THEN
    RETURN jsonb_build_object('error', 'not_approved');
  END IF;
  IF v_s.payment_confirmed_at IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'payment_confirmed');
  END IF;
  IF v_s.cancelled_at IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'session_not_active');
  END IF;
  IF NOT COALESCE(v_s.is_reservation, false) THEN
    RETURN jsonb_build_object('error', 'already_started');
  END IF;
  IF v_s.payment_submitted_at IS NULL
     AND v_s.payment_due_at IS NOT NULL
     AND v_s.payment_due_at < now() THEN
    RETURN jsonb_build_object('error', 'payment_window_closed');
  END IF;
  v_fee := COALESCE(v_s.reservation_fee, 0);
  IF v_fee < 1 THEN
    RETURN jsonb_build_object('error', 'reservation_fee_required');
  END IF;
  v_path := p_session_id::text || '/' || regexp_replace(COALESCE(p_filename, 'receipt.jpg'), '[^A-Za-z0-9._-]', '_', 'g');

  SELECT id INTO v_folio FROM folios WHERE session_id = p_session_id LIMIT 1;
  IF v_folio IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM folio_charges
     WHERE folio_id = v_folio AND type = 'reservation_fee' AND voided_at IS NULL
  ) THEN
    INSERT INTO folio_charges (folio_id, type, description, amount, added_by)
    VALUES (v_folio, 'reservation_fee', 'Reservation fee', v_fee, v_uid);
  END IF;

  SELECT p.id INTO v_payment
    FROM payments p
    JOIN payment_receipts r ON r.payment_id = p.id
   WHERE r.session_id = p_session_id
   LIMIT 1;
  IF v_payment IS NULL THEN
    INSERT INTO payments (folio_id, direction, amount, method, source, recorded_by, received_at, note)
    VALUES (v_folio, 'payment', v_fee, 'other', 'driver', v_uid, now(), 'Reservation fee')
    RETURNING id INTO v_payment;
    INSERT INTO payment_receipts (payment_id, session_id, storage_path, uploaded_by)
    VALUES (v_payment, p_session_id, v_path, v_uid);
  ELSE
    UPDATE payment_receipts
       SET storage_path = v_path, uploaded_by = v_uid, updated_at = now()
     WHERE payment_id = v_payment;
  END IF;

  UPDATE parking_sessions
     SET payment_submitted_at = COALESCE(payment_submitted_at, now()),
         updated_at = now()
   WHERE id = p_session_id;

  SELECT name INTO v_name FROM locations WHERE id = v_s.location_id;
  PERFORM notify_session_staff(
    p_session_id,
    'fee_paid',
    'Reservation payment submitted',
    COALESCE(v_s.plate, 'A driver') || ' submitted payment for a reservation at '
      || COALESCE(v_name, 'your listing')
  );
  PERFORM post_system_chat_event(
    v_s.location_id, v_uid, 'Payment proof submitted', 'reservation_payment_submitted', p_session_id
  );
  RETURN jsonb_build_object('success', true, 'session_id', p_session_id, 'path', v_path);
END;
$$;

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
  IF v_s.cancelled_at IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'session_not_active');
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

REVOKE ALL ON FUNCTION public.confirm_reservation_payment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_reservation_payment(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.set_reservation_requests(uuid, boolean, text, numeric, integer, integer, boolean, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_reservation_requests(uuid, boolean, text, numeric, integer, integer, boolean, boolean) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.request_reservation(uuid, vehicle_type, text, timestamptz, timestamptz, uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_reservation(uuid, vehicle_type, text, timestamptz, timestamptz, uuid, text, boolean) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.submit_reservation_payment(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_reservation_payment(uuid, text, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.convert_reservation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.convert_reservation(uuid) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
