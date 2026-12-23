-- 0118: Admin activity report RPCs (Overview, Listings summary, Listing detail, Recent Log).
-- Admin-only via public.is_admin(auth.uid()). Aggregates server-side so the app never
-- downloads raw user_activities rows to compute metrics.

CREATE OR REPLACE FUNCTION public.admin_activity_overview(
  p_start timestamptz,
  p_end timestamptz,
  p_platform text DEFAULT NULL,
  p_exclude_internal boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_platform text := NULLIF(lower(btrim(COALESCE(p_platform, ''))), '');
  v_summary jsonb;
  v_by_type jsonb;
  v_daily jsonb;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF p_start IS NULL OR p_end IS NULL OR p_end <= p_start THEN
    RETURN jsonb_build_object('error', 'invalid_range');
  END IF;

  WITH filtered AS (
    SELECT
      ua.activity_type,
      ua.user_id,
      ua.device_id,
      ua.location_id,
      ua.created_at,
      COALESCE('u:' || ua.user_id::text, 'd:' || ua.device_id) AS actor_key
    FROM public.user_activities ua
    LEFT JOIN public.profiles p ON p.id = ua.user_id
    WHERE ua.created_at >= p_start
      AND ua.created_at < p_end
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
  )
  SELECT jsonb_build_object(
    'active_actors', COALESCE(COUNT(DISTINCT actor_key), 0),
    'active_users', COALESCE(COUNT(DISTINCT user_id) FILTER (WHERE user_id IS NOT NULL), 0),
    'active_guests', COALESCE(COUNT(DISTINCT device_id) FILTER (WHERE user_id IS NULL AND device_id IS NOT NULL), 0),
    'sign_ups', COALESCE(COUNT(*) FILTER (WHERE activity_type = 'sign_up'), 0),
    'searches', COALESCE(COUNT(*) FILTER (WHERE activity_type = 'parking_search'), 0),
    'listing_views', COALESCE(COUNT(*) FILTER (WHERE activity_type = 'listing_view'), 0),
    'listing_navigates', COALESCE(COUNT(*) FILTER (WHERE activity_type = 'listing_navigate'), 0),
    'reservations', COALESCE(COUNT(*) FILTER (WHERE activity_type = 'listing_reservation_request'), 0)
  )
  INTO v_summary
  FROM filtered;

  WITH filtered AS (
    SELECT
      ua.activity_type,
      COALESCE('u:' || ua.user_id::text, 'd:' || ua.device_id) AS actor_key
    FROM public.user_activities ua
    LEFT JOIN public.profiles p ON p.id = ua.user_id
    WHERE ua.created_at >= p_start
      AND ua.created_at < p_end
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
  )
  SELECT COALESCE(jsonb_agg(row_to_json(x)::jsonb ORDER BY x.total DESC, x.activity_type ASC), '[]'::jsonb)
  INTO v_by_type
  FROM (
    SELECT
      activity_type,
      COUNT(*)::bigint AS total,
      COUNT(DISTINCT actor_key)::bigint AS unique_actors
    FROM filtered
    GROUP BY activity_type
  ) x;

  WITH filtered AS (
    SELECT
      ua.activity_type,
      to_char(ua.created_at AT TIME ZONE 'Asia/Manila', 'YYYY-MM-DD') AS day
    FROM public.user_activities ua
    LEFT JOIN public.profiles p ON p.id = ua.user_id
    WHERE ua.created_at >= p_start
      AND ua.created_at < p_end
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
  )
  SELECT COALESCE(jsonb_agg(row_to_json(d)::jsonb ORDER BY d.day DESC), '[]'::jsonb)
  INTO v_daily
  FROM (
    SELECT
      day,
      COUNT(*) FILTER (WHERE activity_type = 'parking_search')::bigint AS searches,
      COUNT(*) FILTER (WHERE activity_type = 'listing_view')::bigint AS listing_views,
      COUNT(*) FILTER (WHERE activity_type = 'listing_navigate')::bigint AS listing_navigates,
      COUNT(*) FILTER (WHERE activity_type = 'sign_up')::bigint AS sign_ups
    FROM filtered
    GROUP BY day
  ) d;

  RETURN jsonb_build_object(
    'success', true,
    'summary', v_summary,
    'by_type', v_by_type,
    'daily', v_daily
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_listing_activity_summary(
  p_start timestamptz,
  p_end timestamptz,
  p_platform text DEFAULT NULL,
  p_exclude_internal boolean DEFAULT true,
  p_sort text DEFAULT 'views',
  p_search text DEFAULT NULL,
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
  v_search text := NULLIF(btrim(COALESCE(p_search, '')), '');
  v_sort text := lower(btrim(COALESCE(p_sort, 'views')));
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_total bigint;
  v_items jsonb;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF p_start IS NULL OR p_end IS NULL OR p_end <= p_start THEN
    RETURN jsonb_build_object('error', 'invalid_range');
  END IF;
  IF v_sort NOT IN ('views', 'navigates', 'shortcuts', 'reservations') THEN
    v_sort := 'views';
  END IF;

  WITH filtered AS (
    SELECT
      ua.location_id,
      ua.activity_type,
      COALESCE('u:' || ua.user_id::text, 'd:' || ua.device_id) AS actor_key
    FROM public.user_activities ua
    LEFT JOIN public.profiles p ON p.id = ua.user_id
    WHERE ua.location_id IS NOT NULL
      AND ua.created_at >= p_start
      AND ua.created_at < p_end
      AND (v_platform IS NULL OR ua.platform = v_platform)
      AND (
        NOT COALESCE(p_exclude_internal, true)
        OR (
          COALESCE(p.is_admin, false) = false
          AND NOT (
            ua.user_id IS NOT NULL
            AND public.is_location_operator_member(ua.location_id, ua.user_id)
          )
        )
      )
  ),
  agg AS (
    SELECT
      f.location_id,
      l.name AS location_name,
      COUNT(*) FILTER (WHERE f.activity_type = 'listing_view')::bigint AS views,
      COUNT(DISTINCT f.actor_key) FILTER (WHERE f.activity_type = 'listing_view')::bigint AS unique_viewers,
      COUNT(*) FILTER (WHERE f.activity_type = 'listing_navigate')::bigint AS navigates,
      CASE
        WHEN COUNT(*) FILTER (WHERE f.activity_type = 'listing_view') > 0 THEN
          ROUND(
            (COUNT(*) FILTER (WHERE f.activity_type = 'listing_navigate')::numeric * 100.0)
            / COUNT(*) FILTER (WHERE f.activity_type = 'listing_view')::numeric,
            1
          )
        ELSE 0
      END AS nav_rate_pct,
      COUNT(*) FILTER (WHERE f.activity_type = 'listing_shortcut_add')::bigint AS shortcuts_added,
      COUNT(*) FILTER (WHERE f.activity_type = 'listing_reservation_request')::bigint AS reservations,
      COUNT(*) FILTER (WHERE f.activity_type = 'listing_review_submit')::bigint AS reviews,
      COUNT(*) FILTER (WHERE f.activity_type = 'listing_chat_open')::bigint AS chats,
      COUNT(*)::bigint AS total_events
    FROM filtered f
    JOIN public.locations l ON l.id = f.location_id
    WHERE v_search IS NULL OR l.name ILIKE '%' || v_search || '%'
    GROUP BY f.location_id, l.name
  ),
  counted AS (
    SELECT COUNT(*)::bigint AS total_count FROM agg
  ),
  paged AS (
    SELECT *
    FROM agg
    ORDER BY
      CASE WHEN v_sort = 'views' THEN views END DESC,
      CASE WHEN v_sort = 'navigates' THEN navigates END DESC,
      CASE WHEN v_sort = 'shortcuts' THEN shortcuts_added END DESC,
      CASE WHEN v_sort = 'reservations' THEN reservations END DESC,
      total_events DESC,
      location_name ASC
    LIMIT v_limit
    OFFSET v_offset
  )
  SELECT
    (SELECT total_count FROM counted),
    COALESCE((SELECT jsonb_agg(row_to_json(paged)::jsonb) FROM paged), '[]'::jsonb)
  INTO v_total, v_items;

  RETURN jsonb_build_object(
    'success', true,
    'total_count', COALESCE(v_total, 0),
    'items', v_items
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_listing_activity_detail(
  p_location_id uuid,
  p_start timestamptz,
  p_end timestamptz,
  p_platform text DEFAULT NULL,
  p_exclude_internal boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_platform text := NULLIF(lower(btrim(COALESCE(p_platform, ''))), '');
  v_name text;
  v_counts jsonb;
  v_sources jsonb;
  v_nav_apps jsonb;
  v_daily jsonb;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF p_location_id IS NULL THEN
    RETURN jsonb_build_object('error', 'location_required');
  END IF;
  IF p_start IS NULL OR p_end IS NULL OR p_end <= p_start THEN
    RETURN jsonb_build_object('error', 'invalid_range');
  END IF;

  SELECT name INTO v_name FROM public.locations WHERE id = p_location_id;
  IF v_name IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  WITH filtered AS (
    SELECT
      ua.activity_type,
      ua.source,
      ua.metadata,
      ua.created_at,
      COALESCE('u:' || ua.user_id::text, 'd:' || ua.device_id) AS actor_key
    FROM public.user_activities ua
    LEFT JOIN public.profiles p ON p.id = ua.user_id
    WHERE ua.location_id = p_location_id
      AND ua.created_at >= p_start
      AND ua.created_at < p_end
      AND (v_platform IS NULL OR ua.platform = v_platform)
      AND (
        NOT COALESCE(p_exclude_internal, true)
        OR (
          COALESCE(p.is_admin, false) = false
          AND NOT (
            ua.user_id IS NOT NULL
            AND public.is_location_operator_member(ua.location_id, ua.user_id)
          )
        )
      )
  )
  SELECT jsonb_build_object(
    'views', COALESCE(COUNT(*) FILTER (WHERE activity_type = 'listing_view'), 0),
    'unique_viewers', COALESCE(COUNT(DISTINCT actor_key) FILTER (WHERE activity_type = 'listing_view'), 0),
    'navigates', COALESCE(COUNT(*) FILTER (WHERE activity_type = 'listing_navigate'), 0),
    'navigates_from_details', COALESCE(COUNT(*) FILTER (WHERE activity_type = 'listing_navigate' AND source = 'details'), 0),
    'navigates_from_list', COALESCE(COUNT(*) FILTER (WHERE activity_type = 'listing_navigate' AND source = 'list_navigate'), 0),
    'nav_rate_pct', CASE
      WHEN COUNT(*) FILTER (WHERE activity_type = 'listing_view') > 0 THEN
        ROUND(
          (COUNT(*) FILTER (WHERE activity_type = 'listing_navigate')::numeric * 100.0)
          / COUNT(*) FILTER (WHERE activity_type = 'listing_view')::numeric,
          1
        )
      ELSE 0
    END,
    'shortcuts_added', COALESCE(COUNT(*) FILTER (WHERE activity_type = 'listing_shortcut_add'), 0),
    'shortcuts_removed', COALESCE(COUNT(*) FILTER (WHERE activity_type = 'listing_shortcut_remove'), 0),
    'tab_views', COALESCE(COUNT(*) FILTER (WHERE activity_type = 'listing_tab_view'), 0),
    'photo_opens', COALESCE(COUNT(*) FILTER (WHERE activity_type = 'listing_photo_open'), 0),
    'reviews', COALESCE(COUNT(*) FILTER (WHERE activity_type = 'listing_review_submit'), 0),
    'reports', COALESCE(COUNT(*) FILTER (WHERE activity_type = 'listing_report_submit'), 0),
    'reserve_starts', COALESCE(COUNT(*) FILTER (WHERE activity_type = 'listing_reserve_start'), 0),
    'reservations', COALESCE(COUNT(*) FILTER (WHERE activity_type = 'listing_reservation_request'), 0),
    'chat_opens', COALESCE(COUNT(*) FILTER (WHERE activity_type = 'listing_chat_open'), 0),
    'chat_messages', COALESCE(COUNT(*) FILTER (WHERE activity_type = 'listing_chat_message'), 0)
  )
  INTO v_counts
  FROM filtered;

  WITH filtered AS (
    SELECT ua.activity_type, ua.source, ua.metadata, ua.created_at
    FROM public.user_activities ua
    LEFT JOIN public.profiles p ON p.id = ua.user_id
    WHERE ua.location_id = p_location_id
      AND ua.created_at >= p_start
      AND ua.created_at < p_end
      AND (v_platform IS NULL OR ua.platform = v_platform)
      AND (
        NOT COALESCE(p_exclude_internal, true)
        OR (
          COALESCE(p.is_admin, false) = false
          AND NOT (
            ua.user_id IS NOT NULL
            AND public.is_location_operator_member(ua.location_id, ua.user_id)
          )
        )
      )
  )
  SELECT
    COALESCE((
      SELECT jsonb_agg(row_to_json(s)::jsonb ORDER BY s.count DESC, s.source ASC)
      FROM (
        SELECT COALESCE(source, 'direct') AS source, COUNT(*)::bigint AS count
        FROM filtered
        WHERE activity_type = 'listing_view'
        GROUP BY COALESCE(source, 'direct')
      ) s
    ), '[]'::jsonb),
    COALESCE((
      SELECT jsonb_agg(row_to_json(n)::jsonb ORDER BY n.count DESC, n.nav_app ASC)
      FROM (
        SELECT COALESCE(NULLIF(metadata->>'nav_app', ''), 'default') AS nav_app, COUNT(*)::bigint AS count
        FROM filtered
        WHERE activity_type = 'listing_navigate'
        GROUP BY COALESCE(NULLIF(metadata->>'nav_app', ''), 'default')
      ) n
    ), '[]'::jsonb),
    COALESCE((
      SELECT jsonb_agg(row_to_json(d)::jsonb ORDER BY d.day DESC)
      FROM (
        SELECT
          to_char(created_at AT TIME ZONE 'Asia/Manila', 'YYYY-MM-DD') AS day,
          COUNT(*) FILTER (WHERE activity_type = 'listing_view')::bigint AS views,
          COUNT(*) FILTER (WHERE activity_type = 'listing_navigate')::bigint AS navigates
        FROM filtered
        GROUP BY to_char(created_at AT TIME ZONE 'Asia/Manila', 'YYYY-MM-DD')
      ) d
    ), '[]'::jsonb)
  INTO v_sources, v_nav_apps, v_daily;

  RETURN jsonb_build_object(
    'success', true,
    'location_id', p_location_id,
    'location_name', v_name,
    'counts', v_counts,
    'sources', v_sources,
    'nav_apps', v_nav_apps,
    'daily', v_daily
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_activity_feed(
  p_start timestamptz,
  p_end timestamptz,
  p_activity_type text DEFAULT NULL,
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
  v_type text := NULLIF(btrim(COALESCE(p_activity_type, '')), '');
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
      AND (v_type IS NULL OR ua.activity_type = v_type)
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

REVOKE ALL ON FUNCTION public.admin_activity_overview(timestamptz, timestamptz, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_activity_overview(timestamptz, timestamptz, text, boolean) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_listing_activity_summary(timestamptz, timestamptz, text, boolean, text, text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_listing_activity_summary(timestamptz, timestamptz, text, boolean, text, text, integer, integer) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_listing_activity_detail(uuid, timestamptz, timestamptz, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_listing_activity_detail(uuid, timestamptz, timestamptz, text, boolean) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_activity_feed(timestamptz, timestamptz, text, uuid, text, text, boolean, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_activity_feed(timestamptz, timestamptz, text, uuid, text, text, boolean, integer, integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
