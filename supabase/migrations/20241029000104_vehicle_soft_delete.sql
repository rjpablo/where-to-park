-- Deleting a saved vehicle hides it. The row stays so a reservation that
-- already pointed at it keeps that link. Past stays store their own plate and type.

ALTER TABLE public.vehicles
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_vehicles_driver_active
  ON public.vehicles (driver_id)
  WHERE deleted_at IS NULL;

-- The app never reads a deleted vehicle. Server functions read the table directly.
DROP POLICY IF EXISTS "Deleted vehicles are hidden" ON public.vehicles;
CREATE POLICY "Deleted vehicles are hidden" ON public.vehicles
  AS RESTRICTIVE FOR ALL
  USING (deleted_at IS NULL)
  WITH CHECK (deleted_at IS NULL);

CREATE OR REPLACE FUNCTION public.upsert_vehicle(
  p_nickname text,
  p_vehicle_type vehicle_type,
  p_plate text DEFAULT NULL,
  p_vehicle_id uuid DEFAULT NULL,
  p_is_default boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;
  IF p_nickname IS NULL OR btrim(p_nickname) = '' THEN
    RETURN jsonb_build_object('error', 'nickname_required');
  END IF;

  IF p_vehicle_id IS NULL THEN
    INSERT INTO vehicles (driver_id, nickname, plate, vehicle_type, is_default)
    VALUES (
      v_uid,
      btrim(p_nickname),
      NULLIF(btrim(COALESCE(p_plate, '')), ''),
      p_vehicle_type,
      COALESCE(p_is_default, false)
    )
    RETURNING id INTO v_id;
  ELSE
    UPDATE vehicles
    SET nickname = btrim(p_nickname),
        plate = NULLIF(btrim(COALESCE(p_plate, '')), ''),
        vehicle_type = p_vehicle_type,
        is_default = CASE WHEN p_is_default THEN true ELSE is_default END
    WHERE id = p_vehicle_id AND driver_id = v_uid AND deleted_at IS NULL
    RETURNING id INTO v_id;
    IF v_id IS NULL THEN
      RETURN jsonb_build_object('error', 'not_found');
    END IF;
  END IF;

  RETURN jsonb_build_object('success', true, 'vehicle_id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.set_default_vehicle(p_vehicle_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM vehicles
    WHERE id = p_vehicle_id AND driver_id = v_uid AND deleted_at IS NULL
  ) THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  UPDATE vehicles SET is_default = false WHERE driver_id = v_uid AND is_default;
  UPDATE vehicles SET is_default = true
   WHERE id = p_vehicle_id AND driver_id = v_uid AND deleted_at IS NULL;
  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_vehicle(p_vehicle_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;
  UPDATE vehicles
     SET deleted_at = now(),
         is_default = false
   WHERE id = p_vehicle_id
     AND driver_id = v_uid
     AND deleted_at IS NULL
   RETURNING id INTO v_id;
  IF v_id IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  RETURN jsonb_build_object('success', true);
END;
$$;

-- A deleted saved vehicle cannot be chosen for a new reservation.
CREATE OR REPLACE FUNCTION public.reservation_vehicle(
  p_vehicle_id uuid,
  p_vehicle_type vehicle_type,
  p_plate text,
  p_save_nickname text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_type vehicle_type;
  v_plate text;
  v_saved jsonb;
BEGIN
  IF p_vehicle_id IS NOT NULL THEN
    SELECT vehicle_type, NULLIF(btrim(COALESCE(plate, '')), '')
      INTO v_type, v_plate
      FROM vehicles
     WHERE id = p_vehicle_id AND driver_id = v_uid AND deleted_at IS NULL;
    IF v_type IS NULL THEN
      RETURN jsonb_build_object('error', 'vehicle_not_found');
    END IF;
    IF v_plate IS NULL THEN
      RETURN jsonb_build_object('error', 'plate_required');
    END IF;
    RETURN jsonb_build_object('vehicle_type', v_type, 'plate', v_plate);
  END IF;
  IF p_save_nickname IS NOT NULL THEN
    IF btrim(p_save_nickname) = '' THEN
      RETURN jsonb_build_object('error', 'nickname_required');
    END IF;
    v_saved := upsert_vehicle(btrim(p_save_nickname), p_vehicle_type, p_plate, NULL, false);
    IF v_saved->>'error' IS NOT NULL THEN
      RETURN v_saved;
    END IF;
  END IF;
  RETURN jsonb_build_object('vehicle_type', p_vehicle_type, 'plate', p_plate);
END;
$$;

REVOKE ALL ON FUNCTION public.reservation_vehicle(uuid, vehicle_type, text, text) FROM PUBLIC, anon, authenticated;

-- Sidebar count matches the list the driver can see.
CREATE OR REPLACE FUNCTION public.get_sidebar_counts()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_profile profiles;
  v_admin boolean;
  v_triggers jsonb;
BEGIN
  SELECT COALESCE(jsonb_object_agg(key, enabled), '{}'::jsonb) INTO v_triggers
  FROM attention_triggers;

  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('signed_in', false, 'triggers', v_triggers);
  END IF;

  SELECT * INTO v_profile FROM profiles WHERE id = v_uid;
  v_admin := COALESCE(v_profile.is_admin, false);

  RETURN jsonb_build_object(
    'signed_in', true,
    'triggers', v_triggers,
    'unread_messages', (SELECT COUNT(*) FROM my_unread_messages(v_uid)),
    'unread_notifications', (
      SELECT COUNT(*) FROM notifications WHERE recipient_id = v_uid AND read_at IS NULL
    ),
    'pending_verifications', CASE WHEN v_admin THEN (
      SELECT COUNT(*) FROM locations
      WHERE verification_status = 'unverified' AND rejected_at IS NULL AND deleted_at IS NULL
    ) ELSE 0 END,
    'pending_reports', CASE WHEN v_admin THEN (
      SELECT COUNT(*) FROM reports WHERE status = 'pending'
    ) ELSE 0 END,
    'open_contact', CASE WHEN v_admin THEN (
      SELECT COUNT(*) FROM contact_submissions WHERE status = 'open'
    ) ELSE 0 END,
    'listing_reviewed', (SELECT COUNT(*) FROM my_unseen_reviews(v_uid)),
    'listings', (
      SELECT COUNT(DISTINCT l.id) FROM locations l
      JOIN operator_members om ON om.operator_id = l.operator_id AND om.profile_id = v_uid
      WHERE l.deleted_at IS NULL
        AND (om.role IN ('owner', 'manager')
         OR om.location_ids = '{}'
         OR l.id = ANY (om.location_ids))
    ),
    'vehicles', (
      SELECT COUNT(*) FROM vehicles WHERE driver_id = v_uid AND deleted_at IS NULL
    ),
    'profile_incomplete', CASE
      WHEN v_profile.id IS NOT NULL AND is_profile_incomplete(v_profile) THEN 1 ELSE 0 END
  );
END;
$$;

NOTIFY pgrst, 'reload schema';
