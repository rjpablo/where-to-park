-- PAD-35: forced app update. system_settings.min_app_version holds the lowest app
-- version name (e.g. '1.1.5') that may keep using the Android app. No row is seeded:
-- when no minimum is set, get_min_app_version() returns NULL and the app skips the check.
-- Anyone (guests too) can read it; only an admin can set or clear it.

-- Only a version name of 1 to 4 dot-separated numbers (each 1-6 digits) may be stored.
ALTER TABLE public.system_settings
  DROP CONSTRAINT IF EXISTS system_settings_min_app_version_check;
ALTER TABLE public.system_settings
  ADD CONSTRAINT system_settings_min_app_version_check
  CHECK (
    key <> 'min_app_version'
    OR (jsonb_typeof(value) = 'string'
        AND (value #>> '{}') ~ '^[0-9]{1,6}([.][0-9]{1,6}){0,3}$')
  );

CREATE OR REPLACE FUNCTION public.get_min_app_version()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  j JSONB;
  v TEXT;
BEGIN
  SELECT value INTO j FROM system_settings WHERE key = 'min_app_version';
  IF j IS NULL OR jsonb_typeof(j) <> 'string' THEN
    RETURN NULL;
  END IF;
  v := btrim(j #>> '{}');
  IF v ~ '^[0-9]{1,6}([.][0-9]{1,6}){0,3}$' THEN
    RETURN v;
  END IF;
  -- Missing, empty or invalid: no minimum, so the app does not block anyone.
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.get_min_app_version() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_min_app_version() TO anon, authenticated;

-- Sets the minimum version name. NULL or an empty/blank string clears it (deletes the
-- row), so the check is skipped again. Returns the stored value (NULL when cleared).
CREATE OR REPLACE FUNCTION public.admin_set_min_app_version(p_version TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v TEXT := btrim(COALESCE(p_version, ''));
BEGIN
  IF NOT is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF v = '' THEN
    DELETE FROM system_settings WHERE key = 'min_app_version';
    RETURN jsonb_build_object('success', true, 'min_app_version', NULL);
  END IF;
  IF v !~ '^[0-9]{1,6}([.][0-9]{1,6}){0,3}$' THEN
    RETURN jsonb_build_object('error', 'Enter a version like 1.1.5 (numbers separated by dots)');
  END IF;
  INSERT INTO system_settings (key, value, updated_at, updated_by)
  VALUES ('min_app_version', to_jsonb(v), NOW(), auth.uid())
  ON CONFLICT (key) DO UPDATE
    SET value = EXCLUDED.value,
        updated_at = EXCLUDED.updated_at,
        updated_by = EXCLUDED.updated_by;
  RETURN jsonb_build_object('success', true, 'min_app_version', v);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_min_app_version(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_min_app_version(TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
