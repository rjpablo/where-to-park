-- Auth mail (reset, verification, and the other Auth letters) is sent from this
-- one row. provider 'resend' calls Resend's HTTPS API; the secret is the API key.
-- provider 'smtp' uses smtp_host, smtp_port, smtp_username, and the secret as
-- the password. Change the row to switch servers. The secret is not readable
-- through the Data API.

CREATE TABLE IF NOT EXISTS public.email_delivery (
  id text PRIMARY KEY DEFAULT 'default' CHECK (id = 'default'),
  provider text NOT NULL DEFAULT 'resend' CHECK (provider IN ('resend', 'smtp')),
  from_email text,
  from_name text NOT NULL DEFAULT 'Where To Park',
  secret text,
  smtp_host text,
  smtp_port integer,
  smtp_username text,
  enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT email_delivery_smtp_port CHECK (smtp_port IS NULL OR (smtp_port BETWEEN 1 AND 65535)),
  CONSTRAINT email_delivery_enabled_ready CHECK (
    NOT enabled
    OR (
      from_email IS NOT NULL AND btrim(from_email) <> ''
      AND secret IS NOT NULL AND btrim(secret) <> ''
      AND (
        provider = 'resend'
        OR (
          provider = 'smtp'
          AND smtp_host IS NOT NULL AND btrim(smtp_host) <> ''
          AND smtp_port IS NOT NULL
          AND smtp_username IS NOT NULL AND btrim(smtp_username) <> ''
        )
      )
    )
  )
);

ALTER TABLE public.email_delivery ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_delivery FROM PUBLIC, anon, authenticated;

INSERT INTO public.email_delivery (id, provider, from_name, enabled)
VALUES ('default', 'resend', 'Where To Park', false)
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.admin_email_delivery()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_row email_delivery;
BEGIN
  IF NOT is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  SELECT * INTO v_row FROM email_delivery WHERE id = 'default';
  IF v_row.id IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  RETURN jsonb_build_object(
    'provider', v_row.provider,
    'from_email', v_row.from_email,
    'from_name', v_row.from_name,
    'smtp_host', v_row.smtp_host,
    'smtp_port', v_row.smtp_port,
    'smtp_username', v_row.smtp_username,
    'enabled', v_row.enabled,
    'secret_set', v_row.secret IS NOT NULL AND btrim(v_row.secret) <> ''
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_email_delivery() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_email_delivery() TO authenticated;

-- p_secret null keeps the secret already saved, so a from-address change does
-- not require pasting the key again. An empty secret clears it and turns sending off.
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
         from_name = COALESCE(NULLIF(btrim(COALESCE(p_from_name, '')), ''), 'Where To Park'),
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
