/*
# Fix workspace creation: allow owners to insert their own staff row

1. Plain-English explanation
   Creating a new workspace (clinic) failed with a generic error. The root
   cause: the "Owner adds staff" security rule required the user to ALREADY
   have a staff row in that tenant — impossible right after creating it
   (chicken-and-egg). This migration adds an owner column on tenants and
   rewrites the rule so the person who created the tenant may add themselves
   as its owner.

2. Modified tables
   - `tenants`: new nullable column `owner_user_id` (uuid, references
     auth.users, on delete set null) with a default of auth.uid() so every
     future tenant insert records its creator automatically. Existing tenants
     are backfilled from their current owner staff row.

3. Security changes
   - "Owner adds staff" policy on `staff_members` is replaced: INSERT is now
     allowed when the target tenant's `owner_user_id` equals the current user
     (instead of requiring a pre-existing staff row).

4. Important notes
   - Idempotent: ADD COLUMN IF NOT EXISTS, guarded backfill, drop-then-create
     policy.
   - No data is removed.
*/

ALTER TABLE tenants ADD COLUMN IF NOT EXISTS owner_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

UPDATE tenants t
SET owner_user_id = sm.user_id
FROM staff_members sm
WHERE sm.tenant_id = t.id
  AND sm.role = 'owner'
  AND sm.user_id IS NOT NULL
  AND t.owner_user_id IS NULL;

ALTER TABLE tenants ALTER COLUMN owner_user_id SET DEFAULT auth.uid();

DROP POLICY IF EXISTS "Owner adds staff" ON staff_members;
CREATE POLICY "Owner adds staff"
ON staff_members FOR INSERT
TO authenticated, anon
WITH CHECK (
  EXISTS (SELECT 1 FROM tenants t WHERE t.id = staff_members.tenant_id AND t.owner_user_id = auth.uid())
);
