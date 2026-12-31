import type { AudioScriptItem, CaptionPresetId, MotionStyleId, Scene } from '../types';
import { parseDurationSeconds } from './studioFeatures';
import { playableAudio } from './audioExport';

/** Same motion-style ids as the shared project setting (creatorTools.motionStyle). */
export type MotionStyle = MotionStyleId;
export interface RenderOptions {
  episodeNumber: number;
  /** 0.75 (slower, calmer) – 1.5 (faster). Scales scene time AND voice playback rate. */
  pacing: number;
  motion: MotionStyle;
  captionPreset: CaptionPresetId;
  width?: number;
  height?: number;
  onProgress?: (fraction: number, label: string) => void;
  signal?: { cancelled: boolean };
}
export interface RenderResult { blob: Blob; mimeType: string; extension: string; durationSeconds: number; warnings: string[]; }

const CAPTION_STYLE: Record<CaptionPresetId, { font: string; size: number; color: string; bottom: number; box: boolean }> = {
  'bold-center': { font: 'Arial Black, Arial', size: 58, color: '#ffffff', bottom: 430, box: false },
  'karaoke-bottom': { font: 'Arial', size: 50, color: '#ffe600', bottom: 310, box: false },
  'minimal-safe': { font: 'Arial', size: 40, color: '#ffffff', bottom: 190, box: false },
  'recap-narrator': { font: 'Georgia, serif', size: 46, color: '#ffffff', bottom: 280, box: true },
};

function b64Bytes(base64: string): Uint8Array {
  const bin = atob(base64); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function loadImage(scene: Scene): Promise<HTMLImageElement | null> {
  const slot = scene.imageSlot;
  if (!slot?.imageData) return null;
  const img = new Image();
  img.src = `data:${slot.imageMimeType ?? 'image/png'};base64,${slot.imageData}`;
  try { await img.decode(); return img; } catch { return null; }
}
function wrapText(g: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean); const lines: string[] = []; let line = '';
  for (const w of words) {
    if (g.measureText(`${line} ${w}`.trim()).width > maxWidth && line) { lines.push(line); line = w; }
    else line = `${line} ${w}`.trim();
  }
  if (line) lines.push(line);
  return lines.slice(0, 4);
}
function drawScene(
  g: CanvasRenderingContext2D, img: HTMLImageElement | null, scene: Scene,
  t: number, motion: MotionStyle, W: number, H: number, caption: string, preset: CaptionPresetId,
) {
  g.fillStyle = '#14101c'; g.fillRect(0, 0, W, H);
  if (img) {
    const base = Math.max(W / img.width, H / img.height);
    let scale = base; let dx = 0; let dy = 0;
    if (motion === 'zoom') scale = base * (1.04 + 0.14 * t);
    else if (motion === 'pan') { scale = base * 1.18; dx = (t - 0.5) * W * 0.14; }
    else if (motion === 'parallax') {
      // Blurred enlarged backdrop moves slower than the sharp foreground: fake depth.
      g.save(); g.filter = 'blur(28px) brightness(0.65)';
      const bs = base * (1.35 + 0.05 * t);
      g.drawImage(img, (W - img.width * bs) / 2 - t * 18, (H - img.height * bs) / 2, img.width * bs, img.height * bs);
      g.restore();
      scale = base * (1.06 + 0.10 * t); dx = (0.5 - t) * W * 0.05;
    } else { // cinematic: slow push + drift + letterbox-friendly vignette
      scale = base * (1.10 + 0.08 * t); dx = (t - 0.5) * W * 0.06; dy = (0.5 - t) * H * 0.03;
    }
    g.drawImage(img, (W - img.width * scale) / 2 + dx, (H - img.height * scale) / 2 + dy, img.width * scale, img.height * scale);
    if (motion === 'cinematic') {
      const v = g.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.72);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = v; g.fillRect(0, 0, W, H);
    }
  } else {
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.font = '900 64px Arial';
    wrapText(g, scene.title, W - 160).forEach((l, i) => g.fillText(l, W / 2, H / 2 + i * 76));
    g.font = '36px Arial'; g.fillStyle = 'rgba(255,255,255,0.6)';
    g.fillText('No scene image yet — generate one in Image Studio', W / 2, H / 2 + 220);
  }
  if (caption) {
    const st = CAPTION_STYLE[preset];
    g.font = `900 ${st.size}px ${st.font}`; g.textAlign = 'center';
    const lines = wrapText(g, caption, W - 140);
    const lineH = st.size * 1.22; const top = H - st.bottom - lines.length * lineH;
    if (st.box) { g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(48, top - 22, W - 96, lines.length * lineH + 40); }
    lines.forEach((l, i) => {
      g.lineWidth = 9; g.strokeStyle = 'rgba(0,0,0,0.9)';
      g.strokeText(l, W / 2, top + (i + 1) * lineH);
      g.fillStyle = st.color; g.fillText(l, W / 2, top + (i + 1) * lineH);
    });
  }
}

/** Pick the best container this browser can record. MP4 where supported (Safari/newer Chrome), else WebM. */
export function pickRecorderMime(): { mimeType: string; extension: string } | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c.mimeType)) ?? null;
}

/**
 * Free in-browser assembly: canvas capture (motion + captions) mixed with the
 * episode's rendered voice lines via WebAudio, recorded with MediaRecorder.
 * Runs in real time (a 2-minute episode takes ~2 minutes / pacing). No server,
 * no credits. Voice lines without rendered audio become caption-only beats —
 * reported in warnings, never faked.
 */
export async function renderEpisodeVideo(
  scenes: Scene[], audio: AudioScriptItem[], opts: RenderOptions,
): Promise<RenderResult> {
  const picked = pickRecorderMime();
  if (!picked) throw new Error('This browser cannot record video (MediaRecorder unavailable). Try Chrome or Edge on desktop.');
  const epScenes = scenes.filter((s) => s.episodeNumber === opts.episodeNumber)
    .sort((a, b) => a.sceneNumber - b.sceneNumber);
  if (!epScenes.length) throw new Error(`No scenes for Episode ${opts.episodeNumber}. Generate scenes first.`);
  const epAudio = audio.filter((a) => (a.episodeNumber ?? 1) === opts.episodeNumber);
  const warnings: string[] = [];
  const missingImages = epScenes.filter((s) => !s.imageSlot?.imageData).length;
  if (missingImages) warnings.push(`${missingImages} scene(s) have no image — rendered as title cards. Generate images first for a real episode.`);
  const unvoiced = epAudio.filter((a) => !a.audioData).length;
  if (unvoiced) warnings.push(`${unvoiced} voice line(s) not rendered — those beats are caption-only (silent). Render them in Audio Studio first.`);
  if (!epAudio.length) warnings.push('No audio script for this episode — video will be silent with scene captions only.');

  const W = opts.width ?? 720; const H = opts.height ?? 1280;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Canvas unavailable in this browser.');
  const images = await Promise.all(epScenes.map(loadImage));

  const audioCtx = new AudioContext();
  const dest = audioCtx.createMediaStreamDestination();
  const stream = new MediaStream([
    ...canvas.captureStream(30).getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);
  const recorder = new MediaRecorder(stream, { mimeType: picked.mimeType, videoBitsPerSecond: 6_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });

  // Decode voice lines up front; a line that fails to decode is caption-only, named in warnings.
  const buffers = new Map<string, AudioBuffer>();
  for (const line of epAudio) {
    if (!line.audioData) continue;
    try {
      const playable = playableAudio(line.audioData, line.audioMimeType ?? 'audio/mpeg');
      const bytes = b64Bytes(playable.base64);
      buffers.set(line.id, await audioCtx.decodeAudioData(bytes.buffer.slice(0) as ArrayBuffer));
    } catch { warnings.push(`Voice line "${line.text.slice(0, 40)}…" could not be decoded — caption-only.`); }
  }

  // Timeline: each scene lasts its planned duration / pacing, stretched if its voice lines need longer.
  const linesForScene = (scene: Scene, idx: number) =>
    epAudio.filter((a) => a.sceneLabel.toLowerCase().includes(`scene ${scene.sceneNumber}`)
      || a.sceneLabel.toLowerCase().includes(`sc${scene.sceneNumber}`))
      .concat(idx === 0 && epAudio.length && !epAudio.some((a) => /scene|sc\d/i.test(a.sceneLabel)) ? epAudio : []);
  const plan = epScenes.map((scene, idx) => {
    const lines = linesForScene(scene, idx);
    const voiceSeconds = lines.reduce((n, l) => n + (buffers.get(l.id)?.duration ?? 0), 0) / opts.pacing;
    const planned = Math.max(3, parseDurationSeconds(scene.duration) || 10) / opts.pacing;
    return { scene, lines, seconds: Math.max(planned, voiceSeconds + 0.4) };
  });
  const total = plan.reduce((n, p) => n + p.seconds, 0);

  recorder.start(1000);
  const startedAt = performance.now();
  let elapsedBefore = 0;
  try {
    for (let i = 0; i < plan.length; i++) {
      const { scene, lines, seconds } = plan[i];
      // Schedule this scene's voice lines back-to-back at pacing rate.
      let at = audioCtx.currentTime + 0.05;
      for (const line of lines) {
        const buf = buffers.get(line.id);
        if (!buf) continue;
        const src = audioCtx.createBufferSource();
        src.buffer = buf; src.playbackRate.value = opts.pacing;
        src.connect(dest); src.connect(audioCtx.destination);
        src.start(at); at += buf.duration / opts.pacing;
      }
      const sceneStart = performance.now();
      await new Promise<void>((resolve) => {
        const tick = () => {
          if (opts.signal?.cancelled) { resolve(); return; }
          const t = Math.min(1, (performance.now() - sceneStart) / (seconds * 1000));
          // Caption = line whose cumulative voice window contains now, else scene action.
          let acc = 0; let caption = '';
          for (const line of lines) {
            const d = (buffers.get(line.id)?.duration ?? Math.max(2, line.text.split(/\s+/).length / 2.6)) / opts.pacing;
            if (t * seconds >= acc && t * seconds < acc + d) { caption = line.characterName ? `${line.characterName}: ${line.text}` : line.text; break; }
            acc += d;
          }
          drawScene(g, images[i], scene, t, opts.motion, W, H, caption || scene.title, opts.captionPreset);
          opts.onProgress?.((elapsedBefore + t * seconds) / total, `Scene ${scene.sceneNumber} of ${plan.length} — ${scene.title}`);
          if (t >= 1) resolve(); else requestAnimationFrame(tick);
        };
        tick();
      });
      elapsedBefore += seconds;
      if (opts.signal?.cancelled) throw new Error('Render cancelled.');
    }
  } finally {
    recorder.stop();
    await stopped;
    await audioCtx.close().catch(() => undefined);
  }
  const blob = new Blob(chunks, { type: picked.mimeType });
  if (!blob.size) throw new Error('Recording produced an empty file. Keep this tab in the foreground and retry.');
  return {
    blob, mimeType: picked.mimeType, extension: picked.extension,
    durationSeconds: Math.round((performance.now() - startedAt) / 1000), warnings,
  };
}

/** Free browser voice preview. Honest limit: Web Speech cannot be recorded into the video. */
export function previewBrowserVoice(text: string, pacing: number): boolean {
  if (typeof speechSynthesis === 'undefined') return false;
  speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.rate = Math.min(1.5, Math.max(0.75, pacing));
  const voice = speechSynthesis.getVoices().find((v) => v.lang.startsWith('en'));
  if (voice) utter.voice = voice;
  speechSynthesis.speak(utter);
  return true;
}
