-- 0162: The wait before a custom web ad renders is a Custom Ads setting.
-- Default 1000 milliseconds. Anyone can read it. Only an admin can change it.

ALTER TABLE public.system_settings
  DROP CONSTRAINT IF EXISTS system_settings_custom_ad_delay_ms_check;
ALTER TABLE public.system_settings
  ADD CONSTRAINT system_settings_custom_ad_delay_ms_check
  CHECK (
    key <> 'custom_ad_delay_ms'
    OR (
      jsonb_typeof(value) = 'number'
      AND (value #>> '{}') ~ '^[0-9]+$'
      AND ((value #>> '{}')::int) BETWEEN 0 AND 10000
    )
  );

INSERT INTO public.system_settings (key, value)
VALUES ('custom_ad_delay_ms', '1000'::jsonb)
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.custom_ad_delay_ms_value()
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  j jsonb;
  n integer;
BEGIN
  SELECT value INTO j FROM system_settings WHERE key = 'custom_ad_delay_ms';
  IF j IS NULL OR jsonb_typeof(j) <> 'number' THEN
    RETURN 1000;
  END IF;
  n := (j #>> '{}')::int;
  IF n BETWEEN 0 AND 10000 THEN
    RETURN n;
  END IF;
  RETURN 1000;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_custom_ad_delay()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN jsonb_build_object('delay_ms', public.custom_ad_delay_ms_value());
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_custom_ad_delay(p_delay_ms integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF p_delay_ms IS NULL OR p_delay_ms < 0 OR p_delay_ms > 10000 THEN
    RETURN jsonb_build_object('error', 'Enter a delay from 0 to 10000 milliseconds');
  END IF;

  INSERT INTO public.system_settings (key, value, updated_at, updated_by)
  VALUES ('custom_ad_delay_ms', to_jsonb(p_delay_ms), now(), auth.uid())
  ON CONFLICT (key) DO UPDATE
    SET value = EXCLUDED.value,
        updated_at = EXCLUDED.updated_at,
        updated_by = EXCLUDED.updated_by;

  RETURN jsonb_build_object('success', true, 'delay_ms', p_delay_ms);
END;
$$;

REVOKE ALL ON FUNCTION public.custom_ad_delay_ms_value() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_custom_ad_delay() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_custom_ad_delay() TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_set_custom_ad_delay(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_custom_ad_delay(integer) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
