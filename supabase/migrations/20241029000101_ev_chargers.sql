-- PAD-9 (rj t249u): a listing can say it has EV chargers. Unchecked (false) by default.
-- Prod-safe: a constant-default column (no table rewrite); create_location and
-- search_nearby each gain one trailing parameter with a default, so 1.0.19 clients
-- (named arguments without it) keep working. search_nearby also returns the flag
-- (old clients ignore the extra column).

ALTER TABLE public.locations
  ADD COLUMN IF NOT EXISTS has_ev_chargers boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.locations.has_ev_chargers IS
  'PAD-9: the listing has EV chargers (shown on Listing details; search filter).';

-- Edit listing: owners and managers set the flag (like set_listing_free, 0088).
CREATE OR REPLACE FUNCTION public.set_listing_ev_chargers(p_location_id uuid, p_enabled boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_operator uuid;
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
  UPDATE locations SET has_ev_chargers = COALESCE(p_enabled, false) WHERE id = p_location_id;
  RETURN jsonb_build_object('success', true, 'has_ev_chargers', COALESCE(p_enabled, false));
END;
$$;

REVOKE ALL ON FUNCTION public.set_listing_ev_chargers(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_listing_ev_chargers(uuid, boolean) TO authenticated, service_role;

-- List Your Space: create_location(..., p_has_ev_chargers DEFAULT false).
DROP FUNCTION IF EXISTS public.create_location(text, text, numeric, numeric, integer, numeric, listing_type, text, uuid, text, boolean, boolean);

CREATE OR REPLACE FUNCTION public.create_location(p_name text, p_address text, p_lat numeric, p_lng numeric, p_capacity integer, p_hourly_amount numeric, p_listing_type listing_type DEFAULT 'commercial'::listing_type, p_rules text DEFAULT NULL::text, p_operator_id uuid DEFAULT NULL::uuid, p_operator_name text DEFAULT NULL::text, p_is_free boolean DEFAULT false, p_monitored boolean DEFAULT true, p_has_ev_chargers boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
  v_operator_id UUID;
  v_location_id UUID;
  v_rate_id UUID;
  v_free boolean := COALESCE(p_is_free, false);
  v_monitored boolean := COALESCE(p_monitored, true);
  v_address text;
  v_capacity integer;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;
  IF p_name IS NULL OR btrim(p_name) = '' THEN
    RETURN jsonb_build_object('error', 'name_required');
  END IF;
  IF p_lat IS NULL OR p_lng IS NULL THEN
    RETURN jsonb_build_object('error', 'pin_required');
  END IF;
  IF p_capacity IS NULL OR p_capacity < 1 THEN
    RETURN jsonb_build_object('error', 'capacity_required');
  END IF;
  IF NOT v_free AND (p_hourly_amount IS NULL OR p_hourly_amount < 0) THEN
    RETURN jsonb_build_object('error', 'rate_required');
  END IF;

  v_address := NULLIF(btrim(COALESCE(p_address, '')), '');
  IF v_address IS NULL THEN
    v_address := trim(to_char(p_lat, 'FM999990.00000')) || ', ' || trim(to_char(p_lng, 'FM999990.00000'));
  END IF;

  v_capacity := p_capacity;

  v_operator_id := p_operator_id;
  IF v_operator_id IS NOT NULL THEN
    IF NOT is_operator_admin(v_uid, v_operator_id) THEN
      RETURN jsonb_build_object('error', 'Permission denied');
    END IF;
  ELSE
    SELECT om.operator_id
      INTO v_operator_id
    FROM operator_members om
     WHERE om.profile_id = v_uid
       AND om.role IN ('owner', 'manager')
     ORDER BY om.created_at
     LIMIT 1;

    IF v_operator_id IS NULL THEN
      INSERT INTO operators (display_name, status)
      VALUES (COALESCE(NULLIF(btrim(p_operator_name), ''), btrim(p_name)), 'active')
      RETURNING id INTO v_operator_id;

      INSERT INTO operator_members (operator_id, profile_id, role)
      VALUES (v_operator_id, v_uid, 'owner');
    END IF;
  END IF;

  INSERT INTO locations (
    operator_id, name, listing_type, geog, address, rules,
    tracking_mode, capacity, available_count, published, verification_status, is_free,
    has_ev_chargers
  ) VALUES (
    v_operator_id,
    btrim(p_name),
    COALESCE(p_listing_type, 'commercial'),
    ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::GEOGRAPHY,
    v_address,
    NULLIF(btrim(COALESCE(p_rules, '')), ''),
    'count',
    v_capacity,
    v_capacity,
    false,
    'unverified',
    v_free,
    COALESCE(p_has_ev_chargers, false)
  ) RETURNING id INTO v_location_id;

  IF NOT v_monitored THEN
    UPDATE areas
       SET monitored = false
     WHERE location_id = v_location_id
       AND is_main;
  END IF;

  INSERT INTO rates (location_id, is_default, name, rate_type, hourly_amount, active)
  VALUES (
    v_location_id,
    true,
    CASE WHEN v_free THEN 'Free' ELSE 'Standard Rate' END,
    'hourly',
    CASE WHEN v_free THEN 0 ELSE p_hourly_amount END,
    true
  )
  RETURNING id INTO v_rate_id;

  INSERT INTO location_policies (location_id) VALUES (v_location_id);

  INSERT INTO notifications (recipient_id, type, title, body, ref_type, ref_id)
  SELECT id, 'verification_needed', 'New listing pending verification', btrim(p_name), 'location', v_location_id
  FROM profiles
  WHERE is_admin = true;

  RETURN jsonb_build_object(
    'success', true,
    'location_id', v_location_id,
    'operator_id', v_operator_id,
    'rate_id', v_rate_id,
    'is_free', v_free
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.create_location(text, text, numeric, numeric, integer, numeric, listing_type, text, uuid, text, boolean, boolean, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_location(text, text, numeric, numeric, integer, numeric, listing_type, text, uuid, text, boolean, boolean, boolean) TO authenticated, service_role;

-- Search: p_ev_only filter, and has_ev_chargers in the results (EV icon on cards).
DROP FUNCTION IF EXISTS public.search_nearby(numeric, numeric, integer, vehicle_type, boolean, boolean, text, integer, rate_type, boolean);

CREATE OR REPLACE FUNCTION public.search_nearby(p_lat numeric, p_lng numeric, p_radius_m integer DEFAULT 1000, p_vehicle_type vehicle_type DEFAULT NULL::vehicle_type, p_monthly_only boolean DEFAULT false, p_hide_full boolean DEFAULT false, p_sort_by text DEFAULT 'distance'::text, p_limit integer DEFAULT 50, p_rate_type rate_type DEFAULT NULL::rate_type, p_free_only boolean DEFAULT false, p_ev_only boolean DEFAULT false)
 RETURNS TABLE(id uuid, name text, listing_type listing_type, address text, lat numeric, lng numeric, distance_m integer, available_count integer, capacity integer, open_status boolean, tracking_mode tracking_mode, availability_updated_at timestamp with time zone, stale_after_min integer, verification_status verification_status, cover_photo_url text, starting_rate numeric, avg_rating numeric, review_count integer, has_monthly boolean, starting_rate_info jsonb, is_free boolean, has_ev_chargers boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_origin GEOGRAPHY;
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
    CASE WHEN l.is_free THEN NULL ELSE (
      SELECT r.hourly_amount
      FROM rates r
      WHERE r.location_id = l.id
      AND r.active = true
      AND r.deleted_at IS NULL
      AND rate_fits_vehicle(r.area_id, r.vehicle_type, p_vehicle_type)
      AND r.rate_type = 'hourly'
      ORDER BY r.is_default DESC
      LIMIT 1
    ) END AS starting_rate,
    lrs.avg_rating,
    lrs.review_count,
    (NOT l.is_free AND EXISTS (
      SELECT 1 FROM rates r
      WHERE r.location_id = l.id
      AND r.active = true
      AND r.deleted_at IS NULL
      AND (p_vehicle_type IS NULL OR rate_fits_vehicle(r.area_id, r.vehicle_type, p_vehicle_type))
      AND r.rate_type = 'monthly'
    )) AS has_monthly,
    -- PAD-6: rates of any area count, if the area (and the rate) takes the vehicle.
    -- 0061: the rate a result card shows when there is no hourly rate (flat then hourly,
    -- daily or monthly): the default first, then the oldest; NULL when none applies.
    CASE WHEN l.is_free THEN NULL ELSE (
      SELECT jsonb_build_object(
        'rate_type', r.rate_type,
        'hourly_amount', r.hourly_amount,
        'daily_amount', r.daily_amount,
        'monthly_amount', r.monthly_amount,
        'first_hours', r.first_hours,
        'first_amount', r.first_amount,
        'succeeding_hourly_amount', r.succeeding_hourly_amount)
      FROM rates r
      WHERE r.location_id = l.id
      AND r.active = true
      AND r.archived_at IS NULL
      AND r.deleted_at IS NULL
      AND rate_fits_vehicle(r.area_id, r.vehicle_type, p_vehicle_type)
      ORDER BY r.is_default DESC, r.created_at
      LIMIT 1
    ) END AS starting_rate_info,
    l.is_free,
    l.has_ev_chargers
  FROM locations l
  LEFT JOIN location_rating_stats lrs ON lrs.location_id = l.id
  WHERE l.published = true
  AND l.deleted_at IS NULL
  AND ST_DWithin(l.geog, v_origin, p_radius_m)
  AND (NOT p_monthly_only OR EXISTS (
    SELECT 1 FROM rates r
    WHERE r.location_id = l.id
    AND r.active = true
    AND r.deleted_at IS NULL
    AND (p_vehicle_type IS NULL OR rate_fits_vehicle(r.area_id, r.vehicle_type, p_vehicle_type))
    AND r.rate_type = 'monthly'
  ))
  AND (NOT COALESCE(p_free_only, false) OR l.is_free)
  -- PAD-9: EV chargers filter.
  AND (NOT COALESCE(p_ev_only, false) OR l.has_ev_chargers)
  AND (COALESCE(p_free_only, false) OR p_rate_type IS NULL OR EXISTS (
    SELECT 1 FROM rates r
    WHERE r.location_id = l.id
    AND r.active = true
    AND r.deleted_at IS NULL
    AND (p_vehicle_type IS NULL OR rate_fits_vehicle(r.area_id, r.vehicle_type, p_vehicle_type))
    AND r.rate_type = p_rate_type
  ))
  -- 0067: a vehicle filter only keeps listings with an area that takes it.
  AND (p_vehicle_type IS NULL OR EXISTS (
    SELECT 1 FROM areas a WHERE a.location_id = l.id AND a.deleted_at IS NULL
    AND area_allows_vehicle(a.vehicle_types, p_vehicle_type)))
  AND (NOT p_hide_full OR NOT location_is_full(l.id, p_vehicle_type))
  ORDER BY
    CASE p_sort_by
      WHEN 'price' THEN CASE WHEN l.is_free THEN 0 ELSE (
        SELECT r.hourly_amount
        FROM rates r
        WHERE r.location_id = l.id
        AND r.active = true
        AND r.deleted_at IS NULL
        AND rate_fits_vehicle(r.area_id, r.vehicle_type, p_vehicle_type)
        AND r.rate_type = 'hourly'
        ORDER BY r.is_default DESC
        LIMIT 1
      ) END
      WHEN 'availability' THEN CASE WHEN location_is_full(l.id, p_vehicle_type) THEN 1000000000
        ELSE -COALESCE(location_free_spaces(l.id, p_vehicle_type), 0) END
      WHEN 'rating' THEN -lrs.avg_rating
      ELSE ST_Distance(l.geog, v_origin)
    END
  LIMIT p_limit;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.search_nearby(numeric, numeric, integer, vehicle_type, boolean, boolean, text, integer, rate_type, boolean, boolean)
  TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
