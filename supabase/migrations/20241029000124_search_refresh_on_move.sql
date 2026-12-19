-- Find Parking can search again when the map settles outside the last search.
-- No row means off: Search this area and the search radius limit stay as they are.

ALTER TABLE public.system_settings
  DROP CONSTRAINT IF EXISTS system_settings_search_refresh_on_move_check;

ALTER TABLE public.system_settings
  ADD CONSTRAINT system_settings_search_refresh_on_move_check
  CHECK (
    key <> 'search_refresh_on_move'
    OR jsonb_typeof(value) = 'boolean'
  );

CREATE OR REPLACE FUNCTION public.get_search_refresh_on_move()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  j jsonb;
BEGIN
  SELECT value INTO j FROM system_settings WHERE key = 'search_refresh_on_move';
  IF j IS NULL OR jsonb_typeof(j) <> 'boolean' THEN
    RETURN false;
  END IF;
  RETURN (j #>> '{}')::boolean;
END;
$$;

REVOKE ALL ON FUNCTION public.get_search_refresh_on_move() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_search_refresh_on_move() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_search_refresh_on_move(p_enabled boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF p_enabled IS NULL THEN
    RETURN jsonb_build_object('error', 'enabled_required');
  END IF;
  INSERT INTO system_settings (key, value, updated_at, updated_by)
  VALUES ('search_refresh_on_move', to_jsonb(p_enabled), now(), auth.uid())
  ON CONFLICT (key) DO UPDATE
    SET value = EXCLUDED.value,
        updated_at = EXCLUDED.updated_at,
        updated_by = EXCLUDED.updated_by;
  RETURN jsonb_build_object('success', true, 'enabled', p_enabled);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_search_refresh_on_move(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_search_refresh_on_move(boolean) TO authenticated;

-- How long that search stays current. No row means 5 minutes.
ALTER TABLE public.system_settings
  DROP CONSTRAINT IF EXISTS system_settings_search_refresh_max_age_min_check;

ALTER TABLE public.system_settings
  ADD CONSTRAINT system_settings_search_refresh_max_age_min_check
  CHECK (
    key <> 'search_refresh_max_age_min'
    OR (
      jsonb_typeof(value) = 'number'
      AND (value #>> '{}')::numeric BETWEEN 1 AND 120
      AND (value #>> '{}')::numeric = trunc((value #>> '{}')::numeric)
    )
  );

CREATE OR REPLACE FUNCTION public.get_search_refresh_max_age_min()
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  n numeric;
BEGIN
  SELECT (value #>> '{}')::numeric INTO n
  FROM system_settings
  WHERE key = 'search_refresh_max_age_min';
  IF n IS NULL OR n < 1 OR n > 120 OR n <> trunc(n) THEN
    RETURN 5;
  END IF;
  RETURN n::integer;
END;
$$;

REVOKE ALL ON FUNCTION public.get_search_refresh_max_age_min() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_search_refresh_max_age_min() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_search_refresh_max_age_min(p_minutes integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF p_minutes IS NULL OR p_minutes < 1 OR p_minutes > 120 THEN
    RETURN jsonb_build_object('error', 'Enter a whole number of minutes from 1 to 120');
  END IF;
  INSERT INTO system_settings (key, value, updated_at, updated_by)
  VALUES ('search_refresh_max_age_min', to_jsonb(p_minutes), now(), auth.uid())
  ON CONFLICT (key) DO UPDATE
    SET value = EXCLUDED.value,
        updated_at = EXCLUDED.updated_at,
        updated_by = EXCLUDED.updated_by;
  RETURN jsonb_build_object('success', true, 'minutes', p_minutes);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_search_refresh_max_age_min(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_search_refresh_max_age_min(integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
