-- Creating a record failed with "new row violates row-level security policy for table journey_records".
-- The API inserts and returns the new row (INSERT ... RETURNING), which must pass a SELECT policy.
-- record_read relies on can_read_record(id), a function that looks the row up again and cannot see a
-- row inserted by the same statement. Owners can always read their own records, so check that on the
-- row directly. Policies are permissive, so this widens nothing beyond what record_read already allows.
drop policy if exists record_owner_read on public.journey_records;
create policy record_owner_read on public.journey_records for select using (user_id = auth.uid());
