import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

// Exact secret names — set via Supabase Dashboard → Edge Functions → Secrets
const SECRET_NAMES: Record<string, string> = {
  gemini: "GEMINI_API_KEY",
  groq: "GROQ_API_KEY",
  cloudflare: "CLOUDFLARE_API_TOKEN",
  openrouter: "OPENROUTER_API_KEY",
  gonka: "GONKA_API_KEY",
  zai: "ZAI_API_KEY",
  llm7: "LLM7_API_KEY",
  freellmapi: "FREELLMAPI_API_KEY",
  agnes: "AGNES_API_KEY",
  googletts: "GOOGLE_TTS_API_KEY",
  polly: "AWS_ACCESS_KEY_ID",
  kokoro: "KOKORO_API_KEY",
};

// Capabilities each provider platform can offer at all. Whether a configured
// model actually supports it is decided by the model IDs the user configures.
const SUPPORTED_CAPS: Record<string, ("text" | "image" | "audio")[]> = {
  gemini: ["text", "image", "audio"],
  groq: ["text", "audio"],
  cloudflare: ["text", "image", "audio"],
  openrouter: ["text", "image"],
  gonka: ["text", "image"],
  zai: ["text"],
  llm7: ["text"],
  freellmapi: ["text", "image", "audio"],
  agnes: ["image"],
  googletts: ["audio"],
  polly: ["audio"],
  kokoro: ["audio"],
};

// Known TTS model IDs for Groq — Whisper models are speech-to-text, NOT TTS
const GROQ_TTS_MODELS = ["playai-tts", "playai-tts-arabic", "canopylabs/orpheus-v1-english", "canopylabs/orpheus-arabic-saudi"];
const GROQ_STT_MODELS = ["whisper-large-v3", "whisper-large-v3-turbo", "distil-whisper-large-v3-en"];

// Known TTS model IDs for Cloudflare Workers AI — Llama/Mistral text models are NOT TTS
const CF_TTS_MODELS = ["@cf/myshell-ai/melotts", "@cf/meta/mms-1b-all", "@cf/meta/text-to-audio-melodia", "@cf/microsoft/unispeech-sat-large-tts"];

// Cloudflare image models that require multipart/form-data instead of JSON
const CF_MULTIPART_IMAGE_MODELS = ["flux-2-dev", "flux-2-klein-4b", "flux-2-klein-9b"];

// OpenRouter models known to support the /api/v1/images endpoint for generation.
// Vision models (gemma, nemotron, llama with "vision" or "instruct") do NOT generate images.
const OR_IMAGE_MODEL_PREFIXES = [
  "openai/dall-e", "openai/gpt-image", "google/imagen", "black-forest-labs/flux",
  "stabilityai/stable-diffusion", "recraft/recraft", "bytebigmodel/seedream",
  "google/gemini-2.5-flash-image", "google/gemini-3.1-flash-image",
  "minimax/h3-image", "bytedance/seedream",
];

function isCloudflareMultipartModel(model: string): boolean {
  return CF_MULTIPART_IMAGE_MODELS.some((m) => model.includes(m));
}

function isOpenRouterImageModel(model: string): boolean {
  const lower = model.toLowerCase();
  // Reject known text/vision-only model patterns
  if (lower.includes("gemma") && !lower.includes("image")) return false;
  if (lower.includes("nemotron")) return false;
  if (lower.includes("llama") && !lower.includes("image")) return false;
  if (lower.includes("qwen") && !lower.includes("image")) return false;
  if (lower.includes("mistral") && !lower.includes("image")) return false;
  // Accept known image generation model prefixes
  return OR_IMAGE_MODEL_PREFIXES.some((p) => lower.startsWith(p) || lower.includes(p));
}

function isGroqTtsModel(model: string): boolean {
  return GROQ_TTS_MODELS.includes(model);
}

function isGroqSttModel(model: string): boolean {
  return GROQ_STT_MODELS.some((m) => model.includes(m));
}

const DEFAULT_BASE_URLS: Record<string, string> = {
  gemini: "https://generativelanguage.googleapis.com",
  groq: "https://api.groq.com",
  cloudflare: "https://api.cloudflare.com",
  openrouter: "https://openrouter.ai",
  gonka: "https://llm.api.sbercloud.ru/v1", // Gonka broker default; editable in settings
  zai: "https://api.z.ai/api/paas/v4",
  llm7: "https://api.llm7.io",
  freellmapi: "http://localhost:8787/v1",
  agnes: "https://apihub.agnes-ai.com",
  googletts: "https://texttospeech.googleapis.com",
  polly: "https://polly.us-east-1.amazonaws.com",
  kokoro: "http://localhost:8880/v1",
};

interface ProviderConfig {
  provider_id: string;
  enabled: boolean;
  base_url: string | null;
  account_id: string | null;
  text_model: string | null;
  image_model: string | null;
  audio_model: string | null;
  text_priority: number;
  image_priority: number;
  audio_priority: number;
}

interface ChainRequest {
  action: "generate" | "test";
  capability: "text" | "image" | "audio";
  entry?: EntryTarget; // required for action "test": the provider, model and endpoint to try
  prompt?: string;
  system?: string;
  images?: string[]; // reference images for image-to-image, base64 data URLs
  voice?: {
    gender?: string; voice?: string; speed?: number; pitch?: number;
    language?: string; emotion?: string; format?: string;
  };
  aspectRatio?: string;
  temperature?: number;
}

interface ProviderResult {
  ok: boolean;
  text?: string;
  imageData?: string; // base64 (no data: prefix)
  mimeType?: string;
  audioData?: string; // base64 (no data: prefix)
  status?: string; // for tests
  error?: string;
  httpStatus?: number; // upstream HTTP status code
  providerId?: string;
  model?: string;
  warning?: string;
}

function jsonHeaders(authStyle: string, apiKey: string, extra: Record<string, string> = {}): Record<string, string> {
  if (authStyle === "x-goog-api-key") return { "Content-Type": "application/json", "x-goog-api-key": apiKey, ...extra };
  if (authStyle === "bearer") return { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}`, ...extra };
  return { "Content-Type": "application/json", ...extra };
}

function err(msg: string, status = "error"): ProviderResult {
  return { ok: false, error: msg, status };
}

function errWithStatus(msg: string, httpStatus: number, status = "error"): ProviderResult {
  return { ok: false, error: msg, status, httpStatus };
}

function classifyHttp(status: number, body: string): ProviderResult {
  const safeBody = body.slice(0, 400).replace(/[A-Za-z0-9_-]{20,}/g, "[redacted]");
  if (status === 401 || status === 403) return errWithStatus(`Authentication failure (${status}). Check API key and permissions.`, status, "auth-failure");
  if (status === 429) return errWithStatus("Rate limit reached. Try again later or use a fallback.", status, "rate-limited");
  if (status === 400) return errWithStatus(`Bad request (HTTP 400): ${safeBody}`, status, "config-error");
  if (status === 404) return errWithStatus(`Model or endpoint not found (HTTP 404): ${safeBody}`, status, "config-error");
  if (status >= 500) return errWithStatus(`Provider server error (HTTP ${status}): ${safeBody}`, status, "server-error");
  return errWithStatus(`Request failed (HTTP ${status}): ${safeBody}`, status, "error");
}

// ---------- Adapters ----------

// 1. Gemini — native generateContent API
async function callGemini(cfg: ProviderConfig, key: string, req: ChainRequest): Promise<ProviderResult> {
  const base = cfg.base_url || DEFAULT_BASE_URLS.gemini;
  const model = req.capability === "image" ? cfg.image_model : req.capability === "audio" ? cfg.audio_model : cfg.text_model;
  if (!model) return err("No model configured for this capability", "missing-model");

  if (req.capability === "text") {
    const url = `${base}/v1beta/models/${model}:generateContent`;
    const contents: any[] = [];
    if (req.images && req.images.length) {
      const parts: any[] = [];
      for (const img of req.images) {
        const m = img.match(/^data:(.+?);base64,(.*)$/);
        if (m) parts.push({ inline_data: { mime_type: m[1], data: m[2] } });
      }
      parts.push({ text: req.prompt ?? "" });
      contents.push({ role: "user", parts });
    } else {
      contents.push({ role: "user", parts: [{ text: req.prompt ?? "" }] });
    }
    const body: any = { contents, generationConfig: { maxOutputTokens: 8192, temperature: tempFor(req) } };
    if (req.system) body.systemInstruction = { parts: [{ text: req.system }] };
    const r = await fetch(url, { method: "POST", headers: jsonHeaders("x-goog-api-key", key), body: JSON.stringify(body) });
    if (!r.ok) return classifyHttp(r.status, await r.text());
    const data = await r.json();
    const text = (data.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text).filter(Boolean).join("\n");
    if (!text) return err("Empty response from model", "unusable");
    return { ok: true, text };
  }

  if (req.capability === "image") {
    const url = `${base}/v1beta/models/${model}:generateContent`;
    // Reference images (approved character/location/scene stills) enable
    // image-to-image continuity when the model supports it.
    const parts: any[] = [];
    for (const img of req.images ?? []) {
      const m = img.match(/^data:(.+?);base64,(.*)$/);
      if (m) parts.push({ inline_data: { mime_type: m[1], data: m[2] } });
    }
    parts.push({ text: req.prompt ?? "" });
    const body: any = { contents: [{ role: "user", parts }] };
    const r = await fetch(url, { method: "POST", headers: jsonHeaders("x-goog-api-key", key), body: JSON.stringify(body) });
    if (!r.ok) return classifyHttp(r.status, await r.text());
    const data = await r.json();
    for (const p of data.candidates?.[0]?.content?.parts ?? []) {
      if (p.inlineData || p.inline_data) {
        const inline = p.inlineData ?? p.inline_data;
        return { ok: true, imageData: inline.data, mimeType: inline.mimeType ?? inline.mime_type ?? "image/png" };
      }
    }
    return err("Model returned no image — check that the configured model generates images", "unusable");
  }

  // audio: Gemini TTS via generateContent with responseModalities
  const url = `${base}/v1beta/models/${model}:generateContent`;
  const body: any = {
    contents: [{ role: "user", parts: [{ text: req.prompt ?? "" }] }],
    generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceName(req) } } } },
  };
  const r = await fetch(url, { method: "POST", headers: jsonHeaders("x-goog-api-key", key), body: JSON.stringify(body) });
  if (!r.ok) return classifyHttp(r.status, await r.text());
  const data = await r.json();
  const part = data.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData?.mimeType?.startsWith("audio/") || p.inline_data?.mime_type?.startsWith("audio/"));
  const inline = part?.inlineData ?? part?.inline_data;
  if (!inline?.data) return err("Model returned no audio", "unusable");
  return { ok: true, audioData: inline.data, mimeType: inline.mimeType ?? inline.mime_type ?? "audio/wav" };
}

function voiceName(req: ChainRequest): string {
  const v = req.voice?.voice?.toLowerCase() ?? "";
  if (v.includes("vega")) return "Kore";
  if (v.includes("atlas") || req.voice?.gender === "male") return "Puck";
  if (req.voice?.gender === "neutral") return "Aoede";
  return "Leda";
}

// 2. Groq — OpenAI-compatible chat + TTS endpoint (text-to-speech only, NOT speech-to-text)
async function callGroq(cfg: ProviderConfig, key: string, req: ChainRequest): Promise<ProviderResult> {
  const base = cfg.base_url || DEFAULT_BASE_URLS.groq;
  if (req.capability === "text") {
    const model = cfg.text_model;
    if (!model) return err("No text model configured", "missing-model");
    const r = await fetch(`${base}/openai/v1/chat/completions`, {
      method: "POST",
      headers: jsonHeaders("bearer", key),
      body: JSON.stringify({ model, messages: messagesFor(req), max_tokens: 4096, temperature: tempFor(req) }),
    });
    if (!r.ok) return classifyHttp(r.status, await r.text());
    const data = await r.json();
    const text = data.choices?.[0]?.message?.content;
    if (!text) return err("Empty response from model", "unusable");
    return { ok: true, text };
  }
  if (req.capability === "audio") {
    const model = cfg.audio_model;
    if (!model) return err("No audio model configured", "missing-model");
    if (isGroqSttModel(model)) {
      return err(
        `"${model}" is a speech-to-text (transcription) model, not a text-to-speech model. ` +
        `Use a TTS model like: ${GROQ_TTS_MODELS.join(", ")}`,
        "wrong-model",
      );
    }
    if (!isGroqTtsModel(model)) {
      return err(
        `"${model}" is not a recognized Groq TTS model. Supported TTS models: ${GROQ_TTS_MODELS.join(", ")}`,
        "wrong-model",
      );
    }
    const fmt = req.voice?.format === "wav" ? "wav" : "mp3";
    // voice is required by Groq's /audio/speech endpoint
    const voice = req.voice?.voice || groqVoiceForModel(model, req.voice?.gender);
    const r = await fetch(`${base}/openai/v1/audio/speech`, {
      method: "POST",
      headers: jsonHeaders("bearer", key),
      body: JSON.stringify({
        model,
        input: req.prompt,
        voice,
        response_format: fmt,
        speed: clampNum(req.voice?.speed, 0.25, 4, 1),
      }),
    });
    if (!r.ok) return classifyHttp(r.status, await r.text());
    const buf = await r.arrayBuffer();
    if (buf.byteLength < 100) return err("Provider returned no audio", "unusable");
    return { ok: true, audioData: bytesToBase64(new Uint8Array(buf)), mimeType: `audio/${fmt}` };
  }
  return err("Groq does not support image generation", "unsupported");
}

function groqVoiceForModel(model: string, gender?: string): string {
  if (model.startsWith("canopylabs/orpheus")) {
    return gender === "female" ? "tiffany" : "troy";
  }
  // playai-tts default voice
  return gender === "female" ? "Alice-PlayAI" : "Fritz-PlayAI";
}

// 3. Cloudflare Workers AI
async function callCloudflare(cfg: ProviderConfig, key: string, req: ChainRequest): Promise<ProviderResult> {
  const base = cfg.base_url || DEFAULT_BASE_URLS.cloudflare;
  if (!cfg.account_id) return err("Cloudflare Account ID not set. Add it in the provider row.", "missing-config");
  // If the user put a full Cloudflare API path in base_url, strip it back to the root
  const rootBase = base.replace(/\/client\/v4\/accounts\/.*$/, "");
  const url = `${rootBase}/client/v4/accounts/${encodeURIComponent(cfg.account_id)}/ai/run`;

  if (req.capability === "text") {
    const model = cfg.text_model;
    if (!model) return err("No text model configured", "missing-model");
    const r = await fetch(`${url}/${model}`, {
      method: "POST",
      headers: jsonHeaders("bearer", key),
      body: JSON.stringify({ messages: messagesFor(req), max_tokens: 4096, temperature: tempFor(req) }),
    });
    if (!r.ok) return classifyHttp(r.status, await r.text());
    const data = await r.json();
    const text = data?.result?.response ?? data?.result?.choices?.[0]?.message?.content;
    if (!text) return err("Empty response from model", "unusable");
    return { ok: true, text };
  }
  if (req.capability === "image") {
    const model = cfg.image_model!;
    if (!model) return err("No image model configured", "missing-model");

    // FLUX.2 models require multipart/form-data even for text-only prompts.
    // Other models (flux-1-schnell, stable-diffusion, etc.) accept JSON { prompt: "..." }.
    if (isCloudflareMultipartModel(model)) {
      const form = new FormData();
      form.append("prompt", req.prompt ?? "");
      const r = await fetch(`${url}/${model}`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${key}` },
        body: form,
      });
      if (!r.ok) return classifyHttp(r.status, await r.text());
      const ct = r.headers.get("content-type") ?? "";
      if (ct.startsWith("image/")) {
        const buf = await r.arrayBuffer();
        return { ok: true, imageData: bytesToBase64(new Uint8Array(buf)), mimeType: ct };
      }
      // Some multipart models return JSON with base64
      const data = await r.json().catch(() => null);
      const b64 = data?.result?.image ?? data?.image;
      if (!b64) return err("Model returned no image data", "unusable");
      return { ok: true, imageData: b64, mimeType: data?.result?.mime_type ?? "image/png" };
    }

    // Standard JSON request for flux-1-schnell, stable-diffusion, etc.
    const r = await fetch(`${url}/${model}`, {
      method: "POST",
      headers: jsonHeaders("bearer", key),
      body: JSON.stringify({ prompt: req.prompt }),
    });
    if (!r.ok) return classifyHttp(r.status, await r.text());
    const ct = r.headers.get("content-type") ?? "";
    if (ct.startsWith("image/")) {
      const buf = await r.arrayBuffer();
      return { ok: true, imageData: bytesToBase64(new Uint8Array(buf)), mimeType: ct };
    }
    const data = await r.json();
    const b64 = data?.result?.image;
    if (!b64) return err("Model returned no image", "unusable");
    return { ok: true, imageData: b64, mimeType: "image/png" };
  }
  // audio
  const model = cfg.audio_model;
  if (!model) return err("No audio model configured", "missing-model");
  if (!CF_TTS_MODELS.some((m) => model.includes(m))) {
    return err(
      `"${model}" is not a TTS model. Cloudflare TTS requires one of: ${CF_TTS_MODELS.join(", ")}. ` +
      `Llama and Mistral models are text-only and cannot generate audio.`,
      "wrong-model",
    );
  }
  const r = await fetch(`${url}/${model}`, {
    method: "POST",
    headers: jsonHeaders("bearer", key),
    body: JSON.stringify({ text: req.prompt }),
  });
  if (!r.ok) return classifyHttp(r.status, await r.text());
  const ct = r.headers.get("content-type") ?? "";
  if (ct.startsWith("audio/")) {
    const buf = await r.arrayBuffer();
    return { ok: true, audioData: bytesToBase64(new Uint8Array(buf)), mimeType: ct };
  }
  return err("Model returned no audio", "unusable");
}

// 4. OpenRouter — text via chat completions; image via dedicated /api/v1/images endpoint
async function callOpenRouter(cfg: ProviderConfig, key: string, req: ChainRequest): Promise<ProviderResult> {
  const base = cfg.base_url || DEFAULT_BASE_URLS.openrouter;
  if (req.capability === "audio") return err("OpenRouter does not support audio generation", "unsupported");
  const headers = jsonHeaders("bearer", key, {
    "HTTP-Referer": "https://higgsfield-studio.app",
    "X-Title": "Higgsfield Studio",
  });

  if (req.capability === "image") {
    const model = cfg.image_model;
    if (!model) return err("No image model configured", "missing-model");
    // Reject models that are text/vision-only — they cannot generate images
    if (!isOpenRouterImageModel(model)) {
      return err(
        `"${model}" is not an image generation model. It may be a text or vision (image understanding) model. ` +
        `Image generation requires a model with image output capabilities, such as: openai/dall-e-3, ` +
        `google/gemini-2.5-flash-image-preview, black-forest-labs/flux.1-schnell, recraft/recraft-v3.`,
        "wrong-model",
      );
    }
    // Use the dedicated /api/v1/images endpoint for image generation
    const r = await fetch(`${base}/api/v1/images`, {
      method: "POST",
      headers,
      body: JSON.stringify({ model, prompt: req.prompt, n: 1, response_format: "b64_json" }),
    });
    if (!r.ok) return classifyHttp(r.status, await r.text());
    const data = await r.json();
    const item = data?.data?.[0];
    if (item?.b64_json) return { ok: true, imageData: item.b64_json, mimeType: "image/png" };
    if (item?.url) {
      const ir = await fetch(item.url);
      if (ir.ok) {
        const buf = await ir.arrayBuffer();
        return { ok: true, imageData: bytesToBase64(new Uint8Array(buf)), mimeType: ir.headers.get("content-type") ?? "image/png" };
      }
    }
    return err("Model returned no image. This model may not support the /api/v1/images endpoint.", "unusable");
  }

  // text
  const model = cfg.text_model;
  if (!model) return err("No text model configured", "missing-model");
  const body: any = { model, messages: messagesFor(req), max_tokens: 4096, temperature: tempFor(req) };
  const r = await fetch(`${base}/api/v1/chat/completions`, { method: "POST", headers, body: JSON.stringify(body) });
  if (!r.ok) return classifyHttp(r.status, await r.text());
  const data = await r.json();
  const text = data.choices?.[0]?.message?.content;
  if (!text) return err("Empty response from model", "unusable");
  return { ok: true, text };
}

// 5. Gonka Broker — OpenAI-compatible gateway
async function callGonka(cfg: ProviderConfig, key: string, req: ChainRequest): Promise<ProviderResult> {
  const base = cfg.base_url || DEFAULT_BASE_URLS.gonka;
  if (req.capability === "audio") return err("Gonka does not support audio generation", "unsupported");
  const model = req.capability === "image" ? cfg.image_model : cfg.text_model;
  if (!model) return err("No model configured for this capability", "missing-model");
  const headers = jsonHeaders("bearer", key, { "Authorization-Type": "uid" });
  if (req.capability === "image") {
    const r = await fetch(`${base.replace(/\/v1$/, "")}/v1/images/generations`, {
      method: "POST", headers,
      body: JSON.stringify({ model, prompt: req.prompt, n: 1, size: "1024x1024" }),
    });
    if (!r.ok) return classifyHttp(r.status, await r.text());
    const data = await r.json();
    const item = data?.data?.[0];
    if (item?.b64_json) return { ok: true, imageData: item.b64_json, mimeType: "image/png" };
    if (item?.url) {
      const ir = await fetch(item.url);
      if (ir.ok) {
        const buf = await ir.arrayBuffer();
        return { ok: true, imageData: bytesToBase64(new Uint8Array(buf)), mimeType: ir.headers.get("content-type") ?? "image/png" };
      }
    }
    return err("Provider returned no image", "unusable");
  }
  const r = await fetch(`${base}/chat/completions`, {
    method: "POST", headers, body: JSON.stringify({ model, messages: messagesFor(req), temperature: tempFor(req) }),
  });
  if (!r.ok) return classifyHttp(r.status, await r.text());
  const data = await r.json();
  const text = data.choices?.[0]?.message?.content;
  if (!text) return err("Empty response from model", "unusable");
  return { ok: true, text };
}

// 6. Z.AI (GLM) — OpenAI-compatible chat
async function callZai(cfg: ProviderConfig, key: string, req: ChainRequest): Promise<ProviderResult> {
  const base = cfg.base_url || DEFAULT_BASE_URLS.zai;
  if (req.capability !== "text") return err("Z.AI does not support " + req.capability + " generation", "unsupported");
  const model = cfg.text_model;
  if (!model) return err("No text model configured", "missing-model");
  const r = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: jsonHeaders("bearer", key),
    body: JSON.stringify({ model, messages: messagesFor(req) }),
  });
  if (!r.ok) return classifyHttp(r.status, await r.text());
  const data = await r.json();
  const text = data.choices?.[0]?.message?.content;
  if (!text) return err("Empty response from model", "unusable");
  return { ok: true, text };
}

// 7. LLM7.io — free OpenAI-compatible gateway
async function callLLM7(cfg: ProviderConfig, key: string, req: ChainRequest): Promise<ProviderResult> {
  const base = cfg.base_url || DEFAULT_BASE_URLS.llm7;
  if (req.capability !== "text") return err("LLM7.io does not support " + req.capability + " generation", "unsupported");
  const model = cfg.text_model;
  if (!model) return err("No text model configured", "missing-model");
  // LLM7 works with or without a key; pass Bearer only when set
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (key) headers["Authorization"] = `Bearer ${key}`;
  const r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers, body: JSON.stringify({ model, messages: messagesFor(req), temperature: tempFor(req) }),
  });
  if (!r.ok) return classifyHttp(r.status, await r.text());
  const data = await r.json();
  const text = data.choices?.[0]?.message?.content;
  if (!text) return err("Empty response from model", "unusable");
  return { ok: true, text };
}

// 8. FreeLLMAPI — self-hosted OpenAI-compatible router
async function callFreeLLMAPI(cfg: ProviderConfig, key: string, req: ChainRequest): Promise<ProviderResult> {
  const base = (cfg.base_url || DEFAULT_BASE_URLS.freellmapi).replace(/\/+$/, "");
  const model = req.capability === "image" ? cfg.image_model : req.capability === "audio" ? cfg.audio_model : cfg.text_model;
  if (!model) return err("No model configured for this capability", "missing-model");
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (key) headers["Authorization"] = `Bearer ${key}`;

  if (req.capability === "text") {
    const r = await fetch(`${base}/chat/completions`, {
      method: "POST", headers,
      body: JSON.stringify({ model, messages: messagesFor(req), max_tokens: 4096, temperature: tempFor(req) }),
    });
    if (!r.ok) return classifyHttp(r.status, await r.text());
    const data = await r.json();
    const text = data.choices?.[0]?.message?.content;
    if (!text) return err("Empty response from model", "unusable");
    return { ok: true, text };
  }

  if (req.capability === "image") {
    const r = await fetch(`${base}/images/generations`, {
      method: "POST", headers,
      body: JSON.stringify({ model, prompt: req.prompt, n: 1, size: "1024x1024" }),
    });
    if (!r.ok) return classifyHttp(r.status, await r.text());
    const data = await r.json();
    const item = data?.data?.[0];
    if (item?.b64_json) return { ok: true, imageData: item.b64_json, mimeType: "image/png" };
    if (item?.url) {
      const ir = await fetch(item.url);
      if (ir.ok) {
        const buf = await ir.arrayBuffer();
        return { ok: true, imageData: bytesToBase64(new Uint8Array(buf)), mimeType: ir.headers.get("content-type") ?? "image/png" };
      }
    }
    return err("Provider returned no image", "unusable");
  }

  // audio
  const fmt = req.voice?.format === "wav" ? "wav" : "mp3";
  const r = await fetch(`${base}/audio/speech`, {
    method: "POST", headers,
    body: JSON.stringify({ model, input: req.prompt, response_format: fmt, speed: clampNum(req.voice?.speed, 0.25, 4, 1) }),
  });
  if (!r.ok) return classifyHttp(r.status, await r.text());
  const buf = await r.arrayBuffer();
  if (buf.byteLength < 100) return err("Provider returned no audio", "unusable");
  return { ok: true, audioData: bytesToBase64(new Uint8Array(buf)), mimeType: `audio/${fmt}` };
}


// 9. Agnes AI — free image generation; reference images sent when present.
async function callAgnes(cfg: ProviderConfig, key: string, req: ChainRequest): Promise<ProviderResult> {
  if (req.capability !== "image") return err("Agnes adapter supports image generation only in this studio", "unsupported");
  const base = (cfg.base_url || DEFAULT_BASE_URLS.agnes).replace(/\/+$/, "");
  const model = cfg.image_model || "agnes-image-2.1-flash";
  const size = req.aspectRatio === "16:9" ? "1792x1024" : req.aspectRatio === "1:1" ? "1024x1024" : "1024x1792";
  const attempt = async (withRefs: boolean) => fetch(`${base}/v1/images/generations`, {
    method: "POST", headers: jsonHeaders("bearer", key),
    body: JSON.stringify({ model, prompt: req.prompt, size, n: 1, ...(withRefs && req.images?.length ? { image: req.images } : {}) }),
  });
  let r = await attempt(true);
  let warning: string | undefined;
  if (!r.ok && req.images?.length && (r.status === 400 || r.status === 422)) {
    // Honest fallback: reference input rejected, retry text-only and warn.
    warning = "Agnes rejected reference-image input; image generated from text only — character consistency not guaranteed.";
    r = await attempt(false);
  }
  if (!r.ok) return classifyHttp(r.status, await r.text());
  const data = await r.json();
  const item = data?.data?.[0];
  if (item?.b64_json) return { ok: true, imageData: item.b64_json, mimeType: "image/png", warning };
  if (item?.url) {
    const ir = await fetch(item.url);
    if (ir.ok) return { ok: true, imageData: bytesToBase64(new Uint8Array(await ir.arrayBuffer())), mimeType: ir.headers.get("content-type") ?? "image/png", warning };
  }
  return err("Agnes returned no image", "unusable");
}

// Monthly character caps (server-side best-effort + per-request limit).
// Defaults sit BELOW free allowances: Google Neural2/Chirp 1M/mo, Polly Neural 1M/mo.
const TTS_MONTHLY_CAPS: Record<string, number> = { googletts: 900_000, polly: 900_000 };
const ttsUsage = new Map<string, number>();
function ttsCapGuard(provider: string, chars: number): ProviderResult | null {
  if (chars > 5000) return err("TTS request exceeds 5000 characters; split the line.", "config-error");
  const cap = Number(Deno.env.get(provider === "googletts" ? "GOOGLE_TTS_MONTHLY_CHAR_CAP" : "POLLY_MONTHLY_CHAR_CAP") ?? TTS_MONTHLY_CAPS[provider]);
  const key = `${provider}:${new Date().toISOString().slice(0, 7)}`;
  const used = ttsUsage.get(key) ?? 0;
  if (used + chars > cap) return err(`${provider} monthly safety cap reached (${used}/${cap} chars). Blocked to prevent billing overage.`, "rate-limited");
  ttsUsage.set(key, used + chars);
  return null;
}

// 10. Google Cloud TTS — key in GOOGLE_TTS_API_KEY secret only.
async function callGoogleTTS(cfg: ProviderConfig, key: string, req: ChainRequest): Promise<ProviderResult> {
  if (req.capability !== "audio") return err("Google Cloud TTS supports audio only", "unsupported");
  const text = req.prompt ?? "";
  const guard = ttsCapGuard("googletts", text.length); if (guard) return guard;
  const base = (cfg.base_url || DEFAULT_BASE_URLS.googletts).replace(/\/+$/, "");
  const voiceName = cfg.audio_model && cfg.audio_model.includes("-") ? cfg.audio_model : (req.voice?.gender === "male" ? "en-US-Neural2-D" : "en-US-Neural2-F");
  const languageCode = voiceName.split("-").slice(0, 2).join("-");
  const r = await fetch(`${base}/v1/text:synthesize`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ input: { text }, voice: { languageCode, name: voiceName }, audioConfig: { audioEncoding: "MP3", speakingRate: clampNum(req.voice?.speed, 0.25, 4, 1) } }),
  });
  if (!r.ok) return classifyHttp(r.status, await r.text());
  const data = await r.json();
  if (!data?.audioContent) return err("Google TTS returned no audio", "unusable");
  return { ok: true, audioData: data.audioContent, mimeType: "audio/mpeg" };
}

// 11. Amazon Polly — SigV4, secrets AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY, region = account_id or AWS_REGION.
async function hmac(key: ArrayBuffer | Uint8Array, msg: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey("raw", key as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg));
}
async function sha256Hex(msg: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(msg));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function callPolly(cfg: ProviderConfig, key: string, req: ChainRequest): Promise<ProviderResult> {
  if (req.capability !== "audio") return err("Amazon Polly supports audio only", "unsupported");
  const secret = Deno.env.get("AWS_SECRET_ACCESS_KEY") ?? "";
  if (!secret) return err("Missing secret AWS_SECRET_ACCESS_KEY in Supabase Edge Function secrets", "missing-config");
  const text = req.prompt ?? "";
  const guard = ttsCapGuard("polly", text.length); if (guard) return guard;
  const region = cfg.account_id || Deno.env.get("AWS_REGION") || "us-east-1";
  const host = `polly.${region}.amazonaws.com`;
  const voiceId = cfg.audio_model || (req.voice?.gender === "male" ? "Matthew" : "Joanna");
  const body = JSON.stringify({ Text: text, OutputFormat: "mp3", VoiceId: voiceId, Engine: "neural" });
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = await sha256Hex(body);
  const canonical = ["POST", "/v1/speech", "", `content-type:application/json\nhost:${host}\nx-amz-date:${amzDate}\n`, "content-type;host;x-amz-date", payloadHash].join("\n");
  const scope = `${dateStamp}/${region}/polly/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, await sha256Hex(canonical)].join("\n");
  let k: ArrayBuffer = await hmac(new TextEncoder().encode("AWS4" + secret), dateStamp);
  k = await hmac(k, region); k = await hmac(k, "polly"); k = await hmac(k, "aws4_request");
  const sig = [...new Uint8Array(await hmac(k, toSign))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const r = await fetch(`https://${host}/v1/speech`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-amz-date": amzDate, "Authorization": `AWS4-HMAC-SHA256 Credential=${key}/${scope}, SignedHeaders=content-type;host;x-amz-date, Signature=${sig}` },
    body,
  });
  if (!r.ok) return classifyHttp(r.status, await r.text());
  const buf = await r.arrayBuffer();
  if (buf.byteLength < 100) return err("Polly returned no audio", "unusable");
  return { ok: true, audioData: bytesToBase64(new Uint8Array(buf)), mimeType: "audio/mpeg" };
}

// 12. Kokoro — self-hosted OpenAI-compatible endpoint (base_url), optional key.
async function callKokoro(cfg: ProviderConfig, key: string, req: ChainRequest): Promise<ProviderResult> {
  if (req.capability !== "audio") return err("Kokoro supports audio only", "unsupported");
  const base = (cfg.base_url || DEFAULT_BASE_URLS.kokoro).replace(/\/+$/, "");
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (key) headers["Authorization"] = `Bearer ${key}`;
  const r = await fetch(`${base}/audio/speech`, {
    method: "POST", headers,
    body: JSON.stringify({ model: cfg.audio_model || "kokoro", input: req.prompt, voice: req.voice?.voice || (req.voice?.gender === "male" ? "am_adam" : "af_heart"), response_format: "mp3", speed: clampNum(req.voice?.speed, 0.25, 4, 1) }),
  });
  if (!r.ok) return classifyHttp(r.status, await r.text());
  const buf = await r.arrayBuffer();
  if (buf.byteLength < 100) return err("Kokoro returned no audio", "unusable");
  return { ok: true, audioData: bytesToBase64(new Uint8Array(buf)), mimeType: "audio/mpeg" };
}

// Provider IDs saved by older/newer UI versions may use aliases
// (e.g. "agnes-ai", "Agnes AI"). Normalize before lookup so a configured
// Agnes entry is never silently dropped from the chain.
const PROVIDER_ALIASES: Record<string, string> = {
  "agnes-ai": "agnes", "agnesai": "agnes", "agnes ai": "agnes",
  "google-ai-studio": "gemini", "google ai studio": "gemini", "google": "gemini",
  "cloudflare-workers-ai": "cloudflare", "z.ai": "zai", "z-ai": "zai",
  "google-cloud-tts": "googletts", "googletts": "googletts",
  "amazon-polly": "polly", "aws-polly": "polly",
};
function normalizeProviderId(raw: string, modelId = ""): string {
  const id = (raw ?? "").trim().toLowerCase().replace(/_/g, "-");
  if (PROVIDER_ALIASES[id]) return PROVIDER_ALIASES[id];
  if (ADAPTERS[id]) return id;
  // Infer from a distinctive model ID if the stored provider_id is wrong/legacy.
  if (modelId.toLowerCase().startsWith("agnes-")) return "agnes";
  return id;
}

const ADAPTERS: Record<string, (cfg: ProviderConfig, key: string, req: ChainRequest) => Promise<ProviderResult>> = {
  gemini: callGemini,
  groq: callGroq,
  cloudflare: callCloudflare,
  openrouter: callOpenRouter,
  gonka: callGonka,
  zai: callZai,
  llm7: callLLM7,
  freellmapi: callFreeLLMAPI,
  agnes: callAgnes,
  googletts: callGoogleTTS,
  polly: callPolly,
  kokoro: callKokoro,
};

function messagesFor(req: ChainRequest) {
  const msgs: { role: string; content: string }[] = [];
  if (req.system) msgs.push({ role: "system", content: req.system });
  msgs.push({ role: "user", content: req.prompt ?? "" });
  return msgs;
}

// Returns the temperature from the request, clamped to a safe range.
// Creative generation benefits from higher temperature (0.8-0.9);
// JSON/structured output benefits from lower (0.4-0.7). When the
// caller does not specify a temperature, providers use their own default.
function tempFor(req: ChainRequest, dflt: number = 0.8): number {
  if (typeof req.temperature === "number" && isFinite(req.temperature)) {
    return Math.min(2, Math.max(0, req.temperature));
  }
  return dflt;
}

function clampNum(n: unknown, min: number, max: number, dflt: number): number {
  const v = typeof n === "number" && isFinite(n) ? n : dflt;
  return Math.min(max, Math.max(min, v));
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

interface FallbackEntry {
  id: string;
  capability: string;
  provider_id: string;
  model_id: string;
  enabled: boolean;
  is_primary: boolean;
  priority: number;
  label: string | null;
  base_url: string | null;
  account_id: string | null;
}

interface EntryTarget {
  provider_id: string;
  model_id: string;
  base_url: string | null;
  account_id: string | null;
}

function configFor(t: EntryTarget, capability: string): ProviderConfig {
  return {
    provider_id: t.provider_id,
    enabled: true,
    base_url: t.base_url,
    account_id: t.account_id,
    text_model: capability === "text" ? t.model_id : null,
    image_model: capability === "image" ? t.model_id : null,
    audio_model: capability === "audio" ? t.model_id : null,
    text_priority: 0,
    image_priority: 0,
    audio_priority: 0,
  };
}

// ---------- Chain execution ----------

export const FUNCTION_VERSION = "provider-proxy-v3-agnes";
function jsonRes(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify({ functionVersion: FUNCTION_VERSION, ...payload }), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

/** For test actions: always return HTTP 200 with ok:false + structured error so the
 *  supabase-js client never throws FunctionsHttpError (which swallows the real message). */
function testFail(error: string, httpStatus?: number, attempts?: { providerId: string; error: string; httpStatus?: number }[]): Response {
  return jsonRes({ ok: false, error, httpStatus, attempts });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") {
    return jsonRes({ error: "Method not allowed" }, 405);
  }

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const body = (await req.json()) as ChainRequest;
    const capability = body.capability;
    const isTest = body.action === "test";

    if (!["text", "image", "audio"].includes(capability)) {
      const msg = "Invalid capability. Must be one of: text, image, audio.";
      if (isTest) return testFail(msg);
      return jsonRes({ error: msg }, 400);
    }

    let candidates: EntryTarget[];
    if (isTest) {
      const rawEntry = (body.entry ?? {}) as unknown as Record<string, unknown>;
      const entry: EntryTarget = {
        provider_id: String(rawEntry.provider_id ?? rawEntry.providerId ?? ""),
        model_id: String(rawEntry.model_id ?? rawEntry.modelId ?? ""),
        base_url: (rawEntry.base_url ?? rawEntry.baseUrl ?? null) as string | null,
        account_id: (rawEntry.account_id ?? rawEntry.accountId ?? null) as string | null,
      };
      if (!entry.provider_id || !entry.model_id) {
        return testFail("Test needs a provider ID and a model ID. Fill in both fields in the provider row.");
      }
      candidates = [entry];
    } else {
      const { data, error } = await supabase
        .from("fallback_entries")
        .select("*")
        .eq("capability", capability)
        .eq("enabled", true)
        .order("is_primary", { ascending: false })
        .order("priority", { ascending: true });
      if (error) {
        return jsonRes({ error: `Cannot read provider chain: ${error.message}` }, 500);
      }
      candidates = ((data ?? []) as FallbackEntry[]).map((f) => ({
        provider_id: f.provider_id,
        model_id: f.model_id,
        base_url: f.base_url,
        account_id: f.account_id,
      }));
    }

    // Normalize provider IDs (aliases / legacy values) so configured entries
    // such as Agnes are recognized. Never drop an entry silently: unsupported
    // or unknown providers are recorded in attempts so errors name them.
    candidates = candidates.map((c) => ({ ...c, provider_id: normalizeProviderId(c.provider_id, c.model_id) }));
    const attempts: { providerId: string; error: string; httpStatus?: number }[] = [];
    const runnable: EntryTarget[] = [];
    for (const c of candidates) {
      if (!ADAPTERS[c.provider_id]) {
        attempts.push({ providerId: c.provider_id || "(blank)", error: `Unknown provider "${c.provider_id}" — no adapter implemented. Re-select the provider in Settings → Providers and save.` });
      } else if (!(SUPPORTED_CAPS[c.provider_id] ?? []).includes(capability)) {
        attempts.push({ providerId: c.provider_id, error: `${c.provider_id} does not support ${capability} generation` });
      } else runnable.push(c);
    }
    candidates = runnable;
    if (candidates.length === 0) {
      const detail = attempts.length ? ` Skipped: ${attempts.map((a) => `${a.providerId}: ${a.error}`).join(" | ")}` : "";
      const msg = `No enabled ${capability} provider in the chain.${detail} Open Settings → Providers to add one.`;
      if (isTest) return testFail(msg, undefined, attempts);
      return jsonRes({ error: msg, attempts }, 400);
    }

    for (const target of candidates) {
      const secretName = SECRET_NAMES[target.provider_id];
      const key = Deno.env.get(secretName) ?? "";
      if (!key && target.provider_id !== "llm7" && target.provider_id !== "freellmapi" && target.provider_id !== "kokoro") {
        attempts.push({ providerId: target.provider_id, error: `Missing API key — set the secret ${secretName} in your Supabase Edge Function secrets` });
        continue;
      }
      const adapter = ADAPTERS[target.provider_id];
      if (!adapter) {
        attempts.push({ providerId: target.provider_id, error: "No adapter implemented for this provider" });
        continue;
      }

      try {
        const result = await withTimeout(adapter(configFor(target, capability), key, body), 90_000);
        if (result.ok) {
          const warnings = [
            ...(attempts.length ? [`Fell back to ${target.provider_id} after: ${attempts.map((a) => `${a.providerId}: ${a.error}`).join(" | ")}`] : []),
            ...(result.warning ? [result.warning] : []),
          ];
          return jsonRes({ ok: true, ...result, providerId: target.provider_id, model: target.model_id, attempts, warnings });
        }
        attempts.push({ providerId: target.provider_id, error: result.error ?? "Unknown error", httpStatus: result.httpStatus });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        attempts.push({ providerId: target.provider_id, error: msg === "timeout" ? "Request timed out after 90 seconds" : `Network error: ${msg}` });
      }
    }

    const firstWithStatus = attempts.find((a) => a.httpStatus);
    const errorBody = {
      ok: false,
      error: `All ${capability} providers failed`,
      httpStatus: firstWithStatus?.httpStatus,
      attempts,
    };

    // Test actions: always 200 with ok:false. Generate actions: 502 for fallback chain logic.
    return jsonRes(errorBody, isTest ? 200 : 502);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // Even unexpected errors return 200 for test actions so the UI gets the real message
    const bodyText = (await req.text().catch(() => "")).slice(0, 200);
    const isTestReq = bodyText.includes('"action":"test"') || bodyText.includes('"action": "test"');
    if (isTestReq) return testFail(`Edge function error: ${msg}`);
    return jsonRes({ error: `Unexpected error: ${msg}` }, 500);
  }
});

function withTimeout(p: Promise<ProviderResult>, ms: number): Promise<ProviderResult> {
  return Promise.race([
    p,
    new Promise<ProviderResult>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms)),
  ]);
}
