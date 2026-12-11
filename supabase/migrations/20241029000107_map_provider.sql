-- PAD-17: which map provider the app draws with. 'maplibre' (default, OpenFreeMap tiles)
-- or 'google' (Google Maps: react-native-maps on Android, the Maps JavaScript API on web).
-- Anyone (guests too) can read it; only an admin can change it. The app falls back to
-- MapLibre when the value is missing or unknown, or Google Maps is unavailable.

INSERT INTO public.system_settings (key, value)
VALUES ('map_provider', '"maplibre"'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Only the two known providers may be stored under this key.
ALTER TABLE public.system_settings
  DROP CONSTRAINT IF EXISTS system_settings_map_provider_check;
ALTER TABLE public.system_settings
  ADD CONSTRAINT system_settings_map_provider_check
  CHECK (key <> 'map_provider' OR value IN ('"maplibre"'::jsonb, '"google"'::jsonb));

CREATE OR REPLACE FUNCTION public.get_map_provider()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v TEXT;
BEGIN
  SELECT value #>> '{}' INTO v FROM system_settings WHERE key = 'map_provider';
  IF v IN ('maplibre', 'google') THEN
    RETURN v;
  END IF;
  RETURN 'maplibre';
END;
$$;

REVOKE ALL ON FUNCTION public.get_map_provider() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_map_provider() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_map_provider(p_provider TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF p_provider IS NULL OR p_provider NOT IN ('maplibre', 'google') THEN
    RETURN jsonb_build_object('error', 'Map provider must be maplibre or google');
  END IF;
  INSERT INTO system_settings (key, value, updated_at, updated_by)
  VALUES ('map_provider', to_jsonb(p_provider), NOW(), auth.uid())
  ON CONFLICT (key) DO UPDATE
    SET value = EXCLUDED.value,
        updated_at = EXCLUDED.updated_at,
        updated_by = EXCLUDED.updated_by;
  RETURN jsonb_build_object('success', true, 'provider', p_provider);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_map_provider(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_map_provider(TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
