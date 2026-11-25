/*
# Provider settings and studio assignments

1. New Tables
- `provider_settings` — one row per provider, keyed by `provider_id` ('gemini' | 'groq' | 'cloudflare' | 'openrouter' | 'gonka' | 'kilo' | 'llm7').
  - `provider_id` (text, primary key)
  - `enabled` (boolean, default false)
  - `base_url` (text) — editable endpoint for the provider
  - `account_id` (text) — Cloudflare Account ID (only used by the Cloudflare adapter)
  - `text_model` (text) — model ID used for text generation
  - `image_model` (text) — model ID used for image generation (providers without image support leave this null)
  - `audio_model` (text) — model ID used for text-to-speech (providers without TTS leave this null)
  - `text_priority` (integer, default 0) — position in the text fallback chain (lower first)
  - `image_priority` (integer, default 0)
  - `audio_priority` (integer, default 0)
  - `updated_at` (timestamptz, default now())
- `studio_assignments` — one row per studio, keyed by `studio_id` ('story' | 'episodes' | 'characters' | 'locations' | 'scenes' | 'image' | 'animation' | 'audio').
  - `studio_id` (text, primary key)
  - `capability` (text, not null) — 'text' | 'image' | 'audio', decides which fallback chain applies
  - `provider_id` (text) — explicitly assigned provider, or 'auto' to use the chain order

2. Security
- Enable RLS on both tables.
- Single-tenant app (no sign-in): grant SELECT, INSERT, UPDATE, DELETE to anon + authenticated with USING (true) policies, documented as intentional for this shared/local studio app.
- API keys are NEVER stored here — they live only in Supabase Edge Function Secrets.

3. Notes
- Non-secret configuration only (endpoints, model IDs, priorities, toggles).
- Frontend upserts a full row per provider on save; missing rows mean defaults apply.
*/

CREATE TABLE IF NOT EXISTS provider_settings (
  provider_id text PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT false,
  base_url text,
  account_id text,
  text_model text,
  image_model text,
  audio_model text,
  text_priority integer NOT NULL DEFAULT 0,
  image_priority integer NOT NULL DEFAULT 0,
  audio_priority integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS studio_assignments (
  studio_id text PRIMARY KEY,
  capability text NOT NULL,
  provider_id text NOT NULL DEFAULT 'auto'
);

ALTER TABLE provider_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE studio_assignments ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON provider_settings TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON studio_assignments TO anon, authenticated;

DROP POLICY IF EXISTS "provider_settings_public" ON provider_settings;
CREATE POLICY "provider_settings_public" ON provider_settings
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "studio_assignments_public" ON studio_assignments;
CREATE POLICY "studio_assignments_public" ON studio_assignments
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
