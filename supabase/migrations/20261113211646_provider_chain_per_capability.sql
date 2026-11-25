/*
# Per-capability provider chains

1. Modified Tables
- `fallback_entries` gains two optional columns:
  - `base_url` (text): the endpoint used by this provider entry.
  - `account_id` (text): the Cloudflare account id for this entry, when needed.

2. Data Migration
- Existing provider configurations from `provider_settings` are copied into `fallback_entries` for any capability that has no entries yet, so current routing keeps working.
- Existing entries missing an endpoint or account id inherit them from the matching provider configuration.

3. Notes
- No rows are deleted and no existing columns are changed.
- `provider_settings` and `studio_assignments` are left in place as unused history.
- Security: unchanged. These tables keep their existing single-tenant policies.
*/

ALTER TABLE fallback_entries ADD COLUMN IF NOT EXISTS base_url text;
ALTER TABLE fallback_entries ADD COLUMN IF NOT EXISTS account_id text;

INSERT INTO fallback_entries (capability, provider_id, model_id, enabled, is_primary, priority, base_url, account_id)
SELECT 'text', ps.provider_id, ps.text_model, ps.enabled, false, ps.text_priority, ps.base_url, ps.account_id
FROM provider_settings ps
WHERE ps.enabled AND coalesce(ps.text_model, '') <> ''
  AND NOT EXISTS (SELECT 1 FROM fallback_entries fe WHERE fe.capability = 'text');

INSERT INTO fallback_entries (capability, provider_id, model_id, enabled, is_primary, priority, base_url, account_id)
SELECT 'image', ps.provider_id, ps.image_model, ps.enabled, false, ps.image_priority, ps.base_url, ps.account_id
FROM provider_settings ps
WHERE ps.enabled AND coalesce(ps.image_model, '') <> ''
  AND NOT EXISTS (SELECT 1 FROM fallback_entries fe WHERE fe.capability = 'image');

INSERT INTO fallback_entries (capability, provider_id, model_id, enabled, is_primary, priority, base_url, account_id)
SELECT 'audio', ps.provider_id, ps.audio_model, ps.enabled, false, ps.audio_priority, ps.base_url, ps.account_id
FROM provider_settings ps
WHERE ps.enabled AND coalesce(ps.audio_model, '') <> ''
  AND NOT EXISTS (SELECT 1 FROM fallback_entries fe WHERE fe.capability = 'audio');

UPDATE fallback_entries fe
SET base_url = ps.base_url
FROM provider_settings ps
WHERE ps.provider_id = fe.provider_id
  AND fe.base_url IS NULL
  AND ps.base_url IS NOT NULL;

UPDATE fallback_entries fe
SET account_id = ps.account_id
FROM provider_settings ps
WHERE ps.provider_id = fe.provider_id
  AND fe.account_id IS NULL
  AND ps.account_id IS NOT NULL;
