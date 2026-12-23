-- Staff assigned to a listing can read its reservation policy, including while
-- the listing is still hidden. Sessions and Reservations uses that flag to say
-- when reservations are not enabled.

DROP POLICY IF EXISTS "Staff can view listing policies they work" ON location_policies;
CREATE POLICY "Staff can view listing policies they work"
  ON location_policies FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM locations l
      JOIN operator_members om ON om.operator_id = l.operator_id
      WHERE l.id = location_policies.location_id
        AND om.profile_id = auth.uid()
        AND (
          om.role IN ('owner', 'manager')
          OR location_policies.location_id = ANY (om.location_ids)
        )
    )
  );
