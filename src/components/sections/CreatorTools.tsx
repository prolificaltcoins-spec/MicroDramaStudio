import { useMemo, useRef, useState } from 'react';
import {
  Wrench, Clapperboard, Image as ImageIcon, Sparkles, Captions, Package,
  Mic, Brain, Gauge, RefreshCw, Download, Copy, Check, AlertCircle,
} from 'lucide-react';
import { useProject } from '../../lib/projectContext';
import { aiGenerateHooks, aiGenerateSingleScene } from '../../lib/aiGeneration';
import {
  buildShotList, rankHooks, CAPTION_PRESETS, buildCoverDraft, buildSeriesMemory,
  seriesMemoryText, loadVoiceLibrary, saveVoiceLibrary, loadUsage, usageSummary,
  buildEpisodeBundle, downloadBlob,
} from '../../lib/studioFeatures';
import { NoProjectState } from './EpisodeStudio';
import { PacingMotionPanel } from './PacingMotionPanel';
import type { SectionId, VoiceCastEntry } from '../../types';

interface Props {
  onNavigate: (s: SectionId) => void;
  onCreateProject: () => void;
  goDashboard: () => void;
}

const btn = 'inline-flex items-center gap-2 h-9 px-3 rounded-md bg-white/[0.05] border border-white/[0.08] text-xs font-bold text-white/80 hover:text-white hover:bg-white/[0.09] transition-all disabled:opacity-50';
const card = 'rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5 space-y-3';

export function CreatorTools({ onCreateProject, goDashboard }: Props) {
  const ctx = useProject();
  const {
    project, story, episodes, characters, locations, scenes, animationPrompts,
    audioScripts, imagePrompts, characterVoices, setCharacterVoices, setScenes,
    providersState, reference, creatorTools, setCreatorTools, updateProjectConfig,
  } = ctx;
  const [episodeNumber, setEpisodeNumber] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [voiceLib, setVoiceLib] = useState<VoiceCastEntry[]>(() => loadVoiceLibrary());
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const episode = episodes.find((e) => e.number === episodeNumber) ?? null;
  const shots = useMemo(
    () => buildShotList(episodeNumber, scenes, characters, locations, animationPrompts, audioScripts),
    [episodeNumber, scenes, characters, locations, animationPrompts, audioScripts],
  );
  const usage = useMemo(() => usageSummary(loadUsage()), [busy]);
  const coverDraft = creatorTools.coverDrafts.find((d) => d.episodeNumber === episodeNumber) ?? null;

  if (!project) return <NoProjectState onCreateProject={onCreateProject} onGoDashboard={goDashboard} />;

  const copy = async (label: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(null), 1500);
  };

  const testHooks = async () => {
    setBusy('hooks'); setError(null);
    const result = await aiGenerateHooks(project, story, providersState);
    if (result.error) setError(result.error);
    else setCreatorTools({ hookCandidates: rankHooks(result.data) });
    setBusy(null);
  };

  const regenerateScene = async (sceneId: string) => {
    const current = scenes.find((s) => s.id === sceneId);
    if (!current || !story) return;
    setBusy(sceneId); setError(null);
    const neighbours = scenes.filter((s) => s.episodeNumber === current.episodeNumber && s.id !== sceneId);
    const result = await aiGenerateSingleScene(
      project, story, characters, locations,
      episodes.find((e) => e.number === current.episodeNumber) ?? null,
      current, neighbours, providersState, reference,
    );
    if (result.error) setError(result.error);
    else setScenes(scenes.map((s) => (s.id === sceneId ? result.data : s)));
    setBusy(null);
  };

  const makeCoverDraft = () => {
    const draft = buildCoverDraft(project, story, episode);
    setCreatorTools({
      coverDrafts: [...creatorTools.coverDrafts.filter((d) => d.episodeNumber !== episodeNumber), draft],
    });
  };

  const renderCover = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const W = 1080, H = 1920;
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d');
    if (!g) return;
    g.fillStyle = '#14101c'; g.fillRect(0, 0, W, H);
    const sceneWithImage = scenes.find((s) => s.episodeNumber === episodeNumber && s.imageSlot?.imageData);
    if (sceneWithImage?.imageSlot?.imageData) {
      const img = new Image();
      img.src = `data:${sceneWithImage.imageSlot.imageMimeType ?? 'image/png'};base64,${sceneWithImage.imageSlot.imageData}`;
      await img.decode().catch(() => undefined);
      const scale = Math.max(W / img.width, H / img.height);
      g.drawImage(img, (W - img.width * scale) / 2, (H - img.height * scale) / 2, img.width * scale, img.height * scale);
    }
    const grad = g.createLinearGradient(0, H * 0.55, 0, H);
    grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(0,0,0,0.88)');
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    g.textAlign = 'center'; g.fillStyle = '#ffffff';
    g.font = '900 92px Arial';
    const title = (coverDraft?.coverText ?? project.title.toUpperCase()).split(' ');
    const lines: string[] = [];
    let line = '';
    for (const w of title) { if ((line + ' ' + w).trim().length > 16) { lines.push(line.trim()); line = w; } else line += ' ' + w; }
    if (line.trim()) lines.push(line.trim());
    lines.forEach((l, i) => g.fillText(l, W / 2, H - 420 + i * 105));
    g.font = 'bold 54px Arial'; g.fillStyle = '#ffd166';
    g.fillText(`EPISODE ${episodeNumber}`, W / 2, H - 150);
    canvas.toBlob((blob) => { if (blob) downloadBlob(blob, `${project.title}-ep${episodeNumber}-cover.png`); }, 'image/png');
  };

  const exportBundle = () => {
    const blob = buildEpisodeBundle({
      project, episodeNumber, scenes, characters, locations, animationPrompts,
      audioScripts, imagePrompts, captionPreset: creatorTools.captionPreset, coverDraft,
      pacing: creatorTools.pacing, motionStyle: creatorTools.motionStyle,
    });
    downloadBlob(blob, `${project.title.replace(/\W+/g, '-')}-episode-${episodeNumber}-bundle.zip`);
  };

  const saveVoicesToLibrary = () => {
    const entries: VoiceCastEntry[] = characterVoices.map((v) => ({
      id: `cast-${v.characterName.toLowerCase().replace(/\W+/g, '-')}`,
      characterName: v.characterName, voice: v.voice, gender: v.gender, age: v.age,
      emotion: v.emotion, speed: v.speed,
      voiceStyle: characters.find((c) => c.id === v.characterId)?.voiceStyle ?? '',
      savedAt: new Date().toISOString(),
    }));
    const merged = [...voiceLib.filter((e) => !entries.some((n) => n.id === e.id)), ...entries];
    saveVoiceLibrary(merged); setVoiceLib(merged);
  };

  const applyVoiceLibrary = () => {
    setCharacterVoices(characterVoices.map((v) => {
      const saved = voiceLib.find((e) => e.characterName.toLowerCase() === v.characterName.toLowerCase());
      return saved ? { ...v, voice: saved.voice, gender: saved.gender, age: saved.age, emotion: saved.emotion, speed: saved.speed } : v;
    }));
  };

  const refreshMemory = () => setCreatorTools({
    seriesMemory: buildSeriesMemory(story, characters, episodes, locations),
  });

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-5 max-w-6xl mx-auto w-full">
      <div className="flex items-center gap-3">
        <Wrench className="text-primary" />
        <div>
          <h1 className="text-xl font-black text-white">Creator Tools</h1>
          <p className="text-xs text-white/50">Shot list, cover, hooks, captions, export, voices, memory and usage for “{project.title}”. Nothing here publishes anything.</p>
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

      {/* Pacing + motion style */}
      <PacingMotionPanel
        episodeNumber={episodeNumber}
        scriptItems={audioScripts.filter((a) => (a.episodeNumber ?? 1) === episodeNumber)}
      />

      {/* Shot list */}
      <section className={card}>
        <h2 className="flex items-center gap-2 text-sm font-black text-white"><Clapperboard size={16} /> Shot list — Episode {episodeNumber}</h2>
        {shots.length === 0
          ? <p className="text-xs text-white/50">No scenes yet for this episode. Generate scenes first, then plan shots here.</p>
          : (
            <div className="space-y-3">
              {shots.map((s) => (
                <article key={s.sceneId} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-wider text-primary">Shot {s.sceneNumber} · {s.durationSeconds}s · {s.camera}</p>
                      <h3 className="text-sm font-black text-white">{s.title}</h3>
                      <p className="text-[11px] text-white/50">{s.location} · {s.characters.join(', ') || 'No cast'} · {s.dialogueLines} dialogue lines · {s.hasImage ? 'Image ready' : 'No image'} · {s.hasAnimationPrompt ? 'Animation prompt ready' : 'No animation prompt'}</p>
                    </div>
                    <button className={btn} disabled={busy === s.sceneId} onClick={() => void regenerateScene(s.sceneId)}>
                      <RefreshCw size={12} /> {busy === s.sceneId ? 'Working…' : 'Regenerate scene'}</button>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-white/80"><span className="font-black text-white">Action: </span>{s.action}</p>
                  <p className="mt-2 rounded-lg bg-black/20 p-3 text-[11px] leading-relaxed text-white/60"><span className="font-black text-white/80">Prompt: </span>{s.prompt}</p>
                </article>
              ))}
              <p className="text-[11px] text-white/40">Total planned: {shots.reduce((n, s) => n + s.durationSeconds, 0)}s. Regenerating a scene replaces only that scene; its old image is cleared so it cannot mismatch.</p>
            </div>
          )}
      </section>

      {/* Cover + caption */}
      <section className={card}>
        <h2 className="flex items-center gap-2 text-sm font-black text-white"><ImageIcon size={16} /> Thumbnail / cover + caption draft</h2>
        <div className="flex flex-wrap gap-2">
          <button className={btn} onClick={makeCoverDraft}><Sparkles size={12} /> Draft cover text, caption & hashtags</button>
          <button className={btn} onClick={() => void renderCover()}><Download size={12} /> Render 1080×1920 cover PNG</button>
        </div>
        {coverDraft && (
          <div className="text-xs text-white/75 space-y-2">
            <p><span className="text-white/40">Cover text:</span> <b className="text-white">{coverDraft.coverText}</b></p>
            <pre className="whitespace-pre-wrap rounded-lg bg-black/30 p-3">{coverDraft.caption}{'\n\n'}{coverDraft.hashtags.join(' ')}</pre>
            <button className={btn} onClick={() => void copy('caption', `${coverDraft.caption}\n\n${coverDraft.hashtags.join(' ')}`)}>
              {copied === 'caption' ? <Check size={12} /> : <Copy size={12} />} Copy caption</button>
            <p className="text-[11px] text-white/40">Draft only — you approve the exact post before anything is published.</p>
          </div>
        )}
        <canvas ref={canvasRef} className="hidden" />
      </section>

      {/* Hook tester */}
      <section className={card}>
        <h2 className="flex items-center gap-2 text-sm font-black text-white"><Sparkles size={16} /> Hook tester</h2>
        <button className={btn} disabled={busy === 'hooks'} onClick={() => void testHooks()}>
          <Sparkles size={12} /> {busy === 'hooks' ? 'Generating…' : 'Generate & score 5 hooks'}</button>
        {creatorTools.hookCandidates.map((h) => (
          <div key={h.id} className="flex items-start gap-3 rounded-lg bg-black/25 p-3 text-xs">
            <span className="font-black text-primary text-base">{h.score}</span>
            <div className="flex-1">
              <p className="text-white font-bold">{h.text}</p>
              <p className="text-white/45">{h.angle} · {h.reasons.join(' · ')}</p>
            </div>
            <button className={btn} onClick={() => { setCreatorTools({ selectedHook: h.text }); updateProjectConfig({ hook: h.text }); }}>
              {creatorTools.selectedHook === h.text ? 'Selected ✓' : 'Use as hook'}</button>
          </div>
        ))}
        <p className="text-[11px] text-white/40">Scores are a local heuristic (length, question, dialogue, concrete stakes), not audience data. Real retention comes from publishing and measuring.</p>
      </section>

      {/* Captions + export */}
      <section className={card}>
        <h2 className="flex items-center gap-2 text-sm font-black text-white"><Captions size={16} /> Caption preset & episode export</h2>
        <div className="flex flex-wrap gap-2">
          {CAPTION_PRESETS.map((p) => (
            <button key={p.id} className={btn + (creatorTools.captionPreset === p.id ? ' border-primary text-primary' : '')}
              onClick={() => setCreatorTools({ captionPreset: p.id })} title={p.note}>{p.label}</button>
          ))}
        </div>
        <button className={btn} onClick={exportBundle}><Package size={12} /> Download Episode {episodeNumber} bundle (.zip)</button>
        <p className="text-[11px] text-white/40">Bundle: shot list, image/animation prompts, script, estimated-timing SRT + preset, render settings (motion style, voice speed, target duration), cover/caption draft, scene images and rendered audio lines in the project. Assemble the final video in Render Studio (free, in-browser) using these same pacing/motion settings.</p>
      </section>

      {/* Voice library + series memory */}
      <div className="grid md:grid-cols-2 gap-5">
        <section className={card}>
          <h2 className="flex items-center gap-2 text-sm font-black text-white"><Mic size={16} /> Character voice casting library</h2>
          <p className="text-xs text-white/55">{voiceLib.length} saved castings (kept across series on this device). Current project: {characterVoices.length} assignments.</p>
          <div className="flex flex-wrap gap-2">
            <button className={btn} disabled={!characterVoices.length} onClick={saveVoicesToLibrary}>Save current casting</button>
            <button className={btn} disabled={!voiceLib.length || !characterVoices.length} onClick={applyVoiceLibrary}>Apply saved voices by name</button>
          </div>
          {voiceLib.map((v) => <p key={v.id} className="text-xs text-white/65">{v.characterName} — {v.voice} ({v.emotion}, {v.speed}×)</p>)}
        </section>
        <section className={card}>
          <h2 className="flex items-center gap-2 text-sm font-black text-white"><Brain size={16} /> Series memory</h2>
          <button className={btn} onClick={refreshMemory}><RefreshCw size={12} /> Refresh from story, cast & episodes</button>
          {creatorTools.seriesMemory
            ? <>
                <pre className="whitespace-pre-wrap text-[11px] text-white/65 rounded-lg bg-black/30 p-3 max-h-56 overflow-y-auto">{seriesMemoryText(creatorTools.seriesMemory)}</pre>
                <button className={btn} onClick={() => void copy('memory', seriesMemoryText(creatorTools.seriesMemory!))}>
                  {copied === 'memory' ? <Check size={12} /> : <Copy size={12} />} Copy memory block</button>
              </>
            : <p className="text-xs text-white/50">Not built yet for this project.</p>}
        </section>
      </div>

      {/* Usage meter */}
      <section className={card}>
        <h2 className="flex items-center gap-2 text-sm font-black text-white"><Gauge size={16} /> Provider usage meter</h2>
        {usage.length === 0
          ? <p className="text-xs text-white/50">No generations recorded on this device yet. Counts start from now; provider quotas themselves live on each provider's dashboard.</p>
          : usage.map((u) => (
            <p key={`${u.providerId}-${u.capability}`} className="text-xs text-white/70">
              <b className="text-white">{u.providerId}</b> · {u.capability}: {u.today} today, {u.week} this week{u.failures ? `, ${u.failures} failures` : ''}
            </p>
          ))}
        <p className="text-[11px] text-white/40">Local request counts only — free-tier limits (e.g. Cloudflare daily neurons, Gemini rate limits) are enforced provider-side and are not guessed here.</p>
      </section>
    </div>
  );
}
