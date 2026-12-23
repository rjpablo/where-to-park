-- Storage policies run as the signed-in user. can_work_location is not granted to
-- that role, so any storage read that reached it failed with permission denied,
-- including a payment-option QR upload.

CREATE OR REPLACE FUNCTION public.session_receipt_visible(p_session_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM parking_sessions s
     WHERE s.id::text = p_session_id
       AND (
         s.driver_id = auth.uid()
         OR can_work_location(s.location_id, auth.uid())
       )
  );
$$;

REVOKE ALL ON FUNCTION public.session_receipt_visible(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.session_receipt_visible(text) TO authenticated, service_role;

DROP POLICY IF EXISTS "payment_receipts_member_read" ON storage.objects;
CREATE POLICY "payment_receipts_member_read"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'payment-receipts'
    AND public.session_receipt_visible(split_part(name, '/', 1))
  );
