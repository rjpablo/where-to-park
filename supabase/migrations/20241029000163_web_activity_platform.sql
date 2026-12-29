-- 0163: Web activity logs name the phone: web (and) or web (ios).
-- A computer stays web. The Web filter includes those phone rows.

ALTER TABLE public.user_activities DROP CONSTRAINT IF EXISTS user_activities_platform_check;
ALTER TABLE public.user_activities
  ADD CONSTRAINT user_activities_platform_check
  CHECK (platform IN ('android', 'web', 'ios', 'unknown', 'web (and)', 'web (ios)'));

CREATE OR REPLACE FUNCTION public.activity_platform_matches(p_stored text, p_filter text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT p_filter IS NULL
      OR p_stored = p_filter
      OR (p_filter = 'web' AND p_stored IN ('web (and)', 'web (ios)'));
$$;

REVOKE ALL ON FUNCTION public.activity_platform_matches(text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.log_user_activity(
  p_activity_type text,
  p_location_id uuid DEFAULT NULL,
  p_device_id text DEFAULT NULL,
  p_platform text DEFAULT 'unknown',
  p_source text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_device_id text := NULLIF(btrim(COALESCE(p_device_id, '')), '');
  v_platform text := lower(btrim(COALESCE(p_platform, 'unknown')));
  v_source text := NULLIF(lower(btrim(COALESCE(p_source, ''))), '');
  v_metadata jsonb := COALESCE(p_metadata, '{}'::jsonb);
  v_recent_count integer;
  v_id bigint;
BEGIN
  IF p_activity_type IS NULL OR p_activity_type NOT IN (
    'listing_view',
    'listing_navigate',
    'listing_spot_check',
    'listing_shortcut_add',
    'listing_shortcut_remove',
    'listing_tab_view',
    'listing_photo_open',
    'listing_review_submit',
    'listing_report_submit',
    'listing_reserve_start',
    'listing_reservation_request',
    'listing_chat_open',
    'listing_chat_message',
    'parking_search',
    'search_filter_change',
    'search_share',
    'sign_up',
    'sign_in',
    'sign_out',
    'onboarding_complete',
    'onboarding_skip',
    'vehicle_add',
    'vehicle_select',
    'push_opt_in',
    'web_open_in_app_tap',
    'custom_ad_click',
    'app_install'
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_activity_type');
  END IF;

  IF NOT public.activity_logging_enabled(p_activity_type) THEN
    RETURN jsonb_build_object('ok', true, 'skipped', true);
  END IF;

  IF v_device_id IS NOT NULL AND v_device_id !~ '^[A-Za-z0-9_-]{8,64}$' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_device_id');
  END IF;

  IF v_user_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user_id) THEN
    v_user_id := NULL;
  END IF;

  IF v_user_id IS NULL AND v_device_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'actor_required');
  END IF;

  IF v_platform NOT IN ('android', 'web', 'ios', 'unknown', 'web (and)', 'web (ios)') THEN
    v_platform := 'unknown';
  END IF;

  IF v_source IS NOT NULL AND (char_length(v_source) > 40 OR v_source !~ '^[a-z0-9_-]+$') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_source');
  END IF;

  IF jsonb_typeof(v_metadata) <> 'object' OR octet_length(v_metadata::text) > 4096 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_metadata');
  END IF;

  IF p_location_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.locations WHERE id = p_location_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_location');
  END IF;

  -- Rate limit: 120 events per minute per signed-in user or guest device.
  IF v_user_id IS NOT NULL THEN
    SELECT count(*)::integer INTO v_recent_count
      FROM public.user_activities
     WHERE user_id = v_user_id
       AND created_at > now() - interval '1 minute';
  ELSE
    SELECT count(*)::integer INTO v_recent_count
      FROM public.user_activities
     WHERE device_id = v_device_id
       AND created_at > now() - interval '1 minute';
  END IF;

  IF v_recent_count >= 120 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'rate_limited');
  END IF;

  -- 10-minute deduplication for listing_view per actor + listing.
  IF p_activity_type = 'listing_view' AND p_location_id IS NOT NULL THEN
    IF v_user_id IS NOT NULL THEN
      IF EXISTS (
        SELECT 1
          FROM public.user_activities
         WHERE activity_type = 'listing_view'
           AND location_id = p_location_id
           AND user_id = v_user_id
           AND created_at > now() - interval '10 minutes'
      ) THEN
        RETURN jsonb_build_object('ok', true, 'deduplicated', true);
      END IF;
    ELSE
      IF EXISTS (
        SELECT 1
          FROM public.user_activities
         WHERE activity_type = 'listing_view'
           AND location_id = p_location_id
           AND device_id = v_device_id
           AND created_at > now() - interval '10 minutes'
      ) THEN
        RETURN jsonb_build_object('ok', true, 'deduplicated', true);
      END IF;
    END IF;
  END IF;

  -- One install per device.
  IF p_activity_type = 'app_install' AND v_device_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
        FROM public.user_activities
       WHERE activity_type = 'app_install'
         AND device_id = v_device_id
    ) THEN
      RETURN jsonb_build_object('ok', true, 'deduplicated', true);
    END IF;
  END IF;

  BEGIN
    INSERT INTO public.user_activities (
      activity_type,
      user_id,
      device_id,
      location_id,
      platform,
      source,
      metadata
    )
    VALUES (
      p_activity_type,
      v_user_id,
      v_device_id,
      p_location_id,
      v_platform,
      v_source,
      v_metadata
    )
    RETURNING id INTO v_id;
  EXCEPTION
    WHEN unique_violation THEN
      RETURN jsonb_build_object('ok', true, 'deduplicated', true);
  END;

  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$$;

REVOKE ALL ON FUNCTION public.log_user_activity(text, uuid, text, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_user_activity(text, uuid, text, text, text, jsonb) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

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
      AND public.activity_platform_matches(ua.platform, v_platform)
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
      AND public.activity_platform_matches(ua.platform, v_platform)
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
      AND public.activity_platform_matches(ua.platform, v_platform)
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
      AND public.activity_platform_matches(ua.platform, v_platform)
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
      AND public.activity_platform_matches(ua.platform, v_platform)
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
      AND public.activity_platform_matches(ua.platform, v_platform)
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

REVOKE ALL ON FUNCTION public.admin_activity_overview(timestamptz, timestamptz, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_activity_overview(timestamptz, timestamptz, text, boolean) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_listing_activity_summary(timestamptz, timestamptz, text, boolean, text, text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_listing_activity_summary(timestamptz, timestamptz, text, boolean, text, text, integer, integer) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_listing_activity_detail(uuid, timestamptz, timestamptz, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_listing_activity_detail(uuid, timestamptz, timestamptz, text, boolean) TO authenticated;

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
      AND public.activity_platform_matches(ua.platform, v_platform)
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

CREATE OR REPLACE FUNCTION public.listing_activity_feed(
  p_location_id uuid,
  p_start timestamptz,
  p_end timestamptz,
  p_activity_types text[] DEFAULT NULL,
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
  v_disabled jsonb;
BEGIN
  IF NOT public.can_view_listing_activity(p_location_id) THEN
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
    WHERE ua.location_id = p_location_id
      AND ua.created_at >= p_start
      AND ua.created_at < p_end
      AND (
        p_activity_types IS NULL
        OR (
          cardinality(p_activity_types) > 0
          AND ua.activity_type = ANY(p_activity_types)
        )
      )
      AND (
        v_actor IS NULL
        OR (v_actor = 'user' AND ua.user_id IS NOT NULL)
        OR (v_actor = 'guest' AND ua.user_id IS NULL)
      )
      AND public.activity_platform_matches(ua.platform, v_platform)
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

  -- Types turned off in System Settings, so the tab's activity filter can hide them
  -- like the admin Recent Log does (admin_activity_logging is admin-only).
  SELECT value INTO v_disabled
  FROM public.system_settings
  WHERE key = 'activity_logging_disabled';
  IF v_disabled IS NULL OR jsonb_typeof(v_disabled) <> 'array' THEN
    v_disabled := '[]'::jsonb;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'has_more', v_has_more,
    'items', v_rows,
    'disabled', v_disabled
  );
END;
$$;

REVOKE ALL ON FUNCTION public.listing_activity_feed(uuid, timestamptz, timestamptz, text[], text, text, boolean, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.listing_activity_feed(uuid, timestamptz, timestamptz, text[], text, text, boolean, integer, integer) TO authenticated;

NOTIFY pgrst, 'reload schema';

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
      AND public.activity_platform_matches(ua.platform, v_platform)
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

CREATE OR REPLACE FUNCTION public.admin_guest_activity_feed(
  p_device_id text,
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
  v_device text := NULLIF(btrim(COALESCE(p_device_id, '')), '');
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
  IF v_device IS NULL OR v_device !~ '^[A-Za-z0-9_-]{8,64}$' THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.user_activities
    WHERE device_id = v_device
      AND user_id IS NULL
  ) THEN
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
      NULL::text AS user_name,
      ua.device_id,
      ua.location_id,
      l.name AS location_name,
      ua.platform,
      ua.source,
      ua.metadata,
      ua.created_at
    FROM public.user_activities ua
    LEFT JOIN public.locations l ON l.id = ua.location_id
    WHERE ua.device_id = v_device
      AND ua.user_id IS NULL
      AND ua.created_at >= p_start
      AND ua.created_at < p_end
      AND (
        p_activity_types IS NULL
        OR (
          cardinality(p_activity_types) > 0
          AND ua.activity_type = ANY(p_activity_types)
        )
      )
      AND public.activity_platform_matches(ua.platform, v_platform)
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

REVOKE ALL ON FUNCTION public.admin_guest_activity_feed(text, timestamptz, timestamptz, text[], text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_guest_activity_feed(text, timestamptz, timestamptz, text[], text, integer, integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
