-- Store the affiliate last-opened time as an ISO timestamp the app can parse.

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

REVOKE ALL ON FUNCTION public.record_affiliate_link_open() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_affiliate_link_open() TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
