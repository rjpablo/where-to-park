-- Contact Us gains Inquiry, alongside Issue, Feedback, and Suggestion.

ALTER TABLE contact_submissions DROP CONSTRAINT IF EXISTS contact_submissions_category_check;
ALTER TABLE contact_submissions
  ADD CONSTRAINT contact_submissions_category_check
  CHECK (category IN ('issue', 'feedback', 'suggestion', 'inquiry'));

CREATE OR REPLACE FUNCTION public.contact_input_error(
  p_category text,
  p_message text,
  p_contact text,
  p_device_id text
)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_category IS NULL OR p_category NOT IN ('issue', 'feedback', 'suggestion', 'inquiry') THEN 'invalid_category'
    WHEN p_message IS NULL OR char_length(btrim(p_message)) = 0 THEN 'message_required'
    WHEN char_length(btrim(p_message)) > 2000 THEN 'message_too_long'
    WHEN NULLIF(btrim(p_contact), '') IS NOT NULL AND (char_length(btrim(p_contact)) > 200 OR NOT (
      btrim(p_contact) ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
      OR regexp_replace(btrim(p_contact), '[\s()-]', '', 'g') ~ '^\+?[0-9]{7,15}$')) THEN 'invalid_contact'
    WHEN p_device_id IS NOT NULL AND p_device_id !~ '^[A-Za-z0-9_-]{8,64}$' THEN 'invalid_device'
    ELSE NULL
  END;
$$;
