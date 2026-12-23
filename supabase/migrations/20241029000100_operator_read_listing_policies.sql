-- Owners and managers edit reservation requests and the driver note on Edit
-- listing, including while the listing is still hidden. The public policy only
-- exposes policies for published listings, so reopening the form showed the
-- switch off and the note blank even after a successful save.

DROP POLICY IF EXISTS "Operator admins can view their listing policies" ON location_policies;
CREATE POLICY "Operator admins can view their listing policies"
  ON location_policies FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM locations l
      WHERE l.id = location_policies.location_id
        AND is_operator_admin(auth.uid(), l.operator_id)
    )
  );
