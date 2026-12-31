import { supabase } from './dbClient';
import { downscaleDataUrl } from './imageCompress';
import type { Capability, ChainEntry, ProviderChains, ProviderMeta } from './providerTypes';

export type { Capability, ChainEntry, ProviderChains, ProviderMeta } from './providerTypes';

export const PROVIDERS: ProviderMeta[] = [
  { id: 'gemini', name: 'Google AI Studio / Gemini', secretName: 'GEMINI_API_KEY', defaultBaseUrl: 'https://generativelanguage.googleapis.com', capabilities: ['text', 'image', 'audio'], needsAccountId: false },
  { id: 'groq', name: 'Groq', secretName: 'GROQ_API_KEY', defaultBaseUrl: 'https://api.groq.com', capabilities: ['text', 'audio'], needsAccountId: false },
  { id: 'cloudflare', name: 'Cloudflare Workers AI', secretName: 'CLOUDFLARE_API_TOKEN', defaultBaseUrl: 'https://api.cloudflare.com', capabilities: ['text', 'image', 'audio'], needsAccountId: true },
  { id: 'openrouter', name: 'OpenRouter', secretName: 'OPENROUTER_API_KEY', defaultBaseUrl: 'https://openrouter.ai', capabilities: ['text', 'image'], needsAccountId: false },
  { id: 'gonka', name: 'Gonka Broker', secretName: 'GONKA_API_KEY', defaultBaseUrl: 'https://llm.api.sbercloud.ru/v1', capabilities: ['text', 'image'], needsAccountId: false },
  { id: 'zai', name: 'Z.AI (GLM)', secretName: 'ZAI_API_KEY', defaultBaseUrl: 'https://api.z.ai/api/paas/v4', capabilities: ['text'], needsAccountId: false },
  { id: 'llm7', name: 'LLM7.io', secretName: 'LLM7_API_KEY', defaultBaseUrl: 'https://api.llm7.io', capabilities: ['text'], needsAccountId: false },
  { id: 'freellmapi', name: 'FREELLMAPI', secretName: 'FREELLMAPI_API_KEY', defaultBaseUrl: 'http://localhost:8787/v1', capabilities: ['text', 'image', 'audio'], needsAccountId: false },
  { id: 'agnes', name: 'Agnes AI (free image)', secretName: 'AGNES_API_KEY', defaultBaseUrl: 'https://apihub.agnes-ai.com', capabilities: ['image'], needsAccountId: false },
  { id: 'googletts', name: 'Google Cloud TTS (free tier, capped)', secretName: 'GOOGLE_TTS_API_KEY', defaultBaseUrl: 'https://texttospeech.googleapis.com', capabilities: ['audio'], needsAccountId: false },
  { id: 'polly', name: 'Amazon Polly (free tier, capped; account ID = AWS region)', secretName: 'AWS_ACCESS_KEY_ID + AWS_SECRET_ACCESS_KEY', defaultBaseUrl: 'https://polly.us-east-1.amazonaws.com', capabilities: ['audio'], needsAccountId: true },
  { id: 'kokoro', name: 'Kokoro TTS (self-hosted endpoint)', secretName: 'KOKORO_API_KEY (optional)', defaultBaseUrl: 'http://localhost:8880/v1', capabilities: ['audio'], needsAccountId: false },
];

export const EMPTY_CHAINS: ProviderChains = { text: [], image: [], audio: [] };

export const MODEL_HINTS: Record<string, Partial<Record<Capability, string[]>>> = {
  gemini: {
    text: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemma-3-27b-it'],
    image: ['gemini-2.5-flash-image', 'imagen-4.0-generate-001'],
    audio: ['gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts'],
  },
  groq: {
    text: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'openai/gpt-oss-120b'],
    audio: ['playai-tts', 'playai-tts-arabic', 'canopylabs/orpheus-v1-english', 'canopylabs/orpheus-arabic-saudi'],
  },
  cloudflare: {
    text: ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.1-8b-instruct-fp8-fast', '@cf/qwen/qwq-32b'],
    image: ['@cf/black-forest-labs/flux-1-schnell', '@cf/black-forest-labs/flux-2-dev', '@cf/stabilityai/stable-diffusion-xl-base-1.0'],
    audio: ['@cf/myshell-ai/melotts', '@cf/microsoft/speecht5_tts'],
  },
  openrouter: {
    text: ['google/gemma-4-26b-a4b-it:free', 'meta-llama/llama-4-scout:free', 'qwen/qwen3.8-27b:free'],
    image: ['openai/dall-e-3', 'google/gemini-2.5-flash-image-preview', 'black-forest-labs/flux.1-schnell', 'recraft/recraft-v3'],
  },
  gonka: {
    text: ['GigaChat', 'GigaChat-Pro', 'GigaChat-Max'],
    image: ['gigachat-image'],
  },
  zai: {
    text: ['glm-4-plus', 'glm-4-air', 'glm-4-flash', 'glm-4.5'],
  },
  llm7: {
    text: ['gpt-4o-mini', 'gpt-4.1-mini', 'o4-mini', 'claude-3.5-sonnet'],
  },
  freellmapi: {
    text: ['auto', 'auto:fast', 'auto:smart', 'fusion'],
    image: ['dall-e-3', 'flux-1-schnell'],
    audio: ['tts-1', 'auto'],
  },
  agnes: { image: ['agnes-image-2.1-flash', 'agnes-image-2.0-flash'] },
  googletts: { audio: ['en-US-Neural2-F', 'en-US-Neural2-D', 'en-US-Wavenet-F', 'en-GB-Neural2-B'] },
  polly: { audio: ['Joanna', 'Matthew', 'Ruth', 'Stephen'] },
  kokoro: { audio: ['kokoro', 'af_heart', 'am_adam'] },
};

export function modelPlaceholder(providerId: string, capability: Capability): string {
  const hints = MODEL_HINTS[providerId]?.[capability];
  return hints && hints.length > 0 ? hints[0] : 'Enter the model ID';
}

interface FallbackRow {
  id: string;
  capability: string;
  provider_id: string;
  model_id: string;
  enabled: boolean;
  priority: number;
  base_url: string | null;
  account_id: string | null;
}

const PROVIDER_ALIASES: Record<string, string> = {
  'agnes-ai': 'agnes', agnesai: 'agnes', 'agnes ai': 'agnes',
  'google-ai-studio': 'gemini', 'cloudflare-workers-ai': 'cloudflare',
  'z.ai': 'zai', 'z-ai': 'zai', 'google-cloud-tts': 'googletts', 'amazon-polly': 'polly',
};
export function normalizeProviderId(raw: string, modelId = ''): string {
  const id = (raw ?? '').trim().toLowerCase().replace(/_/g, '-');
  if (PROVIDER_ALIASES[id]) return PROVIDER_ALIASES[id];
  if (PROVIDERS.some((p) => p.id === id)) return id;
  if (modelId.toLowerCase().startsWith('agnes-')) return 'agnes';
  return id;
}

export function defaultBaseUrl(providerId: string): string {
  return PROVIDERS.find((p) => p.id === providerId)?.defaultBaseUrl ?? '';
}

export async function loadProviderChains(): Promise<ProviderChains> {
  const { data, error } = await supabase
    .from('fallback_entries')
    .select('id, capability, provider_id, model_id, enabled, priority, base_url, account_id')
    .order('priority', { ascending: true });
  if (error) throw new Error(error.message);
  const chains: ProviderChains = { text: [], image: [], audio: [] };
  for (const r of (data ?? []) as FallbackRow[]) {
    if (r.capability !== 'text' && r.capability !== 'image' && r.capability !== 'audio') continue;
    const normalizedId = normalizeProviderId(r.provider_id, r.model_id);
    // Migrate legacy/alias provider IDs in the database itself, so the
    // edge function (which reads rows directly) sees canonical IDs too.
    if (normalizedId !== r.provider_id) {
      void supabase.from('fallback_entries').update({ provider_id: normalizedId }).eq('id', r.id);
    }
    chains[r.capability].push({
      id: r.id,
      capability: r.capability,
      providerId: normalizedId,
      modelId: r.model_id,
      baseUrl: r.base_url ?? defaultBaseUrl(normalizedId),
      accountId: r.account_id ?? '',
      enabled: r.enabled,
    });
  }
  return chains;
}

/** Replaces one capability's chain: entries are saved in array order as priorities. */
export async function saveProviderChain(capability: Capability, entries: ChainEntry[]): Promise<void> {
  const { data: existing, error: readError } = await supabase
    .from('fallback_entries')
    .select('id')
    .eq('capability', capability);
  if (readError) throw new Error(readError.message);

  const keep = new Set(entries.map((e) => e.id));
  const removed = (existing ?? []).map((r: { id: string }) => r.id).filter((id) => !keep.has(id));
  if (removed.length > 0) {
    const { error } = await supabase.from('fallback_entries').delete().in('id', removed);
    if (error) throw new Error(error.message);
  }

  if (entries.length > 0) {
    const { error } = await supabase.from('fallback_entries').upsert(
      entries.map((e, index) => ({
        id: e.id,
        capability,
        provider_id: normalizeProviderId(e.providerId, e.modelId),
        model_id: e.modelId,
        enabled: e.enabled,
        is_primary: index === 0,
        priority: index,
        base_url: e.baseUrl || null,
        account_id: e.accountId || null,
      })),
    );
    if (error) throw new Error(error.message);
  }
}

/** Makes one real round-trip to a provider using the endpoint and model shown in the form. */
export async function testChainEntry(entry: ChainEntry): Promise<TestResult> {
  const prompt = entry.capability === 'text'
    ? 'Reply with the single word: OK'
    : entry.capability === 'image'
      ? 'A simple green circle on a white background'
      : 'Hello.';
  try {
    const { data, error } = await supabase.functions.invoke<TestResponse>('provider-proxy', {
      body: {
        action: 'test',
        capability: entry.capability,
        prompt,
        entry: {
          provider_id: normalizeProviderId(entry.providerId, entry.modelId),
          model_id: entry.modelId,
          base_url: entry.baseUrl || null,
          account_id: entry.accountId || null,
        },
      },
    });
    // Edge function returns HTTP 200 for all test outcomes (success and failure).
    // If we still get a FunctionsHttpError (e.g. gateway-level 401 from a stale JWT),
    // parse the real error from the Response body.
    if (error) {
      const parsed = await parseFunctionsError(error);
      return { ok: false, error: parsed.error, httpStatus: parsed.httpStatus, attempts: parsed.attempts };
    }
    if (!data) {
      return { ok: false, error: 'No response received from the edge function.' };
    }
    if (data.ok === false || data.error) {
      const stale = data.functionVersion !== EXPECTED_PROXY_VERSION
        ? ` [Deployed provider-proxy is ${data.functionVersion ?? 'an old version without a version marker'}; expected ${EXPECTED_PROXY_VERSION}. Publish in Bolt so edge functions redeploy.]`
        : '';
      return {
        ok: false,
        error: sanitize(data.error ?? 'Test failed') + stale,
        httpStatus: data.httpStatus,
        attempts: data.attempts,
      };
    }
    return { ok: true, model: data.model };
  } catch (e) {
    return { ok: false, error: sanitize(e instanceof Error ? e.message : String(e)) };
  }
}

/** Shape of the edge function response for test actions. */
export const EXPECTED_PROXY_VERSION = 'provider-proxy-v3-agnes';

interface TestResponse {
  ok: boolean;
  functionVersion?: string;
  error?: string;
  model?: string;
  httpStatus?: number;
  attempts?: { providerId: string; error: string; httpStatus?: number }[];
}

/** Calls the provider-proxy edge function, which walks the saved chain for this capability. */
export async function runGeneration(opts: {
  state: ProviderChains;
  capability: Capability;
  prompt: string;
  system?: string;
  voice?: Record<string, unknown>;
  aspectRatio?: string;
  images?: string[]; // base64 data URLs of approved reference images (image-to-image)
  temperature?: number;
}): Promise<{ text?: string; imageData?: string; audioData?: string; mimeType?: string; providerId?: string; model?: string; warnings?: string[] }> {
  if (!opts.state[opts.capability].some((e) => e.enabled)) {
    throw new Error(`No ${opts.capability} provider is enabled. Open Settings → Providers to configure one.`);
  }
  // Keep the request body within edge-function payload limits. Reference
  // images are downscaled first (quality holds, size drops ~5-10x), then any
  // remaining oversized ones are dropped — providers that cannot use
  // references ignore them, so losing one is safe.
  let images = opts.images;
  if (images && images.length) {
    const downscaled = await Promise.all(images.map((i) => downscaleDataUrl(i, 1024, 0.8)));
    const MAX_REFERENCES_BYTES = 600_000;
    images = downscaled.filter((i) => i.length <= MAX_REFERENCES_BYTES);
    if (images.length === 0) images = undefined;
  }
  // Hard monthly character cap for billable free-tier TTS (below free allowance):
  // Google Neural2/Chirp free = 1M chars/mo, Polly Neural free = 1M (12mo) / Standard 5M.
  // Default cap 900k chars/month per provider, tracked locally; blocks before billing.
  if (opts.capability === 'audio') {
    const billable = opts.state.audio.filter((e) => e.enabled && (e.providerId === 'googletts' || e.providerId === 'polly'));
    if (billable.length) {
      try {
        const key = 'studio-tts-char-usage';
        const usage = JSON.parse(localStorage.getItem(key) ?? '{}');
        const month = new Date().toISOString().slice(0, 7);
        const cap = 900_000;
        for (const e of billable) {
          const used = usage[`${e.providerId}:${month}`] ?? 0;
          if (used + (opts.prompt?.length ?? 0) > cap) {
            throw new Error(`${e.providerId} monthly safety cap reached (${used}/${cap} chars). Blocked to prevent billing overage; use Gemini/Kokoro or wait for next month.`);
          }
        }
        for (const e of billable) usage[`${e.providerId}:${month}`] = (usage[`${e.providerId}:${month}`] ?? 0) + (opts.prompt?.length ?? 0);
        localStorage.setItem(key, JSON.stringify(usage));
      } catch (e) { if (e instanceof Error && e.message.includes('safety cap')) throw e; }
    }
  }
  const { data, error } = await supabase.functions.invoke('provider-proxy', {
    body: { action: 'generate', capability: opts.capability, prompt: opts.prompt, system: opts.system, voice: opts.voice, aspectRatio: opts.aspectRatio, images, temperature: opts.temperature },
  });
  const record = (ok: boolean, providerId = 'unknown', model = '') => {
    try {
      const key = 'studio-provider-usage';
      const list = JSON.parse(localStorage.getItem(key) ?? '[]');
      list.push({ at: new Date().toISOString(), capability: opts.capability, providerId, model, ok });
      localStorage.setItem(key, JSON.stringify(list.slice(-2000)));
    } catch { /* usage meter must never break generation */ }
  };
  if (error) {
    record(false);
    const parsed = await parseFunctionsError(error);
    throw new Error(parsed.attempts?.length ? `${parsed.error} — ${parsed.attempts.map((a) => `${a.providerId}: ${a.error}`).join(' | ')}` : parsed.error);
  }
  if (!data || data.error) { record(false); const att = Array.isArray(data?.attempts) ? data.attempts.map((a: {providerId:string;error:string}) => `${a.providerId}: ${a.error}`).join(' | ') : ''; throw new Error(sanitize(`${data?.error ?? 'Empty response from provider chain'}${att ? ` — ${att}` : ''}`)); }
  record(true, data.providerId ?? 'unknown', data.model ?? '');
  return data;
}

function sanitize(msg: string): string {
  // Never surface API keys or auth headers if an upstream message contained them
  return msg.replace(/[A-Za-z0-9_-]{32,}/g, '[redacted]').replace(/Bearer\s+\S+/gi, 'Bearer [redacted]');
}

export interface TestResult {
  ok: boolean;
  error?: string;
  model?: string;
  httpStatus?: number;
  attempts?: { providerId: string; error: string; httpStatus?: number }[];
}

interface ParsedError {
  error: string;
  httpStatus?: number;
  attempts?: { providerId: string; error: string; httpStatus?: number }[];
}

/**
 * Supabase functions.invoke() returns a FunctionsHttpError for non-2xx responses.
 * The error.message is generic ("Edge Function returned a non-2xx status code")
 * but the real error JSON is in the Response object at error.context.
 * This function reads that response body to extract actual provider error details.
 */
async function parseFunctionsError(error: unknown): Promise<ParsedError> {
  const raw = error as any;
  const status: number | undefined = raw?.context?.status ?? raw?.status;
  const context = raw?.context;

  // FunctionsHttpError stores the fetch Response in .context — read its body
  if (context && typeof context.text === 'function') {
    try {
      const bodyText = await context.text();
      try {
        const body = JSON.parse(bodyText);
        if (body.error) {
          return {
            error: sanitize(String(body.error)),
            httpStatus: body.httpStatus ?? status,
            attempts: body.attempts,
          };
        }
      } catch {
        // Body wasn't JSON — use the raw text
        if (bodyText) {
          return { error: sanitize(bodyText.slice(0, 300)), httpStatus: status };
        }
      }
    } catch { /* response body already consumed */ }
  }

  // Some Supabase versions put parsed body directly on the error object
  if (raw?.body && typeof raw.body === 'object' && raw.body.error) {
    return {
      error: sanitize(String(raw.body.error)),
      httpStatus: raw.body.httpStatus ?? status,
      attempts: raw.body.attempts,
    };
  }

  // Check if the error message itself contains embedded JSON
  const msg = String(raw?.message ?? raw ?? '');
  const jsonMatch = msg.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const body = JSON.parse(jsonMatch[0]);
      if (body.error) {
        return {
          error: sanitize(String(body.error)),
          httpStatus: body.httpStatus ?? status,
          attempts: body.attempts,
        };
      }
    } catch { /* not JSON, fall through */ }
  }

  if (status) {
    return { error: `HTTP ${status}: ${sanitize(msg)}`, httpStatus: status };
  }
  // functions.invoke throws FunctionsRelayError / a TypeError when the request
  // never reaches the edge function (network, payload too large, cold start).
  const rawMsg = String(raw?.message ?? raw ?? '');
  if (/failed to send a request/i.test(rawMsg)) {
    return {
      error: 'Could not reach the AI relay. This usually means the request was too large or the connection dropped — try again, and if it repeats, reduce the number of reference images attached to this asset.',
    };
  }
  return { error: sanitize(msg) };
}
