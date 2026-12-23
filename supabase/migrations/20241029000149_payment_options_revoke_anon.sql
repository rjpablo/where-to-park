-- Payment options are for signed-in drivers and admins.

REVOKE ALL ON FUNCTION public.get_payment_options() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_payment_options() TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
