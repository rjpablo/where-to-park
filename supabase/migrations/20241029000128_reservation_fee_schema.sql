-- Reservation fee flow: a stay stays a reservation until staff convert it.
-- Fee, unpaid window, and validity live on location_policies. Receipts are a
-- private bucket plus payment_receipts. Enum values are added here so 0129 can
-- use them after this migration commits.

ALTER TYPE charge_type ADD VALUE IF NOT EXISTS 'reservation_fee';

ALTER TABLE public.location_policies
  ADD COLUMN IF NOT EXISTS reservation_fee numeric,
  ADD COLUMN IF NOT EXISTS unpaid_cancel_minutes integer NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS validity_minutes integer NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS reservation_end_required boolean NOT NULL DEFAULT false;

ALTER TABLE public.location_policies
  DROP CONSTRAINT IF EXISTS location_policies_reservation_fee_check;
ALTER TABLE public.location_policies
  ADD CONSTRAINT location_policies_reservation_fee_check
  CHECK (
    reservation_fee IS NULL
    OR (reservation_fee >= 1 AND reservation_fee = trunc(reservation_fee))
  );

ALTER TABLE public.location_policies
  DROP CONSTRAINT IF EXISTS location_policies_unpaid_cancel_minutes_check;
ALTER TABLE public.location_policies
  ADD CONSTRAINT location_policies_unpaid_cancel_minutes_check
  CHECK (unpaid_cancel_minutes >= 1);

ALTER TABLE public.location_policies
  DROP CONSTRAINT IF EXISTS location_policies_validity_minutes_check;
ALTER TABLE public.location_policies
  ADD CONSTRAINT location_policies_validity_minutes_check
  CHECK (validity_minutes >= 1);

ALTER TABLE public.parking_sessions
  ADD COLUMN IF NOT EXISTS is_reservation boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS start_asap boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS requested_start_at timestamptz,
  ADD COLUMN IF NOT EXISTS reservation_fee numeric,
  ADD COLUMN IF NOT EXISTS payment_due_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS valid_until timestamptz,
  ADD COLUMN IF NOT EXISTS auto_cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS unpaid_reminder_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS validity_reminder_sent_at timestamptz;

UPDATE public.parking_sessions
   SET is_reservation = true,
       requested_start_at = COALESCE(requested_start_at, started_at)
 WHERE status IN ('active', 'overdue')
   AND started_at > now()
   AND cancelled_at IS NULL
   AND COALESCE(is_reservation, false) = false;

CREATE INDEX IF NOT EXISTS idx_sessions_open_reservation
  ON public.parking_sessions (location_id)
  WHERE is_reservation AND cancelled_at IS NULL AND status IN ('active', 'overdue');

CREATE TABLE IF NOT EXISTS public.payment_receipts (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  payment_id uuid NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES public.parking_sessions(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  uploaded_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (payment_id)
);

CREATE INDEX IF NOT EXISTS idx_payment_receipts_session
  ON public.payment_receipts (session_id);

ALTER TABLE public.payment_receipts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Receipt visible to driver or listing staff" ON public.payment_receipts;
CREATE POLICY "Receipt visible to driver or listing staff"
  ON public.payment_receipts FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM parking_sessions s
      WHERE s.id = payment_receipts.session_id
        AND (
          s.driver_id = auth.uid()
          OR can_work_location(s.location_id, auth.uid())
        )
    )
  );

GRANT SELECT ON public.payment_receipts TO authenticated;

CREATE TABLE IF NOT EXISTS public.payment_receipt_blobs (
  path text PRIMARY KEY,
  content_type text NOT NULL DEFAULT 'image/jpeg',
  bytes bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.payment_receipt_blobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Receipt blob visible to driver or listing staff" ON public.payment_receipt_blobs;
CREATE POLICY "Receipt blob visible to driver or listing staff"
  ON public.payment_receipt_blobs FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM parking_sessions s
      WHERE s.id::text = split_part(path, '/', 1)
        AND (
          s.driver_id = auth.uid()
          OR can_work_location(s.location_id, auth.uid())
        )
    )
  );

GRANT SELECT ON public.payment_receipt_blobs TO authenticated;

INSERT INTO storage.buckets (id, name, public)
VALUES ('payment-receipts', 'payment-receipts', false)
ON CONFLICT (id) DO UPDATE SET public = false;

DROP POLICY IF EXISTS "payment_receipts_member_read" ON storage.objects;
CREATE POLICY "payment_receipts_member_read"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'payment-receipts'
    AND EXISTS (
      SELECT 1 FROM parking_sessions s
      WHERE s.id::text = split_part(name, '/', 1)
        AND (
          s.driver_id = auth.uid()
          OR can_work_location(s.location_id, auth.uid())
        )
    )
  );

DROP POLICY IF EXISTS "payment_receipts_driver_write" ON storage.objects;
CREATE POLICY "payment_receipts_driver_write"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'payment-receipts'
    AND EXISTS (
      SELECT 1 FROM parking_sessions s
      WHERE s.id::text = split_part(name, '/', 1)
        AND s.driver_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "payment_receipts_driver_update" ON storage.objects;
CREATE POLICY "payment_receipts_driver_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'payment-receipts'
    AND EXISTS (
      SELECT 1 FROM parking_sessions s
      WHERE s.id::text = split_part(name, '/', 1)
        AND s.driver_id = auth.uid()
    )
  )
  WITH CHECK (
    bucket_id = 'payment-receipts'
    AND EXISTS (
      SELECT 1 FROM parking_sessions s
      WHERE s.id::text = split_part(name, '/', 1)
        AND s.driver_id = auth.uid()
    )
  );

NOTIFY pgrst, 'reload schema';
