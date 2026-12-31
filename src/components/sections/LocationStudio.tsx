import { useState } from 'react';
import { MapPin, Sparkles, RefreshCw, ChevronDown, Copy, Check, Image as ImageIcon, Clock, AlertCircle } from 'lucide-react';
import { StageHeader } from '../ui/StageHeader';
import { StageTracker } from '../ui/StageTracker';
import { EmptyState, MissingStory, NoProjectState } from './EpisodeStudio';
import { buildLocationImagePrompt } from '../../lib/generation';
import { aiGenerateLocations, aiGenerateImage, isAIAvailable } from '../../lib/aiGeneration';
import { exportLocationImagePrompt } from '../../lib/promptExport';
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

export function LocationStudio({ stages, onNavigate, onBack, onApprove, onCreateProject, goDashboard }: Props) {
  const { project, story, episodes, locations, setLocations, updateLocation, approvals, attachImage, providersState, reference } = useProject();
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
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
      const result = await aiGenerateLocations(project, story, providersState, episodes, reference);
      setLocations(result.data);
      setUsedAI(result.usedAI);
      if (result.error) setAiError(result.error);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : String(e));
      setUsedAI(false);
    } finally {
      setBusy(false);
    }
  };

  const regenerateLocation = async (id: string) => {
    setBusy(true);
    setAiError(null);
    try {
      const result = await aiGenerateLocations(project, story, providersState, episodes, reference);
      if (result.error) {
        setAiError(result.error);
        return;
      }
      const currentIndex = locations.findIndex((item) => item.id === id);
      const current = locations[currentIndex];
      const source = result.data.find((location) => location.name === current?.name) ?? result.data[currentIndex];
      if (!source) {
        setAiError('The AI returned no replacement for this location. Try again.');
        return;
      }
      updateLocation(id, { ...source, id });
      setUsedAI(result.usedAI);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const copyPrompt = (id: string) => {
    const loc = locations.find((l) => l.id === id);
    if (!loc) return;
    navigator.clipboard.writeText(buildLocationImagePrompt(project, loc));
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const genImage = async (id: string) => {
    const loc = locations.find((l) => l.id === id);
    if (!loc) return;
    const prompt = buildLocationImagePrompt(project, loc);
    // Regeneration keeps the approved still as the reference so the set holds.
    const references = loc.imageSlot?.imageData
      ? [`data:${loc.imageSlot.imageMimeType ?? 'image/png'};base64,${loc.imageSlot.imageData}`]
      : [];
    if (imageAI) {
      setImgLoading(id);
      try {
        const result = await aiGenerateImage(prompt, project.aspectRatio, providersState, references);
        if (result && result.imageData) {
          attachImage('location', id, { prompt, queuedAt: new Date().toISOString(), imageData: result.imageData, imageMimeType: result.mimeType, providerId: result.providerId, model: result.model, warning: result.warning });
        } else if (result?.error) {
          attachImage('location', id, { prompt, queuedAt: new Date().toISOString(), error: result.error });
        }
      } catch (e) {
        attachImage('location', id, { prompt, queuedAt: new Date().toISOString(), error: e instanceof Error ? e.message : String(e) });
      } finally {
        setImgLoading(null);
      }
    } else {
      attachImage('location', id, { prompt, queuedAt: new Date().toISOString() });
    }
  };

  return (
    <div className="relative p-6 md:p-8 animate-fade-in-up">
      <StageTracker stages={stages} currentStage="locations" onNavigate={onNavigate} />
      <div className="mt-6">
        <StageHeader
          title="Location Studio"
          subtitle="World locations generated from the approved story"
          onBack={onBack}
          backLabel="Back"
          onApprove={locations.length > 0 ? onApprove : undefined}
        >
          <button onClick={generateAll} disabled={busy} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-9 px-4 rounded-lg text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-glow-sm transition-all disabled:opacity-40">
            {busy ? <RefreshCw size={14} className="animate-spin" /> : <Sparkles size={14} />}
            {locations.length > 0 ? 'Regenerate Locations' : 'Generate Locations'}
          </button>
        </StageHeader>
      </div>

      {usedAI && !aiError && !busy && (
        <div className="text-[10px] font-bold text-success flex items-center gap-1.5 mb-3">
          <Check size={12} /> Locations generated via AI provider
        </div>
      )}
      {aiError && !busy && (
        <div className="text-[10px] font-bold text-warning flex items-center gap-1.5 mb-3 max-w-2xl">
          <AlertCircle size={12} /> AI unavailable — used built-in Creative Brain. {aiError}
        </div>
      )}

      {locations.length === 0 ? (
        <EmptyState message="No locations yet. Generate the complete set of story-specific locations with atmosphere, architecture and visual details." onGenerate={generateAll} busy={busy} />
      ) : (
        <div className="space-y-3 max-w-4xl">
          {locations.map((loc) => {
            const open = openId === loc.id;
            return (
              <div key={loc.id} className={`rounded-2xl border transition-all bg-app-card ${open ? 'border-primary/30' : 'border-white/5 hover:border-white/15'}`}>
                <button onClick={() => setOpenId(open ? null : loc.id)} className="w-full flex items-center gap-3 p-5 text-left">
                  <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                    <MapPin size={18} className="text-primary" />
                  </div>
                  <div className="flex-1 min-w-0 overflow-hidden">
                    <div className="text-[10px] font-black text-primary uppercase tracking-wider truncate">{loc.type}</div>
                    <div className="text-sm font-bold text-white truncate">{loc.name}</div>
                    {!open && <p className="text-xs text-secondary line-clamp-1 mt-0.5">{loc.description}</p>}
                  </div>
                  <span className="flex items-center gap-1 text-[10px] font-bold text-muted shrink-0"><Clock size={11} />{loc.timeOfDay}</span>
                  <ChevronDown size={16} className={`text-white/30 transition-transform shrink-0 ${open ? 'rotate-180' : ''}`} />
                </button>
                {open && (
                  <div className="px-5 pb-5 border-t border-white/5 pt-4 space-y-4">
                    <Pair label="Description" value={loc.description} />
                    <Pair label="Purpose" value={loc.purpose} />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <Pair label="Atmosphere" value={loc.atmosphere} />
                      <Pair label="Architecture" value={loc.architecture} />
                      <Pair label="Visual Details" value={loc.visualDetails} />
                      <Pair label="Story Relevance" value={loc.storyRelevance} />
                    </div>
                    <div className="rounded-xl bg-white/[0.03] border border-white/5 p-3">
                      <div className="text-[10px] font-black text-secondary uppercase tracking-wider mb-1.5">Relevant Story Scenes</div>
                      <div className="flex flex-wrap gap-1.5">
                        {loc.relevantStoryScenes.map((s, i) => (
                          <span key={i} className="px-2.5 py-1 rounded-lg bg-primary/10 border border-primary/20 text-[10px] font-bold text-primary">{s}</span>
                        ))}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button onClick={() => void regenerateLocation(loc.id)} disabled={busy} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-8 px-3 rounded-md bg-white/[0.05] border border-white/[0.08] text-xs font-bold text-white/70 hover:text-white hover:bg-white/[0.09] hover:border-white/15 transition-all">
                        <RefreshCw size={12} /> Regenerate
                      </button>
                      <button onClick={() => copyPrompt(loc.id)} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-8 px-3 rounded-md bg-white/[0.05] border border-white/[0.08] text-xs font-bold text-white/70 hover:text-white hover:bg-white/[0.09] hover:border-white/15 transition-all">
                        {copiedId === loc.id ? <Check size={12} className="text-success" /> : <Copy size={12} />} Copy Image Prompt
                      </button>
                      <button onClick={() => genImage(loc.id)} disabled={imgLoading === loc.id} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-8 px-3 rounded-md bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 hover:shadow-glow-sm disabled:opacity-40 transition-all">
                        {imgLoading === loc.id ? <RefreshCw size={12} className="animate-spin" /> : <ImageIcon size={12} />}
                        {imageAI ? 'Generate Image' : 'Save to Gallery'}
                      </button>
                    </div>
                    {loc.imageSlot?.imageData && (
                      <div className="rounded-xl overflow-hidden border border-white/10 mt-2">
                        <img src={`data:${loc.imageSlot.imageMimeType ?? 'image/png'};base64,${loc.imageSlot.imageData}`} alt={loc.name} className="w-full" />
                        <div className="text-[10px] font-bold text-success flex items-center gap-1.5 p-2">
                          <Check size={11} /> Image generated{loc.imageSlot.providerId ? ` via ${loc.imageSlot.providerId}` : ''}
                        </div>
                      </div>
                    )}
                    {loc.imageSlot && !loc.imageSlot.imageData && (
                      <div className="text-[10px] font-bold text-success flex items-center gap-1.5"><Check size={11} /> Image queued from prompt ({new Date(loc.imageSlot.queuedAt).toLocaleTimeString()})</div>
                    )}
                    {loc.imageSlot?.error && (
                      <div className="text-[10px] font-bold text-warning flex items-center gap-1.5"><AlertCircle size={11} /> {loc.imageSlot.error}</div>
                    )}
                    <PromptInspector
                      label="Exportable Prompt"
                      prompt={exportLocationImagePrompt(
                        project, loc,
                        loc.architecture ? `Locked location: ${loc.name} — ${loc.architecture}, ${loc.visualDetails}, ${loc.timeOfDay}.` : '',
                        providersState?.image,
                      )}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {approvals.locations && (
        <div className="mt-4 text-xs font-bold text-success flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-success inline-block" /> Locations approved.</div>
      )}
    </div>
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
