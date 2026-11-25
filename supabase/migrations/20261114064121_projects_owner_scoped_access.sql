/*
# Owner-scoped project storage

1. Modified Tables
- `projects`: added `user_id` (uuid, references the signed-in user in auth.users). It defaults to the current user, so every new project is automatically owned by whoever created it. Existing rows are unaffected; the table had no rows when this ran.

2. Security
- Enabled row level security was already on; kept it.
- Removed the four open policies that let anyone read, create, change and delete every project.
- Revoked all access from the anonymous role.
- Granted SELECT, INSERT, UPDATE, DELETE to the signed-in role only.
- Added four owner-only policies: a user can only see, create, change and delete projects where user_id equals their own id. Updates cannot transfer a project to another user.

3. Notes
- Index added on `user_id` for fast per-user listing.
- No data was dropped or rewritten.
*/

ALTER TABLE projects ADD COLUMN IF NOT EXISTS user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE projects ALTER COLUMN user_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS projects_user_id_idx ON projects (user_id);

REVOKE ALL ON projects FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON projects TO authenticated;

DROP POLICY IF EXISTS projects_select ON projects;
DROP POLICY IF EXISTS projects_insert ON projects;
DROP POLICY IF EXISTS projects_update ON projects;
DROP POLICY IF EXISTS projects_delete ON projects;

DROP POLICY IF EXISTS select_own_projects ON projects;
CREATE POLICY select_own_projects ON projects FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS insert_own_projects ON projects;
CREATE POLICY insert_own_projects ON projects FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS update_own_projects ON projects;
CREATE POLICY update_own_projects ON projects FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS delete_own_projects ON projects;
CREATE POLICY delete_own_projects ON projects FOR DELETE
  TO authenticated USING (auth.uid() = user_id);
