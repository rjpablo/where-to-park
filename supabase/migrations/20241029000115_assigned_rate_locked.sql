-- A rate that belongs to an area cannot be deactivated, archived, or deleted
-- from the Rates screen. The area editor removes it with remove_area_rate.

CREATE OR REPLACE FUNCTION public.set_rate_active(p_rate_id uuid, p_active boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rate record;
  v_open int;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'Not authenticated');
  END IF;
  IF p_active IS NULL THEN
    RETURN jsonb_build_object('error', 'invalid_input');
  END IF;
  SELECT r.*, l.operator_id INTO v_rate
    FROM rates r JOIN locations l ON l.id = r.location_id
   WHERE r.id = p_rate_id
   FOR UPDATE OF r;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF NOT is_operator_admin(v_uid, v_rate.operator_id) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF v_rate.is_default THEN
    RETURN jsonb_build_object('error', 'cannot_deactivate_default');
  END IF;
  IF NOT p_active AND v_rate.area_id IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'rate_assigned');
  END IF;
  IF v_rate.archived_at IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'rate_archived');
  END IF;
  IF NOT p_active THEN
    v_open := rate_open_session_count(p_rate_id);
    IF v_open > 0 THEN
      RETURN jsonb_build_object('error', 'rate_in_use', 'sessions', v_open);
    END IF;
  END IF;
  UPDATE rates SET active = p_active WHERE id = p_rate_id;
  RETURN jsonb_build_object('success', true, 'active', p_active);
END;
$$;

CREATE OR REPLACE FUNCTION public.archive_rate(p_rate_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rate record;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'Not authenticated');
  END IF;
  SELECT r.*, l.operator_id INTO v_rate
    FROM rates r JOIN locations l ON l.id = r.location_id
   WHERE r.id = p_rate_id
   FOR UPDATE OF r;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF NOT is_operator_admin(v_uid, v_rate.operator_id) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF v_rate.is_default THEN
    RETURN jsonb_build_object('error', 'cannot_archive_default');
  END IF;
  IF v_rate.area_id IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'rate_assigned');
  END IF;
  IF v_rate.archived_at IS NOT NULL THEN
    RETURN jsonb_build_object('success', true, 'archived', true);
  END IF;
  IF COALESCE(v_rate.active, false) THEN
    RETURN jsonb_build_object('error', 'archive_needs_inactive');
  END IF;
  UPDATE rates SET archived_at = now() WHERE id = p_rate_id;
  RETURN jsonb_build_object('success', true, 'archived', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_rate(p_rate_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_rate RECORD;
BEGIN
  SELECT r.*, l.operator_id
    INTO v_rate
    FROM rates r
    JOIN locations l ON l.id = r.location_id
   WHERE r.id = p_rate_id;

  IF v_rate IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF NOT is_operator_admin(v_uid, v_rate.operator_id) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF v_rate.is_default THEN
    RETURN jsonb_build_object('error', 'cannot_delete_default');
  END IF;
  IF v_rate.area_id IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'rate_assigned');
  END IF;
  IF EXISTS (SELECT 1 FROM parking_sessions WHERE rate_id = p_rate_id) THEN
    RETURN jsonb_build_object('error', 'rate_has_sessions');
  END IF;

  DELETE FROM rates WHERE id = p_rate_id;
  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_area_rate(p_area_id uuid, p_rate_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rate record;
  v_open int;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'Not authenticated');
  END IF;
  SELECT r.*, l.operator_id INTO v_rate
    FROM rates r JOIN locations l ON l.id = r.location_id
   WHERE r.id = p_rate_id
   FOR UPDATE OF r;
  IF NOT FOUND OR v_rate.area_id IS DISTINCT FROM p_area_id OR v_rate.is_default THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF NOT is_operator_admin(v_uid, v_rate.operator_id) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF v_rate.archived_at IS NOT NULL THEN
    RETURN jsonb_build_object('success', true, 'archived', true);
  END IF;
  v_open := rate_open_session_count(p_rate_id);
  IF v_open > 0 THEN
    RETURN jsonb_build_object('error', 'rate_in_use', 'sessions', v_open);
  END IF;
  UPDATE rates SET active = false, archived_at = now() WHERE id = p_rate_id;
  RETURN jsonb_build_object('success', true, 'archived', true);
END;
$$;

REVOKE ALL ON FUNCTION public.remove_area_rate(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_area_rate(uuid, uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
