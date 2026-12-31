import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Transcript extraction for the Reference Movie Studio.
// Provider order (both free tiers reset monthly, no card):
//   1. FetchTranscript — GET https://api.fetchtranscript.com/v1/transcripts/{videoId}
//      Header: X-API-Key. Secret: FETCHTRANSCRIPT_API_KEY.
//      Response: { video_id, language, segments: [{text,start,duration}],
//                  is_generated, metadata: {title, author, length_seconds, ...} }
//      Errors: JSON with detail (string, or { error, message }); failed calls are free.
//   2. Supadata — GET https://api.supadata.ai/v1/transcript?url=...&text=true&mode=auto
//      Header: x-api-key. Secret: SUPADATA_API_KEY
//      (YOUTUBE_TRANSCRIPT_API_KEY is kept as a legacy alias for the Supadata key.)
//      Response: 200 { content: string, lang, availableLangs } or
//                202 { jobId } -> poll GET /v1/transcript/{jobId} until
//                { status: "completed", content, lang, availableLangs } / "failed".
//      mode=auto falls back to AI transcription for uncaptioned videos
//      (2 credits/minute); native transcripts cost 1 credit.
// Keys live only in Bolt/Supabase Edge Function Secrets — never in the app.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

export const FUNCTION_VERSION = "transcript-v2-fetchtranscript-supadata";
const FETCHTRANSCRIPT_BASE = "https://api.fetchtranscript.com/v1";
const SUPADATA_BASE = "https://api.supadata.ai/v1";
const PASTE_HINT = "Switch to Paste Transcript and paste the transcript instead — nothing was invented from the video.";

interface ProviderResult {
  transcript: string;
  language?: string;
  isGenerated?: boolean;
  metadata?: { title?: string; author?: string; lengthText?: string };
}

function jsonRes(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify({ functionVersion: FUNCTION_VERSION, ...payload }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function extractVideoId(url: string): string | null {
  const patterns = [
    /[?&]v=([a-zA-Z0-9_-]{11})/,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube(?:-nocookie)?\.com\/(?:embed|shorts|live|v)\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const p of patterns) {
    const match = url.match(p);
    if (match) return match[1];
  }
  if (/^[a-zA-Z0-9_-]{11}$/.test(url)) return url;
  return null;
}

function formatLength(seconds?: number): string | undefined {
  if (!seconds || !Number.isFinite(seconds)) return undefined;
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

async function fetchWithTimeout(url: string, headers: Record<string, string>, ms: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { headers, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function safeJson(resp: Response): Promise<Record<string, unknown> | null> {
  try {
    return (await resp.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function errText(e: unknown): string {
  if (e instanceof Error) return e.name === "AbortError" ? "request timed out" : e.message;
  return String(e);
}

// ---------------------------------------------------------------- FetchTranscript
async function viaFetchTranscript(videoId: string, apiKey: string): Promise<ProviderResult> {
  const resp = await fetchWithTimeout(
    `${FETCHTRANSCRIPT_BASE}/transcripts/${videoId}?format=json`,
    { "X-API-Key": apiKey },
    60_000,
  );
  const data = await safeJson(resp);
  if (!resp.ok) {
    // Documented error codes: missing_api_key / invalid_api_key (401),
    // insufficient_credits (402), rate_limit_exceeded (429),
    // no_transcript_found / transcripts_disabled / video_not_found /
    // video_unavailable (404). Body: { detail: string | { error, message } }.
    const detail = data?.detail;
    const code = typeof detail === "object" && detail !== null ? String((detail as Record<string, unknown>).error ?? "") : "";
    const message =
      (typeof detail === "object" && detail !== null
        ? String((detail as Record<string, unknown>).message ?? "")
        : typeof detail === "string"
          ? detail
          : "") ||
      String(data?.message ?? data?.error ?? "");
    const friendly: Record<string, string> = {
      missing_api_key: "no API key was sent (check the FETCHTRANSCRIPT_API_KEY secret)",
      invalid_api_key: "the FETCHTRANSCRIPT_API_KEY secret is invalid or inactive",
      insufficient_credits: "the free monthly credits are used up",
      rate_limit_exceeded: "rate limit exceeded, retry shortly",
      no_transcript_found: "this video has no captions/transcript track",
      transcripts_disabled: "captions are disabled for this video",
      video_not_found: "video not found",
      video_unavailable: "video is unavailable (private, deleted or restricted)",
    };
    throw new Error(`HTTP ${resp.status}${code ? ` ${code}` : ""}: ${friendly[code] ?? (message || "request failed")}`);
  }
  const segments = Array.isArray(data?.segments) ? (data.segments as { text?: string }[]) : [];
  const text = segments.map((s) => s.text ?? "").join(" ").replace(/\s+/g, " ").trim();
  if (!text) throw new Error("returned an empty transcript");
  const meta = (data?.metadata ?? {}) as Record<string, unknown>;
  return {
    transcript: text,
    language: typeof data?.language === "string" ? data.language : undefined,
    isGenerated: typeof data?.is_generated === "boolean" ? data.is_generated : undefined,
    metadata: {
      title: typeof meta.title === "string" ? meta.title : undefined,
      author: typeof meta.author === "string" ? meta.author : undefined,
      lengthText: formatLength(typeof meta.length_seconds === "number" ? meta.length_seconds : undefined),
    },
  };
}

// ---------------------------------------------------------------- Supadata
async function viaSupadata(videoId: string, apiKey: string): Promise<ProviderResult> {
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const params = new URLSearchParams({ url: watchUrl, text: "true", mode: "auto" });
  let resp = await fetchWithTimeout(`${SUPADATA_BASE}/transcript?${params}`, { "x-api-key": apiKey }, 100_000);
  let data = await safeJson(resp);

  // Large / AI-generated transcripts return 202 + jobId; poll (free) until done.
  if (resp.status === 202 && typeof data?.jobId === "string") {
    const jobId = data.jobId;
    const deadline = Date.now() + 110_000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 2_000));
      resp = await fetchWithTimeout(`${SUPADATA_BASE}/transcript/${jobId}`, { "x-api-key": apiKey }, 30_000);
      data = await safeJson(resp);
      if (!resp.ok) break;
      if (data?.status === "completed") break;
      if (data?.status === "failed") {
        throw new Error(`AI transcription job failed: ${String(data?.error ?? "unknown error")}`);
      }
      // status queued/active: keep polling
    }
    if (data?.status !== "completed") {
      throw new Error("AI transcription is still processing after ~2 minutes; retry the extraction shortly");
    }
  }

  if (!resp.ok) {
    // Documented: 206 transcript-unavailable, 401 bad key, 402 plan,
    // 403 restricted, 404 not found, 429 limit. Body: { error, message, details }.
    const code = String(data?.error ?? "");
    const friendly: Record<string, string> = {
      "transcript-unavailable": "no transcript available for this video",
      "invalid-request": "the request was rejected as invalid",
      "limit-exceeded": "the free monthly credits or rate limit are used up",
    };
    const detail = String(data?.details ?? data?.message ?? "");
    throw new Error(
      `HTTP ${resp.status}${code ? ` ${code}` : ""}: ${friendly[code] ?? (detail || "request failed")}` +
        (resp.status === 401 ? " (check the SUPADATA_API_KEY secret)" : ""),
    );
  }

  const content = data?.content;
  const text =
    typeof content === "string"
      ? content.trim()
      : Array.isArray(content)
        ? content.map((c) => String((c as Record<string, unknown>)?.text ?? "")).join(" ").replace(/\s+/g, " ").trim()
        : "";
  if (!text) throw new Error("returned an empty transcript (no speech detected)");
  return {
    transcript: text,
    language: typeof data?.lang === "string" ? data.lang : undefined,
  };
}

// ---------------------------------------------------------------- test helpers
async function testFetchTranscript(apiKey: string): Promise<string> {
  // Probe with a non-existent video ID: failed calls are free, and a 401/402
  // still tells us the key/credits are the problem. Any other status means
  // the key was accepted.
  const resp = await fetchWithTimeout(
    `${FETCHTRANSCRIPT_BASE}/transcripts/00000000000?format=json`,
    { "X-API-Key": apiKey },
    15_000,
  );
  if (resp.status === 401) return "FetchTranscript: key invalid or inactive (check FETCHTRANSCRIPT_API_KEY)";
  if (resp.status === 402) return "FetchTranscript: key accepted but free monthly credits are used up";
  if (resp.ok) return "FetchTranscript: connection working";
  return "FetchTranscript: key accepted (probe video has no transcript, as expected)";
}

async function testSupadata(apiKey: string): Promise<string> {
  // GET /me returns account/plan/usage and does not consume transcript credits.
  const resp = await fetchWithTimeout(`${SUPADATA_BASE}/me`, { "x-api-key": apiKey }, 15_000);
  if (resp.ok) return "Supadata: connection working";
  if (resp.status === 401) return "Supadata: key invalid (check SUPADATA_API_KEY)";
  return `Supadata: HTTP ${resp.status} on account check`;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return jsonRes({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    // Kept for parity with the previous function (auth context); provider keys
    // come only from Edge Function Secrets below.
    createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });

    const body = (await req.json()) as { action: "fetch" | "test"; videoUrl?: string };
    const action = body.action;

    const fetchTranscriptKey = Deno.env.get("FETCHTRANSCRIPT_API_KEY") ?? "";
    const supadataKey = Deno.env.get("SUPADATA_API_KEY") ?? Deno.env.get("YOUTUBE_TRANSCRIPT_API_KEY") ?? "";

    if (!fetchTranscriptKey && !supadataKey) {
      const msg =
        "Transcript providers not configured. Set FETCHTRANSCRIPT_API_KEY (primary) and/or SUPADATA_API_KEY " +
        "in your Bolt database Secrets to enable YouTube transcript extraction, or switch to Paste Transcript.";
      if (action === "test") return jsonRes({ ok: false, error: msg });
      return jsonRes({ error: msg }, 400);
    }

    if (action === "test") {
      const results: string[] = [];
      let anyOk = false;
      if (fetchTranscriptKey) {
        try {
          const r = await testFetchTranscript(fetchTranscriptKey);
          results.push(r);
          if (!r.includes("invalid")) anyOk = true;
        } catch (e) {
          results.push(`FetchTranscript: ${errText(e)}`);
        }
      } else {
        results.push("FetchTranscript: not configured (FETCHTRANSCRIPT_API_KEY secret missing)");
      }
      if (supadataKey) {
        try {
          const r = await testSupadata(supadataKey);
          results.push(r);
          if (r.includes("working")) anyOk = true;
        } catch (e) {
          results.push(`Supadata: ${errText(e)}`);
        }
      } else {
        results.push("Supadata: not configured (SUPADATA_API_KEY secret missing)");
      }
      return jsonRes({ ok: anyOk, error: anyOk ? undefined : results.join(" | "), providers: results });
    }

    if (action !== "fetch") return jsonRes({ error: "Invalid action" }, 400);
    if (!body.videoUrl) return jsonRes({ error: "A YouTube URL or video ID is required." }, 400);

    const videoId = extractVideoId(body.videoUrl);
    if (!videoId) {
      return jsonRes(
        { error: "Could not extract a valid YouTube video ID from that URL. Paste a watch, shorts, live or youtu.be link — or paste the transcript instead. Nothing was invented from the video." },
        422,
      );
    }

    const attempts: string[] = [];

    if (fetchTranscriptKey) {
      try {
        const result = await viaFetchTranscript(videoId, fetchTranscriptKey);
        return jsonRes({ ok: true, videoId, provider: "FetchTranscript", ...result });
      } catch (e) {
        attempts.push(`FetchTranscript: ${errText(e)}`);
      }
    } else {
      attempts.push("FetchTranscript: not configured (FETCHTRANSCRIPT_API_KEY secret missing)");
    }

    if (supadataKey) {
      try {
        const result = await viaSupadata(videoId, supadataKey);
        return jsonRes({
          ok: true,
          videoId,
          provider: "Supadata",
          ...result,
          warnings: attempts.length ? [`Fell back to Supadata after: ${attempts.join(" | ")}`] : undefined,
        });
      } catch (e) {
        attempts.push(`Supadata: ${errText(e)}`);
      }
    } else {
      attempts.push("Supadata: not configured (SUPADATA_API_KEY secret missing)");
    }

    return jsonRes(
      { error: `Could not extract a transcript. ${attempts.join(" | ")}. ${PASTE_HINT}`, attempts },
      502,
    );
  } catch (e) {
    return jsonRes({ error: `Unexpected error: ${errText(e)}. ${PASTE_HINT}` }, 500);
  }
});
