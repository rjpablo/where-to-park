-- 0126: A driver's answer after Navigate. Yes and It was full are stored.
-- I didn't go is not sent here. A stored answer sets the listing's last-updated time.

CREATE TABLE IF NOT EXISTS public.spot_reports (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  device_id text CHECK (device_id IS NULL OR device_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  location_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  response text NOT NULL CHECK (response IN ('yes', 'full')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT spot_reports_actor_present CHECK (user_id IS NOT NULL OR device_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS spot_reports_location_created_idx
  ON public.spot_reports (location_id, created_at DESC);

CREATE INDEX IF NOT EXISTS spot_reports_user_created_idx
  ON public.spot_reports (user_id, created_at DESC)
  WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS spot_reports_device_created_idx
  ON public.spot_reports (device_id, created_at DESC)
  WHERE device_id IS NOT NULL;

ALTER TABLE public.spot_reports ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.spot_reports FROM anon, authenticated;
GRANT SELECT ON public.spot_reports TO authenticated;

DROP POLICY IF EXISTS spot_reports_admin_read ON public.spot_reports;
CREATE POLICY spot_reports_admin_read ON public.spot_reports
  FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.record_spot_report(
  p_location_id uuid,
  p_device_id text,
  p_response text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_device_id text := NULLIF(btrim(COALESCE(p_device_id, '')), '');
  v_response text := lower(btrim(COALESCE(p_response, '')));
  v_recent integer;
BEGIN
  IF v_response NOT IN ('yes', 'full') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_response');
  END IF;

  IF v_device_id IS NOT NULL AND v_device_id !~ '^[A-Za-z0-9_-]{8,64}$' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_device_id');
  END IF;

  IF v_user_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user_id) THEN
    v_user_id := NULL;
  END IF;

  IF v_user_id IS NULL AND v_device_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'actor_required');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.locations
     WHERE id = p_location_id AND published = true AND deleted_at IS NULL
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_location');
  END IF;

  -- A person answers once per trip. Cap writes so a client cannot keep refreshing last-updated.
  IF v_user_id IS NOT NULL THEN
    SELECT count(*)::integer INTO v_recent
      FROM public.spot_reports
     WHERE user_id = v_user_id
       AND created_at > now() - interval '10 minutes';
  ELSE
    SELECT count(*)::integer INTO v_recent
      FROM public.spot_reports
     WHERE device_id = v_device_id
       AND created_at > now() - interval '10 minutes';
  END IF;

  IF v_recent >= 20 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'rate_limited');
  END IF;

  INSERT INTO public.spot_reports (user_id, device_id, location_id, response)
  VALUES (v_user_id, v_device_id, p_location_id, v_response);

  UPDATE public.locations
     SET availability_updated_at = now()
   WHERE id = p_location_id
     AND published = true
     AND deleted_at IS NULL;

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.record_spot_report(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_spot_report(uuid, text, text) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
