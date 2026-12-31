import { useMemo, useRef, useState } from 'react';
import { Clapperboard, Download, Play, Square, AlertCircle, CheckCircle2, Volume2 } from 'lucide-react';
import { useProject } from '../../lib/projectContext';
import { CAPTION_PRESETS, downloadBlob, parseDurationSeconds } from '../../lib/studioFeatures';
import { renderEpisodeVideo, previewBrowserVoice, pickRecorderMime } from '../../lib/renderStudio';
import { NoProjectState } from './EpisodeStudio';
import { DEFAULT_PACING, type MotionStyleId, type SectionId } from '../../types';

interface Props {
  onNavigate: (s: SectionId) => void;
  onCreateProject: () => void;
  goDashboard: () => void;
}
const btn = 'inline-flex items-center gap-2 h-9 px-3 rounded-md bg-white/[0.05] border border-white/[0.08] text-xs font-bold text-white/80 hover:text-white hover:bg-white/[0.09] transition-all disabled:opacity-50';
const card = 'rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5 space-y-3';
const MOTIONS: { id: MotionStyleId; label: string; note: string }[] = [
  { id: 'zoom', label: 'Zoom', note: 'Slow push-in on each scene image' },
  { id: 'pan', label: 'Pan', note: 'Sideways drift across the frame' },
  { id: 'parallax', label: 'Parallax', note: 'Blurred backdrop + sharp foreground move at different speeds (fake depth)' },
  { id: 'cinematic', label: 'Cinematic', note: 'Push + drift + vignette, film feel' },
];

export function RenderStudio({ onCreateProject, goDashboard }: Props) {
  const { project, episodes, scenes, audioScripts, creatorTools, setCreatorTools } = useProject();
  const [episodeNumber, setEpisodeNumber] = useState(1);
  // Unified settings: pacing + motion live in creatorTools (shared with
  // Audio Studio / Creator Tools PacingMotionPanel), not local state.
  const pacing = creatorTools.pacing?.voiceSpeed ?? DEFAULT_PACING.voiceSpeed;
  const motion: MotionStyleId = creatorTools.motionStyle ?? 'parallax';
  const setPacing = (voiceSpeed: number) => setCreatorTools({
    pacing: { ...(creatorTools.pacing ?? DEFAULT_PACING), voiceSpeed },
  });
  const setMotion = (motionStyle: MotionStyleId) => setCreatorTools({ motionStyle });
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ url: string; name: string; seconds: number; warnings: string[] } | null>(null);
  const cancelRef = useRef({ cancelled: false });

  const epScenes = useMemo(
    () => scenes.filter((s) => s.episodeNumber === episodeNumber),
    [scenes, episodeNumber],
  );
  const epAudio = useMemo(
    () => audioScripts.filter((a) => (a.episodeNumber ?? 1) === episodeNumber),
    [audioScripts, episodeNumber],
  );
  const plannedSeconds = epScenes.reduce((n, s) => n + Math.max(3, parseDurationSeconds(s.duration) || 10), 0);
  const imagesReady = epScenes.filter((s) => s.imageSlot?.imageData).length;
  const voicesReady = epAudio.filter((a) => a.audioData).length;
  const recorder = pickRecorderMime();

  if (!project) return <NoProjectState onCreateProject={onCreateProject} onGoDashboard={goDashboard} />;

  const render = async () => {
    setBusy(true); setError(null); setResult(null); setProgress(0);
    cancelRef.current = { cancelled: false };
    try {
      const out = await renderEpisodeVideo(scenes, audioScripts, {
        episodeNumber, pacing, motion, captionPreset: creatorTools.captionPreset,
        signal: cancelRef.current,
        onProgress: (f, label) => { setProgress(f); setProgressLabel(label); },
      });
      const name = `${project.title.replace(/\W+/g, '-')}-episode-${episodeNumber}.${out.extension}`;
      setResult({ url: URL.createObjectURL(out.blob), name, seconds: out.durationSeconds, warnings: out.warnings });
      downloadBlob(out.blob, name);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Render failed for an unknown reason.');
    } finally { setBusy(false); }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-5 max-w-4xl mx-auto w-full">
      <div className="flex items-center gap-3">
        <Clapperboard className="text-primary" />
        <div>
          <h1 className="text-xl font-black text-white">Render Studio</h1>
          <p className="text-xs text-white/50">
            Assembles scene images + rendered voices + captions into a downloadable vertical video,
            free, inside your browser. Nothing is published — you approve the exact post later.
          </p>
        </div>
        <select value={episodeNumber} onChange={(e) => setEpisodeNumber(Number(e.target.value))}
          className="ml-auto bg-white/[0.05] border border-white/[0.1] rounded-md h-9 px-2 text-xs font-bold text-white">
          {(episodes.length ? episodes : [{ number: 1 }]).map((e) => (
            <option key={e.number} value={e.number} className="bg-neutral-900">Episode {e.number}</option>
          ))}
        </select>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          <AlertCircle size={14} /> {error}
        </div>
      )}

      <section className={card}>
        <h2 className="text-sm font-black text-white">Readiness — Episode {episodeNumber}</h2>
        <p className="text-xs text-white/65">
          Scenes: {epScenes.length} · Images ready: {imagesReady}/{epScenes.length} ·
          Voice lines rendered: {voicesReady}/{epAudio.length} ·
          Planned length at 1.0×: ~{plannedSeconds}s · Output: 720×1280 {recorder ? recorder.extension.toUpperCase() : '(recording unsupported in this browser)'}
        </p>
        {imagesReady < epScenes.length && (
          <p className="text-xs text-amber-200/90">⚠ Scenes without images render as title cards. Generate scene images in Image Studio first.</p>
        )}
        {voicesReady < epAudio.length && (
          <p className="text-xs text-amber-200/90">⚠ Unrendered voice lines are silent caption beats. Render voices in Audio Studio first (free chain below).</p>
        )}
      </section>

      <section className={card}>
        <h2 className="text-sm font-black text-white">Pacing — how fast it plays</h2>
        <div className="flex items-center gap-4">
          <span className="text-xs text-white/50">0.75× slower</span>
          <input type="range" min={0.75} max={1.5} step={0.05} value={pacing}
            onChange={(e) => setPacing(Number(e.target.value))} className="flex-1 accent-current" />
          <span className="text-xs text-white/50">1.5× faster</span>
          <b className="text-white text-sm w-14 text-right">{pacing.toFixed(2)}×</b>
        </div>
        <p className="text-[11px] text-white/40">
          Scales scene time and voice speed together. Estimated length: ~{Math.round(plannedSeconds / pacing)}s.
          If dialogue feels rushed, lower pacing — or trim the script; speeding voices past ~1.15× sounds unnatural.
        </p>
        <button className={btn} onClick={() => previewBrowserVoice(
          epAudio[0]?.text ?? 'Sign the divorce. Then get out of my company.', pacing)}>
          <Volume2 size={12} /> Preview pacing with free browser voice
        </button>
        <p className="text-[11px] text-white/40">
          Browser voice is preview-only: browsers do not let websites record it into a video.
          For voices inside the render, use the free Audio Studio chain — Gemini TTS first,
          Cloudflare MeloTTS fallback (free Workers AI allowance, no billing account):
          Settings → AI Providers → AUDIO → add Cloudflare, model <code>@cf/myshell-ai/melotts</code>,
          secret <code>CLOUDFLARE_API_TOKEN</code> + your Cloudflare account ID. No Google/AWS billing needed.
        </p>
      </section>

      <section className={card}>
        <h2 className="text-sm font-black text-white">Motion style</h2>
        <div className="flex flex-wrap gap-2">
          {MOTIONS.map((m) => (
            <button key={m.id} title={m.note}
              className={btn + (motion === m.id ? ' border-primary text-primary' : '')}
              onClick={() => setMotion(m.id)}>{m.label}</button>
          ))}
        </div>
        <p className="text-[11px] text-white/40">{MOTIONS.find((m) => m.id === motion)?.note}. True character movement needs a video model (Agnes image-to-video when it returns); this is camera motion on stills.</p>
        <h2 className="text-sm font-black text-white pt-2">Caption preset</h2>
        <div className="flex flex-wrap gap-2">
          {CAPTION_PRESETS.map((p) => (
            <button key={p.id} title={p.note}
              className={btn + (creatorTools.captionPreset === p.id ? ' border-primary text-primary' : '')}
              onClick={() => setCreatorTools({ captionPreset: p.id })}>{p.label}</button>
          ))}
        </div>
      </section>

      <section className={card}>
        <div className="flex flex-wrap gap-2">
          <button className={btn} disabled={busy || !epScenes.length || !recorder} onClick={() => void render()}>
            <Play size={12} /> {busy ? 'Rendering…' : `Render Episode ${episodeNumber} video`}
          </button>
          {busy && (
            <button className={btn} onClick={() => { cancelRef.current.cancelled = true; }}>
              <Square size={12} /> Cancel
            </button>
          )}
        </div>
        {busy && (
          <>
            <div className="h-2 rounded-full bg-white/[0.07] overflow-hidden">
              <div className="h-full bg-primary transition-all" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <p className="text-xs text-white/60">{Math.round(progress * 100)}% — {progressLabel}. Rendering runs in real time; keep this tab in front.</p>
          </>
        )}
        {result && (
          <div className="space-y-2">
            <p className="flex items-center gap-2 text-xs text-emerald-200">
              <CheckCircle2 size={14} /> Rendered {result.seconds}s — download started ({result.name}).
            </p>
            {result.warnings.map((w) => <p key={w} className="text-xs text-amber-200/90">⚠ {w}</p>)}
            <video src={result.url} controls className="w-56 rounded-xl border border-white/10" />
            <a className={btn} href={result.url} download={result.name}><Download size={12} /> Download again</a>
          </div>
        )}
        <p className="text-[11px] text-white/40">
          Honest limits: render happens on your device in real time; output is WebM on some browsers
          (MP4 where supported) — TikTok/YouTube/Instagram accept WebM uploads, or convert free in CapCut.
          This replaces external assembly; it does not publish anything.
        </p>
      </section>
    </div>
  );
}
