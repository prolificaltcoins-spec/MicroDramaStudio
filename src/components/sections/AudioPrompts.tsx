import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { Sparkles, RefreshCw, AlertCircle, AlertTriangle, Volume2, Waves, Loader2, FileAudio, Check, Clapperboard } from 'lucide-react';
import { StageHeader } from '../ui/StageHeader';
import { Button } from '../ui/Button';
import { StageTracker } from '../ui/StageTracker';
import { EmptyState, MissingStory, NoProjectState } from './EpisodeStudio';
import { ACCENTS, VOICES } from '@/lib/generation';
import { aiGenerateAudioScripts, aiGenerateAudio, isAIAvailable } from '@/lib/aiGeneration';
import { stripTtsBanner, exportAudioScriptSet } from '@/lib/promptExport';
import { PromptInspector } from '../ui/PromptInspector';
import { useProject } from '@/lib/projectContext';
import {
  combineAudioSegments, downloadBase64Audio, extractWaveform,
  type ExportProgress, type AudioSegment,
} from '@/lib/audioExport';
import { AudioEpisodeRail, type EpisodeNavItem } from './audio/AudioEpisodeRail';
import { AudioEpisodeScript } from './audio/AudioEpisodeScript';
import { AudioVoicePanel } from './audio/AudioVoicePanel';
import { AudioPlayerBar } from './audio/AudioPlayerBar';
import { PacingMotionPanel } from './PacingMotionPanel';
import { clampVoiceSpeed } from '@/lib/studioFeatures';
import type {
  SectionId, ProductionStage, VoiceGender, VoiceAge, VoiceEmotion,
  CharacterVoiceAssignment, VoiceSettings, AudioScriptItem,
} from '@/types';

interface Props {
  stages: ProductionStage[];
  onNavigate: (section: SectionId) => void;
  onBack: () => void;
  onApprove: () => void;
  onCreateProject: () => void;
  goDashboard: () => void;
}

const EPISODE_TITLE_PREFIX = /^Episode \d+ — /;

// Exact-label match with numeric scene parsing — "EP1 · SC1" must NOT match
// "EP1 · SC10" the way a plain startsWith() would.
function sceneLabelMatches(label: string, epNumber: number, sceneNumber: number): boolean {
  const m = label.match(/EP\s*(\d+)\D+SC\s*(\d+)/i);
  return !!m && Number(m[1]) === epNumber && Number(m[2]) === sceneNumber;
}

function buildSceneMap(items: AudioScriptItem[]): Map<string, AudioScriptItem[]> {
  const map = new Map<string, AudioScriptItem[]>();
  for (const a of items) {
    if (!map.has(a.sceneLabel)) map.set(a.sceneLabel, []);
    map.get(a.sceneLabel)!.push(a);
  }
  return map;
}

export function AudioPrompts({ stages, onNavigate, onBack, onApprove, onCreateProject, goDashboard }: Props) {
  const {
    project, story, episodes, scenes, characters,
    audioScripts, setAudioScripts, updateAudioScript,
    voiceSettings, setVoiceSettings, characterVoices, setCharacterVoices,
    approvals, providersState, reference, creatorTools, setCreatorTools,
  } = useProject();

  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [usedAI, setUsedAI] = useState(false);
  const [audioLoading, setAudioLoading] = useState<Set<string>>(new Set());
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ current: 0, total: 0 });
  const [exportLoading, setExportLoading] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [selectedNavId, setSelectedNavId] = useState<string | null>(null);
  // Start from the project's saved pacing speed (falling back to narrator speed).
  const [globalSpeed, setGlobalSpeed] = useState(() =>
    clampVoiceSpeed(creatorTools.pacing?.voiceSpeed ?? voiceSettings.speed));

  const [playerItem, setPlayerItem] = useState<AudioScriptItem | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [waveform, setWaveform] = useState<number[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const audioAI = isAIAvailable(providersState, 'audio');
  const textAI = isAIAvailable(providersState, 'text');

  const isRecap = project?.format === 'recap';
  const accents = ACCENTS[voiceSettings.language] || [];
  const narratorVoices = VOICES[voiceSettings.gender];

  const episodeMap = useMemo(() => {
    const map = new Map<number, AudioScriptItem[]>();
    for (const a of audioScripts) {
      const ep = a.episodeNumber ?? 1;
      if (!map.has(ep)) map.set(ep, []);
      map.get(ep)!.push(a);
    }
    return new Map([...map.entries()].sort((x, y) => x[0] - y[0]));
  }, [audioScripts]);

  const navItems = useMemo<EpisodeNavItem[]>(() => [...episodeMap.entries()].map(([epNum, items]) => ({
    id: `ep-${epNum}`,
    episodeNumber: epNum,
    label: `Episode ${epNum}`,
    sublabel: items[0].sceneLabel.replace(EPISODE_TITLE_PREFIX, ''),
    hasAudio: items.some((a) => a.audioData),
    isRendering: items.some((a) => audioLoading.has(a.id)),
    hasError: items.some((a) => a.audioError),
    segmentCount: items.length,
    renderedCount: items.filter((a) => a.audioData).length,
  })), [episodeMap, audioLoading]);

  useEffect(() => {
    if (navItems.length > 0 && !navItems.find((n) => n.id === selectedNavId)) {
      setSelectedNavId(navItems[0].id);
    }
  }, [navItems, selectedNavId]);

  const selectedEpNum = selectedNavId?.startsWith('ep-') ? parseInt(selectedNavId.slice(3), 10) : null;
  const selectedItems = useMemo(() => (selectedEpNum !== null ? episodeMap.get(selectedEpNum) ?? [] : []), [episodeMap, selectedEpNum]);
  const selectedSceneMap = useMemo(() => buildSceneMap(selectedItems), [selectedItems]);
  const selectedEpisodeTitle = selectedItems[0]?.sceneLabel.replace(EPISODE_TITLE_PREFIX, '') ?? '';

  const generateAll = async () => {
    if (!project || !story) return;
    setBusy(true); setAiError(null);
    try {
      const result = await aiGenerateAudioScripts(project, story, episodes, scenes, characters, providersState, reference);
      if (result.error) {
        // Keep existing scripts — never wipe generated work because a provider failed.
        setAiError(result.error);
        setUsedAI(false);
        return;
      }
      setAudioScripts(result.data); setUsedAI(result.usedAI);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : String(e));
      setUsedAI(false);
    } finally { setBusy(false); }
  };

  // Regenerates ONE script line by asking the provider to rewrite just that
  // scene's script — other scripts, including rendered ones, are untouched.
  const regenerateOne = async (id: string) => {
    if (!project || !story) return;
    const item = audioScripts.find((a) => a.id === id);
    if (!item) return;
    setBusy(true);
    setAiError(null);
    try {
      const result = await aiGenerateAudioScripts(project, story, episodes, scenes, characters, providersState, reference);
      if (result.error) { setAiError(result.error); return; }
      const currentIndex = audioScripts.findIndex((a) => a.id === id);
      const src = result.data.find((a) => a.sceneLabel === item.sceneLabel && a.characterRef === item.characterRef)
        ?? result.data.find((a) => a.id === id)
        ?? result.data[currentIndex];
      if (!src) {
        setAiError(`The AI returned no replacement for "${item.sceneLabel}". Try Regenerate Script instead.`);
        return;
      }
      updateAudioScript(id, { ...src, id, status: 'draft', audioData: undefined, audioMimeType: undefined, audioError: undefined });
      setUsedAI(result.usedAI);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const copyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const formatScriptBlock = (a: AudioScriptItem) => `[${a.sceneLabel}${a.characterName ? ` — ${a.characterName}` : ''}]\n${stripTtsBanner(a.text)}`;

  const copyFullScript = () => copyText(audioScripts.map(formatScriptBlock).join('\n\n'), 'full');

  const copyEpisodeScript = (epNum: number) => {
    const text = (episodeMap.get(epNum) ?? []).map(formatScriptBlock).join('\n\n');
    copyText(text, `ep-${epNum}`);
  };

  const copySceneScript = (sceneLabel: string, epNum: number) => {
    const text = (episodeMap.get(epNum) ?? []).filter((a) => a.sceneLabel === sceneLabel)
      .map((a) => `${a.characterName ? `${a.characterName}: ` : ''}${stripTtsBanner(a.text)}`).join('\n\n');
    copyText(text, `scene-${sceneLabel}`);
  };

  const voiceForItem = (item: AudioScriptItem): VoiceSettings => {
    const cv = item.characterRef ? characterVoices.find((c) => c.characterId === item.characterRef) : undefined;
    return cv
      ? { ...voiceSettings, gender: cv.gender, age: cv.age, voice: cv.voice, emotion: cv.emotion, speed: cv.speed ?? globalSpeed }
      : voiceSettings;
  };

  const renderAudioFor = async (id: string, voice: VoiceSettings): Promise<boolean> => {
    setAudioLoading((prev) => new Set(prev).add(id));
    try {
      const item = audioScripts.find((a) => a.id === id);
      if (!item) return false;
      const result = await aiGenerateAudio(item.text, voice, providersState);
      if (result && result.audioData) {
        updateAudioScript(id, { status: 'rendered', audioData: result.audioData, audioMimeType: result.mimeType, audioProviderId: result.providerId, audioModel: result.model, audioError: undefined });
        return true;
      } else if (result?.error) {
        updateAudioScript(id, { audioError: result.error });
      }
      return false;
    } catch (e) {
      updateAudioScript(id, { audioError: e instanceof Error ? e.message : String(e) });
      return false;
    } finally {
      setAudioLoading((prev) => { const n = new Set(prev); n.delete(id); return n; });
    }
  };

  const renderLine = (id: string) => {
    const item = audioScripts.find((a) => a.id === id);
    if (item) renderAudioFor(id, voiceForItem(item));
  };

  const generateBulkAudio = async (items: AudioScriptItem[]) => {
    if (!audioAI) return;
    setBulkLoading(true);
    const pending = items.filter((a) => !a.audioData);
    setBulkProgress({ current: 0, total: pending.length });
    for (let i = 0; i < pending.length; i++) {
      await renderAudioFor(pending[i].id, voiceForItem(pending[i]));
      setBulkProgress({ current: i + 1, total: pending.length });
    }
    setBulkLoading(false);
  };

  const downloadSceneAudio = (id: string, label?: string) => {
    const item = audioScripts.find((a) => a.id === id);
    if (!item?.audioData || !project) return;
    downloadBase64Audio(item.audioData, item.audioMimeType ?? 'audio/mp3', label ?? `${project.title}-${id}`);
  };

  const downloadCombinedAudio = async (segments: AudioSegment[], filename: string, exportId: string) => {
    if (segments.length === 0) return;
    setExportLoading(exportId); setExportProgress(null);
    try {
      if (segments.length === 1) {
        downloadBase64Audio(segments[0].base64, segments[0].mimeType, filename);
      } else {
        const result = await combineAudioSegments(segments, (p) => setExportProgress(p));
        if (result.error) { setAiError(result.error); }
        else if (result.base64) { downloadBase64Audio(result.base64, result.mimeType, filename); }
      }
    } catch (e) { setAiError(e instanceof Error ? e.message : String(e)); }
    finally { setExportLoading(null); setExportProgress(null); }
  };

  const toSegments = (items: AudioScriptItem[]): AudioSegment[] =>
    items.filter((a) => a.audioData).map((a) => ({ id: a.id, base64: a.audioData!, mimeType: a.audioMimeType ?? 'audio/mp3' }));

  const downloadEpisodeAudio = (epNum: number) => {
    if (!project) return;
    downloadCombinedAudio(toSegments(episodeMap.get(epNum) ?? []), `${project.title}-Episode-${epNum}`, `ep-${epNum}`);
  };

  const downloadFullAudio = () => {
    if (!project) return;
    downloadCombinedAudio(toSegments(audioScripts), `${project.title}-Complete-Audio`, 'full');
  };

  const initCharVoices = () => {
    const existing = new Set(characterVoices.map((cv) => cv.characterId));
    const newOnes = characters.filter((c) => !existing.has(c.id)).map((c) => ({
      characterId: c.id, characterName: c.name,
      gender: 'neutral' as VoiceGender, age: 'young-adult' as VoiceAge,
      voice: VOICES.neutral[0], emotion: 'calm' as VoiceEmotion, speed: globalSpeed,
    }));
    if (newOnes.length > 0) setCharacterVoices([...characterVoices, ...newOnes]);
  };

  const updateCharVoice = (charId: string, patch: Partial<CharacterVoiceAssignment>) => {
    setCharacterVoices(characterVoices.map((cv) => (cv.characterId === charId ? { ...cv, ...patch } : cv)));
  };

  const applyGlobalSpeed = (speed: number) => {
    setGlobalSpeed(speed);
    setVoiceSettings({ speed });
    setCharacterVoices(characterVoices.map((cv) => ({ ...cv, speed })));
    // Keep the saved pacing speed in step (pacing range is 0.75–1.5×).
    setCreatorTools({
      pacing: {
        voiceSpeed: clampVoiceSpeed(speed),
        targetDurationSeconds: creatorTools.pacing?.targetDurationSeconds ?? 90,
      },
    });
  };

  const playItem = useCallback(async (item: AudioScriptItem) => {
    if (!item.audioData) return;
    setPlayerItem(item); setIsPlaying(true); setCurrentTime(0);
    extractWaveform(item.audioData, item.audioMimeType ?? 'audio/mp3', 80).then(setWaveform);
  }, []);

  const togglePlay = useCallback(() => {
    if (!audioRef.current) return;
    if (isPlaying) { audioRef.current.pause(); setIsPlaying(false); }
    else { audioRef.current.play(); setIsPlaying(true); }
  }, [isPlaying]);

  const stopPlayback = useCallback(() => {
    if (audioRef.current) audioRef.current.pause();
    setIsPlaying(false); setPlayerItem(null); setCurrentTime(0); setWaveform([]);
  }, []);

  const seek = useCallback((time: number) => {
    if (audioRef.current) audioRef.current.currentTime = time;
    setCurrentTime(time);
  }, []);

  if (!project) return <NoProjectState onCreateProject={onCreateProject} onGoDashboard={goDashboard} />;
  if (!story) return <MissingStory onBack={onBack} />;

  const renderedCount = audioScripts.filter((a) => a.audioData).length;
  const totalCount = audioScripts.length;
  const progressPct = totalCount > 0 ? (renderedCount / totalCount) * 100 : 0;
  const exportingFull = exportLoading === 'full';

  // Scene-level completion: which approved scenes have no script yet.
  // Recap scripts are narrator-only ("Recap · Part N"), not scene-keyed, so a
  // complete recap script legitimately has no per-scene labels.
  const missingScenes = isRecap
    ? []
    : scenes.filter((sc) =>
        !audioScripts.some((a) => sceneLabelMatches(a.sceneLabel, sc.episodeNumber, sc.sceneNumber))
      );

  return (
    <div className="flex min-h-full flex-col animate-fade-in-up">
      <div className="mx-auto w-full max-w-[1320px] flex-1 space-y-8 px-6 py-6 md:px-8 md:py-8">
        <div className="space-y-6">
          <StageTracker stages={stages} currentStage="audio" onNavigate={onNavigate} />
          <StageHeader
            title={isRecap ? 'Narration Studio' : 'Character Voice Studio'}
            subtitle={isRecap
              ? 'Narrator-led recap, organised by episode. No character dialogue.'
              : 'Character dialogue, organised by episode, scene and speaker.'}
            onBack={onBack}
            backLabel="Back"
            onApprove={audioScripts.length > 0 ? onApprove : undefined}
          >
            <Button variant="primary" onClick={generateAll} disabled={busy}>
              {busy ? <RefreshCw size={12} className="animate-spin" /> : <Sparkles size={12} />}
              {audioScripts.length > 0 ? 'Regenerate Script' : isRecap ? 'Generate Narration' : 'Generate Scripts'}
            </Button>
          </StageHeader>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-[11px] font-bold text-white/70">
            {['1 · Select voice','2 · Generate script','3 · Approve script','4 · Render & play','5 · Download episode'].map((t) => <div key={t} className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 py-2">{t}</div>)}
          </div>
          {isRecap && audioScripts.length > 0 && <p className="text-xs text-secondary">Review the revised recap script below and edit/approve it before rendering voice — the voice reads exactly these approved lines.</p>}
          {audioScripts.length > 0 && (
            <div className="flex flex-col gap-4 rounded-2xl border border-white/[0.06] bg-white/[0.015] px-5 py-4 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-secondary">
                <span className="flex items-center gap-2">
                  <Clapperboard size={13} className="text-primary" />
                  <span className="font-bold text-white">{project.title}</span>
                </span>
                <span className="text-muted">·</span>
                <span className="text-[10px] font-black uppercase tracking-wider">{isRecap ? 'Recap Drama' : 'Dialogue Drama'}</span>
                <span className="text-muted">·</span>
                <span className="tabular-nums">{episodeMap.size} episodes · {project.durationPerEpisode} min each</span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex w-44 items-center gap-3">
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/5">
                    <div className="h-full bg-primary transition-all duration-500" style={{ width: `${progressPct}%` }} />
                  </div>
                  <span className="whitespace-nowrap text-[10px] font-bold tabular-nums text-secondary">{renderedCount}/{totalCount}</span>
                </div>
                {audioAI && renderedCount < totalCount && (
                  <Button variant="secondary" size="sm" onClick={() => generateBulkAudio(audioScripts)} disabled={bulkLoading}>
                    {bulkLoading ? <Loader2 size={11} className="animate-spin" /> : <Waves size={11} />}
                    {bulkLoading ? `Rendering ${bulkProgress.current}/${bulkProgress.total}` : 'Render All Audio'}
                  </Button>
                )}
                {audioAI && renderedCount > 0 && (
                  <Button variant="success" size="sm" onClick={downloadFullAudio} disabled={exportingFull}>
                    {exportingFull ? <Loader2 size={11} className="animate-spin" /> : <FileAudio size={11} />}
                    {exportingFull ? (exportProgress ? `${exportProgress.phase} ${exportProgress.current}/${exportProgress.total}` : 'Exporting…') : 'Download Complete Audio'}
                  </Button>
                )}
              </div>
            </div>
          )}

          {usedAI && !aiError && !busy && (
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-success"><Check size={12} /> Scripts generated via AI provider</div>
          )}
          {aiError && !busy && (
            <div className="p-3 rounded-xl border border-danger/25 bg-danger/5 flex items-start justify-between gap-3">
              <p className="text-xs text-danger font-bold flex items-start gap-1.5"><AlertCircle size={12} className="shrink-0 mt-0.5" /> {aiError}</p>
              <button onClick={() => void generateAll()} className="text-xs font-bold text-primary underline shrink-0">Retry</button>
            </div>
          )}
          {!textAI && (
            <div className="p-3 rounded-xl border border-warning/25 bg-warning/5">
              <p className="text-xs text-warning font-bold flex items-center gap-1.5"><AlertTriangle size={12} /> No text provider is configured. Script generation needs a text provider — open Settings → Providers. Audio rendering stays unavailable until a TTS provider is configured.</p>
            </div>
          )}
          {!audioAI && audioScripts.length > 0 && (
            <div className="p-3 rounded-xl border border-white/[0.06] bg-white/[0.02]">
              <p className="text-xs text-secondary flex items-center gap-1.5"><AlertTriangle size={12} /> No TTS (audio) provider is configured — scripts can be generated, copied and exported as text, but audio rendering is unavailable. Configure an audio provider in Settings → Providers to render narration or dialogue.</p>
            </div>
          )}

          {audioScripts.length > 0 && missingScenes.length > 0 && (
            <div className="p-3 rounded-xl border border-warning/25 bg-warning/5">
              <p className="text-xs text-warning font-bold flex items-center gap-1.5"><AlertTriangle size={12} /> {missingScenes.length} of {scenes.length} approved scenes have no script yet. Use Regenerate Script to complete the missing {isRecap ? 'narration' : 'dialogue'}.</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {missingScenes.slice(0, 12).map((sc) => (
                  <span key={sc.id} className="text-[10px] font-bold text-warning/80 bg-warning/5 border border-warning/15 rounded px-1.5 py-0.5">EP{sc.episodeNumber} SC{sc.sceneNumber}</span>
                ))}
                {missingScenes.length > 12 && <span className="text-[10px] font-bold text-warning/60 px-1.5 py-0.5">+{missingScenes.length - 12} more</span>}
              </div>
            </div>
          )}
          {audioScripts.length > 0 && missingScenes.length === 0 && !busy && (
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-success"><Check size={12} /> Every approved scene has a script ({audioScripts.length} lines across {episodeMap.size} episodes).</div>
          )}
        </div>

        <PacingMotionPanel
          episodeNumber={selectedEpNum ?? 1}
          scriptItems={selectedItems}
          onSpeedChange={setGlobalSpeed}
        />

        {audioScripts.length === 0 ? (
          <EmptyState message={isRecap
            ? 'No narration script yet. Generate the full narrator script covering every episode.'
            : 'No dialogue scripts yet. Generate episode-by-episode dialogue scripts for all characters.'}
            onGenerate={generateAll} busy={busy} />
        ) : (
          <div className="grid gap-8 xl:grid-cols-[240px_minmax(0,1fr)_340px]">
            <div className="order-1">
              <AudioEpisodeRail items={navItems} selectedId={selectedNavId} onSelect={setSelectedNavId}
                onCopyFullScript={copyFullScript} copied={copiedId === 'full'} />
            </div>

            <div className="order-2 min-w-0">
              {selectedEpNum !== null && (
                <AudioEpisodeScript epNum={selectedEpNum} title={selectedEpisodeTitle} sceneMap={selectedSceneMap}
                  copiedId={copiedId} audioLoading={audioLoading} audioAI={audioAI}
                  bulkLoading={bulkLoading} bulkProgress={bulkProgress}
                  onGenerateEpisodeAudio={(n) => generateBulkAudio(episodeMap.get(n) ?? [])}
                  onCopyEpisodeScript={copyEpisodeScript} onCopySceneScript={copySceneScript}
                  onRegenerateOne={regenerateOne} onRenderAudio={renderLine}
                  onDownloadSceneAudio={downloadSceneAudio} onDownloadEpisodeAudio={downloadEpisodeAudio}
                  onPlay={playItem} isPlaying={isPlaying} playerItemId={playerItem?.id ?? null}
                  onTogglePlay={togglePlay} projectTitle={project.title}
                  exportLoading={exportLoading} exportProgress={exportProgress} />
              )}
              {selectedItems.length > 0 && (
                <div className="mt-4">
                </div>
              )}
            </div>

            <div className="order-3">
              <AudioVoicePanel
                isRecap={!!isRecap} voiceSettings={voiceSettings} setVoiceSettings={setVoiceSettings}
                accents={accents} narratorVoices={narratorVoices}
                characters={characters} characterVoices={characterVoices}
                initCharVoices={initCharVoices} updateCharVoice={updateCharVoice}
                globalSpeed={globalSpeed} applyGlobalSpeed={applyGlobalSpeed}
                audioAI={audioAI} />
            </div>
          </div>
        )}

        {!audioAI && audioScripts.length === 0 && (
          <div className="flex items-start gap-3 rounded-xl border border-warning/20 bg-warning/5 p-4">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warning" />
            <div>
              <div className="mb-1 text-xs font-black uppercase tracking-wider text-warning">Audio rendering not connected</div>
              <p className="text-xs leading-relaxed text-secondary">
                Scripts, editing and copying work now. Voice rendering requires an audio provider in Settings. {textAI ? 'Text generation uses your configured AI text provider.' : 'Configure a text provider in Settings to generate scripts.'}
              </p>
            </div>
          </div>
        )}

        {approvals.audio && (
          <div className="flex items-center gap-2 text-xs font-bold text-success"><Volume2 size={12} /> Audio stage approved.</div>
        )}
      </div>

      {playerItem && playerItem.audioData && (
        <AudioPlayerBar item={playerItem} isPlaying={isPlaying} currentTime={currentTime}
          duration={duration} waveform={waveform} audioRef={audioRef}
          onTogglePlay={togglePlay} onStop={stopPlayback} onSeek={seek}
          onDownload={() => downloadSceneAudio(playerItem.id, `${project.title}-${playerItem.sceneLabel.replace(/[^a-z0-9]/gi, '-')}`)}
          onTimeUpdate={() => { if (audioRef.current) setCurrentTime(audioRef.current.currentTime); }}
          onLoadedMetadata={() => { if (audioRef.current) setDuration(audioRef.current.duration); }}
          onEnded={() => setIsPlaying(false)}
        />
      )}
    </div>
  );
}
