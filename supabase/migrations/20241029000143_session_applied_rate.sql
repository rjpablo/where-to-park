-- Session details include the set rate card so Computation can show
-- Applied rate: name (actual rate).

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
  IF NOT can_work_location(v_s.location_id, v_uid)
     AND v_s.driver_id IS DISTINCT FROM v_uid THEN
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
      'driver_name', (SELECT NULLIF(btrim(p.display_name), '') FROM profiles p WHERE p.id = v_s.driver_id),
      'rate_auto', v_s.rate_auto,
      'set_rate_name', (SELECT r.name FROM rates r WHERE r.id = v_s.rate_id),
      'set_rate', (SELECT jsonb_build_object(
        'name', r.name,
        'rate_type', r.rate_type,
        'hourly_amount', r.hourly_amount,
        'daily_amount', r.daily_amount,
        'monthly_amount', r.monthly_amount,
        'first_hours', r.first_hours,
        'first_amount', r.first_amount,
        'succeeding_hourly_amount', r.succeeding_hourly_amount
      ) FROM rates r WHERE r.id = v_s.rate_id),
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
        'recorded_by', COALESCE(pr.display_name, pr.phone, 'Staff'),
        'receipt_path', (SELECT r.storage_path FROM payment_receipts r WHERE r.payment_id = p.id LIMIT 1)
      ) ORDER BY p.received_at)
      FROM payments p LEFT JOIN profiles pr ON pr.id = p.recorded_by
      WHERE p.folio_id = (v_b->>'folio_id')::uuid), '[]'::jsonb),
    'can_waive', v_role IN ('owner', 'manager') OR (v_role = 'staff' AND COALESCE(v_loc.staff_can_waive, false))
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.session_details(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.session_details(uuid) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
