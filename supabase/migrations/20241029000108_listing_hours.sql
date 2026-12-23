-- Business hours on a listing. Open all day stores no clock times.
-- Otherwise both times are a clock face (HH:MM), including overnight when close is earlier.

ALTER TABLE public.locations
  ADD COLUMN IF NOT EXISTS open_all_day boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS opens_at time,
  ADD COLUMN IF NOT EXISTS closes_at time;

CREATE OR REPLACE FUNCTION public.set_listing_hours(
  p_location_id uuid,
  p_open_all_day boolean,
  p_opens text,
  p_closes text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_operator uuid;
  v_all_day boolean := COALESCE(p_open_all_day, false);
  v_opens text := NULLIF(btrim(COALESCE(p_opens, '')), '');
  v_closes text := NULLIF(btrim(COALESCE(p_closes, '')), '');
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
  IF NOT v_all_day AND (
    v_opens IS NULL OR v_opens !~ '^\d{2}:\d{2}$'
    OR substring(v_opens, 1, 2)::int > 23 OR substring(v_opens, 4, 2)::int > 59
    OR v_closes IS NULL OR v_closes !~ '^\d{2}:\d{2}$'
    OR substring(v_closes, 1, 2)::int > 23 OR substring(v_closes, 4, 2)::int > 59
  ) THEN
    RETURN jsonb_build_object('error', 'hours_required');
  END IF;

  UPDATE locations SET
    open_all_day = v_all_day,
    opens_at = CASE WHEN v_all_day THEN NULL ELSE v_opens::time END,
    closes_at = CASE WHEN v_all_day THEN NULL ELSE v_closes::time END
  WHERE id = p_location_id;

  RETURN jsonb_build_object('success', true, 'open_all_day', v_all_day);
END;
$$;

REVOKE ALL ON FUNCTION public.set_listing_hours(uuid, boolean, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_listing_hours(uuid, boolean, text, text) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
