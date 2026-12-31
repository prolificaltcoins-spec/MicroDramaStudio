import { useState } from 'react';
import { Sparkles, Copy, Check, Image as ImageIcon, RefreshCw, ChevronDown, AlertCircle } from 'lucide-react';
import { StageHeader } from '../ui/StageHeader';
import { StageTracker } from '../ui/StageTracker';
import { EmptyState, MissingStory, NoProjectState } from './EpisodeStudio';
import { aiGenerateImage, aiGenerateImagePrompt, isAIAvailable, buildSceneContinuity } from '../../lib/aiGeneration';
import { useProject } from '../../lib/projectContext';
import { GENRE_LABELS, SUBGENRE_DESCRIPTIONS } from '../../lib/genres';
import { exportSceneImagePrompt } from '../../lib/promptExport';
import { PromptInspector } from '../ui/PromptInspector';
import type { SectionId, ProductionStage } from '../../types';

interface Props {
  stages: ProductionStage[];
  onNavigate: (section: SectionId) => void;
  onBack: () => void;
  onApprove: () => void;
  onCreateProject: () => void;
  goDashboard: () => void;
}

export function ImageStudio({ stages, onNavigate, onBack, onApprove, onCreateProject, goDashboard }: Props) {
  const { project, story, scenes, locations, characters, imagePrompts, setImagePrompt, addImageHistory, attachImage, approvals, providersState, reference } = useProject();
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [imgLoading, setImgLoading] = useState<string | null>(null);
  const [imgResults, setImgResults] = useState<Record<string, { imageData: string; mimeType: string; providerId?: string }>>({});
  const [imgErrors, setImgErrors] = useState<Record<string, string>>({});
  const [promptError, setPromptError] = useState<string | null>(null);

  const imageAI = isAIAvailable(providersState, 'image');
  const firstImageProvider = providersState?.image.find((e) => e.enabled)?.providerId;
  const referenceCapable = firstImageProvider === 'gemini' || firstImageProvider === 'agnes';

  if (!project) return <NoProjectState onCreateProject={onCreateProject} onGoDashboard={goDashboard} />;
  if (!story) return <MissingStory onBack={onBack} />;

  const basePromptFor = (sceneId: string) => {
    const sc = scenes.find((s) => s.id === sceneId);
    if (!sc) return '';
    const loc = locations.find((l) => l.id === sc.locationId);
    const names = sc.characterIds.map((id) => characters.find((c) => c.id === id)?.name).filter(Boolean) as string[];
    return [
      `Cinematic still — ${project.title} — EP${sc.episodeNumber} · SC${sc.sceneNumber} "${sc.title}"`,
      sc.visualDescription, sc.action,
      loc ? `Setting: ${loc.name}, ${loc.visualDetails}, ${loc.timeOfDay.toLowerCase()}.` : '',
      names.length ? `Characters (keep each identity consistent: face, hair, wardrobe): ${names.join(', ')}.` : '',
      `Mood: ${sc.mood}. ${sc.cameraAngle}. Photorealistic, high dynamic range, clear light source, ${project.aspectRatio}.`,
      'Negative: text, watermark, logo, extra limbs, deformed hands, duplicated faces.',
    ].filter(Boolean).join(' ');
  };

  const genreDirection = project.genres.map((g) => GENRE_LABELS[g] ?? g).join(', ');
  const subgenreCtx = project.subgenres.map((sg) => SUBGENRE_DESCRIPTIONS[sg]).filter(Boolean).join('; ');
  const generateAll = async () => {
    setBusy(true);
    setPromptError(null);
    try {
      for (const sc of scenes) {
        if (imagePrompts[sc.id]) continue;
        const basePrompt = basePromptFor(sc.id);
        const continuity = buildSceneContinuity(characters, locations, sc, sc.imageSlot?.imageData, reference);
        const result = await aiGenerateImagePrompt(basePrompt, providersState, continuity.text, genreDirection, subgenreCtx);
        setImagePrompt(sc.id, result.data);
        if (result.error) setPromptError(result.error);
      }
    } catch (e) {
      setPromptError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const regenerateOne = (sceneId: string) => setImagePrompt(sceneId, basePromptFor(sceneId));

  const queueImage = (sceneId: string) => {
    const prompt = imagePrompts[sceneId] || basePromptFor(sceneId);
    addImageHistory({ prompt, aspectRatio: project.aspectRatio });
    setImagePrompt(sceneId, prompt);
  };

  const renderImage = async (sceneId: string) => {
    const sc = scenes.find((s) => s.id === sceneId);
    const prompt = imagePrompts[sceneId] || basePromptFor(sceneId);
    const references = sc ? buildSceneContinuity(characters, locations, sc, sc.imageSlot?.imageData, reference).images : [];
    setImgLoading(sceneId);
    setImgErrors((prev) => { const n = { ...prev }; delete n[sceneId]; return n; });
    try {
      const result = await aiGenerateImage(prompt, project.aspectRatio, providersState, references);
      if (result && result.imageData) {
        setImgResults((prev) => ({ ...prev, [sceneId]: { imageData: result.imageData, mimeType: result.mimeType, providerId: result.providerId } }));
        attachImage('scene', sceneId, { prompt, queuedAt: new Date().toISOString(), imageData: result.imageData, imageMimeType: result.mimeType, providerId: result.providerId, model: result.model });
      } else if (result?.error) {
        setImgErrors((prev) => ({ ...prev, [sceneId]: result.error! }));
      }
    } catch (e) {
      setImgErrors((prev) => ({ ...prev, [sceneId]: e instanceof Error ? e.message : String(e) }));
    } finally {
      setImgLoading(null);
    }
  };

  return (
    <div className="p-6 md:p-8 animate-fade-in-up">
      <StageTracker stages={stages} currentStage="image" onNavigate={onNavigate} />
      <div className="mt-6">
        <StageHeader
          title="Image Studio"
          subtitle="Receives approved scenes, characters and locations from Scene Studio; renders one image per scene for Animation Prompts"
          onBack={onBack}
          backLabel="Back"
          onApprove={scenes.length > 0 ? onApprove : undefined}
        >
          <button onClick={generateAll} disabled={busy || scenes.length === 0} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-9 px-4 rounded-lg text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-glow-sm transition-all disabled:opacity-40">
            {busy ? <RefreshCw size={14} className="animate-spin" /> : <Sparkles size={14} />}
            {busy ? 'Generating…' : 'Generate All Prompts'}
          </button>
        </StageHeader>
      </div>

      {promptError && (
        <div className="mb-4 flex max-w-4xl items-start gap-2 rounded-xl border border-warning/20 bg-warning/5 p-3 text-xs text-warning">
          <AlertCircle size={14} className="mt-0.5 shrink-0" />
          <span>Some image prompts used the built-in prompt editor because the text provider failed: {promptError}</span>
        </div>
      )}

      {scenes.length === 0 ? (
        <EmptyState message="No scenes yet — approve scenes in Scene Studio first, then generate one distinct image prompt per scene." onGenerate={generateAll} busy={busy} />
      ) : (
        <div className="space-y-3 max-w-4xl">
          {scenes.map((sc) => {
            const open = openId === sc.id;
            const prompt = imagePrompts[sc.id] || basePromptFor(sc.id);
            const hasResult = !!imgResults[sc.id] || !!sc.imageSlot?.imageData;
            const resultImg = imgResults[sc.id]?.imageData ?? sc.imageSlot?.imageData;
            const resultMime = imgResults[sc.id]?.mimeType ?? sc.imageSlot?.imageMimeType;
            return (
              <div key={sc.id} className={`rounded-2xl border transition-all bg-app-card ${open ? 'border-primary/30' : 'border-white/5 hover:border-white/15'}`}>
                <button onClick={() => setOpenId(open ? null : sc.id)} className="w-full flex items-center gap-4 p-5 text-left">
                  <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                    <ImageIcon size={18} className="text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] font-black text-secondary uppercase tracking-wider">EP{sc.episodeNumber} · SC{sc.sceneNumber}</div>
                    <div className="text-sm font-bold text-white">{sc.title}</div>
                  </div>
                  {hasResult && <Check size={14} className="text-success shrink-0" />}
                  <ChevronDown size={16} className={`text-white/30 transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>
                {open && (
                  <div className="px-5 pb-5 border-t border-white/5 pt-4 space-y-3">
                    <textarea
                      value={prompt}
                      onChange={(e) => setImagePrompt(sc.id, e.target.value)}
                      rows={4}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-xs leading-relaxed focus:outline-none focus:border-primary/50 transition-colors resize-none"
                    />
                    {!referenceCapable && <p className="text-[11px] font-bold text-warning flex items-center gap-1.5"><AlertCircle size={11} /> Warning: your first image provider ({firstImageProvider ?? 'none'}) cannot use approved character/location reference images — consistency will rely on text only. Put Gemini or Agnes first in Settings for reference-based consistency.</p>}
                    <div className="flex flex-wrap gap-2">
                      <button onClick={() => regenerateOne(sc.id)} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-8 px-3 rounded-md bg-white/[0.05] border border-white/[0.08] text-xs font-bold text-white/70 hover:text-white hover:bg-white/[0.09] hover:border-white/15 transition-all">
                        <RefreshCw size={12} /> Regenerate Prompt
                      </button>
                      <button onClick={() => { navigator.clipboard.writeText(prompt); setCopiedId(sc.id); setTimeout(() => setCopiedId(null), 2000); }} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-8 px-3 rounded-md bg-white/[0.05] border border-white/[0.08] text-xs font-bold text-white/70 hover:text-white hover:bg-white/[0.09] hover:border-white/15 transition-all">
                        {copiedId === sc.id ? <Check size={12} className="text-success" /> : <Copy size={12} />} Copy Prompt
                      </button>
                      {imageAI && (
                        <button onClick={() => renderImage(sc.id)} disabled={imgLoading === sc.id} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-8 px-3 rounded-md bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 hover:shadow-glow-sm disabled:opacity-40 transition-all">
                          {imgLoading === sc.id ? <RefreshCw size={12} className="animate-spin" /> : <ImageIcon size={12} />}
                          {imgLoading === sc.id ? 'Rendering…' : 'Render Image'}
                        </button>
                      )}
                      <button onClick={() => queueImage(sc.id)} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-8 px-3 rounded-md bg-white/[0.05] border border-white/[0.08] text-xs font-bold text-white/70 hover:text-white hover:bg-white/[0.09] hover:border-white/15 transition-all">
                        <ImageIcon size={12} /> Save to Gallery
                      </button>
                    </div>
                    {resultImg && (
                      <div className="rounded-xl overflow-hidden border border-white/10 mt-2">
                        <img src={`data:${resultMime ?? 'image/png'};base64,${resultImg}`} alt={sc.title} className="w-full" />
                        <div className="text-[10px] font-bold text-success flex items-center gap-1.5 p-2">
                          <Check size={11} /> Image rendered{imgResults[sc.id]?.providerId ? ` via ${imgResults[sc.id].providerId}` : ''}
                        </div>
                      </div>
                    )}
                    {imgErrors[sc.id] && (
                      <div className="space-y-1"><div className="text-[10px] font-bold text-warning flex items-center gap-1.5"><AlertCircle size={11} /> {imgErrors[sc.id]}</div>
                      <button onClick={() => renderImage(sc.id)} className="text-xs font-bold text-primary underline">Retry image generation</button></div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {approvals.image && (
        <div className="mt-4 text-xs font-bold text-success flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-success inline-block" /> Image prompts approved.</div>
      )}
      {imageAI && (
        <div className="max-w-4xl mt-6 p-4 rounded-xl border border-white/10 bg-white/[0.03]">
          <p className="text-xs text-secondary leading-relaxed">
            <span className="text-white font-bold uppercase tracking-wider text-[10px] mr-2">Visual continuity</span>
            Approved character and location reference images are passed to the image provider when supported. If your configured provider does not accept reference-image inputs, visual identity consistency relies on text prompts alone — the descriptions remain binding but cannot be enforced pixel-for-pixel.
          </p>
        </div>
      )}
      {!imageAI && (
        <div className="max-w-4xl mt-6 p-4 rounded-xl border border-warning/20 bg-warning/5">
          <p className="text-xs text-secondary leading-relaxed">
            <span className="text-warning font-black uppercase tracking-wider text-[10px] mr-2">Image provider not connected</span>
            Prompt creation, editing, regeneration and saving all work now. Rendering actual image pixels requires an image generation provider configured in Settings.
          </p>
        </div>
      )}
    </div>
  );
}
