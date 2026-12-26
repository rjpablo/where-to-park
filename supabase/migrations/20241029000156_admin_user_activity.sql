-- 0156: Admin user profile and that user's activity feed.
-- Admins open a signed-in person from an activity card. The profile returns
-- public name and photo plus account type. It never returns phone or email.
-- The feed is that user's logged activities, newest first.

CREATE OR REPLACE FUNCTION public.admin_user_profile(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_row public.profiles%ROWTYPE;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF p_user_id IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  SELECT * INTO v_row FROM public.profiles WHERE id = p_user_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'id', v_row.id,
    'display_name', v_row.display_name,
    'avatar_url', v_row.avatar_url,
    'account_type', COALESCE(v_row.account_type, 'driver'),
    'is_admin', COALESCE(v_row.is_admin, false)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_user_profile(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_user_profile(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_user_activity_feed(
  p_user_id uuid,
  p_start timestamptz,
  p_end timestamptz,
  p_activity_types text[] DEFAULT NULL,
  p_platform text DEFAULT NULL,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_platform text := NULLIF(lower(btrim(COALESCE(p_platform, ''))), '');
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_rows jsonb;
  v_has_more boolean := false;
  v_fetched integer := 0;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF p_user_id IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF p_start IS NULL OR p_end IS NULL OR p_end <= p_start THEN
    RETURN jsonb_build_object('error', 'invalid_range');
  END IF;

  WITH rows AS (
    SELECT
      ua.id,
      ua.activity_type,
      ua.user_id,
      p.display_name AS user_name,
      ua.device_id,
      ua.location_id,
      l.name AS location_name,
      ua.platform,
      ua.source,
      ua.metadata,
      ua.created_at
    FROM public.user_activities ua
    LEFT JOIN public.profiles p ON p.id = ua.user_id
    LEFT JOIN public.locations l ON l.id = ua.location_id
    WHERE ua.user_id = p_user_id
      AND ua.created_at >= p_start
      AND ua.created_at < p_end
      AND (
        p_activity_types IS NULL
        OR (
          cardinality(p_activity_types) > 0
          AND ua.activity_type = ANY(p_activity_types)
        )
      )
      AND (v_platform IS NULL OR ua.platform = v_platform)
    ORDER BY ua.created_at DESC, ua.id DESC
    LIMIT v_limit + 1
    OFFSET v_offset
  ),
  trimmed AS (
    SELECT * FROM rows LIMIT v_limit
  )
  SELECT
    (SELECT COUNT(*)::integer FROM rows),
    COALESCE((SELECT jsonb_agg(row_to_json(trimmed)::jsonb ORDER BY trimmed.created_at DESC, trimmed.id DESC) FROM trimmed), '[]'::jsonb)
  INTO v_fetched, v_rows;

  v_has_more := v_fetched > v_limit;

  RETURN jsonb_build_object(
    'success', true,
    'has_more', v_has_more,
    'items', v_rows
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_user_activity_feed(uuid, timestamptz, timestamptz, text[], text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_user_activity_feed(uuid, timestamptz, timestamptz, text[], text, integer, integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
