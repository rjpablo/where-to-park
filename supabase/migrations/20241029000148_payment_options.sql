-- Platform GCash and Maya payment options for reservation fee payments.

CREATE TABLE IF NOT EXISTS public.payment_options (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  type text NOT NULL CHECK (type IN ('gcash', 'maya')),
  account_name text NOT NULL CHECK (char_length(btrim(account_name)) BETWEEN 1 AND 80),
  account_no text NOT NULL CHECK (account_no ~ '^[0-9]{1,20}$'),
  qr_path text NOT NULL CHECK (char_length(btrim(qr_path)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.profiles(id)
);

ALTER TABLE public.payment_options ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.payment_options FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.payment_options TO service_role;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'payment-option-qr',
  'payment-option-qr',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
  SET public = true,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "payment_option_qr_public_read" ON storage.objects;
CREATE POLICY "payment_option_qr_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'payment-option-qr');

DROP POLICY IF EXISTS "payment_option_qr_admin_insert" ON storage.objects;
CREATE POLICY "payment_option_qr_admin_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'payment-option-qr'
    AND public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "payment_option_qr_admin_update" ON storage.objects;
CREATE POLICY "payment_option_qr_admin_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'payment-option-qr'
    AND public.is_admin(auth.uid())
  )
  WITH CHECK (
    bucket_id = 'payment-option-qr'
    AND public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "payment_option_qr_admin_delete" ON storage.objects;
CREATE POLICY "payment_option_qr_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'payment-option-qr'
    AND public.is_admin(auth.uid())
  );

CREATE OR REPLACE FUNCTION public.get_payment_options()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', o.id,
          'type', o.type,
          'account_name', o.account_name,
          'account_no', o.account_no,
          'qr_path', o.qr_path
        )
        ORDER BY o.created_at, o.id
      )
      FROM payment_options o
    ),
    '[]'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_save_payment_option(
  p_type text,
  p_account_name text,
  p_account_no text,
  p_qr_path text,
  p_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_name text := btrim(COALESCE(p_account_name, ''));
  v_no text := btrim(COALESCE(p_account_no, ''));
  v_path text := btrim(COALESCE(p_qr_path, ''));
  v_id uuid;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF p_type IS NULL OR p_type NOT IN ('gcash', 'maya') THEN
    RETURN jsonb_build_object('error', 'Choose GCash or Maya');
  END IF;
  IF v_name = '' OR char_length(v_name) > 80 THEN
    RETURN jsonb_build_object('error', 'Enter the account name');
  END IF;
  IF v_no !~ '^[0-9]{1,20}$' THEN
    RETURN jsonb_build_object('error', 'Enter the account number');
  END IF;
  IF v_path = '' THEN
    RETURN jsonb_build_object('error', 'Add a QR code');
  END IF;

  IF p_id IS NULL THEN
    INSERT INTO payment_options (type, account_name, account_no, qr_path, updated_by)
    VALUES (p_type, v_name, v_no, v_path, auth.uid())
    RETURNING id INTO v_id;
  ELSE
    UPDATE payment_options
       SET type = p_type,
           account_name = v_name,
           account_no = v_no,
           qr_path = v_path,
           updated_at = now(),
           updated_by = auth.uid()
     WHERE id = p_id
     RETURNING id INTO v_id;
    IF v_id IS NULL THEN
      INSERT INTO payment_options (id, type, account_name, account_no, qr_path, updated_by)
      VALUES (p_id, p_type, v_name, v_no, v_path, auth.uid())
      RETURNING id INTO v_id;
    END IF;
  END IF;

  RETURN jsonb_build_object('success', true, 'id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_payment_option(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_path text;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  DELETE FROM payment_options WHERE id = p_id RETURNING qr_path INTO v_path;
  IF v_path IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  RETURN jsonb_build_object('success', true, 'qr_path', v_path);
END;
$$;

REVOKE ALL ON FUNCTION public.get_payment_options() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_payment_options() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_save_payment_option(text, text, text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_payment_option(text, text, text, text, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_delete_payment_option(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_payment_option(uuid) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
