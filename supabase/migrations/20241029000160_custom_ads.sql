-- Custom image ads for the web app, shown in the same slots as AdMob banner and native ads.
-- Anyone can read the active ads. Only an admin can add, edit, or delete them.

CREATE TABLE IF NOT EXISTS public.custom_ads (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  type text NOT NULL CHECK (type IN ('banner', 'native')),
  image_path text NOT NULL CHECK (char_length(btrim(image_path)) > 0),
  link_url text NOT NULL CHECK (link_url ~ '^https?://\S+$'),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.profiles(id)
);

CREATE INDEX IF NOT EXISTS idx_custom_ads_active_type
  ON public.custom_ads (type, created_at, id)
  WHERE active;

ALTER TABLE public.custom_ads ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.custom_ads FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.custom_ads TO service_role;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'custom-ad-images',
  'custom-ad-images',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
  SET public = true,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "custom_ad_images_public_read" ON storage.objects;
CREATE POLICY "custom_ad_images_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'custom-ad-images');

DROP POLICY IF EXISTS "custom_ad_images_admin_insert" ON storage.objects;
CREATE POLICY "custom_ad_images_admin_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'custom-ad-images'
    AND public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "custom_ad_images_admin_update" ON storage.objects;
CREATE POLICY "custom_ad_images_admin_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'custom-ad-images'
    AND public.is_admin(auth.uid())
  )
  WITH CHECK (
    bucket_id = 'custom-ad-images'
    AND public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "custom_ad_images_admin_delete" ON storage.objects;
CREATE POLICY "custom_ad_images_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'custom-ad-images'
    AND public.is_admin(auth.uid())
  );

CREATE OR REPLACE FUNCTION public.custom_ad_row(p_row public.custom_ads)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT jsonb_build_object(
    'id', p_row.id,
    'type', p_row.type,
    'image_path', p_row.image_path,
    'link_url', p_row.link_url,
    'active', p_row.active
  );
$$;

CREATE OR REPLACE FUNCTION public.get_custom_ads()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  RETURN COALESCE(
    (
      SELECT jsonb_agg(public.custom_ad_row(a) ORDER BY a.created_at, a.id)
      FROM custom_ads a
      WHERE a.active
    ),
    '[]'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_list_custom_ads()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  RETURN COALESCE(
    (
      SELECT jsonb_agg(public.custom_ad_row(a) ORDER BY a.created_at, a.id)
      FROM custom_ads a
    ),
    '[]'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_save_custom_ad(
  p_type text,
  p_image_path text,
  p_link_url text,
  p_active boolean,
  p_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_path text := btrim(COALESCE(p_image_path, ''));
  v_url text := btrim(COALESCE(p_link_url, ''));
  v_id uuid;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Permission denied');
  END IF;
  IF p_type IS NULL OR p_type NOT IN ('banner', 'native') THEN
    RETURN jsonb_build_object('error', 'Choose Banner or Native');
  END IF;
  IF v_path = '' THEN
    RETURN jsonb_build_object('error', 'Add an image');
  END IF;
  IF v_url !~ '^https?://\S+$' THEN
    RETURN jsonb_build_object('error', 'Enter a link that starts with http:// or https://');
  END IF;
  IF p_active IS NULL THEN
    RETURN jsonb_build_object('error', 'Choose Active or Inactive');
  END IF;

  IF p_id IS NULL THEN
    INSERT INTO custom_ads (type, image_path, link_url, active, updated_by)
    VALUES (p_type, v_path, v_url, p_active, auth.uid())
    RETURNING id INTO v_id;
  ELSE
    UPDATE custom_ads
       SET type = p_type,
           image_path = v_path,
           link_url = v_url,
           active = p_active,
           updated_at = now(),
           updated_by = auth.uid()
     WHERE id = p_id
     RETURNING id INTO v_id;
    IF v_id IS NULL THEN
      INSERT INTO custom_ads (id, type, image_path, link_url, active, updated_by)
      VALUES (p_id, p_type, v_path, v_url, p_active, auth.uid())
      RETURNING id INTO v_id;
    END IF;
  END IF;

  RETURN jsonb_build_object('success', true, 'id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_custom_ad(p_id uuid)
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
  DELETE FROM custom_ads WHERE id = p_id RETURNING image_path INTO v_path;
  IF v_path IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  RETURN jsonb_build_object('success', true, 'image_path', v_path);
END;
$$;

REVOKE ALL ON FUNCTION public.custom_ad_row(public.custom_ads) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_custom_ads() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_custom_ads() TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_list_custom_ads() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_custom_ads() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_save_custom_ad(text, text, text, boolean, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_custom_ad(text, text, text, boolean, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_delete_custom_ad(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_custom_ad(uuid) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
