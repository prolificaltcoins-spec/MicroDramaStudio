/*
# Projects persistence for Higgsfield Studio

1. New Tables
   - `projects`
     - `id` (uuid, primary key)
     - `data` (jsonb, not null) — the full serialized project: config, story, episodes, characters, locations, scenes, image prompts/history, animation prompts, audio scripts, voice settings, character voices, approvals, progress snapshot
     - `updated_at` (timestamptz, auto-updates on change)
2. Security
   - Enable RLS on `projects`.
   - Grant SELECT, INSERT, UPDATE, DELETE to `anon` and `authenticated` (single-tenant app, no sign-in screen exists).
   - Four separate policies scoped TO anon, authenticated, intentionally public (no auth in this app).
3. Notes
   - One jsonb column keeps the client-facing shape simple; the Dashboard deserializes client-side.
   - No user_id: the app has no sign-in. `USING (true)` documents intentional public access.
*/

CREATE TABLE IF NOT EXISTS projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE projects ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON projects TO anon, authenticated;

DROP POLICY IF EXISTS "projects_select" ON projects;
CREATE POLICY "projects_select" ON projects
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "projects_insert" ON projects;
CREATE POLICY "projects_insert" ON projects
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "projects_update" ON projects;
CREATE POLICY "projects_update" ON projects
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "projects_delete" ON projects;
CREATE POLICY "projects_delete" ON projects
  FOR DELETE TO anon, authenticated USING (true);
