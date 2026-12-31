import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const TRANSCRIPT_API_BASE = "https://transcriptapi.com/api/v2";
const SECRET_NAME = "YOUTUBE_TRANSCRIPT_API_KEY";

interface TranscriptResponse {
  video_id: string;
  language: string;
  transcript: string | { text: string; start: number; duration: number }[];
  metadata?: { title?: string; author_name?: string; thumbnail_url?: string };
  length_seconds?: number;
  lengthText?: string;
}

interface ErrorBody {
  detail: string | { message?: string; action_url?: string };
  code?: string;
  available_languages?: { code: string; name: string; kind: string }[];
}

function jsonRes(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(payload), {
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

function transcriptToText(data: TranscriptResponse): string {
  if (typeof data.transcript === "string") return data.transcript;
  if (Array.isArray(data.transcript)) {
    return data.transcript
      .map((seg) => (seg.start !== undefined ? `[${Math.floor(seg.start / 60)}:${String(Math.floor(seg.start % 60)).padStart(2, "0")}] ${seg.text}` : seg.text))
      .join("\n");
  }
  return "";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return jsonRes({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const body = (await req.json()) as { action: "fetch" | "test"; videoUrl?: string };
    const action = body.action;

    const apiKey = Deno.env.get(SECRET_NAME) ?? "";
    if (!apiKey) {
      const msg = `Transcript provider not configured. Set the ${SECRET_NAME} secret in your Supabase Edge Function secrets.`;
      if (action === "test") return jsonRes({ ok: false, error: msg });
      return jsonRes({ error: msg }, 400);
    }

    if (action === "test") {
      // /youtube/info is FREE (0 credits) per TranscriptAPI docs and still validates
      // the API key and plan, so testing never burns transcript credits.
      try {
        const testResp = await fetchWithTimeout(`${TRANSCRIPT_API_BASE}/youtube/info?video_url=dQw4w9WgXcQ`, apiKey, 15_000);
        if (testResp.ok) return jsonRes({ ok: true });
        const errBody = await safeJson(testResp);
        return jsonRes({ ok: false, error: formatError(errBody, testResp.status) });
      } catch (e) {
        return jsonRes({ ok: false, error: e instanceof Error ? e.message : String(e) });
      }
    }

    if (action !== "fetch") return jsonRes({ error: "Invalid action" }, 400);
    if (!body.videoUrl) return jsonRes({ error: "A YouTube URL or video ID is required." }, 400);

    const videoId = extractVideoId(body.videoUrl);
    if (!videoId) return jsonRes({ error: "Could not extract a valid YouTube video ID from that URL. Paste a watch, shorts, live or youtu.be link — or paste the transcript instead. Nothing was invented from the video." }, 422);

    const params = new URLSearchParams({
      video_url: `https://www.youtube.com/watch?v=${videoId}`,
      format: "text",
      include_timestamp: "false",
      send_metadata: "true",
    });
    const url = `${TRANSCRIPT_API_BASE}/youtube/transcript?${params}`;

    const resp = await fetchWithRetry(url, apiKey, 3);
    if (!resp.ok) {
      const errBody = await safeJson(resp);
      return jsonRes({ error: formatError(errBody, resp.status), code: errBody?.code, availableLanguages: errBody?.available_languages }, resp.status);
    }

    const data: TranscriptResponse = await resp.json();
    const text = transcriptToText(data);
    if (!text.trim()) return jsonRes({ error: "The transcript API returned an empty transcript for this video." }, 422);

    return jsonRes({
      ok: true,
      videoId: data.video_id ?? videoId,
      transcript: text,
      metadata: {
        title: data.metadata?.title,
        author: data.metadata?.author_name,
        lengthText: data.lengthText,
      },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return jsonRes({ error: `Unexpected error: ${msg}` }, 500);
  }
});

async function fetchWithRetry(url: string, apiKey: string, maxRetries: number): Promise<Response> {
  // Docs: 408/429/503 are retryable (1-5s backoff, honor Retry-After); everything else is final.
  let lastResp: Response | null = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const resp = await fetchWithTimeout(url, apiKey, 60_000);
    if (resp.ok || ![408, 429, 503].includes(resp.status)) return resp;
    lastResp = resp;
    if (attempt < maxRetries) {
      const retryAfter = Number(resp.headers.get("Retry-After")) || 2 ** attempt;
      await new Promise((r) => setTimeout(r, Math.min(retryAfter, 5) * 1000));
    }
  }
  return lastResp!;
}

async function fetchWithTimeout(url: string, apiKey: string, ms: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function safeJson(resp: Response): Promise<ErrorBody | null> {
  try {
    return await resp.json();
  } catch {
    return null;
  }
}

function formatError(body: ErrorBody | null, status: number): string {
  if (!body) return `The transcript API returned HTTP ${status}.`;
  if (typeof body.detail === "object" && body.detail !== null) {
    const d = body.detail;
    const base = d.message ?? "Transcript API error.";
    return d.action_url ? `${base} (Manage your plan: ${d.action_url})` : base;
  }
  if (body.detail) {
    const base = String(body.detail);
    switch (body.code) {
      case "no_captions": return "This video has no captions or transcript available on YouTube.";
      case "video_unavailable": return "This video is unavailable (deleted, private, or members-only).";
      case "age_restricted": return "This video is age-restricted; its transcript cannot be retrieved.";
      case "live_not_started": return "This live stream hasn't aired yet; no transcript exists. Try again after it has aired.";
      case "no_transcript_for_requested_languages": {
        const codes = body.available_languages?.map((l) => l.code).join(", ") ?? "none listed";
        return `No transcript in the requested language. Available: ${codes}.`;
      }
      default: return base;
    }
  }
  return `Transcript API returned HTTP ${status}.`;
}
