-- 0126: Time-aware parking search (current date/time rates, overnight, business hours)
-- and Include closed filter. Also fixes rate_fits_vehicle to ignore soft-deleted areas.

CREATE OR REPLACE FUNCTION public.rate_fits_vehicle(
  p_area_id uuid,
  p_rate_vehicle vehicle_type,
  p_vehicle vehicle_type
)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  -- p_rate_vehicle is ignored (always NULL since 0098): the area decides.
  -- 0126: ignore rates whose area was soft-deleted.
  SELECT CASE
    WHEN p_area_id IS NULL THEN true
    ELSE EXISTS (
      SELECT 1 FROM areas a
       WHERE a.id = p_area_id
         AND a.deleted_at IS NULL
         AND (p_vehicle IS NULL OR area_allows_vehicle(a.vehicle_types, p_vehicle))
    )
  END;
$function$;

REVOKE ALL ON FUNCTION public.rate_fits_vehicle(uuid, vehicle_type, vehicle_type) FROM PUBLIC, anon, authenticated;

-- Business hours check in Asia/Manila. Unset hours and 24-hour schedules count as open.
CREATE OR REPLACE FUNCTION public.is_location_open_at(
  p_open_all_day boolean,
  p_opens_at time,
  p_closes_at time,
  p_at timestamptz
)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN COALESCE(p_open_all_day, false) THEN true
    WHEN p_opens_at IS NULL OR p_closes_at IS NULL THEN true
    WHEN p_opens_at = p_closes_at THEN true
    WHEN p_opens_at < p_closes_at THEN
      ((p_at AT TIME ZONE 'Asia/Manila')::time >= p_opens_at
       AND (p_at AT TIME ZONE 'Asia/Manila')::time < p_closes_at)
    ELSE
      ((p_at AT TIME ZONE 'Asia/Manila')::time >= p_opens_at
       OR (p_at AT TIME ZONE 'Asia/Manila')::time < p_closes_at)
  END;
$function$;

REVOKE ALL ON FUNCTION public.is_location_open_at(boolean, time, time, timestamptz) FROM PUBLIC, anon, authenticated;

-- Overnight window check in Asia/Manila (matches price_stay in 0088).
CREATE OR REPLACE FUNCTION public.is_overnight_active_at(
  p_enabled boolean,
  p_start time,
  p_end time,
  p_amount numeric,
  p_at timestamptz
)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN NOT COALESCE(p_enabled, false)
      OR p_start IS NULL OR p_end IS NULL OR p_start = p_end
      OR COALESCE(p_amount, 0) <= 0 THEN false
    WHEN p_start < p_end THEN
      ((p_at AT TIME ZONE 'Asia/Manila')::time >= p_start
       AND (p_at AT TIME ZONE 'Asia/Manila')::time < p_end)
    ELSE
      ((p_at AT TIME ZONE 'Asia/Manila')::time >= p_start
       OR (p_at AT TIME ZONE 'Asia/Manila')::time < p_end)
  END;
$function$;

REVOKE ALL ON FUNCTION public.is_overnight_active_at(boolean, time, time, numeric, timestamptz) FROM PUBLIC, anon, authenticated;

DROP FUNCTION IF EXISTS public.search_nearby(
  numeric, numeric, integer, vehicle_type, boolean, boolean, text, integer, rate_type, boolean, boolean
);

CREATE OR REPLACE FUNCTION public.search_nearby(
  p_lat numeric,
  p_lng numeric,
  p_radius_m integer DEFAULT 1000,
  p_vehicle_type vehicle_type DEFAULT NULL::vehicle_type,
  p_monthly_only boolean DEFAULT false,
  p_hide_full boolean DEFAULT false,
  p_sort_by text DEFAULT 'distance'::text,
  p_limit integer DEFAULT 50,
  p_rate_type rate_type DEFAULT NULL::rate_type,
  p_free_only boolean DEFAULT false,
  p_ev_only boolean DEFAULT false,
  p_include_closed boolean DEFAULT false,
  p_at timestamp with time zone DEFAULT NULL::timestamp with time zone
)
RETURNS TABLE(
  id uuid,
  name text,
  listing_type listing_type,
  address text,
  lat numeric,
  lng numeric,
  distance_m integer,
  available_count integer,
  capacity integer,
  open_status boolean,
  tracking_mode tracking_mode,
  availability_updated_at timestamp with time zone,
  stale_after_min integer,
  verification_status verification_status,
  cover_photo_url text,
  starting_rate numeric,
  avg_rating numeric,
  review_count integer,
  has_monthly boolean,
  starting_rate_info jsonb,
  is_free boolean,
  has_ev_chargers boolean,
  open_all_day boolean,
  opens_at time,
  closes_at time,
  is_closed boolean,
  overnight_active boolean,
  overnight_amount numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_origin GEOGRAPHY;
  v_at TIMESTAMPTZ := COALESCE(p_at, now());
  v_dow INTEGER := EXTRACT(DOW FROM (COALESCE(p_at, now()) AT TIME ZONE 'Asia/Manila'))::integer;
BEGIN
  v_origin := ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::GEOGRAPHY;

  RETURN QUERY
  SELECT
    l.id,
    l.name,
    l.listing_type,
    l.address,
    ST_Y(l.geog::GEOMETRY)::NUMERIC AS lat,
    ST_X(l.geog::GEOMETRY)::NUMERIC AS lng,
    ST_Distance(l.geog, v_origin)::INTEGER AS distance_m,
    -- 0067: free spaces over the monitored areas that take the vehicle (NULL = none monitored).
    location_free_spaces(l.id, p_vehicle_type) AS available_count,
    l.capacity,
    -- 0067: open_status = not Full (Full only when every area taking the vehicle is full).
    NOT location_is_full(l.id, p_vehicle_type) AS open_status,
    l.tracking_mode,
    l.availability_updated_at,
    l.stale_after_min,
    l.verification_status,
    (SELECT storage_path FROM location_photos WHERE location_id = l.id AND is_cover = true LIMIT 1) AS cover_photo_url,
    CASE
      WHEN l.is_free THEN NULL
      WHEN best_rate.rate_type = 'hourly' THEN best_rate.hourly_amount
      ELSE NULL
    END AS starting_rate,
    lrs.avg_rating,
    lrs.review_count,
    (NOT l.is_free AND EXISTS (
      SELECT 1 FROM rates r
      WHERE r.location_id = l.id
        AND r.active = true
        AND r.archived_at IS NULL
        AND r.deleted_at IS NULL
        AND rate_fits_vehicle(r.area_id, r.vehicle_type, p_vehicle_type)
        AND (r.effective_from IS NULL OR r.effective_from <= v_at)
        AND (r.effective_to IS NULL OR r.effective_to >= v_at)
        AND (r.days_of_week IS NULL OR cardinality(r.days_of_week) = 0 OR v_dow = ANY (r.days_of_week))
        AND r.rate_type = 'monthly'
    )) AS has_monthly,
    CASE
      WHEN l.is_free OR best_rate.rate_type IS NULL THEN NULL
      ELSE jsonb_build_object(
        'rate_type', best_rate.rate_type,
        'hourly_amount', best_rate.hourly_amount,
        'daily_amount', best_rate.daily_amount,
        'monthly_amount', best_rate.monthly_amount,
        'first_hours', best_rate.first_hours,
        'first_amount', best_rate.first_amount,
        'succeeding_hourly_amount', best_rate.succeeding_hourly_amount
      )
    END AS starting_rate_info,
    l.is_free,
    l.has_ev_chargers,
    l.open_all_day,
    l.opens_at,
    l.closes_at,
    NOT is_location_open_at(l.open_all_day, l.opens_at, l.closes_at, v_at) AS is_closed,
    (NOT l.is_free
      AND p_rate_type IS NULL
      AND NOT p_monthly_only
      AND is_overnight_active_at(lp.overnight_enabled, lp.overnight_start, lp.overnight_end, lp.overnight_amount, v_at)
    ) AS overnight_active,
    CASE
      WHEN NOT l.is_free
        AND p_rate_type IS NULL
        AND NOT p_monthly_only
        AND is_overnight_active_at(lp.overnight_enabled, lp.overnight_start, lp.overnight_end, lp.overnight_amount, v_at)
      THEN lp.overnight_amount
      ELSE NULL
    END AS overnight_amount
  FROM locations l
  LEFT JOIN location_rating_stats lrs ON lrs.location_id = l.id
  LEFT JOIN location_policies lp ON lp.location_id = l.id
  LEFT JOIN LATERAL (
    SELECT
      r.rate_type,
      r.hourly_amount,
      r.daily_amount,
      r.monthly_amount,
      r.first_hours,
      r.first_amount,
      r.succeeding_hourly_amount
    FROM rates r
    WHERE NOT l.is_free
      AND r.location_id = l.id
      AND r.active = true
      AND r.archived_at IS NULL
      AND r.deleted_at IS NULL
      AND rate_fits_vehicle(r.area_id, r.vehicle_type, p_vehicle_type)
      AND (r.effective_from IS NULL OR r.effective_from <= v_at)
      AND (r.effective_to IS NULL OR r.effective_to >= v_at)
      AND (r.days_of_week IS NULL OR cardinality(r.days_of_week) = 0 OR v_dow = ANY (r.days_of_week))
      AND (p_rate_type IS NULL OR r.rate_type = p_rate_type)
      AND (NOT p_monthly_only OR r.rate_type = 'monthly')
    ORDER BY
      CASE WHEN r.slot_id IS NULL THEN 1 ELSE 2 END,
      CASE WHEN r.rate_type != 'monthly' OR p_rate_type = 'monthly' OR p_monthly_only THEN 1 ELSE 2 END,
      CASE WHEN r.effective_from IS NOT NULL OR r.effective_to IS NOT NULL THEN 1 ELSE 2 END,
      CASE
        WHEN r.days_of_week IS NOT NULL AND cardinality(r.days_of_week) > 0 THEN 1
        WHEN NOT r.is_default AND r.area_id IS NOT NULL THEN 2
        WHEN r.is_default THEN 3
        ELSE 4
      END,
      r.priority DESC,
      r.created_at DESC
    LIMIT 1
  ) best_rate ON true
  WHERE l.published = true
    AND l.deleted_at IS NULL
    AND ST_DWithin(l.geog, v_origin, p_radius_m)
    AND (COALESCE(p_include_closed, false) OR is_location_open_at(l.open_all_day, l.opens_at, l.closes_at, v_at))
    AND (NOT p_monthly_only OR EXISTS (
      SELECT 1 FROM rates r
      WHERE r.location_id = l.id
        AND r.active = true
        AND r.archived_at IS NULL
        AND r.deleted_at IS NULL
        AND rate_fits_vehicle(r.area_id, r.vehicle_type, p_vehicle_type)
        AND (r.effective_from IS NULL OR r.effective_from <= v_at)
        AND (r.effective_to IS NULL OR r.effective_to >= v_at)
        AND (r.days_of_week IS NULL OR cardinality(r.days_of_week) = 0 OR v_dow = ANY (r.days_of_week))
        AND r.rate_type = 'monthly'
    ))
    AND (NOT COALESCE(p_free_only, false) OR l.is_free)
    -- PAD-9: EV chargers filter.
    AND (NOT COALESCE(p_ev_only, false) OR l.has_ev_chargers)
    AND (COALESCE(p_free_only, false) OR p_rate_type IS NULL OR EXISTS (
      SELECT 1 FROM rates r
      WHERE r.location_id = l.id
        AND r.active = true
        AND r.archived_at IS NULL
        AND r.deleted_at IS NULL
        AND rate_fits_vehicle(r.area_id, r.vehicle_type, p_vehicle_type)
        AND (r.effective_from IS NULL OR r.effective_from <= v_at)
        AND (r.effective_to IS NULL OR r.effective_to >= v_at)
        AND (r.days_of_week IS NULL OR cardinality(r.days_of_week) = 0 OR v_dow = ANY (r.days_of_week))
        AND r.rate_type = p_rate_type
    ))
    -- 0067: a vehicle filter only keeps listings with an area that takes it.
    AND (p_vehicle_type IS NULL OR EXISTS (
      SELECT 1 FROM areas a WHERE a.location_id = l.id AND a.deleted_at IS NULL
      AND area_allows_vehicle(a.vehicle_types, p_vehicle_type)))
    AND (NOT p_hide_full OR NOT location_is_full(l.id, p_vehicle_type))
  ORDER BY
    CASE p_sort_by
      WHEN 'price' THEN CASE
        WHEN l.is_free THEN 0
        WHEN p_rate_type IS NULL
          AND NOT p_monthly_only
          AND is_overnight_active_at(lp.overnight_enabled, lp.overnight_start, lp.overnight_end, lp.overnight_amount, v_at)
        THEN lp.overnight_amount
        ELSE COALESCE(
          best_rate.hourly_amount,
          best_rate.first_amount,
          best_rate.daily_amount,
          best_rate.monthly_amount
        )
      END
      WHEN 'availability' THEN CASE WHEN location_is_full(l.id, p_vehicle_type) THEN 1000000000
        ELSE -COALESCE(location_free_spaces(l.id, p_vehicle_type), 0) END
      WHEN 'rating' THEN -lrs.avg_rating
      ELSE ST_Distance(l.geog, v_origin)
    END
  LIMIT p_limit;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.search_nearby(
  numeric, numeric, integer, vehicle_type, boolean, boolean, text, integer, rate_type, boolean, boolean, boolean, timestamptz
) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
