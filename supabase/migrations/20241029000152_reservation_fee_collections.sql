-- Collected reservation fees start as Pending Validation. Platform charge defaults
-- to 20% per listing. Operators can list the fees on Reservation fees.

ALTER TABLE public.location_policies
  ADD COLUMN IF NOT EXISTS platform_charge_percent numeric(5,2) NOT NULL DEFAULT 20;

ALTER TABLE public.location_policies
  DROP CONSTRAINT IF EXISTS location_policies_platform_charge_percent_check;
ALTER TABLE public.location_policies
  ADD CONSTRAINT location_policies_platform_charge_percent_check
  CHECK (platform_charge_percent >= 0 AND platform_charge_percent <= 100);

CREATE TABLE IF NOT EXISTS public.reservation_fee_collections (
  payment_id uuid PRIMARY KEY REFERENCES public.payments(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES public.parking_sessions(id) ON DELETE CASCADE,
  location_id uuid NOT NULL REFERENCES public.locations(id),
  operator_id uuid NOT NULL REFERENCES public.operators(id),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  platform_charge_percent numeric(5,2) NOT NULL
    CHECK (platform_charge_percent >= 0 AND platform_charge_percent <= 100),
  platform_charge numeric(12,2) NOT NULL CHECK (platform_charge >= 0),
  operator_amount numeric(12,2) NOT NULL CHECK (operator_amount >= 0),
  status text NOT NULL DEFAULT 'pending_validation'
    CHECK (status IN ('pending_validation', 'approved', 'paid', 'invalid')),
  collected_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES public.profiles(id),
  paid_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_reservation_fee_collections_operator_status
  ON public.reservation_fee_collections (operator_id, status, collected_at DESC);

CREATE INDEX IF NOT EXISTS idx_reservation_fee_collections_session
  ON public.reservation_fee_collections (session_id);

ALTER TABLE public.reservation_fee_collections ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.reservation_fee_collections FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.reservation_fee_collections TO service_role;

CREATE OR REPLACE FUNCTION public.reservation_fee_platform_percent(p_location_id uuid)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(
    (SELECT platform_charge_percent FROM location_policies WHERE location_id = p_location_id),
    20
  );
$$;

CREATE OR REPLACE FUNCTION public.record_reservation_fee_collection(p_payment_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_payment payments%ROWTYPE;
  v_session parking_sessions%ROWTYPE;
  v_operator uuid;
  v_percent numeric;
  v_charge numeric;
BEGIN
  SELECT * INTO v_payment FROM payments WHERE id = p_payment_id;
  IF v_payment.id IS NULL OR v_payment.direction IS DISTINCT FROM 'payment' THEN
    RETURN;
  END IF;
  SELECT s.* INTO v_session
    FROM payment_receipts r
    JOIN parking_sessions s ON s.id = r.session_id
   WHERE r.payment_id = p_payment_id
   LIMIT 1;
  IF v_session.id IS NULL THEN
    SELECT s.* INTO v_session
      FROM folios f
      JOIN parking_sessions s ON s.id = f.session_id
     WHERE f.id = v_payment.folio_id
     LIMIT 1;
  END IF;
  IF v_session.id IS NULL THEN
    RETURN;
  END IF;
  SELECT operator_id INTO v_operator FROM locations WHERE id = v_session.location_id;
  IF v_operator IS NULL THEN
    RETURN;
  END IF;
  v_percent := reservation_fee_platform_percent(v_session.location_id);
  v_charge := round(v_payment.amount * v_percent / 100, 2);
  INSERT INTO reservation_fee_collections (
    payment_id, session_id, location_id, operator_id, amount,
    platform_charge_percent, platform_charge, operator_amount, status, collected_at
  )
  VALUES (
    v_payment.id, v_session.id, v_session.location_id, v_operator, v_payment.amount,
    v_percent, v_charge, v_payment.amount - v_charge, 'pending_validation',
    COALESCE(v_payment.received_at, now())
  )
  ON CONFLICT (payment_id) DO NOTHING;
END;
$$;

INSERT INTO reservation_fee_collections (
  payment_id, session_id, location_id, operator_id, amount,
  platform_charge_percent, platform_charge, operator_amount, status, collected_at
)
SELECT
  p.id,
  s.id,
  s.location_id,
  l.operator_id,
  p.amount,
  reservation_fee_platform_percent(s.location_id),
  round(p.amount * reservation_fee_platform_percent(s.location_id) / 100, 2),
  p.amount - round(p.amount * reservation_fee_platform_percent(s.location_id) / 100, 2),
  'pending_validation',
  COALESCE(p.received_at, now())
FROM payments p
JOIN payment_receipts r ON r.payment_id = p.id
JOIN parking_sessions s ON s.id = r.session_id
JOIN locations l ON l.id = s.location_id
WHERE p.direction = 'payment'
  AND (
    p.note = 'Reservation fee'
    OR EXISTS (
      SELECT 1 FROM folio_charges c
       WHERE c.folio_id = p.folio_id
         AND c.type = 'reservation_fee'
         AND c.voided_at IS NULL
    )
  )
ON CONFLICT (payment_id) DO NOTHING;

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

  PERFORM record_reservation_fee_collection(v_payment);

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

CREATE OR REPLACE FUNCTION public.reservation_fee_collection_item(p_payment_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
    'payment_id', c.payment_id,
    'session_id', c.session_id,
    'location_id', c.location_id,
    'listing', l.name,
    'plate', s.plate,
    'vehicle_type', s.vehicle_type,
    'started_at', s.started_at,
    'start_asap', COALESCE(s.start_asap, false),
    'is_reservation', COALESCE(s.is_reservation, false),
    'status', s.status,
    'cancelled_at', s.cancelled_at,
    'collected_at', c.collected_at,
    'amount', c.amount,
    'platform_charge_percent', c.platform_charge_percent,
    'platform_charge', c.platform_charge,
    'operator_amount', c.operator_amount,
    'payout_status', c.status,
    'method', p.method,
    'receipt_path', r.storage_path
  )
  FROM reservation_fee_collections c
  JOIN payments p ON p.id = c.payment_id
  JOIN parking_sessions s ON s.id = c.session_id
  JOIN locations l ON l.id = c.location_id
  LEFT JOIN payment_receipts r ON r.payment_id = c.payment_id
  WHERE c.payment_id = p_payment_id;
$$;

CREATE OR REPLACE FUNCTION public.operator_reservation_fees_report(p_operator_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_status text;
  v_tabs jsonb := '{}'::jsonb;
  v_items jsonb;
  v_count integer;
  v_collected numeric;
  v_charge numeric;
  v_operator numeric;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;
  IF NOT is_operator_admin(v_uid, p_operator_id) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;

  FOREACH v_status IN ARRAY ARRAY['pending_validation', 'approved', 'paid', 'invalid']
  LOOP
    SELECT
      COALESCE(jsonb_agg(reservation_fee_collection_item(c.payment_id) ORDER BY c.collected_at DESC), '[]'::jsonb),
      COUNT(*)::integer,
      COALESCE(SUM(c.amount), 0),
      COALESCE(SUM(c.platform_charge), 0),
      COALESCE(SUM(c.operator_amount), 0)
    INTO v_items, v_count, v_collected, v_charge, v_operator
    FROM reservation_fee_collections c
    WHERE c.operator_id = p_operator_id
      AND c.status = v_status;

    v_tabs := v_tabs || jsonb_build_object(
      v_status,
      jsonb_build_object(
        'count', v_count,
        'collected', v_collected,
        'platform_charge', v_charge,
        'operator_amount', v_operator,
        'items', v_items
      )
    );
  END LOOP;

  RETURN jsonb_build_object('success', true, 'tabs', v_tabs);
END;
$$;

CREATE OR REPLACE FUNCTION public.operator_reservation_fee_payment(p_payment_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_operator uuid;
  v_item jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;
  SELECT operator_id INTO v_operator
    FROM reservation_fee_collections WHERE payment_id = p_payment_id;
  IF v_operator IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF NOT is_operator_admin(v_uid, v_operator) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  v_item := reservation_fee_collection_item(p_payment_id);
  RETURN jsonb_build_object('success', true, 'payment', v_item);
END;
$$;

REVOKE ALL ON FUNCTION public.reservation_fee_platform_percent(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reservation_fee_platform_percent(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.record_reservation_fee_collection(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_reservation_fee_collection(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.reservation_fee_collection_item(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reservation_fee_collection_item(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.submit_reservation_payment(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_reservation_payment(uuid, text, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.operator_reservation_fees_report(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.operator_reservation_fees_report(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.operator_reservation_fee_payment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.operator_reservation_fee_payment(uuid) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
