import { useState } from 'react';
import { Clapperboard, Sparkles, RefreshCw, ChevronDown, Copy, Check, Image as ImageIcon, Clock, AlertCircle } from 'lucide-react';
import { StageHeader } from '../ui/StageHeader';
import { StageTracker } from '../ui/StageTracker';
import { EmptyState, MissingStory, NoProjectState } from './EpisodeStudio';
import { buildSceneImagePrompt } from '../../lib/generation';
import { aiGenerateScenes, aiGenerateImage, isAIAvailable, buildSceneContinuity } from '../../lib/aiGeneration';
import { exportSceneImagePrompt } from '../../lib/promptExport';
import { PromptInspector } from '../ui/PromptInspector';
import { useProject } from '../../lib/projectContext';
import type { SectionId, ProductionStage } from '../../types';

interface Props {
  stages: ProductionStage[];
  onNavigate: (section: SectionId) => void;
  onBack: () => void;
  onApprove: () => void;
  onCreateProject: () => void;
  goDashboard: () => void;
}

export function SceneStudio({ stages, onNavigate, onBack, onApprove, onCreateProject, goDashboard }: Props) {
  const { project, story, characters, locations, scenes, episodes, setScenes, approvals, attachImage, providersState, reference, imagePrompts, updateProjectConfig } = useProject();
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<number | 'all'>('all');
  const [aiError, setAiError] = useState<string | null>(null);
  const [usedAI, setUsedAI] = useState(false);
  const [imgLoading, setImgLoading] = useState<string | null>(null);

  const imageAI = isAIAvailable(providersState, 'image');

  if (!project) return <NoProjectState onCreateProject={onCreateProject} onGoDashboard={goDashboard} />;
  if (!story) return <MissingStory onBack={onBack} />;

  const generateAll = async () => {
    setBusy(true);
    setAiError(null);
    try {
      const result = await aiGenerateScenes(project, story, characters, locations, episodes, providersState, reference);
      if (result.error) {
        // Keep existing scenes — never wipe generated work because a provider failed.
        setAiError(result.error);
        setUsedAI(false);
        return;
      }
      setScenes(result.data);
      setUsedAI(result.usedAI);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : String(e));
      setUsedAI(false);
    } finally {
      setBusy(false);
    }
  };

  const regenerateScene = async (id: string) => {
    setBusy(true);
    setAiError(null);
    try {
      const result = await aiGenerateScenes(project, story, characters, locations, episodes, providersState, reference);
      if (result.error) { setAiError(result.error); return; }
      const currentIndex = scenes.findIndex((scene) => scene.id === id);
      const current = scenes[currentIndex];
      const source = result.data.find((scene) => scene.episodeNumber === current?.episodeNumber && scene.sceneNumber === current?.sceneNumber) ?? result.data[currentIndex];
      if (!source) {
        setAiError('The AI returned no replacement for this scene. Try again.');
        return;
      }
      setScenes(scenes.map((scene) => (scene.id === id ? { ...source, id, status: scene.status } : scene)));
      setUsedAI(result.usedAI);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const scenePrompt = (sceneId: string) => {
    const sc = scenes.find((s) => s.id === sceneId);
    if (!sc) return '';
    const loc = locations.find((l) => l.id === sc.locationId);
    const names = sc.characterIds.map((id) => characters.find((c) => c.id === id)?.name).filter(Boolean) as string[];
    return buildSceneImagePrompt(project, sc, loc, names);
  };

  const genImage = async (id: string) => {
    const sc = scenes.find((s) => s.id === id);
    const prompt = scenePrompt(id);
    const references = sc
      ? buildSceneContinuity(characters, locations, sc, sc.imageSlot?.imageData, reference).images
      : [];
    if (imageAI) {
      setImgLoading(id);
      try {
        const result = await aiGenerateImage(prompt, project.aspectRatio, providersState, references);
        if (result && result.imageData) {
          attachImage('scene', id, { prompt, queuedAt: new Date().toISOString(), imageData: result.imageData, imageMimeType: result.mimeType, providerId: result.providerId, model: result.model, warning: result.warning });
        } else if (result?.error) {
          attachImage('scene', id, { prompt, queuedAt: new Date().toISOString(), error: result.error });
        }
      } catch (e) {
        attachImage('scene', id, { prompt, queuedAt: new Date().toISOString(), error: e instanceof Error ? e.message : String(e) });
      } finally {
        setImgLoading(null);
      }
    } else {
      attachImage('scene', id, { prompt, queuedAt: new Date().toISOString() });
    }
  };

  const filtered = filter === 'all' ? scenes : scenes.filter((s) => s.episodeNumber === filter);
  const episodeNumbers = [...new Set(scenes.map((s) => s.episodeNumber))].sort();

  return (
    <div className="p-6 md:p-8 animate-fade-in-up">
      <StageTracker stages={stages} currentStage="scenes" onNavigate={onNavigate} />
      <div className="mt-6">
        <StageHeader
          title="Scene Studio"
          subtitle="Scenes built from the approved story, cast and locations"
          onBack={onBack}
          backLabel="Back"
          onApprove={scenes.length > 0 ? onApprove : undefined}
        >
          <button onClick={generateAll} disabled={busy || characters.length === 0 || locations.length === 0} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-9 px-4 rounded-lg text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-glow-sm transition-all disabled:opacity-40">
            {busy ? <RefreshCw size={14} className="animate-spin" /> : <Sparkles size={14} />}
            {scenes.length > 0 ? 'Regenerate All Scenes' : 'Generate All Scenes'}
          </button>
        </StageHeader>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-4 text-xs font-bold text-white/70">
        <label className="flex items-center gap-2">Scenes per episode
          <input type="number" min={1} max={30} value={project.scenesPerEpisode ?? 6} disabled={busy}
            onChange={(e) => updateProjectConfig({ scenesPerEpisode: Math.max(1, Math.min(30, Number(e.target.value) || 1)) })}
            className="w-20 bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-white" /></label>
        <span className="text-white/40">Exact count enforced with top-up on generation.</span>
      </div>
      {usedAI && !aiError && !busy && (
        <div className="text-[10px] font-bold text-success flex items-center gap-1.5 mb-3">
          <Check size={12} /> Scenes generated via AI provider
        </div>
      )}
      {aiError && !busy && (
        <div className="p-3 rounded-xl border border-danger/25 bg-danger/5 mb-3 max-w-2xl flex items-start justify-between gap-3">
          <p className="text-xs text-danger font-bold flex items-start gap-1.5"><AlertCircle size={12} className="shrink-0 mt-0.5" /> {aiError}</p>
          <button onClick={() => void generateAll()} className="text-xs font-bold text-primary underline shrink-0">Retry</button>
        </div>
      )}

      {scenes.length === 0 ? (
        <EmptyState
          message={characters.length === 0 || locations.length === 0
            ? 'Generate the cast and locations first — scenes are composed from them.'
            : 'No scenes yet. Generate story-specific scenes using the approved characters and locations.'}
          onGenerate={generateAll} busy={busy}
        />
      ) : (
        <>
          <div className="flex items-center gap-2 mb-4 overflow-x-auto no-scrollbar">
            <FilterBtn active={filter === 'all'} onClick={() => setFilter('all')}>All Episodes</FilterBtn>
            {episodeNumbers.map((n) => (
              <FilterBtn key={n} active={filter === n} onClick={() => setFilter(n)}>Episode {n}</FilterBtn>
            ))}
          </div>
          <div className="space-y-3 max-w-4xl">
            {filtered.map((sc) => {
              const open = openId === sc.id;
              const loc = locations.find((l) => l.id === sc.locationId);
              const names = sc.characterIds.map((id) => characters.find((c) => c.id === id)?.name).filter(Boolean) as string[];
              return (
                <div key={sc.id} className={`rounded-2xl border transition-all bg-app-card ${open ? 'border-primary/30' : 'border-white/5 hover:border-white/15'}`}>
                  <button onClick={() => setOpenId(open ? null : sc.id)} className="w-full flex items-center gap-4 p-5 text-left">
                    <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                      <Clapperboard size={18} className="text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[10px] font-black text-secondary uppercase tracking-wider">EP{sc.episodeNumber} · SC{sc.sceneNumber} · {sc.purpose}</div>
                      <div className="text-sm font-bold text-white">{sc.title}</div>
                      {!open && <p className="text-xs text-secondary line-clamp-1 mt-0.5">{sc.action}</p>}
                    </div>
                    <span className="flex items-center gap-1 text-[10px] font-bold text-muted shrink-0"><Clock size={11} />{sc.duration}</span>
                    <ChevronDown size={16} className={`text-white/30 transition-transform ${open ? 'rotate-180' : ''}`} />
                  </button>
                  {open && (
                    <div className="px-5 pb-5 border-t border-white/5 pt-4 space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <Pair label="Purpose" value={sc.purpose} />
                        <Pair label="Location" value={loc ? `${loc.name} — ${loc.timeOfDay}` : '—'} />
                        <Pair label="Characters" value={names.join(', ') || '—'} />
                        <Pair label="Mood" value={sc.mood} />
                      </div>
                      <Pair label="Action" value={sc.action} />
                      <Pair label="Visual Description" value={sc.visualDescription} />
                      <div className="flex flex-wrap gap-2">
                        <button onClick={() => void regenerateScene(sc.id)} disabled={busy} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-8 px-3 rounded-md bg-white/[0.05] border border-white/[0.08] text-xs font-bold text-white/70 hover:text-white hover:bg-white/[0.09] hover:border-white/15 transition-all">
                          <RefreshCw size={12} /> Regenerate
                        </button>
                        <button onClick={() => { navigator.clipboard.writeText(imagePrompts[sc.id] || scenePrompt(sc.id)); setCopiedId(sc.id); setTimeout(() => setCopiedId(null), 2000); }} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-8 px-3 rounded-md bg-white/[0.05] border border-white/[0.08] text-xs font-bold text-white/70 hover:text-white hover:bg-white/[0.09] hover:border-white/15 transition-all">
                          {copiedId === sc.id ? <Check size={12} className="text-success" /> : <Copy size={12} />} Copy Image Prompt
                        </button>
                        <button onClick={() => genImage(sc.id)} disabled={imgLoading === sc.id} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-8 px-3 rounded-md bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 hover:shadow-glow-sm disabled:opacity-40 transition-all">
                          {imgLoading === sc.id ? <RefreshCw size={12} className="animate-spin" /> : <ImageIcon size={12} />}
                          {imageAI ? 'Generate Image' : 'Save to Gallery'}
                        </button>
                      </div>
                      {sc.imageSlot?.imageData && (
                        <div className="rounded-xl overflow-hidden border border-white/10 mt-2">
                          <img src={`data:${sc.imageSlot.imageMimeType ?? 'image/png'};base64,${sc.imageSlot.imageData}`} alt={sc.title} className="w-full" />
                          <div className="text-[10px] font-bold text-success flex items-center gap-1.5 p-2">
                            <Check size={11} /> Image generated{sc.imageSlot.providerId ? ` via ${sc.imageSlot.providerId}` : ''}
                          </div>
                        </div>
                      )}
                      {sc.imageSlot && !sc.imageSlot.imageData && (
                        <div className="text-[10px] font-bold text-success flex items-center gap-1.5"><Check size={11} /> Image queued from prompt ({new Date(sc.imageSlot.queuedAt).toLocaleTimeString()})</div>
                      )}
                      {sc.imageSlot?.warning && (
                        <div className="text-[10px] font-bold text-warning flex items-center gap-1.5"><AlertCircle size={11} /> {sc.imageSlot.warning}</div>
                      )}
                      {sc.imageSlot?.error && (
                        <div className="text-[10px] font-bold text-warning flex items-center gap-1.5"><AlertCircle size={11} /> {sc.imageSlot.error}</div>
                      )}
                      <PromptInspector
                        label="Exportable Prompt"
                        prompt={exportSceneImagePrompt(
                          project, sc, loc, names,
                          buildSceneContinuity(characters, locations, sc, sc.imageSlot?.imageData, reference).text,
                          imagePrompts[sc.id] || undefined,
                          providersState?.image,
                        )}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
      {approvals.scenes && (
        <div className="mt-4 text-xs font-bold text-success flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-success inline-block" /> Scenes approved.</div>
      )}
    </div>
  );
}

function FilterBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap border ${active ? 'bg-primary/15 text-primary border-primary/30' : 'bg-white/5 text-secondary hover:text-white border-white/10'}`}>
      {children}
    </button>
  );
}

function Pair({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/[0.03] border border-white/5 p-3">
      <div className="text-[10px] font-black text-secondary uppercase tracking-wider mb-1">{label}</div>
      <p className="text-xs text-white/80 leading-relaxed">{value}</p>
    </div>
  );
}
