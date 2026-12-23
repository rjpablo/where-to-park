-- Recent Log can filter by several activity types at once.
-- Null means every type. An empty array matches nothing.
-- Replaces admin_activity_feed's single p_activity_type argument.

DROP FUNCTION IF EXISTS public.admin_activity_feed(
  timestamptz, timestamptz, text, uuid, text, text, boolean, integer, integer
);

CREATE OR REPLACE FUNCTION public.admin_activity_feed(
  p_start timestamptz,
  p_end timestamptz,
  p_activity_types text[] DEFAULT NULL,
  p_location_id uuid DEFAULT NULL,
  p_actor_kind text DEFAULT NULL,
  p_platform text DEFAULT NULL,
  p_exclude_internal boolean DEFAULT true,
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
  v_actor text := NULLIF(lower(btrim(COALESCE(p_actor_kind, ''))), '');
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
    WHERE ua.created_at >= p_start
      AND ua.created_at < p_end
      AND (
        p_activity_types IS NULL
        OR (
          cardinality(p_activity_types) > 0
          AND ua.activity_type = ANY(p_activity_types)
        )
      )
      AND (p_location_id IS NULL OR ua.location_id = p_location_id)
      AND (
        v_actor IS NULL
        OR (v_actor = 'user' AND ua.user_id IS NOT NULL)
        OR (v_actor = 'guest' AND ua.user_id IS NULL)
      )
      AND (v_platform IS NULL OR ua.platform = v_platform)
      AND (
        NOT COALESCE(p_exclude_internal, true)
        OR (
          COALESCE(p.is_admin, false) = false
          AND NOT (
            ua.user_id IS NOT NULL
            AND ua.location_id IS NOT NULL
            AND public.is_location_operator_member(ua.location_id, ua.user_id)
          )
        )
      )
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

REVOKE ALL ON FUNCTION public.admin_activity_feed(timestamptz, timestamptz, text[], uuid, text, text, boolean, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_activity_feed(timestamptz, timestamptz, text[], uuid, text, text, boolean, integer, integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
