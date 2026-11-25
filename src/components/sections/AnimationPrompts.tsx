import { useState } from 'react';
import { Sparkles, Copy, Check, RefreshCw, Video, Download, ChevronDown, AlertCircle } from 'lucide-react';
import { StageHeader } from '../ui/StageHeader';
import { StageTracker } from '../ui/StageTracker';
import { EmptyState, MissingStory } from './EpisodeStudio';
import { aiGenerateAnimationPrompts, aiGenerateAnimationPromptForScene } from '../../lib/aiGeneration';
import { exportAnimationPrompt } from '../../lib/promptExport';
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

export function AnimationPrompts({ stages, onNavigate, onBack, onApprove, onCreateProject, goDashboard }: Props) {
  const { project, story, scenes, locations, characters, animationPrompts, setAnimationPrompts, updateAnimationPrompt, approvals, providersState, reference } = useProject();
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [usedAI, setUsedAI] = useState(false);

  // Approved scene images keyed by scene id — the animation prompt must animate
  // THAT image's composition, characters and setting, never a reinterpretation.
  const sceneImages: Record<string, string> = {};
  scenes.forEach((sc) => {
    if (sc.imageSlot?.imageData) {
      sceneImages[sc.id] = `data:${sc.imageSlot.imageMimeType ?? 'image/png'};base64,${sc.imageSlot.imageData}`;
    }
  });

  if (!story) return <MissingStory onBack={onBack} />;

  const generateAll = async () => {
    setBusy(true);
    setAiError(null);
    try {
      const result = await aiGenerateAnimationPrompts(scenes, locations, providersState, characters, reference, sceneImages, project ?? undefined);
      if (result.error) {
        // Keep existing prompts — never wipe generated work because a provider failed.
        setAiError(result.error);
        setUsedAI(false);
        return;
      }
      setAnimationPrompts(result.data);
      setUsedAI(result.usedAI);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : String(e));
      setUsedAI(false);
    } finally {
      setBusy(false);
    }
  };

  const copy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Regenerates ONE prompt from its own scene — other prompts, including approved
  // ones, are never touched.
  const regeneratePrompt = async (id: string) => {
    const existing = animationPrompts.find((ap) => ap.id === id);
    const scene = scenes.find((sc) => sc.id === existing?.sceneId) ?? scenes.find((sc) => sc.id === id);
    if (!scene) {
      setAiError('Cannot regenerate: the original scene for this prompt no longer exists. Regenerate all prompts.');
      return;
    }
    setBusy(true);
    setAiError(null);
    try {
      const loc = locations.find((l) => l.id === scene.locationId);
      const result = await aiGenerateAnimationPromptForScene(scene, loc, providersState, characters, reference, sceneImages[scene.id], project ?? undefined);
      if (result.error || !result.data.prompt) {
        setAiError(result.error ?? 'Animation prompt generation failed.');
        return;
      }
      if (existing) {
        // Preserve the existing id and approval status; only refresh the content.
        updateAnimationPrompt(id, { ...result.data, id, status: existing.status });
      } else {
        setAnimationPrompts([...animationPrompts, result.data]);
      }
      setUsedAI(result.usedAI);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const downloadAnimationPrompt = (ap: typeof animationPrompts[number]) => {
    const exported = exportAnimationPrompt(ap, providersState?.image);
    const blob = new Blob([exported.fullPrompt || 'No animation prompt yet.'], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `animation-${ap.sceneId}-prompt.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 md:p-8 animate-fade-in-up">
      <StageTracker stages={stages} currentStage="animation" onNavigate={onNavigate} />
      <div className="mt-6">
        <StageHeader
          title="Animation Prompts"
          subtitle="Detailed motion prompts per approved scene — for external animation tools"
          onBack={onBack}
          backLabel="Back"
          onApprove={animationPrompts.length > 0 ? onApprove : undefined}
        >
          <button onClick={generateAll} disabled={busy || scenes.length === 0} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-9 px-4 rounded-lg text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-glow-sm transition-all disabled:opacity-40">
            {busy ? <RefreshCw size={14} className="animate-spin" /> : <Sparkles size={14} />}
            {animationPrompts.length > 0 ? 'Regenerate All' : 'Generate All'}
          </button>
        </StageHeader>
      </div>

      {usedAI && !aiError && !busy && (
        <div className="text-[10px] font-bold text-success flex items-center gap-1.5 mb-3 max-w-4xl">
          <Check size={12} /> Animation prompts generated via AI provider
        </div>
      )}
      {aiError && !busy && (
        <div className="p-3 rounded-xl border border-danger/25 bg-danger/5 mb-3 max-w-4xl flex items-start justify-between gap-3">
          <p className="text-xs text-danger font-bold flex items-start gap-1.5"><AlertCircle size={12} className="shrink-0 mt-0.5" /> {aiError}</p>
          <button onClick={() => void generateAll()} className="text-xs font-bold text-primary underline shrink-0">Retry</button>
        </div>
      )}
      {scenes.length > 0 && animationPrompts.length > 0 && animationPrompts.length < scenes.length && (
        <div className="p-3 rounded-xl border border-warning/25 bg-warning/5 mb-3 max-w-4xl">
          <p className="text-xs text-warning font-bold flex items-center gap-1.5"><AlertCircle size={12} /> {scenes.length - animationPrompts.length} of {scenes.length} scenes have no animation prompt. Use Generate All to complete the set.</p>
        </div>
      )}

      <div className="p-3 rounded-xl bg-primary/5 border border-primary/10 mb-6 max-w-4xl">
        <p className="text-xs text-primary/80 font-bold">
          Text prompts only — no video generation happens here. Download the scene image prompt and animate it in your external tool.
        </p>
      </div>

      {scenes.length === 0 ? (
        <EmptyState message="No scenes yet — approve scenes in Scene Studio first." onGenerate={generateAll} busy={busy} />
      ) : (
        <>
          {scenes.length > 0 && animationPrompts.length === 0 && !busy && (
            <div className="p-3 rounded-xl border border-warning/25 bg-warning/5 mb-4 max-w-4xl">
              <p className="text-xs text-warning font-bold flex items-center gap-1.5"><AlertCircle size={12} /> {scenes.length} approved scenes are waiting for animation prompts.</p>
            </div>
          )
          }
        <div className="space-y-3 max-w-4xl">
          {animationPrompts.map((ap) => {
            const open = openId === ap.id;
            return (
              <div key={ap.id} className={`rounded-2xl border transition-all bg-app-card ${open ? 'border-primary/30' : 'border-white/5 hover:border-white/15'}`}>
                <button onClick={() => setOpenId(open ? null : ap.id)} className="w-full flex items-center gap-4 p-5 text-left">
                  <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                    <Video size={18} className="text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] font-black text-secondary uppercase tracking-wider">{ap.motionType} · {ap.cameraMovement} · {ap.duration}</div>
                    <div className="text-sm font-bold text-white truncate">{ap.sceneRef}</div>
                  </div>
                  <ChevronDown size={16} className={`text-white/30 transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>
                {open && (
                  <div className="px-5 pb-5 border-t border-white/5 pt-4 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <Pair label="Camera Movement" value={ap.cameraMovement} />
                      <Pair label="Subject Movement" value={ap.subjectMovement} />
                      <Pair label="Environmental Movement" value={ap.environmentalMovement} />
                      <Pair label="Lighting Behaviour" value={ap.lightingBehaviour} />
                    </div>
                    <Pair label="Continuity" value={ap.continuity} />
                    <textarea
                      value={ap.prompt}
                      onChange={(e) => updateAnimationPrompt(ap.id, { prompt: e.target.value })}
                      rows={4}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-xs leading-relaxed focus:outline-none focus:border-primary/50 transition-colors resize-none"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button onClick={() => void regeneratePrompt(ap.id)} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-8 px-3 rounded-md bg-white/[0.05] border border-white/[0.08] text-xs font-bold text-white/70 hover:text-white hover:bg-white/[0.09] hover:border-white/15 transition-all">
                        <RefreshCw size={12} /> Regenerate
                      </button>
                      <button onClick={() => copy(ap.id, ap.prompt)} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-8 px-3 rounded-md bg-white/[0.05] border border-white/[0.08] text-xs font-bold text-white/70 hover:text-white hover:bg-white/[0.09] hover:border-white/15 transition-all">
                        {copiedId === ap.id ? <Check size={12} className="text-success" /> : <Copy size={12} />} Copy Prompt
                      </button>
                      <button onClick={() => downloadAnimationPrompt(ap)} className="inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap h-8 px-3 rounded-md bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 hover:shadow-glow-sm transition-all">
                        <Download size={12} /> Download Prompt
                      </button>
                    </div>
                    <PromptInspector
                      label="Exportable Animation Prompt"
                      prompt={exportAnimationPrompt(ap, providersState?.image)}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        </>
      )}
      {approvals.animation && (
        <div className="mt-4 text-xs font-bold text-success flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-success inline-block" /> Animation prompts approved.</div>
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
