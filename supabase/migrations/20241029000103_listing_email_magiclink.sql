-- A magic-link sign-in is recorded as method 'magiclink', not 'otp'. The first
-- check only accepted 'otp', so opening the listing email returned to the app
-- and left the address unverified.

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
      AND c.authentication_method IN ('otp', 'magiclink')
      AND c.created_at > now() - interval '1 hour'
  ) THEN
    RETURN jsonb_build_object('error', 'email_link_required');
  END IF;

  UPDATE public.profiles SET email_verified_at = now() WHERE id = v_uid;
  RETURN jsonb_build_object('success', true, 'verified', true);
END;
$$;
