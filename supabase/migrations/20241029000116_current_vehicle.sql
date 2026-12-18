-- A driver with saved vehicles always has one current vehicle (is_default).
-- Deleting the current one is refused until another is current. The only
-- vehicle cannot be deleted.

WITH missing AS (
  SELECT driver_id
  FROM public.vehicles
  WHERE deleted_at IS NULL
  GROUP BY driver_id
  HAVING BOOL_OR(is_default) IS NOT TRUE
)
UPDATE public.vehicles AS v
SET is_default = true
WHERE v.deleted_at IS NULL
  AND v.driver_id IN (SELECT driver_id FROM missing)
  AND v.id = (
    SELECT o.id
    FROM public.vehicles AS o
    WHERE o.driver_id = v.driver_id
      AND o.deleted_at IS NULL
    ORDER BY o.created_at, o.id
    LIMIT 1
  );

CREATE OR REPLACE FUNCTION public.upsert_vehicle(
  p_nickname text,
  p_vehicle_type vehicle_type,
  p_plate text DEFAULT NULL,
  p_vehicle_id uuid DEFAULT NULL,
  p_is_default boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_id uuid;
  v_make_default boolean;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;
  IF p_nickname IS NULL OR btrim(p_nickname) = '' THEN
    RETURN jsonb_build_object('error', 'nickname_required');
  END IF;

  v_make_default := COALESCE(p_is_default, false)
    OR NOT EXISTS (
      SELECT 1 FROM vehicles
      WHERE driver_id = v_uid AND deleted_at IS NULL AND is_default
        AND (p_vehicle_id IS NULL OR id <> p_vehicle_id)
    );

  IF v_make_default THEN
    UPDATE vehicles SET is_default = false
     WHERE driver_id = v_uid AND deleted_at IS NULL AND is_default
       AND (p_vehicle_id IS NULL OR id <> p_vehicle_id);
  END IF;

  IF p_vehicle_id IS NULL THEN
    INSERT INTO vehicles (driver_id, nickname, plate, vehicle_type, is_default)
    VALUES (
      v_uid,
      btrim(p_nickname),
      NULLIF(btrim(COALESCE(p_plate, '')), ''),
      p_vehicle_type,
      v_make_default
    )
    RETURNING id INTO v_id;
  ELSE
    UPDATE vehicles
    SET nickname = btrim(p_nickname),
        plate = NULLIF(btrim(COALESCE(p_plate, '')), ''),
        vehicle_type = p_vehicle_type,
        is_default = CASE WHEN v_make_default THEN true ELSE is_default END
    WHERE id = p_vehicle_id AND driver_id = v_uid AND deleted_at IS NULL
    RETURNING id INTO v_id;
    IF v_id IS NULL THEN
      RETURN jsonb_build_object('error', 'not_found');
    END IF;
  END IF;

  RETURN jsonb_build_object('success', true, 'vehicle_id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_vehicle(p_vehicle_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_default boolean;
  v_others integer;
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;

  SELECT is_default INTO v_default
    FROM vehicles
   WHERE id = p_vehicle_id AND driver_id = v_uid AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  IF v_default THEN
    SELECT COUNT(*)::integer INTO v_others
      FROM vehicles
     WHERE driver_id = v_uid AND deleted_at IS NULL AND id <> p_vehicle_id;
    IF v_others > 0 THEN
      RETURN jsonb_build_object('error', 'choose_current');
    END IF;
    RETURN jsonb_build_object('error', 'keep_current');
  END IF;

  UPDATE vehicles
     SET deleted_at = now(),
         is_default = false
   WHERE id = p_vehicle_id
     AND driver_id = v_uid
     AND deleted_at IS NULL
   RETURNING id INTO v_id;
  IF v_id IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  RETURN jsonb_build_object('success', true);
END;
$$;

NOTIFY pgrst, 'reload schema';
