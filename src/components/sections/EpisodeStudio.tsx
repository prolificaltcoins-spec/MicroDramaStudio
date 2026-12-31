import { useState } from 'react';
import { Film, Sparkles, RefreshCw, ChevronDown, Clock, Pencil, Save, AlertCircle, Check } from 'lucide-react';
import { StageHeader } from '../ui/StageHeader';
import { StageTracker } from '../ui/StageTracker';
import { aiGenerateEpisodes } from '../../lib/aiGeneration';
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

export function EpisodeStudio({ stages, onNavigate, onBack, onApprove, onCreateProject, goDashboard }: Props) {
  const { project, story, episodes, setEpisodes, updateEpisode, approvals, providersState, reference, updateProjectConfig } = useProject();
  const [openId, setOpenId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [usedAI, setUsedAI] = useState(false);

  if (!project) return <NoProjectState onCreateProject={onCreateProject} onGoDashboard={goDashboard} />;
  if (!story) return <MissingStory onBack={onBack} />;

  const generateAll = async () => {
    setBusy(true);
    setAiError(null);
    try {
      const result = await aiGenerateEpisodes(project, story, providersState, reference);
      setEpisodes(result.data);
      setUsedAI(result.usedAI);
      if (result.error) setAiError(result.error);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : String(e));
      setUsedAI(false);
    } finally {
      setBusy(false);
    }
  };

  const regenerateOne = async (id: string) => {
    setBusy(true);
    setAiError(null);
    try {
      const result = await aiGenerateEpisodes(project, story, providersState, reference);
      if (result.error) {
        setAiError(result.error);
        return;
      }
      const currentIndex = episodes.findIndex((x) => x.id === id);
      const current = episodes[currentIndex];
      const source = result.data.find((e) => e.number === current?.number) ?? result.data[currentIndex];
      if (!source) {
        setAiError('The AI returned no replacement for this episode. Try again.');
        return;
      }
      updateEpisode(id, { ...source, id });
      setUsedAI(result.usedAI);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (id: string, synopsis: string) => {
    setDraft(synopsis);
    setEditId(id);
  };

  const saveEdit = () => {
    if (editId) updateEpisode(editId, { synopsis: draft });
    setEditId(null);
  };

  return (
    <div className="p-6 md:p-8 animate-fade-in-up">
      <StageTracker stages={stages} currentStage="episodes" onNavigate={onNavigate} />
      <div className="mt-6">
        <StageHeader
          title="Episode Studio"
          subtitle={`${project.episodes} episodes · ${project.durationPerEpisode} min each — generated from the approved story`}
          onBack={onBack}
          backLabel="Back to Story"
          onApprove={episodes.length > 0 ? onApprove : undefined}
        >
          <button
            onClick={generateAll}
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-9 px-4 rounded-lg text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-glow-sm transition-all disabled:opacity-40"
          >
            {busy ? <RefreshCw size={14} className="animate-spin" /> : <Sparkles size={14} />}
            {episodes.length > 0 ? 'Regenerate All Episodes' : 'Generate All Episodes'}
          </button>
        </StageHeader>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-4 text-xs font-bold text-white/70">
        <label className="flex items-center gap-2">Episodes
          <input type="number" min={1} max={100} value={project.episodes} disabled={busy}
            onChange={(e) => updateProjectConfig({ episodes: Math.max(1, Math.min(100, Number(e.target.value) || 1)) })}
            className="w-20 bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-white" /></label>
        <label className="flex items-center gap-2">Minutes each
          <input type="number" min={1} max={60} value={project.durationPerEpisode} disabled={busy}
            onChange={(e) => updateProjectConfig({ durationPerEpisode: Math.max(1, Math.min(60, Number(e.target.value) || 1)) })}
            className="w-20 bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-white" /></label>
        <label className="flex items-center gap-2">Scenes per episode
          <input type="number" min={1} max={30} value={project.scenesPerEpisode ?? 6} disabled={busy}
            onChange={(e) => updateProjectConfig({ scenesPerEpisode: Math.max(1, Math.min(30, Number(e.target.value) || 1)) })}
            className="w-20 bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-white" /></label>
        <span className="text-white/40">Counts apply on next generation.</span>
      </div>
      {usedAI && !aiError && !busy && (
        <div className="text-[10px] font-bold text-success flex items-center gap-1.5 mb-3">
          <Check size={12} /> Generated via AI provider
        </div>
      )}
      {aiError && !busy && (
        <div className="text-[10px] font-bold text-warning flex items-center gap-1.5 mb-3 max-w-2xl">
          <AlertCircle size={12} /> AI unavailable — used built-in Creative Brain. {aiError}
        </div>
      )}

      {episodes.length === 0 ? (
        <EmptyState message="No episodes yet. Generate the full episode plan from your approved story." onGenerate={generateAll} busy={busy} />
      ) : (
        <div className="space-y-3 max-w-4xl">
          {episodes.map((ep) => {
            const open = openId === ep.id;
            return (
              <div key={ep.id} className={`rounded-2xl border transition-all ${open ? 'border-primary/30 bg-app-card' : 'border-white/5 bg-app-card hover:border-white/15'}`}>
                <button onClick={() => setOpenId(open ? null : ep.id)} className="w-full flex items-center gap-4 p-5 text-left">
                  <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                    <Film size={18} className="text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] font-black text-secondary uppercase tracking-wider">Episode {ep.number}</div>
                    <div className="text-sm font-bold text-white truncate">{ep.title}</div>
                    {!open && <p className="text-xs text-secondary line-clamp-1 mt-1">{ep.synopsis}</p>}
                  </div>
                  <span className="flex items-center gap-1 text-[10px] font-bold text-muted shrink-0"><Clock size={11} />{ep.sceneCount} scenes</span>
                  <ChevronDown size={16} className={`text-white/30 transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>
                {open && (
                  <div className="px-5 pb-5 space-y-4 border-t border-white/5 pt-4">
                    {editId === ep.id ? (
                      <div className="space-y-2">
                        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={3}
                          className="w-full bg-white/5 border border-primary/40 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none resize-none" />
                        <div className="flex justify-end gap-2">
                          <button onClick={() => setEditId(null)} className="px-3 py-1.5 rounded-lg text-xs font-bold text-white/60 hover:text-white">Cancel</button>
                          <button onClick={saveEdit} className="inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap h-8 px-3 rounded-md text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 transition-all"><Save size={12} /> Save</button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm text-white/80 leading-relaxed flex-1">{ep.synopsis}</p>
                        <button onClick={() => startEdit(ep.id, ep.synopsis)} className="flex items-center gap-1.5 h-7 px-2.5 rounded-md bg-white/[0.05] border border-white/[0.08] text-[11px] font-bold text-white/70 hover:text-white hover:bg-white/[0.09] hover:border-white/15 transition-all shrink-0">
                          <Pencil size={11} /> Edit
                        </button>
                      </div>
                    )}
                    <Section label="Developments" items={ep.developments} />
                    <Section label="Scene Plan" items={ep.scenePlan} />
                    <button onClick={() => void regenerateOne(ep.id)} disabled={busy} className="flex items-center gap-1.5 text-xs font-bold text-primary hover:text-white transition-colors">
                      <RefreshCw size={12} /> Regenerate this episode
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {approvals.episodes && (
        <div className="mt-4 text-xs font-bold text-success flex items-center gap-2">
          <CheckDot /> Episode plan approved.
        </div>
      )}
    </div>
  );
}

export function Section({ label, items }: { label: string; items: string[] }) {
  return (
    <div>
      <div className="text-[10px] font-black text-secondary uppercase tracking-wider mb-1.5">{label}</div>
      <ul className="space-y-1">
        {items.map((it, i) => (
          <li key={i} className="text-xs text-secondary leading-relaxed flex gap-2"><span className="text-primary">•</span>{it}</li>
        ))}
      </ul>
    </div>
  );
}

function CheckDot() {
  return <span className="w-2 h-2 rounded-full bg-success inline-block" />;
}

export function EmptyState({ message, onGenerate, busy }: { message: string; onGenerate: () => void; busy?: boolean }) {
  return (
    <div className="max-w-3xl mx-auto mt-10 flex flex-col items-center text-center gap-4 p-8 rounded-3xl border border-white/5 bg-app-card">
      <Sparkles size={26} className="text-primary" />
      <p className="text-sm text-secondary max-w-md leading-relaxed">{message}</p>
      <button onClick={onGenerate} disabled={busy} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-10 px-5 rounded-lg text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-glow-sm active:scale-[0.98] transition-all disabled:opacity-40">
        {busy ? 'Generating…' : <><Sparkles size={16} /> Generate All</>}
      </button>
    </div>
  );
}

export function MissingStory({ onBack }: { onBack: () => void }) {
  return (
    <div className="p-6 md:p-8 animate-fade-in-up">
      <div className="max-w-3xl mx-auto mt-16 flex flex-col items-center text-center gap-4 p-8 rounded-3xl border border-white/5 bg-app-card">
        <p className="text-sm text-secondary">Generate and approve the story first — every studio builds from it.</p>
        <button onClick={onBack} className="flex items-center gap-2 text-sm font-bold text-primary hover:text-white transition-colors">Back to Story</button>
      </div>
    </div>
  );
}

export function NoProjectState({ onCreateProject, onGoDashboard }: { onCreateProject: () => void; onGoDashboard: () => void }) {
  return (
    <div className="p-6 md:p-8 animate-fade-in-up">
      <div className="max-w-3xl mx-auto mt-16 flex flex-col items-center text-center gap-4 p-10 rounded-3xl border border-white/10 bg-app-card">
        <Sparkles size={26} className="text-primary" />
        <p className="text-sm text-secondary max-w-sm leading-relaxed">
          No project is open. Create a project to use this studio, or open one from the dashboard.
        </p>
        <div className="flex items-center gap-3">
          <button onClick={onCreateProject} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-9 px-4 rounded-lg text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-glow-sm transition-all disabled:opacity-40">
            <Sparkles size={14} /> Create Project
          </button>
          <button onClick={onGoDashboard} className="text-xs font-bold text-white/60 hover:text-white transition-colors">Go to Dashboard</button>
        </div>
      </div>
    </div>
  );
}
