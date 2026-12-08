-- A recovery mail for one address can go out once every 3 minutes. The app
-- uses the same wait. claim_password_reset_send records the send only when
-- the wait is over, so two requests at once cannot both pass.

CREATE TABLE IF NOT EXISTS public.password_reset_sends (
  email text PRIMARY KEY,
  sent_at timestamptz NOT NULL
);

ALTER TABLE public.password_reset_sends ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.password_reset_sends FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.claim_password_reset_send(p_email text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_email text := lower(btrim(COALESCE(p_email, '')));
  v_rows integer;
BEGIN
  IF v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RETURN false;
  END IF;

  INSERT INTO password_reset_sends (email, sent_at)
  VALUES (v_email, now())
  ON CONFLICT (email) DO UPDATE
    SET sent_at = now()
    WHERE password_reset_sends.sent_at <= now() - interval '3 minutes';

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_password_reset_send(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_password_reset_send(text) TO service_role;

NOTIFY pgrst, 'reload schema';
