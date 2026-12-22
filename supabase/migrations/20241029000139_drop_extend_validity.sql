-- Staff no longer extend Valid until. The listing validity window stays fixed.

DROP FUNCTION IF EXISTS public.extend_reservation_validity(uuid, timestamptz);

NOTIFY pgrst, 'reload schema';
