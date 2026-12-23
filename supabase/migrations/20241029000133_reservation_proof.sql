-- Driver proof of payment, receipt storage fallback, and fee on the folio.

CREATE OR REPLACE FUNCTION public.session_balance_parts(p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_folio uuid;
  v_parking numeric;
  v_extra numeric;
  v_paid numeric;
  v_waived numeric;
BEGIN
  SELECT id INTO v_folio FROM folios WHERE session_id = p_session_id LIMIT 1;
  IF EXISTS (SELECT 1 FROM parking_sessions WHERE id = p_session_id AND status = 'ended') THEN
    SELECT SUM(amount) INTO v_parking FROM folio_charges
     WHERE folio_id = v_folio AND voided_at IS NULL AND type = 'parking_fee';
  END IF;
  v_parking := COALESCE(v_parking, session_parking_quote(p_session_id));
  SELECT COALESCE(SUM(amount), 0) INTO v_extra FROM folio_charges
   WHERE folio_id = v_folio AND voided_at IS NULL
     AND type IN ('additional_fee', 'adjustment', 'reservation_fee');
  SELECT COALESCE(-SUM(amount), 0) INTO v_waived FROM folio_charges
   WHERE folio_id = v_folio AND voided_at IS NULL AND type = 'waiver';
  SELECT COALESCE(SUM(CASE direction WHEN 'refund' THEN -amount ELSE amount END), 0) INTO v_paid
    FROM payments WHERE folio_id = v_folio;
  RETURN jsonb_build_object('folio_id', v_folio, 'parking', v_parking, 'extra_fees', v_extra,
    'paid', v_paid, 'waived', v_waived, 'balance', v_parking + v_extra - v_paid - v_waived);
END;
$function$;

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
  IF v_s.cancelled_at IS NOT NULL AND v_s.auto_cancelled_at IS NULL THEN
    RETURN jsonb_build_object('error', 'session_not_active');
  END IF;
  IF v_s.cancelled_at IS NULL AND NOT COALESCE(v_s.is_reservation, false) THEN
    RETURN jsonb_build_object('error', 'already_started');
  END IF;
  IF v_s.payment_submitted_at IS NULL
     AND v_s.payment_due_at IS NOT NULL
     AND v_s.payment_due_at < now()
     AND v_s.auto_cancelled_at IS NULL THEN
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
  IF v_s.cancelled_at IS NOT NULL THEN
    UPDATE parking_sessions
       SET status = 'active', ended_at = NULL, ended_by = NULL,
           cancelled_at = NULL, cancelled_by = NULL, updated_at = now()
     WHERE id = p_session_id;
    UPDATE folios SET status = 'open' WHERE id = v_folio;
    UPDATE folio_charges SET voided_at = now()
     WHERE folio_id = v_folio AND type = 'parking_fee' AND voided_at IS NULL AND amount = 0;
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
         auto_cancelled_at = NULL,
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

CREATE OR REPLACE FUNCTION public.put_payment_receipt(
  p_session_id uuid,
  p_filename text,
  p_bytes_base64 text,
  p_content_type text DEFAULT 'image/jpeg'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_path text;
  v_submit jsonb;
BEGIN
  v_submit := submit_reservation_payment(p_session_id, p_filename, p_content_type);
  IF v_submit ? 'error' THEN
    RETURN v_submit;
  END IF;
  v_path := v_submit->>'path';
  INSERT INTO payment_receipt_blobs (path, content_type, bytes)
  VALUES (v_path, COALESCE(NULLIF(btrim(p_content_type), ''), 'image/jpeg'), decode(p_bytes_base64, 'base64'))
  ON CONFLICT (path) DO UPDATE
    SET content_type = EXCLUDED.content_type, bytes = EXCLUDED.bytes, created_at = now();
  RETURN v_submit;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_payment_receipt(p_path text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_session uuid;
  v_s parking_sessions%ROWTYPE;
  v_blob payment_receipt_blobs%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;
  v_session := NULLIF(split_part(COALESCE(p_path, ''), '/', 1), '')::uuid;
  IF v_session IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  SELECT * INTO v_s FROM parking_sessions WHERE id = v_session;
  IF v_s.id IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF v_s.driver_id IS DISTINCT FROM v_uid AND NOT can_work_location(v_s.location_id, v_uid) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  SELECT * INTO v_blob FROM payment_receipt_blobs WHERE path = p_path;
  IF v_blob.path IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  RETURN jsonb_build_object(
    'success', true,
    'content_type', v_blob.content_type,
    'base64', encode(v_blob.bytes, 'base64')
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_payment_receipt(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_payment_receipt(text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.submit_reservation_payment(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_reservation_payment(uuid, text, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.put_payment_receipt(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.put_payment_receipt(uuid, text, text, text) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
