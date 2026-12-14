-- Parkaboo rename (Dec 15, 2026): the email sender name the send-email hook uses.
-- Display text only: no table, column or function names change.
ALTER TABLE public.email_delivery ALTER COLUMN from_name SET DEFAULT 'Parkaboo';

-- Only the untouched default; a name an admin typed in stays as it is.
UPDATE public.email_delivery SET from_name = 'Parkaboo', updated_at = now()
 WHERE id = 'default' AND from_name = 'Where To Park';

-- Same function as 20241029000105, with the blank-name fallback renamed.
CREATE OR REPLACE FUNCTION public.admin_set_email_delivery(
  p_provider text,
  p_from_email text,
  p_from_name text,
  p_secret text DEFAULT NULL,
  p_smtp_host text DEFAULT NULL,
  p_smtp_port integer DEFAULT NULL,
  p_smtp_username text DEFAULT NULL,
  p_enabled boolean DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_row email_delivery;
  v_secret text;
  v_enabled boolean;
  v_from text;
BEGIN
  IF NOT is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF p_provider IS NULL OR p_provider NOT IN ('resend', 'smtp') THEN
    RETURN jsonb_build_object('error', 'provider_must_be_resend_or_smtp');
  END IF;
  SELECT * INTO v_row FROM email_delivery WHERE id = 'default' FOR UPDATE;
  IF v_row.id IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  v_from := NULLIF(btrim(COALESCE(p_from_email, '')), '');
  IF v_from IS NOT NULL AND v_from !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RETURN jsonb_build_object('error', 'invalid_from_email');
  END IF;
  IF p_provider = 'smtp' AND (
    NULLIF(btrim(COALESCE(p_smtp_host, '')), '') IS NULL
    OR p_smtp_port IS NULL
    OR p_smtp_port < 1
    OR p_smtp_port > 65535
    OR NULLIF(btrim(COALESCE(p_smtp_username, '')), '') IS NULL
  ) THEN
    RETURN jsonb_build_object('error', 'smtp_required');
  END IF;

  IF p_secret IS NULL THEN
    v_secret := v_row.secret;
  ELSIF btrim(p_secret) = '' THEN
    v_secret := NULL;
  ELSE
    v_secret := btrim(p_secret);
  END IF;

  v_enabled := COALESCE(p_enabled, v_row.enabled);
  IF v_enabled AND (v_from IS NULL OR v_secret IS NULL) THEN
    RETURN jsonb_build_object('error', 'from_email_and_secret_required');
  END IF;

  UPDATE email_delivery
     SET provider = p_provider,
         from_email = v_from,
         from_name = COALESCE(NULLIF(btrim(COALESCE(p_from_name, '')), ''), 'Parkaboo'),
         secret = v_secret,
         smtp_host = NULLIF(btrim(COALESCE(p_smtp_host, '')), ''),
         smtp_port = p_smtp_port,
         smtp_username = NULLIF(btrim(COALESCE(p_smtp_username, '')), ''),
         enabled = v_enabled,
         updated_at = now(),
         updated_by = auth.uid()
   WHERE id = 'default';

  RETURN jsonb_build_object('success', true, 'provider', p_provider, 'enabled', v_enabled, 'secret_set', v_secret IS NOT NULL);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_email_delivery(text, text, text, text, text, integer, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_email_delivery(text, text, text, text, text, integer, text, boolean) TO authenticated;

NOTIFY pgrst, 'reload schema';
