-- Default map centre when location access is denied.
-- system_settings.default_map_center holds {"lat": ..., "lng": ...}.
-- No row is seeded: when none is saved, Find Parking keeps the Philippines view.
-- Anyone can read it. Only an admin can set or clear it.

ALTER TABLE public.system_settings
  DROP CONSTRAINT IF EXISTS system_settings_default_map_center_check;
ALTER TABLE public.system_settings
  ADD CONSTRAINT system_settings_default_map_center_check
  CHECK (
    key <> 'default_map_center'
    OR (
      jsonb_typeof(value) = 'object'
      AND jsonb_typeof(value->'lat') = 'number'
      AND jsonb_typeof(value->'lng') = 'number'
      AND (value->>'lat')::numeric BETWEEN -90 AND 90
      AND (value->>'lng')::numeric BETWEEN -180 AND 180
    )
  );

CREATE OR REPLACE FUNCTION public.get_default_map_center()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  j JSONB;
  lat NUMERIC;
  lng NUMERIC;
BEGIN
  SELECT value INTO j FROM system_settings WHERE key = 'default_map_center';
  IF j IS NULL OR jsonb_typeof(j) <> 'object' THEN
    RETURN NULL;
  END IF;
  IF jsonb_typeof(j->'lat') <> 'number' OR jsonb_typeof(j->'lng') <> 'number' THEN
    RETURN NULL;
  END IF;
  lat := (j->>'lat')::numeric;
  lng := (j->>'lng')::numeric;
  IF lat < -90 OR lat > 90 OR lng < -180 OR lng > 180 THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object('lat', lat, 'lng', lng);
END;
$$;

REVOKE ALL ON FUNCTION public.get_default_map_center() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_default_map_center() TO anon, authenticated;

-- Sets the centre. NULL latitude and longitude together clear it (deletes the row),
-- so Find Parking returns to the Philippines view. One of the two being NULL is refused.
CREATE OR REPLACE FUNCTION public.admin_set_default_map_center(p_lat NUMERIC, p_lng NUMERIC)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF p_lat IS NULL AND p_lng IS NULL THEN
    DELETE FROM system_settings WHERE key = 'default_map_center';
    RETURN jsonb_build_object('success', true, 'lat', NULL, 'lng', NULL);
  END IF;
  IF p_lat IS NULL OR p_lng IS NULL
     OR p_lat < -90 OR p_lat > 90
     OR p_lng < -180 OR p_lng > 180 THEN
    RETURN jsonb_build_object(
      'error',
      'Enter a latitude from -90 to 90 and a longitude from -180 to 180'
    );
  END IF;
  INSERT INTO system_settings (key, value, updated_at, updated_by)
  VALUES (
    'default_map_center',
    jsonb_build_object('lat', p_lat, 'lng', p_lng),
    NOW(),
    auth.uid()
  )
  ON CONFLICT (key) DO UPDATE
    SET value = EXCLUDED.value,
        updated_at = EXCLUDED.updated_at,
        updated_by = EXCLUDED.updated_by;
  RETURN jsonb_build_object('success', true, 'lat', p_lat, 'lng', p_lng);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_default_map_center(NUMERIC, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_default_map_center(NUMERIC, NUMERIC) TO authenticated;

NOTIFY pgrst, 'reload schema';
