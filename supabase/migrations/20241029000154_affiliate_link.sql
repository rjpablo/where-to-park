-- Affiliate link opened from listing and Navigate taps. The URL and cooldown live in
-- system_settings. Anyone can read the public config. Only an admin can change the URL.
-- Opens are counted globally. Admins never increment the count.

ALTER TABLE public.system_settings
  DROP CONSTRAINT IF EXISTS system_settings_affiliate_link_url_check;
ALTER TABLE public.system_settings
  ADD CONSTRAINT system_settings_affiliate_link_url_check
  CHECK (
    key <> 'affiliate_link_url'
    OR (
      jsonb_typeof(value) = 'string'
      AND (value #>> '{}') ~ '^https?://[^[:space:]]+$'
    )
  );

ALTER TABLE public.system_settings
  DROP CONSTRAINT IF EXISTS system_settings_affiliate_link_cooldown_minutes_check;
ALTER TABLE public.system_settings
  ADD CONSTRAINT system_settings_affiliate_link_cooldown_minutes_check
  CHECK (
    key <> 'affiliate_link_cooldown_minutes'
    OR (
      jsonb_typeof(value) = 'number'
      AND (value #>> '{}') ~ '^[0-9]+$'
      AND ((value #>> '{}')::int) BETWEEN 1 AND 1440
    )
  );

ALTER TABLE public.system_settings
  DROP CONSTRAINT IF EXISTS system_settings_affiliate_link_open_count_check;
ALTER TABLE public.system_settings
  ADD CONSTRAINT system_settings_affiliate_link_open_count_check
  CHECK (
    key <> 'affiliate_link_open_count'
    OR (
      jsonb_typeof(value) = 'number'
      AND (value #>> '{}') ~ '^[0-9]+$'
    )
  );

ALTER TABLE public.system_settings
  DROP CONSTRAINT IF EXISTS system_settings_affiliate_link_last_opened_at_check;
ALTER TABLE public.system_settings
  ADD CONSTRAINT system_settings_affiliate_link_last_opened_at_check
  CHECK (
    key <> 'affiliate_link_last_opened_at'
    OR jsonb_typeof(value) = 'string'
  );

INSERT INTO public.system_settings (key, value)
VALUES ('affiliate_link_open_count', '0'::jsonb)
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.affiliate_link_url_value()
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
  SELECT value INTO j FROM system_settings WHERE key = 'affiliate_link_url';
  IF j IS NULL OR jsonb_typeof(j) <> 'string' THEN
    RETURN NULL;
  END IF;
  v := btrim(j #>> '{}');
  IF v ~ '^https?://[^[:space:]]+$' THEN
    RETURN v;
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.affiliate_link_cooldown_minutes_value()
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  j JSONB;
  n INTEGER;
BEGIN
  SELECT value INTO j FROM system_settings WHERE key = 'affiliate_link_cooldown_minutes';
  IF j IS NULL OR jsonb_typeof(j) <> 'number' THEN
    RETURN 5;
  END IF;
  n := (j #>> '{}')::int;
  IF n BETWEEN 1 AND 1440 THEN
    RETURN n;
  END IF;
  RETURN 5;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_affiliate_link_config()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN jsonb_build_object(
    'url', public.affiliate_link_url_value(),
    'cooldown_minutes', public.affiliate_link_cooldown_minutes_value()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_get_affiliate_link_settings()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  count_j JSONB;
  opened_j JSONB;
  open_count INTEGER := 0;
  last_opened TEXT := NULL;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  SELECT value INTO count_j FROM system_settings WHERE key = 'affiliate_link_open_count';
  IF count_j IS NOT NULL AND jsonb_typeof(count_j) = 'number' THEN
    open_count := GREATEST(0, (count_j #>> '{}')::int);
  END IF;
  SELECT value INTO opened_j FROM system_settings WHERE key = 'affiliate_link_last_opened_at';
  IF opened_j IS NOT NULL AND jsonb_typeof(opened_j) = 'string' THEN
    last_opened := opened_j #>> '{}';
  END IF;
  RETURN jsonb_build_object(
    'url', public.affiliate_link_url_value(),
    'cooldown_minutes', public.affiliate_link_cooldown_minutes_value(),
    'open_count', open_count,
    'last_opened_at', last_opened
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_affiliate_link_url(p_url TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v TEXT := btrim(COALESCE(p_url, ''));
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF v = '' THEN
    DELETE FROM system_settings WHERE key = 'affiliate_link_url';
    RETURN jsonb_build_object('success', true, 'url', NULL);
  END IF;
  IF v !~ '^https?://[^[:space:]]+$' THEN
    RETURN jsonb_build_object('error', 'Enter a link that starts with http:// or https://');
  END IF;
  INSERT INTO system_settings (key, value, updated_at, updated_by)
  VALUES ('affiliate_link_url', to_jsonb(v), NOW(), auth.uid())
  ON CONFLICT (key) DO UPDATE
    SET value = EXCLUDED.value,
        updated_at = EXCLUDED.updated_at,
        updated_by = EXCLUDED.updated_by;
  RETURN jsonb_build_object('success', true, 'url', v);
END;
$$;

CREATE OR REPLACE FUNCTION public.record_affiliate_link_open()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  next_count INTEGER;
  opened_at TIMESTAMPTZ := NOW();
BEGIN
  IF auth.uid() IS NOT NULL AND public.is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('success', false, 'error', 'exempt');
  END IF;
  IF public.affiliate_link_url_value() IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_configured');
  END IF;
  INSERT INTO system_settings (key, value, updated_at)
  VALUES ('affiliate_link_open_count', '1'::jsonb, opened_at)
  ON CONFLICT (key) DO UPDATE
    SET value = to_jsonb(COALESCE((system_settings.value #>> '{}')::int, 0) + 1),
        updated_at = opened_at
  RETURNING (value #>> '{}')::int INTO next_count;
  INSERT INTO system_settings (key, value, updated_at)
  VALUES (
    'affiliate_link_last_opened_at',
    to_jsonb(to_char(opened_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    opened_at
  )
  ON CONFLICT (key) DO UPDATE
    SET value = EXCLUDED.value,
        updated_at = EXCLUDED.updated_at;
  RETURN jsonb_build_object(
    'success', true,
    'open_count', next_count,
    'last_opened_at', opened_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.affiliate_link_url_value() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.affiliate_link_cooldown_minutes_value() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_affiliate_link_config() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_get_affiliate_link_settings() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_affiliate_link_url(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_affiliate_link_open() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_affiliate_link_config() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_affiliate_link_settings() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_affiliate_link_url(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_affiliate_link_open() TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
