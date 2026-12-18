-- 0117: User activity logging (append-only event log + RPC for guests & signed-in users).
-- Tracks app and listing engagement for admin reporting. Writes go only through
-- log_user_activity() (SECURITY DEFINER, allowlisted, rate-limited, 10-min listing_view dedupe).

CREATE TABLE IF NOT EXISTS public.user_activities (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  activity_type text NOT NULL CHECK (activity_type IN (
    'listing_view',
    'listing_navigate',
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
    'web_open_in_app_tap'
  )),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  device_id text CHECK (device_id IS NULL OR device_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  location_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  platform text NOT NULL DEFAULT 'unknown' CHECK (platform IN ('android', 'web', 'ios', 'unknown')),
  source text CHECK (source IS NULL OR (char_length(source) <= 40 AND source ~ '^[a-z0-9_-]+$')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (
    jsonb_typeof(metadata) = 'object' AND octet_length(metadata::text) <= 4096
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_activities_actor_present CHECK (user_id IS NOT NULL OR device_id IS NOT NULL)
);

-- Reporting & feed indexes
CREATE INDEX IF NOT EXISTS idx_user_activities_location_type_created
  ON public.user_activities (location_id, activity_type, created_at DESC)
  WHERE location_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_user_activities_type_created
  ON public.user_activities (activity_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_activities_user_created
  ON public.user_activities (user_id, created_at DESC)
  WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_user_activities_device_created
  ON public.user_activities (device_id, created_at DESC)
  WHERE device_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_user_activities_created
  ON public.user_activities (created_at DESC);

-- Fast 10-minute listing_view deduplication lookups
CREATE INDEX IF NOT EXISTS idx_user_activities_view_dedupe_user
  ON public.user_activities (location_id, user_id, created_at DESC)
  WHERE activity_type = 'listing_view' AND user_id IS NOT NULL AND location_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_user_activities_view_dedupe_device
  ON public.user_activities (location_id, device_id, created_at DESC)
  WHERE activity_type = 'listing_view' AND device_id IS NOT NULL AND location_id IS NOT NULL;

-- Row-Level Security: admin-only SELECT; no direct client writes.
ALTER TABLE public.user_activities ENABLE ROW LEVEL SECURITY;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.user_activities FROM anon, authenticated;
REVOKE SELECT ON public.user_activities FROM anon;
GRANT SELECT ON public.user_activities TO authenticated;

DROP POLICY IF EXISTS user_activities_admin_read ON public.user_activities;
CREATE POLICY user_activities_admin_read ON public.user_activities
  FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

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
    'web_open_in_app_tap'
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_activity_type');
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

  IF v_platform NOT IN ('android', 'web', 'ios', 'unknown') THEN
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

  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$$;

REVOKE ALL ON FUNCTION public.log_user_activity(text, uuid, text, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_user_activity(text, uuid, text, text, text, jsonb) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
