-- Adding a listing requires a verified email. Google already proved the address.
-- An email-and-password account proves it by opening a magic link; that session
-- carries an otp sign-in method. Sign-in itself is unchanged.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;

COMMENT ON COLUMN public.profiles.email_verified_at IS
  'When an email-and-password account opened the listing verification link. Google accounts count without this.';

CREATE OR REPLACE FUNCTION public.listing_email_verified(p_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM auth.identities i
    WHERE i.user_id = p_uid AND i.provider = 'google'
  )
  OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = p_uid AND p.email_verified_at IS NOT NULL
  );
$$;

REVOKE ALL ON FUNCTION public.listing_email_verified(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.listing_email_status()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;
  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;
  IF v_email ILIKE '%@phone.wheretopark.local' THEN
    v_email := NULL;
  END IF;
  RETURN jsonb_build_object(
    'verified', public.listing_email_verified(v_uid),
    'email', v_email
  );
END;
$$;

REVOKE ALL ON FUNCTION public.listing_email_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.listing_email_status() TO authenticated, service_role;

-- Called only after the app exchanges the magic link. The current session must
-- be that email sign-in (otp), not a password or phone session.
CREATE OR REPLACE FUNCTION public.confirm_listing_email()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_session uuid;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;
  IF public.listing_email_verified(v_uid) THEN
    RETURN jsonb_build_object('success', true, 'verified', true);
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;
  IF v_email IS NULL OR v_email ILIKE '%@phone.wheretopark.local' THEN
    RETURN jsonb_build_object('error', 'email_required');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM auth.identities i
    WHERE i.user_id = v_uid AND i.provider = 'email'
  ) THEN
    RETURN jsonb_build_object('error', 'email_required');
  END IF;

  v_session := NULLIF(auth.jwt() ->> 'session_id', '')::uuid;
  IF v_session IS NULL OR NOT EXISTS (
    SELECT 1
    FROM auth.sessions s
    JOIN auth.mfa_amr_claims c ON c.session_id = s.id
    WHERE s.id = v_session
      AND s.user_id = v_uid
      AND c.authentication_method = 'otp'
      AND c.created_at > now() - interval '1 hour'
  ) THEN
    RETURN jsonb_build_object('error', 'email_link_required');
  END IF;

  UPDATE public.profiles SET email_verified_at = now() WHERE id = v_uid;
  RETURN jsonb_build_object('success', true, 'verified', true);
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_listing_email() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_listing_email() TO authenticated, service_role;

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
  IF NOT public.listing_email_verified(v_uid) THEN
    RETURN jsonb_build_object('error', 'email_not_verified');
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

NOTIFY pgrst, 'reload schema';
