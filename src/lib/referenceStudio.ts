import { supabase } from './dbClient';
import { runGeneration } from './providers';
import type { ProviderChains, ReferenceTranscript, ReferenceAnalysis, ReferenceBlueprint, ReferenceStyle, ProductionMode, ProjectConfig, GeneratedStory, Character, Location, Episode } from './types';

const MIN_TRANSCRIPT_LENGTH = 200;

export interface TranscriptResult {
  ok: boolean;
  videoId?: string;
  transcript?: string;
  metadata?: { title?: string; author?: string; lengthText?: string };
  error?: string;
  code?: string;
  availableLanguages?: { code: string; name: string; kind: string }[];
}

export async function fetchYouTubeTranscript(videoUrl: string): Promise<TranscriptResult> {
  try {
    const { data, error } = await supabase.functions.invoke<TranscriptResult & { ok: boolean }>('youtube-transcript', {
      body: { action: 'fetch', videoUrl },
    });
    if (error) {
      const raw = error as unknown as { context?: Response; message?: string };
      if (raw?.context && typeof raw.context.text === 'function') {
        try {
          const bodyText = await raw.context.text();
          try {
            const body = JSON.parse(bodyText);
            return { ok: false, error: body.error ?? bodyText, code: body.code, availableLanguages: body.availableLanguages };
          } catch {
            if (bodyText) return { ok: false, error: bodyText.slice(0, 300) };
          }
        } catch { /* consumed */ }
      }
      return { ok: false, error: raw?.message ?? 'Failed to reach the transcript service.' };
    }
    if (!data || data.ok === false) return { ok: false, error: data?.error ?? 'No transcript returned.' };
    return { ok: true, videoId: data.videoId, transcript: data.transcript, metadata: data.metadata };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export const EXPECTED_TRANSCRIPT_VERSION = 'transcript-v2-fetchtranscript-supadata';
export async function testTranscriptProvider(): Promise<{ ok: boolean; error?: string; functionVersion?: string }> {
  try {
    const { data, error } = await supabase.functions.invoke<{ ok: boolean; error?: string; functionVersion?: string }>('youtube-transcript', {
      body: { action: 'test' },
    });
    if (error) {
      const raw = error as unknown as { context?: Response; message?: string };
      if (raw?.context && typeof raw.context.text === 'function') {
        try {
          const body = JSON.parse(await raw.context.text());
          return { ok: false, error: body.error ?? 'Test failed' };
        } catch { /* fall through */ }
      }
      return { ok: false, error: raw?.message ?? 'Test failed' };
    }
    const stale = data?.functionVersion !== EXPECTED_TRANSCRIPT_VERSION
      ? `Deployed youtube-transcript function is ${data?.functionVersion ?? 'an old version (no version marker)'}; expected ${EXPECTED_TRANSCRIPT_VERSION}. Publish in Bolt so edge functions redeploy.`
      : undefined;
    return { ok: (data?.ok ?? false) && !stale, error: stale ?? data?.error, functionVersion: data?.functionVersion };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export function isTranscriptAvailable(state: ProviderChains | null): boolean {
  return !!state?.text.some((e) => e.enabled);
}

const ANALYSIS_SYSTEM = `You are a film analysis expert. You analyze transcripts of existing movies to extract their storytelling characteristics. You never claim to have watched the video. You clearly distinguish between facts found in the transcript and your own interpretations. You do not reproduce the screenplay, dialogue, or distinctive creative content. You return only valid JSON.`;

const CHUNK_SIZE = 24000;

function chunkTranscript(text: string): { chunks: string[]; truncated: boolean } {
  if (text.length <= CHUNK_SIZE) return { chunks: [text], truncated: false };
  const chunks: string[] = [];
  let rest = text;
  while (rest.length > 0) {
    if (rest.length <= CHUNK_SIZE) {
      chunks.push(rest);
      break;
    }
    // Prefer breaking on paragraph/sentence boundaries so plot beats aren't split mid-thought
    let cut = rest.lastIndexOf('\n', CHUNK_SIZE);
    if (cut < CHUNK_SIZE * 0.5) cut = rest.lastIndexOf('. ', CHUNK_SIZE);
    if (cut < CHUNK_SIZE * 0.5) cut = CHUNK_SIZE;
    chunks.push(rest.slice(0, cut + 1));
    rest = rest.slice(cut + 1);
  }
  return { chunks, truncated: false };
}

function extractJson(text: string): Record<string, unknown> {
  return JSON.parse(text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim());
}

export async function aiAnalyzeTranscript(
  transcript: ReferenceTranscript,
  state: ProviderChains | null,
): Promise<{ data: ReferenceAnalysis | null; error?: string; usedAI: boolean }> {
  if (!state?.text.some((e) => e.enabled)) {
    return { data: null, error: 'No text provider is enabled. Open Settings → Providers to configure one.', usedAI: false };
  }
  const content = transcript.content.trim();
  if (content.length < MIN_TRANSCRIPT_LENGTH) {
    return { data: null, error: `Transcript too short to analyze (minimum ${MIN_TRANSCRIPT_LENGTH} characters).`, usedAI: false };
  }

  const structure = `{
  "premise": "Core story premise in 2-3 sentences",
  "plotProgression": "How the story progresses from beginning to end",
  "majorTurningPoints": ["Turning point 1", "Turning point 2"],
  "characters": [{"name": "Character name", "motivation": "What drives them", "relationships": "Key relationships"}],
  "conflicts": "Central conflicts in the story",
  "emotionalProgression": "How emotions escalate and resolve",
  "genre": "Primary genre(s)",
  "storytellingTechniques": ["Technique 1", "Technique 2"],
  "episodeDevelopments": ["Development suitable for episode 1", "Development 2"],
  "cliffhangers": ["Cliffhanger moment 1"],
  "settings": ["Location 1", "Location 2"],
  "themes": ["Theme 1", "Theme 2"],
  "atmosphere": "Overall atmosphere and mood",
  "aiInterpretations": "Note any elements that are AI interpretations rather than directly stated in the transcript"
}`;

  try {
    const { chunks } = chunkTranscript(content);
    const partials: Record<string, unknown>[] = [];

    for (let i = 0; i < chunks.length; i++) {
      const isLast = i === chunks.length - 1;
      const position = `Chunk ${i + 1} of ${chunks.length} of a longer transcript (${isLast ? 'FINAL chunk — the story ends here' : 'more follows — do not write a conclusion, capture what this section establishes'}).`;
      const prompt = `${position} Analyze this section of a movie transcript. Capture plot developments in order — they will be merged with other chunks, so keep every important beat, especially turning points and cliffhangers. Return ONLY a JSON object with this structure:

${structure}

Only include information derivable from the text. Mark interpretations clearly in "aiInterpretations".

TRANSCRIPT SECTION:
${chunks[i]}`;

      const result = await runGeneration({ state, capability: 'text', prompt, system: ANALYSIS_SYSTEM });
      if (!result.text) return { data: null, error: `The text provider returned an empty response for chunk ${i + 1}.`, usedAI: false };
      partials.push(extractJson(result.text));
    }

    if (partials.length === 1) {
      return { data: normalizeAnalysis(partials[0]), usedAI: true };
    }

    const mergePrompt = `You are given ${partials.length} sequential chunk analyses of one movie transcript, in order. Merge them into ONE coherent final analysis of the whole movie. De-duplicate characters and themes, keep the chronological order of turning points and episode developments, and combine the plot progression into a single flowing account. Return ONLY a JSON object with this structure:

${structure}

CHUNK ANALYSES:
${partials.map((p, i) => `--- Chunk ${i + 1} ---\n${JSON.stringify(p, null, 2)}`).join('\n\n')}`;

    const merged = await runGeneration({ state, capability: 'text', prompt: mergePrompt, system: ANALYSIS_SYSTEM });
    if (!merged.text) return { data: null, error: 'The text provider returned an empty response while merging chunk analyses.', usedAI: false };
    return { data: normalizeAnalysis(extractJson(merged.text)), usedAI: true };
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : String(e), usedAI: false };
  }
}

function normalizeAnalysis(raw: Record<string, unknown>): ReferenceAnalysis {
  const str = (v: unknown, fallback = ''): string => typeof v === 'string' ? v : v === null || v === undefined ? fallback : String(v);
  const arr = (v: unknown): string[] => Array.isArray(v) ? v.map((x) => str(x)).filter(Boolean) : [];
  const objArr = (v: unknown): Record<string, unknown>[] => Array.isArray(v) ? v.filter((x) => x !== null && typeof x === 'object') : [];
  const chars = objArr(raw.characters).map((c) => ({ name: str(c.name, 'Unknown'), motivation: str(c.motivation), relationships: str(c.relationships) }));
  return {
    premise: str(raw.premise),
    plotProgression: str(raw.plotProgression),
    majorTurningPoints: arr(raw.majorTurningPoints),
    characters: chars,
    conflicts: str(raw.conflicts),
    emotionalProgression: str(raw.emotionalProgression),
    genre: str(raw.genre),
    storytellingTechniques: arr(raw.storytellingTechniques),
    episodeDevelopments: arr(raw.episodeDevelopments),
    cliffhangers: arr(raw.cliffhangers),
    settings: arr(raw.settings),
    themes: arr(raw.themes),
    atmosphere: str(raw.atmosphere),
    aiInterpretations: str(raw.aiInterpretations),
    generatedAt: new Date().toISOString(),
  };
}

const FAITHFUL_BLUEPRINT_SYSTEM = `You are a faithful movie recreation expert. You take a reference movie's analysis and recreate it faithfully as a new production. You preserve the original storyline, characters, relationships, major events, conflicts, twists, and ending. You write NEW narration or dialogue to retell the story — you never copy the original transcript verbatim. You keep the same plot progression and emotional arc. You return only valid JSON.`;

const ORIGINAL_BLUEPRINT_SYSTEM = `You are an original story creator. You take a reference movie's high-level storytelling characteristics and create an entirely original production blueprint. You never reproduce the reference's screenplay, dialogue, distinctive characters, or scene-by-scene content. You create original characters, original dialogue structure, original plot details, and original world-building. You return only valid JSON.`;

export async function aiGenerateBlueprint(
  analysis: ReferenceAnalysis,
  style: ReferenceStyle,
  config: ProjectConfig,
  state: ProviderChains | null,
  mode: ProductionMode = 'original',
): Promise<{ data: ReferenceBlueprint | null; error?: string; usedAI: boolean }> {
  if (!state?.text.some((e) => e.enabled)) {
    return { data: null, error: 'No text provider is enabled. Open Settings → Providers to configure one.', usedAI: false };
  }
  const styleGuide = style === 'recap'
    ? 'RECAP STYLE: Create a narrator-led adaptation with no character dialogue, strong opening hook, engaging narrator-led storytelling, clear chronological progression, emotional tension, and scene-by-scene narration.'
    : 'DIALOGUE STYLE: Create a dialogue-driven adaptation with named characters, distinct personalities, natural conversations, proper screenplay structure, scene descriptions, actions, and emotional reactions.';

  const isFaithful = mode === 'faithful';
  const system = isFaithful ? FAITHFUL_BLUEPRINT_SYSTEM : ORIGINAL_BLUEPRINT_SYSTEM;
  const modeInstruction = isFaithful
    ? `Create a FAITHFUL RECREATION of the reference movie based on the analysis below. You MUST preserve: the original storyline and plot progression, the original characters and their relationships, the major events and turning points, the central conflicts, the key twists, and the ending. Write NEW narration or dialogue to retell the story — never copy the transcript text verbatim. Use the character names from the analysis. Keep the same settings and atmosphere. The episode breakdown must follow the actual chronological plot of the reference, dividing its real events across the episodes. Do NOT invent a different story, different characters, or unrelated plotlines. Do NOT substitute a generic story template.`
    : `Create an ORIGINAL production blueprint INSPIRED BY the reference's storytelling techniques, genre, themes, and cinematic approach. This must be entirely original — do not reproduce the reference's screenplay, dialogue, or distinctive creative content. New storyline, characters, conflicts, and plot developments are required: different character names, different setting, different inciting incident and a different ending from the reference. If a reader could mistake it for the reference retold, rewrite it.`;

  const titleInstruction = config.title && config.title.trim() && !config.title.trim().match(/^reference movie$/i)
    ? `Use "${config.title.trim()}" as the production title.`
    : (isFaithful ? 'Generate a title that reflects the reference movie story.' : 'Generate an original title.');

  const prompt = `${modeInstruction}

${styleGuide}

${titleInstruction}

The production should have ${config.episodes} episodes, each approximately ${config.durationPerEpisode} minutes long.
Genres to draw from: ${config.genres.join(', ')}${config.subgenres.length ? ` (${config.subgenres.join(', ')})` : ''}

Return ONLY a JSON object with this exact structure:
{
  "title": "Production title",
  "premise": "Premise in 2-3 sentences",
  "storyline": "Full storyline summary",
  "plotProgression": "How the story progresses",
  "characters": [{"name": "Name", "role": "Protagonist/Antagonist/Supporting", "personality": "Personality description", "relationships": "Key relationships"}],
  "conflicts": "Central conflicts",
  "twists": "Key plot twists",
  "emotionalArcs": "Emotional journey of the story",
  "locations": ["Location 1", "Location 2", ...],
  "worldBuilding": "World-building details",
  "episodeBreakdown": [{"number": 1, "title": "Episode title", "synopsis": "Episode synopsis"}, ...],
  "visualDirection": "Cinematic visual direction"
}

Generate exactly ${config.episodes} episodes in the episodeBreakdown.

REFERENCE ANALYSIS:
${JSON.stringify(analysis, null, 2)}`;

  try {
    const result = await runGeneration({ state, capability: 'text', prompt, system });
    if (!result.text) return { data: null, error: 'The text provider returned an empty response.', usedAI: false };
    return { data: normalizeBlueprint(extractJson(result.text)), usedAI: true };
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : String(e), usedAI: false };
  }
}

function normalizeBlueprint(raw: Record<string, unknown>): ReferenceBlueprint {
  const str = (v: unknown, fallback = ''): string => typeof v === 'string' ? v : v === null || v === undefined ? fallback : String(v);
  const arr = (v: unknown): string[] => Array.isArray(v) ? v.map((x) => str(x)).filter(Boolean) : [];
  const objArr = (v: unknown): Record<string, unknown>[] => Array.isArray(v) ? v.filter((x) => x !== null && typeof x === 'object') : [];
  const chars = objArr(raw.characters).map((c) => ({ name: str(c.name, 'Unknown'), role: str(c.role, 'Supporting'), personality: str(c.personality), relationships: str(c.relationships) }));
  const episodes = objArr(raw.episodeBreakdown).map((e, i) => ({ number: Number(e.number) || i + 1, title: str(e.title, `Episode ${i + 1}`), synopsis: str(e.synopsis) }));
  return {
    title: str(raw.title),
    premise: str(raw.premise),
    storyline: str(raw.storyline),
    plotProgression: str(raw.plotProgression),
    characters: chars,
    conflicts: str(raw.conflicts),
    twists: str(raw.twists),
    emotionalArcs: str(raw.emotionalArcs),
    locations: arr(raw.locations),
    worldBuilding: str(raw.worldBuilding),
    episodeBreakdown: episodes,
    visualDirection: str(raw.visualDirection),
    generatedAt: new Date().toISOString(),
  };
}

export function blueprintToStory(blueprint: ReferenceBlueprint, analysis: ReferenceAnalysis | null): GeneratedStory {
  const episodesFromBlueprint = (episodes: { number: number; title: string; synopsis: string }[]): string => {
    if (episodes.length === 0) return '';
    return episodes.map((e) => `Episode ${e.number} — ${e.title}: ${e.synopsis}`).join('. ');
  };

  const episodeSummary = episodesFromBlueprint(blueprint.episodeBreakdown);
  const protagonist = blueprint.characters.find((c) => /protagonist|hero|lead/i.test(c.role))?.name ?? blueprint.characters[0]?.name ?? '';
  const antagonist = blueprint.characters.find((c) => /antagonist|villain|oppos/i.test(c.role))?.name ?? '';

  return {
    title: blueprint.title,
    hook: blueprint.premise,
    logline: blueprint.premise,
    setting: blueprint.worldBuilding || (analysis?.settings.join(', ') ?? ''),
    protagonist,
    antagonist,
    actOne: episodeSummary || blueprint.plotProgression,
    actTwo: blueprint.storyline,
    actThree: blueprint.emotionalArcs,
    conflict: blueprint.conflicts,
    twist: blueprint.twists,
    resolution: blueprint.emotionalArcs,
    fullStory: blueprint.storyline,
    version: 1,
  };
}

export function blueprintToCharacters(blueprint: ReferenceBlueprint): Character[] {
  return blueprint.characters.map((c, i) => ({
    id: `ch-ref-${i}-${Date.now()}`,
    name: c.name,
    role: c.role || 'Supporting',
    age: '',
    description: c.personality,
    personality: c.personality,
    appearance: '',
    background: '',
    relationships: c.relationships,
    voiceStyle: '',
    voicePrompt: '',
  }));
}

export function blueprintToLocations(blueprint: ReferenceBlueprint, analysis: ReferenceAnalysis | null): Location[] {
  const locNames = blueprint.locations.length > 0
    ? blueprint.locations
    : (analysis?.settings ?? []);
  const allNames = [...new Set(locNames.map((n) => n.trim()).filter(Boolean))];
  return allNames.map((name, i) => ({
    id: `loc-ref-${i}-${Date.now()}`,
    name,
    type: 'Reference Location',
    description: name,
    purpose: '',
    atmosphere: analysis?.atmosphere ?? '',
    architecture: '',
    visualDetails: blueprint.visualDirection || '',
    storyRelevance: '',
    relevantStoryScenes: [],
    mood: '',
    timeOfDay: '',
  }));
}

export function blueprintToEpisodes(blueprint: ReferenceBlueprint): Episode[] {
  return blueprint.episodeBreakdown.map((e) => ({
    id: `ep-ref-${e.number}-${Date.now()}`,
    number: e.number,
    title: e.title,
    synopsis: e.synopsis,
    developments: [],
    scenePlan: [],
    sceneCount: 0,
    status: 'draft' as const,
  }));
}

// ---------- Episode / duration planner ----------
// Shared by BOTH reference input methods (YouTube + paste). Estimates the story's
// spoken length from word count and natural narrative density, then proposes a
// production shape that fits standard recap/runtime formats. The user can adjust
// the result, but never has to.

export interface EpisodePlan {
  episodes: number;
  durationPerEpisode: number; // minutes
  wordCount: number;
  estimatedRuntimeMinutes: number;
  basis: string;
}

// Spoken narration runs ~140-160 wpm. Recap style compresses ~10-15 min of movie
// into ~1 min of narration, so a full movie transcript yields a much shorter audio
// runtime than the source. Dialogue style retells at closer to real time.
const WORDS_PER_MINUTE = 150;
const RECAP_COMPRESSION = 12; // ~2h movie -> ~10min recap
const DIALOGUE_COMPRESSION = 3; // dialogue retells more of the source

export function planEpisodesFromTranscript(
  transcript: string,
  style: 'recap' | 'dialogue',
): EpisodePlan {
  const words = transcript.trim().split(/\s+/).filter(Boolean).length;
  const sourceMinutes = words / WORDS_PER_MINUTE;
  const compression = style === 'recap' ? RECAP_COMPRESSION : DIALOGUE_COMPRESSION;
  const runtime = Math.max(2, Math.round((sourceMinutes / compression) * 10) / 10);

  // Snap to sensible production shapes: recaps run 3-12 min per episode;
  // dialogue episodes run 8-45 min. Total runtime is preserved.
  const perEpRange = style === 'recap' ? [3, 12] : [8, 45];
  let episodes: number;
  if (runtime <= perEpRange[1]) {
    episodes = 1;
  } else {
    episodes = Math.ceil(runtime / perEpRange[1]);
    // Round up so each episode stays inside the range at equal split
    episodes = Math.max(episodes, Math.ceil(runtime / perEpRange[1]));
  }
  episodes = Math.min(500, Math.max(1, episodes));
  const durationPerEpisode = Math.max(perEpRange[0], Math.round((runtime / episodes) * 10) / 10);

  return {
    episodes,
    durationPerEpisode,
    wordCount: words,
    estimatedRuntimeMinutes: runtime,
    basis: style === 'recap'
      ? `Recap narration at ~${WORDS_PER_MINUTE} wpm compresses the source ~${RECAP_COMPRESSION}x`
      : `Dialogue retelling at ~${WORDS_PER_MINUTE} wpm compresses the source ~${DIALOGUE_COMPRESSION}x`,
  };
}
