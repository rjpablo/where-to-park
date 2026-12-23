-- Reservation request is not a started session. Open reservations with no End
-- show the rate, not a stay priced up to now. Rate snapshots include the amounts.

CREATE OR REPLACE FUNCTION public.create_session_chat_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.driver_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF COALESCE(NEW.is_reservation, false) THEN
      RETURN NEW;
    END IF;
    PERFORM post_system_chat_event(
      NEW.location_id, NEW.driver_id, 'Session started', 'session_started', NEW.id
    );
  ELSIF TG_OP = 'UPDATE'
        AND COALESCE(OLD.is_reservation, false)
        AND NOT COALESCE(NEW.is_reservation, false) THEN
    PERFORM post_system_chat_event(
      NEW.location_id, NEW.driver_id, 'Session started', 'session_started', NEW.id
    );
  ELSIF TG_OP = 'UPDATE' AND NEW.status = 'ended' AND OLD.status IS DISTINCT FROM 'ended' THEN
    PERFORM post_system_chat_event(
      NEW.location_id, NEW.driver_id, 'Session closed', 'session_closed', NEW.id
    );
  ELSIF TG_OP = 'UPDATE' AND NEW.status = 'overdue' AND OLD.status IS DISTINCT FROM 'overdue' THEN
    PERFORM post_system_chat_event(
      NEW.location_id, NEW.driver_id, 'Session is overdue', 'session_overdue', NEW.id
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.reservation_check(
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
      'monthly_amount', v_rate.monthly_amount,
      'first_hours', v_rate.first_hours,
      'first_amount', v_rate.first_amount,
      'succeeding_hourly_amount', v_rate.succeeding_hourly_amount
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
  v_price jsonb;
  v_rate rates%ROWTYPE;
  v_rate_id uuid;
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
  IF COALESCE(v_s.is_reservation, false)
     AND COALESCE(v_s.billed_end_at, v_s.scheduled_end_at) IS NULL THEN
    v_rate_id := COALESCE(
      NULLIF(v_s.rate_snapshot->>'rate_id', '')::uuid,
      v_s.rate_id,
      walk_in_auto_rate(v_s.location_id, v_s.vehicle_type, v_s.started_at, v_s.area_id)
    );
    SELECT * INTO v_rate FROM rates WHERE id = v_rate_id;
    v_price := jsonb_build_object(
      'amount', NULL,
      'rate_id', v_rate.id,
      'rate_name', COALESCE(v_rate.name, v_s.rate_snapshot->>'rate_name'),
      'rate_type', COALESCE(v_rate.rate_type::text, v_s.rate_snapshot->>'rate_type'),
      'hourly_amount', COALESCE(v_rate.hourly_amount, NULLIF(v_s.rate_snapshot->>'hourly_amount', '')::numeric),
      'daily_amount', COALESCE(v_rate.daily_amount, NULLIF(v_s.rate_snapshot->>'daily_amount', '')::numeric),
      'monthly_amount', COALESCE(v_rate.monthly_amount, NULLIF(v_s.rate_snapshot->>'monthly_amount', '')::numeric),
      'first_hours', COALESCE(v_rate.first_hours, NULLIF(v_s.rate_snapshot->>'first_hours', '')::numeric),
      'first_amount', COALESCE(v_rate.first_amount, NULLIF(v_s.rate_snapshot->>'first_amount', '')::numeric),
      'succeeding_hourly_amount', COALESCE(
        v_rate.succeeding_hourly_amount,
        NULLIF(v_s.rate_snapshot->>'succeeding_hourly_amount', '')::numeric
      ),
      'until_now', false
    );
  ELSE
    v_price := session_price(v_s.location_id, v_s.vehicle_type, v_s.started_at,
      COALESCE(v_s.billed_end_at, v_s.scheduled_end_at, v_s.ended_at, now()),
      CASE WHEN v_s.rate_auto THEN NULL ELSE v_s.rate_id END, v_s.area_id)
      || jsonb_build_object('until_now', COALESCE(v_s.billed_end_at, v_s.scheduled_end_at, v_s.ended_at) IS NULL
        AND NOT COALESCE(v_s.is_reservation, false));
  END IF;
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
    'price', v_price,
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

REVOKE ALL ON FUNCTION public.reservation_check(uuid, vehicle_type, text, timestamptz, timestamptz, boolean, boolean) FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
