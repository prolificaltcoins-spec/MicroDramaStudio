/*
# Fallback entries for unlimited provider chain management

1. New Table
   - `fallback_entries` — unlimited ordered entries for text, image, and audio fallback chains
     - `id` (uuid, primary key)
     - `capability` (text, not null) — 'text' | 'image' | 'audio'
     - `provider_id` (text, not null) — references provider_settings.provider_id
     - `model_id` (text, not null) — the model ID to use for this entry
     - `enabled` (boolean, default true)
     - `is_primary` (boolean, default false) — marks the preferred entry
     - `priority` (integer, not null, default 0) — lower = tried first
     - `label` (text) — optional user-facing name for this entry
     - `created_at` (timestamptz, default now())

2. Security
   - Enable RLS on `fallback_entries`.
   - Single-tenant app (no sign-in): grant SELECT, INSERT, UPDATE, DELETE to anon + authenticated.
   - Four separate policies with USING (true), documented as intentional for this shared studio app.

3. Notes
   - Each row represents one model in one capability's fallback chain.
   - Users can add unlimited entries per capability, reorder via priority, enable/disable individually.
   - The edge function reads these rows ordered by priority to build the candidate list.
*/

CREATE TABLE IF NOT EXISTS fallback_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  capability text NOT NULL CHECK (capability IN ('text', 'image', 'audio')),
  provider_id text NOT NULL,
  model_id text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  is_primary boolean NOT NULL DEFAULT false,
  priority integer NOT NULL DEFAULT 0,
  label text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fallback_entries_capability_priority
  ON fallback_entries (capability, priority);

ALTER TABLE fallback_entries ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON fallback_entries TO anon, authenticated;

DROP POLICY IF EXISTS "fallback_select" ON fallback_entries;
CREATE POLICY "fallback_select" ON fallback_entries
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "fallback_insert" ON fallback_entries;
CREATE POLICY "fallback_insert" ON fallback_entries
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "fallback_update" ON fallback_entries;
CREATE POLICY "fallback_update" ON fallback_entries
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "fallback_delete" ON fallback_entries;
CREATE POLICY "fallback_delete" ON fallback_entries
  FOR DELETE TO anon, authenticated USING (true);