-- Cancelled reservation refunds leave the reservation fee out.

CREATE OR REPLACE FUNCTION public.session_refundable(p_session_id uuid)
RETURNS numeric
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_s parking_sessions%ROWTYPE;
  v_b jsonb;
  v_fee numeric;
BEGIN
  SELECT * INTO v_s FROM parking_sessions WHERE id = p_session_id;
  IF v_s.id IS NULL OR v_s.status <> 'ended' THEN
    RETURN 0;
  END IF;
  v_b := session_balance_parts(p_session_id);
  IF v_s.cancelled_at IS NOT NULL THEN
    SELECT COALESCE(SUM(c.amount), 0) INTO v_fee
      FROM folio_charges c
      JOIN folios f ON f.id = c.folio_id
     WHERE f.session_id = p_session_id
       AND c.voided_at IS NULL
       AND c.type = 'reservation_fee';
    RETURN GREATEST(0, round((v_b->>'paid')::numeric - COALESCE(v_fee, 0), 2));
  END IF;
  RETURN GREATEST(0, round(-(v_b->>'balance')::numeric, 2));
END;
$function$;

NOTIFY pgrst, 'reload schema';
