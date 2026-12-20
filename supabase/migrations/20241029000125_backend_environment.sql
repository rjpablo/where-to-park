-- Which backend this database is. Missing or anything other than staging means production.
-- A development or preview build warns when it is connected to production.

ALTER TABLE public.system_settings
  DROP CONSTRAINT IF EXISTS system_settings_backend_environment_check;

ALTER TABLE public.system_settings
  ADD CONSTRAINT system_settings_backend_environment_check
  CHECK (
    key <> 'backend_environment'
    OR (
      jsonb_typeof(value) = 'string'
      AND (value #>> '{}') IN ('production', 'staging')
    )
  );

INSERT INTO public.system_settings (key, value)
VALUES ('backend_environment', to_jsonb('production'::text))
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.get_backend_environment()
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v text;
BEGIN
  SELECT value #>> '{}' INTO v
  FROM system_settings
  WHERE key = 'backend_environment';
  IF v = 'staging' THEN
    RETURN 'staging';
  END IF;
  RETURN 'production';
END;
$$;

REVOKE ALL ON FUNCTION public.get_backend_environment() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_backend_environment() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_backend_environment(p_environment text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF p_environment IS NULL OR p_environment NOT IN ('production', 'staging') THEN
    RETURN jsonb_build_object('error', 'Enter production or staging');
  END IF;
  INSERT INTO system_settings (key, value, updated_at, updated_by)
  VALUES ('backend_environment', to_jsonb(p_environment), now(), auth.uid())
  ON CONFLICT (key) DO UPDATE
    SET value = EXCLUDED.value,
        updated_at = EXCLUDED.updated_at,
        updated_by = EXCLUDED.updated_by;
  RETURN jsonb_build_object('success', true, 'environment', p_environment);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_backend_environment(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_backend_environment(text) TO authenticated;

NOTIFY pgrst, 'reload schema';
