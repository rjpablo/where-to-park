-- Owner reservation fee settings. Enabling requests needs a fee and refuses free parking.

DROP FUNCTION IF EXISTS public.set_reservation_requests(uuid, boolean, text);
CREATE FUNCTION public.set_reservation_requests(
  p_location_id uuid,
  p_enabled boolean,
  p_note text DEFAULT NULL,
  p_fee numeric DEFAULT NULL,
  p_unpaid_cancel_minutes integer DEFAULT NULL,
  p_validity_minutes integer DEFAULT NULL,
  p_end_required boolean DEFAULT NULL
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
  SELECT reservation_fee, unpaid_cancel_minutes, validity_minutes, reservation_end_required
    INTO v_fee, v_unpaid, v_valid, v_end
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
  v_unpaid := COALESCE(v_unpaid, 5);
  v_valid := COALESCE(v_valid, 30);
  v_end := COALESCE(v_end, false);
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
    unpaid_cancel_minutes, validity_minutes, reservation_end_required
  ) VALUES (
    p_location_id,
    COALESCE(p_enabled, false),
    CASE WHEN p_note IS NULL THEN NULL ELSE v_note END,
    v_fee, v_unpaid, v_valid, v_end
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
        reservation_end_required = EXCLUDED.reservation_end_required;
  RETURN jsonb_build_object(
    'success', true,
    'reservations_enabled', COALESCE(p_enabled, false)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.set_listing_free(p_location_id uuid, p_enabled boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_operator uuid;
  v_enabled boolean := COALESCE(p_enabled, false);
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;
  SELECT operator_id INTO v_operator FROM locations WHERE id = p_location_id AND deleted_at IS NULL;
  IF v_operator IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF NOT is_operator_admin(v_uid, v_operator) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  UPDATE locations SET is_free = v_enabled WHERE id = p_location_id;
  IF v_enabled THEN
    UPDATE location_policies SET reservations_enabled = false WHERE location_id = p_location_id;
  END IF;
  IF v_enabled AND NOT EXISTS (
    SELECT 1 FROM rates WHERE location_id = p_location_id AND is_default
  ) THEN
    INSERT INTO rates (location_id, is_default, name, rate_type, hourly_amount, active)
    VALUES (p_location_id, true, 'Free', 'hourly', 0, true);
  END IF;
  RETURN jsonb_build_object('success', true, 'is_free', v_enabled);
END;
$$;

REVOKE ALL ON FUNCTION public.set_reservation_requests(uuid, boolean, text, numeric, integer, integer, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_reservation_requests(uuid, boolean, text, numeric, integer, integer, boolean) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
