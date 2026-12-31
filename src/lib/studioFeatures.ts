// Creator Tools logic: shot lists, hook scoring, caption presets, series
// memory, cover/caption drafts, voice casting library, provider usage meter,
// and one-click episode export bundles (stored ZIP, no extra dependency).
import type {
  AnimationPrompt, AudioScriptItem, CaptionPresetId, Character, CoverDraft,
  Episode, GeneratedStory, HookCandidate, Location, MotionStyleId, PacingSettings,
  ProjectConfig, Scene, SeriesMemory, ShotRow, VoiceCastEntry,
} from '../types';
import { DEFAULT_PACING } from '../types';

// ---------- Shot list (feature 4) ----------
export function parseDurationSeconds(duration: string): number {
  const m = duration.match(/([\d.]+)\s*(min|m|s|sec)/i);
  if (!m) return 10;
  const v = parseFloat(m[1]);
  return /min|^m$/i.test(m[2]) ? Math.round(v * 60) : Math.round(v);
}

export function buildShotList(
  episodeNumber: number, scenes: Scene[], characters: Character[],
  locations: Location[], animationPrompts: AnimationPrompt[], audioScripts: AudioScriptItem[],
): ShotRow[] {
  return scenes
    .filter((s) => s.episodeNumber === episodeNumber)
    .sort((a, b) => a.sceneNumber - b.sceneNumber)
    .map((s) => {
      const cast = s.characterIds.map((id) => characters.find((c) => c.id === id)).filter(Boolean) as Character[];
      return {
        sceneId: s.id, episodeNumber, sceneNumber: s.sceneNumber, title: s.title,
        durationSeconds: parseDurationSeconds(s.duration),
        action: s.action, camera: s.cameraAngle || '—',
        location: locations.find((l) => l.id === s.locationId)?.name ?? '—',
        characters: cast.map((c) => c.name),
        wardrobe: cast.map((c) => `${c.name}: ${c.appearance || 'as approved portrait'}`).join(' | '),
        dialogueLines: audioScripts.filter((a) => a.episodeNumber === episodeNumber && a.sceneLabel.includes(`SC${s.sceneNumber}`)).length,
        hasImage: !!s.imageSlot?.imageData,
        hasAnimationPrompt: animationPrompts.some((a) => a.sceneId === s.id),
        prompt: animationPrompts.find((a) => a.sceneId === s.id)?.prompt ?? s.visualDescription ?? s.action,
      };
    });
}

// ---------- Hook scoring (hook tester) ----------
const CONFLICT_WORDS = ['divorce', 'betray', 'secret', 'debt', 'revenge', 'marry', 'contract', 'heir', 'pregnant', 'dead', 'killed', 'stolen', 'lie', 'truth', 'mother', 'father', 'sister', 'brother', 'boss', 'company', 'money', 'will', 'never', 'always', 'sign', 'leave', 'stay'];
export function scoreHook(text: string): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = 40;
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 4 && words.length <= 16) { score += 15; reasons.push('Speakable in under 3 seconds'); }
  else reasons.push(words.length < 4 ? 'Very short — may lack stakes' : 'Long — risks losing viewers before the turn');
  if (/\?/.test(text)) { score += 10; reasons.push('Opens an unanswered question'); }
  if (/"|“|”|'/.test(text)) { score += 10; reasons.push('Dialogue confrontation, not narration'); }
  const hits = CONFLICT_WORDS.filter((w) => new RegExp(`\\b${w}`, 'i').test(text));
  if (hits.length) { score += Math.min(20, hits.length * 7); reasons.push(`Concrete stakes: ${hits.slice(0, 3).join(', ')}`); }
  else reasons.push('No concrete stakes named');
  if (/\d/.test(text)) { score += 5; reasons.push('Specific number adds credibility'); }
  return { score: Math.max(0, Math.min(100, score)), reasons };
}
export function rankHooks(raw: { text: string; angle: string }[]): HookCandidate[] {
  return raw.map((h, i) => ({ id: `hook-${Date.now()}-${i}`, text: h.text, angle: h.angle, ...scoreHook(h.text) }))
    .sort((a, b) => b.score - a.score);
}

// ---------- Caption presets + SRT ----------
export const CAPTION_PRESETS: { id: CaptionPresetId; label: string; note: string; assStyle: string }[] = [
  { id: 'bold-center', label: 'Bold Center (Shorts/Reels)', note: 'Large bold text, center-lower, clear of platform UI', assStyle: 'FontName=Arial Black,FontSize=64,Bold=1,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,Outline=4,Alignment=2,MarginV=420' },
  { id: 'karaoke-bottom', label: 'Karaoke Bottom (TikTok)', note: 'Bottom captions above TikTok description zone', assStyle: 'FontName=Arial,FontSize=54,Bold=1,PrimaryColour=&H00FFFF00,OutlineColour=&H00000000,Outline=3,Alignment=2,MarginV=300' },
  { id: 'minimal-safe', label: 'Minimal Safe', note: 'Small clean subtitles, safe on every platform', assStyle: 'FontName=Arial,FontSize=42,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,Outline=2,Alignment=2,MarginV=180' },
  { id: 'recap-narrator', label: 'Recap Narrator', note: 'Full-sentence narration captions for recap format', assStyle: 'FontName=Georgia,FontSize=48,Bold=1,PrimaryColour=&H00FFFFFF,BackColour=&H80000000,BorderStyle=3,Alignment=2,MarginV=260' },
];
function srtTime(sec: number): string {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60), ms = Math.round((sec % 1) * 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}
/** Estimated timing from word count (~2.6 words/sec at 1×, scaled by voice speed). Labelled estimate in export. */
export function buildSrt(items: AudioScriptItem[], voiceSpeed = 1): string {
  const wordsPerSecond = 2.6 * clampVoiceSpeed(voiceSpeed);
  let t = 0;
  return items.map((item, i) => {
    const dur = Math.max(1.2, countWords(item.text) / wordsPerSecond);
    const block = `${i + 1}\n${srtTime(t)} --> ${srtTime(t + dur)}\n${item.characterName ? `${item.characterName}: ` : ''}${item.text}\n`;
    t += dur;
    return block;
  }).join('\n');
}

// ---------- Pacing (voice speed vs target duration) + motion style ----------
/** Baseline narration rate at 1× speed; matches the SRT estimate (2.6 words/sec). */
export const BASE_WPM = 156;
export const MIN_VOICE_SPEED = 0.75;
export const MAX_VOICE_SPEED = 1.5;

export function clampVoiceSpeed(speed: number): number {
  if (!Number.isFinite(speed)) return 1;
  return Math.min(MAX_VOICE_SPEED, Math.max(MIN_VOICE_SPEED, speed));
}

export function countWords(text: string): number {
  return text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}

export interface PacingEstimate {
  wordCount: number;
  voiceSpeed: number;
  targetDurationSeconds: number;
  /** Estimated spoken words per minute at the chosen speed. */
  effectiveWpm: number;
  estimatedSeconds: number;
  /** Most words that fit the target at the chosen speed. */
  maxWordsForTarget: number;
  fits: boolean;
  overBySeconds: number;
  /** Words to cut to fit the target at the chosen speed (0 when it fits). */
  wordsToCut: number;
  /** Extra words that would still fit (0 when over). */
  wordsOfHeadroom: number;
  /** Speed that would make the current script fit exactly (may exceed 1.5×). */
  requiredSpeed: number;
}

/** Estimate episode runtime from script text. An estimate, not a render guarantee:
 *  real TTS pace varies by provider, voice and pauses. */
export function estimatePacing(texts: string[], pacing: PacingSettings): PacingEstimate {
  const voiceSpeed = clampVoiceSpeed(pacing.voiceSpeed);
  const targetDurationSeconds = Number.isFinite(pacing.targetDurationSeconds) && pacing.targetDurationSeconds > 0
    ? pacing.targetDurationSeconds : DEFAULT_PACING.targetDurationSeconds;
  const wordCount = texts.reduce((n, t) => n + countWords(t), 0);
  const effectiveWpm = BASE_WPM * voiceSpeed;
  const estimatedSeconds = wordCount === 0 ? 0 : (wordCount / effectiveWpm) * 60;
  const maxWordsForTarget = Math.floor((effectiveWpm / 60) * targetDurationSeconds);
  const fits = estimatedSeconds <= targetDurationSeconds;
  return {
    wordCount, voiceSpeed, targetDurationSeconds, effectiveWpm, estimatedSeconds,
    maxWordsForTarget, fits,
    overBySeconds: Math.max(0, estimatedSeconds - targetDurationSeconds),
    wordsToCut: fits ? 0 : Math.max(0, wordCount - maxWordsForTarget),
    wordsOfHeadroom: fits ? Math.max(0, maxWordsForTarget - wordCount) : 0,
    requiredSpeed: wordCount === 0 ? voiceSpeed : (wordCount / (targetDurationSeconds / 60)) / BASE_WPM,
  };
}

export function formatDuration(seconds: number): string {
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export const MOTION_STYLES: { id: MotionStyleId; label: string; note: string; renderHint: string }[] = [
  { id: 'zoom', label: 'Zoom', note: 'Slow push-in on each still (Ken Burns)', renderHint: 'Slow continuous zoom-in on every scene still, easing out at each cut.' },
  { id: 'pan', label: 'Pan', note: 'Slow left/right drift across the frame', renderHint: 'Slow horizontal pan across every scene still, alternating direction per scene.' },
  { id: 'parallax', label: 'Parallax', note: 'Foreground/background move at different rates', renderHint: 'Layered parallax: foreground moves faster than background for depth on every scene.' },
  { id: 'cinematic', label: 'Cinematic', note: 'Mixed zoom + pan, cuts on dialogue beats', renderHint: 'Cinematic mix of slow zoom and pan, with cuts timed to dialogue beats and cliffhangers.' },
];
export function motionStyleInfo(id: MotionStyleId | undefined) {
  return MOTION_STYLES.find((m) => m.id === id) ?? MOTION_STYLES[3];
}

// ---------- Series memory ----------
export function buildSeriesMemory(
  story: GeneratedStory | null, characters: Character[], episodes: Episode[], locations: Location[],
): SeriesMemory {
  return {
    characters: characters.map((c) => ({ name: c.name, role: c.role, relationships: c.relationships })),
    timeline: episodes.slice().sort((a, b) => a.number - b.number)
      .map((e) => ({ episode: e.number, title: e.title, synopsis: e.synopsis })),
    locations: locations.map((l) => l.name),
    updatedAt: new Date().toISOString(),
  };
}
export function seriesMemoryText(m: SeriesMemory): string {
  return [
    'SERIES MEMORY (binding continuity)',
    ...m.characters.map((c) => `- ${c.name} (${c.role}): ${c.relationships}`),
    'Timeline:',
    ...m.timeline.map((t) => `- Ep ${t.episode} "${t.title}": ${t.synopsis}`),
    `Locations: ${m.locations.join(', ')}`,
  ].join('\n');
}

// ---------- Cover + caption + hashtag draft ----------
export function buildCoverDraft(project: ProjectConfig, story: GeneratedStory | null, episode: Episode | null): CoverDraft {
  const ep = episode?.number ?? 1;
  const hook = story?.hook || project.hook || episode?.synopsis || '';
  const tags = ['#microdrama', '#kdrama', '#shortdrama', '#revenge', '#chaebol', '#cliffhanger', '#episode' + ep];
  return {
    episodeNumber: ep,
    coverText: (episode?.title || project.title).toUpperCase(),
    caption: `${hook}\n\n${project.title} — Episode ${ep}${episode ? `: ${episode.title}` : ''}. New episode daily. Follow for Episode ${ep + 1}.`,
    hashtags: tags,
  };
}

// ---------- Voice casting library (global, localStorage) ----------
const VOICE_LIB_KEY = 'studio-voice-cast-library';
export function loadVoiceLibrary(): VoiceCastEntry[] {
  try { return JSON.parse(localStorage.getItem(VOICE_LIB_KEY) ?? '[]') as VoiceCastEntry[]; } catch { return []; }
}
export function saveVoiceLibrary(entries: VoiceCastEntry[]): void {
  localStorage.setItem(VOICE_LIB_KEY, JSON.stringify(entries));
}

// ---------- Provider usage meter (local counts; quotas are provider-side) ----------
export interface UsageEvent { at: string; capability: string; providerId: string; model: string; ok: boolean; }
const USAGE_KEY = 'studio-provider-usage';
export function recordUsage(e: UsageEvent): void {
  try {
    const list = loadUsage();
    list.push(e);
    localStorage.setItem(USAGE_KEY, JSON.stringify(list.slice(-2000)));
  } catch { /* meter must never break generation */ }
}
export function loadUsage(): UsageEvent[] {
  try { return JSON.parse(localStorage.getItem(USAGE_KEY) ?? '[]') as UsageEvent[]; } catch { return []; }
}
export function usageSummary(events: UsageEvent[]): { providerId: string; capability: string; today: number; week: number; failures: number }[] {
  const now = Date.now();
  const map = new Map<string, { providerId: string; capability: string; today: number; week: number; failures: number }>();
  for (const e of events) {
    const key = `${e.providerId}|${e.capability}`;
    const row = map.get(key) ?? { providerId: e.providerId, capability: e.capability, today: 0, week: 0, failures: 0 };
    const age = now - new Date(e.at).getTime();
    if (age < 86_400_000) row.today += 1;
    if (age < 7 * 86_400_000) row.week += 1;
    if (!e.ok) row.failures += 1;
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => b.week - a.week);
}

// ---------- Episode export bundle (stored ZIP) ----------
export interface BundleFile { name: string; data: Uint8Array; }
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of data) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export function makeZip(files: BundleFile[]): Blob {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const crc = crc32(f.data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true);
    local.setUint32(14, crc, true); local.setUint32(18, f.data.length, true); local.setUint32(22, f.data.length, true);
    local.setUint16(26, name.length, true);
    chunks.push(new Uint8Array(local.buffer), name, f.data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true);
    cen.setUint32(16, crc, true); cen.setUint32(20, f.data.length, true); cen.setUint32(24, f.data.length, true);
    cen.setUint16(28, name.length, true); cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), name);
    offset += 30 + name.length + f.data.length;
  }
  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true); end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)] as BlobPart[], { type: 'application/zip' });
}
function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export function buildEpisodeBundle(args: {
  project: ProjectConfig; episodeNumber: number; scenes: Scene[]; characters: Character[];
  locations: Location[]; animationPrompts: AnimationPrompt[]; audioScripts: AudioScriptItem[];
  imagePrompts: Record<string, string>; captionPreset: CaptionPresetId; coverDraft: CoverDraft | null;
  pacing?: PacingSettings; motionStyle?: MotionStyleId;
}): Blob {
  const enc = new TextEncoder();
  const ep = args.episodeNumber;
  const epScenes = args.scenes.filter((s) => s.episodeNumber === ep).sort((a, b) => a.sceneNumber - b.sceneNumber);
  const epAudio = args.audioScripts.filter((a) => (a.episodeNumber ?? ep) === ep);
  const files: BundleFile[] = [];
  const shotList = buildShotList(ep, args.scenes, args.characters, args.locations, args.animationPrompts, args.audioScripts);
  files.push({ name: 'shot-list.json', data: enc.encode(JSON.stringify(shotList, null, 2)) });
  const pacing: PacingSettings = { ...DEFAULT_PACING, ...args.pacing, voiceSpeed: clampVoiceSpeed(args.pacing?.voiceSpeed ?? DEFAULT_PACING.voiceSpeed) };
  const motion = motionStyleInfo(args.motionStyle);
  const pacingEst = estimatePacing(epAudio.map((a) => a.text), pacing);
  files.push({ name: 'animation-prompts.txt', data: enc.encode(
    `Motion style (project): ${motion.label} — ${motion.renderHint}\n\n` + epScenes.map((s) => {
      const ap = args.animationPrompts.find((a) => a.sceneId === s.id);
      return `EP${ep} SC${s.sceneNumber} "${s.title}"\n${ap?.prompt ?? '(no animation prompt yet)'}\n`;
    }).join('\n')) });
  files.push({ name: 'image-prompts.txt', data: enc.encode(epScenes.map((s) =>
    `EP${ep} SC${s.sceneNumber} "${s.title}"\n${args.imagePrompts[s.id] ?? s.imageSlot?.prompt ?? '(no image prompt yet)'}\n`).join('\n')) });
  files.push({ name: 'script.txt', data: enc.encode(epAudio.map((a) => `${a.characterName ?? 'Narrator'}: ${a.text}`).join('\n')) });
  files.push({ name: 'captions-estimated-timing.srt', data: enc.encode(buildSrt(epAudio, pacing.voiceSpeed)) });
  files.push({ name: 'render-settings.txt', data: enc.encode([
    `Render / assembly settings — ${args.project.title}, Episode ${ep}`,
    `Motion style: ${motion.label} (${motion.id})`,
    `Motion direction: ${motion.renderHint}`,
    `Voice speed: ${pacing.voiceSpeed.toFixed(2)}x (estimated ${Math.round(pacingEst.effectiveWpm)} words per minute; baseline ${BASE_WPM} wpm at 1x)`,
    `Target duration: ${pacing.targetDurationSeconds}s (${formatDuration(pacing.targetDurationSeconds)})`,
    `Script: ${pacingEst.wordCount} words, estimated runtime ${formatDuration(pacingEst.estimatedSeconds)} (${Math.round(pacingEst.estimatedSeconds)}s)`,
    pacingEst.wordCount === 0
      ? 'Pacing: no script lines for this episode yet, so no runtime estimate.'
      : pacingEst.fits
        ? `Pacing: fits the target with about ${Math.round(pacing.targetDurationSeconds - pacingEst.estimatedSeconds)}s to spare.`
        : `Pacing: WARNING — about ${Math.round(pacingEst.overBySeconds)}s over target at this speed; cut about ${pacingEst.wordsToCut} words (to ${pacingEst.maxWordsForTarget} or fewer), raise the speed, or extend the target.`,
    'Runtime and caption timings are estimates from word count; align to final rendered audio before publishing. Render Studio applies this motion style in-browser; these settings are the shared project pacing/motion values.',
  ].join('\n')) });
  const preset = CAPTION_PRESETS.find((p) => p.id === args.captionPreset);
  files.push({ name: 'caption-preset.txt', data: enc.encode(`${preset?.label}\n${preset?.note}\nASS style: ${preset?.assStyle}\nSRT timings are estimates from word count; align to final audio before publishing.`) });
  if (args.coverDraft) files.push({ name: 'cover-caption-hashtags.txt', data: enc.encode(
    `Cover text: ${args.coverDraft.coverText}\n\nCaption:\n${args.coverDraft.caption}\n\n${args.coverDraft.hashtags.join(' ')}`) });
  for (const s of epScenes) {
    if (s.imageSlot?.imageData) {
      const ext = (s.imageSlot.imageMimeType ?? 'image/png').split('/')[1] ?? 'png';
      files.push({ name: `images/scene-${s.sceneNumber}.${ext}`, data: b64ToBytes(s.imageSlot.imageData) });
    }
  }
  epAudio.forEach((a, i) => {
    if (a.audioData) {
      const ext = (a.audioMimeType ?? 'audio/mpeg').split('/')[1]?.replace('mpeg', 'mp3') ?? 'mp3';
      files.push({ name: `audio/${String(i + 1).padStart(2, '0')}-${(a.characterName ?? 'narrator').replace(/\W+/g, '-')}.${ext}`, data: b64ToBytes(a.audioData) });
    }
  });
  files.push({ name: 'README.txt', data: enc.encode(
    `${args.project.title} — Episode ${ep} export bundle\nGenerated ${new Date().toISOString()}\nMotion style: ${motion.label}. Voice speed: ${pacing.voiceSpeed.toFixed(2)}x. Target duration: ${pacing.targetDurationSeconds}s (estimated runtime ${formatDuration(pacingEst.estimatedSeconds)}). See render-settings.txt.\nContains shot list, prompts, script, estimated captions, render settings, cover/caption draft, scene images and rendered audio lines present in the project. Assemble the final video in Render Studio, which uses these same pacing/motion settings.`) });
  return makeZip(files);
}
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
