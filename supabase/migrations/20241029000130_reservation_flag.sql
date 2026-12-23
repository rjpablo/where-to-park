-- Treat reservation vs session by is_reservation, not started_at.

CREATE OR REPLACE FUNCTION public.area_occupied_spaces(p_area_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)::int FROM parking_sessions s
   WHERE s.area_id = p_area_id
     AND s.status IN ('active', 'overdue')
     AND s.started_at <= now()
     AND NOT COALESCE(s.is_reservation, false);
$$;

CREATE OR REPLACE FUNCTION public.refresh_overdue()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  n integer := 0;
  r record;
BEGIN
  FOR r IN
    UPDATE parking_sessions
    SET status = 'overdue',
        overdue_minutes = GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NOW() - scheduled_end_at)) / 60))
    WHERE status = 'active'
      AND scheduled_end_at IS NOT NULL
      AND scheduled_end_at < NOW()
      AND NOT COALESCE(is_reservation, false)
    RETURNING id, plate
  LOOP
    n := n + 1;
    PERFORM notify_session_staff(
      r.id,
      'scheduled_end',
      'Scheduled end reached',
      COALESCE(r.plate, 'Session') || ' is overdue'
    );
  END LOOP;
  RETURN n;
END;
$$;

CREATE OR REPLACE FUNCTION public.reservation_same_plate_conflict(
  p_location_id uuid,
  p_plate text,
  p_start timestamptz,
  p_end timestamptz,
  p_except uuid
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object('session_id', s.id, 'plate', s.plate, 'started_at', s.started_at)
    FROM parking_sessions s
   WHERE s.location_id = p_location_id
     AND s.id IS DISTINCT FROM p_except
     AND s.cancelled_at IS NULL
     AND s.status IN ('active', 'overdue')
     AND COALESCE(s.is_reservation, false)
     AND plate_key(s.plate) = plate_key(p_plate)
     AND plate_key(p_plate) <> ''
     AND s.started_at < COALESCE(p_end, 'infinity'::timestamptz)
     AND p_start < COALESCE(s.scheduled_end_at, 'infinity'::timestamptz)
   ORDER BY s.started_at
   LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.add_session_fee(
  p_session_id uuid,
  p_description text,
  p_amount numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_s parking_sessions%ROWTYPE;
  v_folio_id uuid;
  v_charge_id uuid;
  v_name text := btrim(COALESCE(p_description, ''));
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;
  IF v_name = '' THEN
    RETURN jsonb_build_object('error', 'name_required');
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN jsonb_build_object('error', 'amount_required');
  END IF;
  SELECT * INTO v_s FROM parking_sessions WHERE id = p_session_id FOR UPDATE;
  IF v_s.id IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF NOT can_work_location(v_s.location_id, v_uid) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF v_s.status NOT IN ('active', 'overdue') THEN
    RETURN jsonb_build_object('error', 'session_closed');
  END IF;
  IF COALESCE(v_s.is_reservation, false) AND v_s.approval_status = 'pending' THEN
    RETURN jsonb_build_object('error', 'not_approved');
  END IF;
  SELECT id INTO v_folio_id FROM folios WHERE session_id = p_session_id AND status = 'open';
  IF v_folio_id IS NULL THEN
    RETURN jsonb_build_object('error', 'folio_not_open');
  END IF;
  INSERT INTO folio_charges (folio_id, type, fee_preset_id, description, amount, added_by)
  VALUES (v_folio_id, 'additional_fee', NULL, v_name, p_amount, v_uid)
  RETURNING id INTO v_charge_id;
  RETURN jsonb_build_object(
    'success', true,
    'charge_id', v_charge_id,
    'description', v_name,
    'amount', p_amount
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.active_plate_conflict(p_location_id uuid, p_plate text, p_exclude uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
           'error', 'plate_active',
           'session_id', s.id,
           'plate', s.plate,
           'started_at', s.started_at)
    FROM parking_sessions s
   WHERE s.location_id = p_location_id
     AND s.status IN ('active', 'overdue')
     AND s.started_at <= now()
     AND NOT COALESCE(s.is_reservation, false)
     AND plate_key(s.plate) = plate_key(p_plate)
     AND plate_key(p_plate) <> ''
     AND (p_exclude IS NULL OR s.id <> p_exclude)
   ORDER BY s.started_at DESC
   LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.end_session(p_session_id uuid, p_cash_amount numeric DEFAULT NULL::numeric, p_waive_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_session parking_sessions%ROWTYPE;
  v_folio record;
  v_b jsonb;
  v_cash numeric := CASE WHEN p_cash_amount > 0 THEN p_cash_amount ELSE 0 END;
  v_balance numeric;
  v_role text;
  v_staff_can_waive boolean;
  v_notify jsonb;
BEGIN
  SELECT * INTO v_session FROM parking_sessions WHERE id = p_session_id FOR UPDATE;
  IF v_session.id IS NULL THEN
    RETURN jsonb_build_object('error', 'Session not found');
  END IF;
  IF NOT can_work_location(v_session.location_id, v_uid) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF v_session.status NOT IN ('active', 'overdue') THEN
    RETURN jsonb_build_object('error', 'session_not_active');
  END IF;
  IF COALESCE(v_session.is_reservation, false) THEN
    RETURN jsonb_build_object('error', 'not_started');
  END IF;
  SELECT * INTO v_folio FROM folios WHERE session_id = p_session_id FOR UPDATE;
  IF v_folio.id IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  v_b := session_balance_parts(p_session_id);
  v_balance := (v_b->>'balance')::numeric - v_cash;

  IF v_balance > 0.01 THEN
    IF p_waive_note IS NULL OR btrim(p_waive_note) = '' THEN
      RETURN jsonb_build_object('error', 'balance_due', 'balance', v_balance);
    END IF;
    SELECT om.role::text, o.staff_can_waive INTO v_role, v_staff_can_waive
      FROM operator_members om JOIN operators o ON o.id = om.operator_id
     WHERE om.operator_id = v_folio.operator_id AND om.profile_id = v_uid LIMIT 1;
    IF NOT (v_role IN ('owner', 'manager') OR (v_role = 'staff' AND v_staff_can_waive)) THEN
      RETURN jsonb_build_object('error', 'waiver_not_allowed', 'balance', v_balance);
    END IF;
  END IF;

  UPDATE folio_charges SET voided_at = now()
   WHERE folio_id = v_folio.id AND type = 'parking_fee' AND voided_at IS NULL;
  INSERT INTO folio_charges (folio_id, type, description, amount, added_by)
  VALUES (v_folio.id, 'parking_fee', 'Parking fee', (v_b->>'parking')::numeric, v_uid);
  IF v_cash > 0 THEN
    INSERT INTO payments (folio_id, amount, method, source, recorded_by)
    VALUES (v_folio.id, v_cash, 'cash', 'staff', v_uid);
  END IF;
  IF v_balance > 0.01 THEN
    INSERT INTO folio_charges (folio_id, type, description, amount, note, added_by)
    VALUES (v_folio.id, 'waiver', 'Waived balance', -v_balance, btrim(p_waive_note), v_uid);
  END IF;

  UPDATE parking_sessions
     SET status = 'ended', ended_at = now(), ended_by = v_uid,
         billed_end_at = COALESCE(billed_end_at, scheduled_end_at, now())
   WHERE id = p_session_id;
  UPDATE folios SET status = 'settled' WHERE id = v_folio.id;

  INSERT INTO booking_events (session_id, from_status, to_status, action, actor)
  VALUES (p_session_id, v_session.status, 'ended', 'end_session', v_uid);

  v_notify := notify_session_staff(p_session_id, 'session_ended', 'Session ended',
    COALESCE(v_session.plate, 'Session') || ' was closed');

  RETURN jsonb_build_object(
    'success', true,
    'session_id', p_session_id,
    'amount', (v_b->>'parking')::numeric + (v_b->>'extra_fees')::numeric,
    'final_balance', LEAST(v_balance, 0),
    'push_tokens', COALESCE(v_notify->'push_tokens', '[]'::jsonb)
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.delete_area(p_area_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
  v_area areas%ROWTYPE;
  v_operator_id UUID;
BEGIN
  SELECT * INTO v_area FROM areas WHERE id = p_area_id AND deleted_at IS NULL FOR UPDATE;
  IF v_area.id IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  SELECT operator_id INTO v_operator_id FROM locations WHERE id = v_area.location_id;
  IF v_uid IS NULL OR NOT is_operator_admin(v_uid, v_operator_id) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF v_area.is_main THEN
    RETURN jsonb_build_object('error', 'main_area_locked');
  END IF;
  IF EXISTS (SELECT 1 FROM parking_sessions WHERE area_id = p_area_id AND status IN ('active', 'overdue')
              AND cancelled_at IS NULL
              AND COALESCE(is_reservation, false))
     OR EXISTS (SELECT 1 FROM reservations WHERE area_id = p_area_id
              AND status IN ('awaiting_payment', 'pending_approval', 'confirmed', 'active')) THEN
    RETURN jsonb_build_object('error', 'area_has_reservations');
  END IF;
  IF EXISTS (SELECT 1 FROM parking_sessions WHERE area_id = p_area_id AND status IN ('active', 'overdue')) THEN
    RETURN jsonb_build_object('error', 'area_has_sessions');
  END IF;
  UPDATE areas SET deleted_at = now() WHERE id = p_area_id;
  INSERT INTO availability_events (location_id, change, actor)
  VALUES (v_area.location_id, 'area_deleted:' || v_area.name, v_uid);
  RETURN jsonb_build_object('success', true);
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_sessions_ending_soon()
RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  n INTEGER;
BEGIN
  INSERT INTO notifications (recipient_id, type, title, body, ref_type, ref_id, data)
  SELECT s.driver_id,
         'session_ending_soon',
         'Parking ends in ' || GREATEST(1, CEIL(EXTRACT(EPOCH FROM (s.scheduled_end_at - NOW())) / 60))::INT || ' min',
         COALESCE(l.name, 'Your session') || ' · ends at ' || manila_time(s.scheduled_end_at),
         'session', s.id,
         jsonb_build_object('location_id', s.location_id, 'audience', 'driver',
                            'end_epoch', FLOOR(EXTRACT(EPOCH FROM s.scheduled_end_at))::BIGINT::TEXT)
    FROM parking_sessions s
    JOIN locations l ON l.id = s.location_id
   WHERE s.status = 'active'
     AND s.driver_id IS NOT NULL
     AND s.started_at <= NOW()
     AND NOT COALESCE(s.is_reservation, false)
     AND s.scheduled_end_at > NOW()
     AND s.scheduled_end_at <= NOW() + INTERVAL '30 minutes'
     AND NOT EXISTS (
       SELECT 1 FROM notifications x
        WHERE x.type = 'session_ending_soon' AND x.ref_id = s.id
          AND x.data->>'end_epoch' = FLOOR(EXTRACT(EPOCH FROM s.scheduled_end_at))::BIGINT::TEXT
     );
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;

CREATE OR REPLACE FUNCTION public.session_details(p_session_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_s parking_sessions%ROWTYPE;
  v_b jsonb;
  v_loc record;
  v_role text;
  v_receipt text;
BEGIN
  SELECT * INTO v_s FROM parking_sessions WHERE id = p_session_id;
  IF v_s.id IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF NOT can_work_location(v_s.location_id, v_uid) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  SELECT l.name, l.operator_id, o.staff_can_waive INTO v_loc
    FROM locations l JOIN operators o ON o.id = l.operator_id WHERE l.id = v_s.location_id;
  SELECT role::text INTO v_role FROM operator_members
   WHERE operator_id = v_loc.operator_id AND profile_id = v_uid LIMIT 1;
  v_b := session_balance_parts(p_session_id);
  SELECT storage_path INTO v_receipt FROM payment_receipts WHERE session_id = p_session_id LIMIT 1;
  RETURN jsonb_build_object(
    'success', true,
    'session', jsonb_build_object(
      'id', v_s.id, 'location_id', v_s.location_id, 'location_name', v_loc.name,
      'plate', v_s.plate, 'vehicle_type', v_s.vehicle_type, 'note', v_s.note,
      'started_at', v_s.started_at, 'end_at', COALESCE(v_s.billed_end_at, v_s.scheduled_end_at),
      'status', v_s.status, 'rate_id', v_s.rate_id, 'driver_id', v_s.driver_id,
      'rate_auto', v_s.rate_auto,
      'set_rate_name', (SELECT r.name FROM rates r WHERE r.id = v_s.rate_id),
      'rate_active', (SELECT r.active FROM rates r WHERE r.id = v_s.rate_id),
      'rate_changed_from', CASE WHEN v_s.rate_changed_from IS NULL THEN NULL ELSE
        (SELECT jsonb_build_object('id', r.id, 'name', r.name) FROM rates r WHERE r.id = v_s.rate_changed_from) END,
      'ended_at', v_s.ended_at, 'cancelled_at', v_s.cancelled_at,
      'approval_status', v_s.approval_status,
      'is_reservation', COALESCE(v_s.is_reservation, false),
      'start_asap', COALESCE(v_s.start_asap, false),
      'requested_start_at', v_s.requested_start_at,
      'reservation_fee', v_s.reservation_fee,
      'payment_due_at', v_s.payment_due_at,
      'payment_submitted_at', v_s.payment_submitted_at,
      'payment_confirmed_at', v_s.payment_confirmed_at,
      'valid_until', v_s.valid_until,
      'auto_cancelled_at', v_s.auto_cancelled_at,
      'receipt_path', v_receipt,
      'same_plate_overlap', CASE
        WHEN v_s.approval_status = 'pending' AND v_s.cancelled_at IS NULL
             AND COALESCE(v_s.is_reservation, false)
        THEN reservation_same_plate_conflict(
          v_s.location_id, v_s.plate, v_s.started_at, v_s.scheduled_end_at, v_s.id)
        ELSE NULL END,
      'area_id', v_s.area_id,
      'area_name', (SELECT a.name FROM areas a WHERE a.id = v_s.area_id),
      'reservation', COALESCE(v_s.is_reservation, false)
        AND (v_s.status IN ('active', 'overdue') OR v_s.auto_cancelled_at IS NOT NULL)),
    'price', session_price(v_s.location_id, v_s.vehicle_type, v_s.started_at,
      COALESCE(v_s.billed_end_at, v_s.scheduled_end_at, v_s.ended_at, now()),
      CASE WHEN v_s.rate_auto THEN NULL ELSE v_s.rate_id END, v_s.area_id)
      || jsonb_build_object('until_now', COALESCE(v_s.billed_end_at, v_s.scheduled_end_at, v_s.ended_at) IS NULL
        AND NOT COALESCE(v_s.is_reservation, false)),
    'parking', v_b->'parking', 'extra_fees', v_b->'extra_fees', 'paid', v_b->'paid',
    'balance', v_b->'balance', 'waived', v_b->'waived',
    'refunded', COALESCE((SELECT SUM(p.amount) FROM payments p
      WHERE p.folio_id = (v_b->>'folio_id')::uuid AND p.direction = 'refund'), 0),
    'refundable', session_refundable(p_session_id),
    'charges', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'type', c.type,
        'description', c.description, 'amount', c.amount, 'created_at', c.created_at) ORDER BY c.created_at)
      FROM folio_charges c WHERE c.folio_id = (v_b->>'folio_id')::uuid AND c.voided_at IS NULL
        AND c.type IN ('additional_fee', 'adjustment', 'reservation_fee')), '[]'::jsonb),
    'payments', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', p.id, 'amount', p.amount,
        'direction', p.direction, 'method', p.method, 'note', p.note, 'received_at', p.received_at,
        'recorded_by', COALESCE(pr.display_name, pr.phone, 'Staff')) ORDER BY p.received_at)
      FROM payments p LEFT JOIN profiles pr ON pr.id = p.recorded_by
      WHERE p.folio_id = (v_b->>'folio_id')::uuid), '[]'::jsonb),
    'can_waive', v_role IN ('owner', 'manager') OR (v_role = 'staff' AND COALESCE(v_loc.staff_can_waive, false))
  );
END;
$function$;

NOTIFY pgrst, 'reload schema';
