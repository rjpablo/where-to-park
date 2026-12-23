-- 0109 Availability: -/+ buttons for the free-spot count ("Free Spots"), which may go
-- above the area's total spots (rj, Dec 13 2026).
--
-- areas.free_adjust is a manual adjustment added to the counted free spaces:
--   counted = GREATEST(0, capacity - occupied - Reserved - Unavailable + free_adjust)
-- It is 0 for every existing area, so nothing changes until someone uses the buttons.
-- Sessions starting / ending still change the count by one, because they change
-- "occupied" and the adjustment stays. adjust_area_free_spots(area, -1 | +1) changes the
-- displayed count by one (never below 0, no upper limit) for operators and the listing's
-- staff, like set_area_full.
--
-- Floor: the count never shows below 0. When sessions / held spaces bring an area with a
-- manual adjustment down to 0, the adjustment is trimmed so the underlying value is 0 and
-- the next session end raises the count again (areas_trim_free_adjust). An area that is
-- over capacity WITHOUT a manual adjustment (confirmed extra sessions, 0083) keeps the old
-- behaviour: it stays at 0 until the extra sessions end.

ALTER TABLE public.areas ADD COLUMN IF NOT EXISTS free_adjust integer NOT NULL DEFAULT 0;

-- Only adjust_area_free_spots (SECURITY DEFINER) writes it; clients keep their column grants.
REVOKE INSERT (free_adjust), UPDATE (free_adjust) ON public.areas FROM anon, authenticated;

-- The real count (ignores the Full flag); NULL when the area isn't monitored.
CREATE OR REPLACE FUNCTION public.area_counted_spaces(p_area_id uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN a.monitored THEN GREATEST(0,
    a.capacity - area_occupied_spaces(a.id) - a.manual_reserved_count - a.unavailable_count
    + a.free_adjust) END
  FROM areas a WHERE a.id = p_area_id;
$function$;

-- Trims a manual adjustment that the floor at 0 has hidden.
CREATE OR REPLACE FUNCTION public.areas_trim_free_adjust()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_raw integer;
BEGIN
  IF NEW.free_adjust <> 0 AND NEW.monitored THEN
    v_raw := NEW.capacity - area_occupied_spaces(NEW.id) - NEW.manual_reserved_count
      - NEW.unavailable_count + NEW.free_adjust;
    IF v_raw < 0 AND (v_raw - NEW.free_adjust >= 0 OR NEW.free_adjust > 0) THEN
      -- Hidden by the floor while the unadjusted count is still >= 0: keep it at exactly 0.
      UPDATE areas SET free_adjust = NEW.free_adjust - v_raw WHERE id = NEW.id;
    ELSIF v_raw - NEW.free_adjust < 0 AND NEW.free_adjust < 0 THEN
      -- Over capacity without the adjustment: drop a negative adjustment so ending the
      -- extra sessions behaves as before.
      UPDATE areas SET free_adjust = 0 WHERE id = NEW.id;
    END IF;
  END IF;
  RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.areas_trim_free_adjust() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS areas_trim_free_adjust ON public.areas;
CREATE TRIGGER areas_trim_free_adjust
  AFTER UPDATE OF capacity, manual_reserved_count, unavailable_count, monitored, free_adjust
  ON public.areas FOR EACH ROW
  WHEN (NEW.free_adjust <> 0)
  EXECUTE FUNCTION public.areas_trim_free_adjust();

-- Sessions starting, ending, moving or being deleted change "occupied".
CREATE OR REPLACE FUNCTION public.sessions_trim_free_adjust()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_ids uuid[];
  v_area areas%ROWTYPE;
  v_raw integer;
BEGIN
  IF TG_OP = 'DELETE' THEN v_ids := ARRAY[OLD.area_id];
  ELSIF TG_OP = 'INSERT' THEN v_ids := ARRAY[NEW.area_id];
  ELSE v_ids := ARRAY[OLD.area_id, NEW.area_id];
  END IF;
  FOR v_area IN SELECT * FROM areas WHERE id = ANY (v_ids) AND free_adjust <> 0 AND monitored FOR UPDATE LOOP
    v_raw := v_area.capacity - area_occupied_spaces(v_area.id) - v_area.manual_reserved_count
      - v_area.unavailable_count + v_area.free_adjust;
    IF v_raw < 0 AND (v_raw - v_area.free_adjust >= 0 OR v_area.free_adjust > 0) THEN
      UPDATE areas SET free_adjust = v_area.free_adjust - v_raw WHERE id = v_area.id;
    ELSIF v_raw - v_area.free_adjust < 0 AND v_area.free_adjust < 0 THEN
      UPDATE areas SET free_adjust = 0 WHERE id = v_area.id;
    END IF;
  END LOOP;
  RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.sessions_trim_free_adjust() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS sessions_trim_free_adjust ON public.parking_sessions;
CREATE TRIGGER sessions_trim_free_adjust
  AFTER INSERT OR DELETE OR UPDATE OF status, started_at, location_id, area_id
  ON public.parking_sessions FOR EACH ROW
  EXECUTE FUNCTION public.sessions_trim_free_adjust();

-- -/+ on the Availability screen: move the area's displayed free count by p_delta (-1 or +1).
CREATE OR REPLACE FUNCTION public.adjust_area_free_spots(p_area_id uuid, p_delta integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_area areas%ROWTYPE;
  v_base integer;
  v_shown integer;
  v_new integer;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;
  IF p_delta IS NULL OR p_delta NOT IN (-1, 1) THEN
    RETURN jsonb_build_object('error', 'delta_invalid');
  END IF;
  SELECT * INTO v_area FROM areas WHERE id = p_area_id AND deleted_at IS NULL FOR UPDATE;
  IF v_area.id IS NULL OR NOT EXISTS (SELECT 1 FROM locations WHERE id = v_area.location_id AND deleted_at IS NULL) THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF NOT can_work_location(v_area.location_id, v_uid) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF NOT v_area.monitored THEN
    RETURN jsonb_build_object('error', 'area_not_monitored');
  END IF;
  v_base := v_area.capacity - area_occupied_spaces(p_area_id) - v_area.manual_reserved_count
    - v_area.unavailable_count;
  v_shown := GREATEST(0, v_base + v_area.free_adjust);
  v_new := GREATEST(0, v_shown + p_delta);
  IF v_new <> v_shown THEN
    -- Unadjusted count below 0 (extra confirmed sessions): "-" stops at 0 and drops the
    -- adjustment, so the old "stays 0 until the extra sessions end" behaviour returns.
    UPDATE areas SET free_adjust = CASE WHEN v_new = 0 AND v_base < 0 THEN 0 ELSE v_new - v_base END
     WHERE id = p_area_id;
    INSERT INTO availability_events (location_id, area_id, change, actor)
    VALUES (v_area.location_id, p_area_id, 'free_spots=' || v_new, v_uid);
  END IF;
  RETURN jsonb_build_object('success', true, 'counted_spaces', area_counted_spaces(p_area_id),
    'free_spaces', area_free_spaces(p_area_id));
END;
$function$;
REVOKE ALL ON FUNCTION public.adjust_area_free_spots(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.adjust_area_free_spots(uuid, integer) TO authenticated, service_role;

-- Reserved / Unavailable: "spaces left" includes the manual adjustment.
CREATE OR REPLACE FUNCTION public.set_area_counts(p_area_id uuid, p_reserved integer DEFAULT NULL::integer, p_unavailable integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_area areas%ROWTYPE;
  v_reserved integer;
  v_unavailable integer;
  v_left integer;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;
  SELECT * INTO v_area FROM areas WHERE id = p_area_id AND deleted_at IS NULL FOR UPDATE;
  IF v_area.id IS NULL OR NOT EXISTS (SELECT 1 FROM locations WHERE id = v_area.location_id AND deleted_at IS NULL) THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF NOT can_work_location(v_area.location_id, v_uid) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF NOT v_area.monitored THEN
    RETURN jsonb_build_object('error', 'area_not_monitored');
  END IF;
  v_reserved := GREATEST(0, COALESCE(p_reserved, v_area.manual_reserved_count));
  v_unavailable := GREATEST(0, COALESCE(p_unavailable, v_area.unavailable_count));
  -- 0109: includes the manual Free Spots adjustment.
  v_left := v_area.capacity - area_occupied_spaces(p_area_id) - v_reserved - v_unavailable + v_area.free_adjust;
  -- 0083: refuse only when this change holds MORE spaces than are free; lowering them is
  -- always allowed (an area over capacity after a confirmed extra session).
  IF v_left < 0 AND v_reserved + v_unavailable > v_area.manual_reserved_count + v_area.unavailable_count THEN
    RETURN jsonb_build_object('error', 'no_longer_available', 'available', GREATEST(0, v_left));
  END IF;
  UPDATE areas SET manual_reserved_count = v_reserved, unavailable_count = v_unavailable
   WHERE id = p_area_id;
  INSERT INTO availability_events (location_id, area_id, change, actor)
  VALUES (v_area.location_id, p_area_id,
    'manual_reserved=' || v_reserved || ',unavailable=' || v_unavailable, v_uid);
  RETURN jsonb_build_object('success', true, 'manual_reserved_count', v_reserved,
    'unavailable_count', v_unavailable, 'counted_spaces', area_counted_spaces(p_area_id),
    'free_spaces', area_free_spaces(p_area_id));
END;
$function$;

CREATE OR REPLACE FUNCTION public.claim_capacity(p_location_id uuid, p_slot_id uuid DEFAULT NULL::uuid, p_start_at timestamp with time zone DEFAULT now(), p_end_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_kind text DEFAULT 'session'::text, p_area_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_location RECORD;
  v_area areas%ROWTYPE;
  v_slot RECORD;
  v_overlapping INTEGER;
  v_available INTEGER;
BEGIN
  SELECT * INTO v_location FROM locations WHERE id = p_location_id FOR UPDATE;
  -- 🟪 1.0.8: deleted listings take no new sessions or reservations. The row lock
  -- above is the same one delete_location takes, so the two can't race.
  IF v_location IS NULL OR v_location.deleted_at IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'Location not found');
  END IF;

  IF v_location.tracking_mode = 'slots' AND p_slot_id IS NOT NULL THEN
    SELECT * INTO v_slot FROM slots WHERE id = p_slot_id FOR UPDATE;
    IF v_slot IS NULL OR v_slot.state != 'available' THEN
      RETURN jsonb_build_object('error', 'no_longer_available');
    END IF;
    SELECT COUNT(*) INTO v_overlapping
    FROM (
      SELECT 1 FROM reservations
      WHERE slot_id = p_slot_id
      AND status IN ('awaiting_payment', 'pending_approval', 'confirmed')
      AND (p_end_at IS NULL OR start_at < p_end_at)
      AND (end_at > p_start_at OR end_at IS NULL)
      UNION ALL
      SELECT 1 FROM parking_sessions
      WHERE slot_id = p_slot_id
      AND status IN ('active', 'overdue')
      AND (p_end_at IS NULL OR started_at < p_end_at)
      AND (ended_at IS NULL OR ended_at > p_start_at)
    ) AS sub;
    IF v_overlapping > 0 THEN
      RETURN jsonb_build_object('error', 'no_longer_available');
    END IF;
    RETURN jsonb_build_object('success', true, 'slot_id', p_slot_id);
  END IF;

  -- 0067: the space comes from one area (Main when none is given). The area row lock
  -- serialises check-ins into the same area.
  SELECT * INTO v_area FROM areas
   WHERE id = COALESCE(p_area_id, main_area_id(p_location_id)) AND location_id = p_location_id
     AND deleted_at IS NULL
   FOR UPDATE;
  IF v_area.id IS NULL THEN
    RETURN jsonb_build_object('error', 'area_not_found');
  END IF;

  -- Not monitored: sessions are recorded as normal, no count to check.
  IF NOT v_area.monitored THEN
    RETURN jsonb_build_object('success', true, 'area_id', v_area.id, 'monitored', false,
      'marked_full', v_area.marked_full);
  END IF;

  IF p_start_at <= now() THEN
    -- A walk-in starting now (or backdated) takes a space only if the area has one free
    -- right now. Future reservations don't hold a space before their start. The Full
    -- switch doesn't block staff check-ins (the app warns); the real count does.
    v_available := area_counted_spaces(v_area.id);
    IF v_available < 1 THEN
      RETURN jsonb_build_object('error', 'no_longer_available', 'available', v_available,
        'area_id', v_area.id);
    END IF;
    RETURN jsonb_build_object('success', true, 'available', v_available, 'area_id', v_area.id,
      'monitored', true, 'marked_full', v_area.marked_full);
  END IF;

  -- A future reservation: spaces held over its stay by sessions (started or reserved) in the area.
  SELECT COUNT(*) INTO v_overlapping
  FROM parking_sessions
  WHERE area_id = v_area.id
  AND status IN ('active', 'overdue')
  AND (p_end_at IS NULL OR started_at < p_end_at)
  AND (ended_at IS NULL OR ended_at > p_start_at);
  -- 0109: the manual Free Spots adjustment counts for future reservations too.
  v_available := v_area.capacity - v_overlapping - v_area.manual_reserved_count - v_area.unavailable_count
    + v_area.free_adjust;
  IF v_available < 1 THEN
    RETURN jsonb_build_object('error', 'no_longer_available', 'available', v_available,
      'area_id', v_area.id);
  END IF;
  RETURN jsonb_build_object('success', true, 'available', v_available, 'area_id', v_area.id,
    'monitored', true);
END;
$function$;

NOTIFY pgrst, 'reload schema';
