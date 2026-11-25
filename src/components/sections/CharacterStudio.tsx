import { useState } from 'react';
import { Users, Sparkles, RefreshCw, ChevronDown, Pencil, Save, Copy, Check, Image as ImageIcon, AlertCircle } from 'lucide-react';
import { StageHeader } from '../ui/StageHeader';
import { StageTracker } from '../ui/StageTracker';
import { EmptyState, MissingStory, NoProjectState } from './EpisodeStudio';
import { buildCharacterImagePrompt } from '../../lib/generation';
import { aiGenerateCharacters, aiGenerateImage, isAIAvailable } from '../../lib/aiGeneration';
import { exportCharacterImagePrompt } from '../../lib/promptExport';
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

export function CharacterStudio({ stages, onNavigate, onBack, onApprove, onCreateProject, goDashboard }: Props) {
  const { project, story, characters, setCharacters, updateCharacter, approvals, attachImage, providersState, reference } = useProject();
  const [openId, setOpenId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [usedAI, setUsedAI] = useState(false);
  const [imgLoading, setImgLoading] = useState<string | null>(null);
  const [imgError, setImgError] = useState<string | null>(null);

  const imageAI = isAIAvailable(providersState, 'image');

  if (!project) return <NoProjectState onCreateProject={onCreateProject} onGoDashboard={goDashboard} />;
  if (!story) return <MissingStory onBack={onBack} />;

  const generateAll = async () => {
    setBusy(true);
    setAiError(null);
    try {
      const result = await aiGenerateCharacters(project, story, providersState, reference);
      setCharacters(result.data);
      setUsedAI(result.usedAI);
      if (result.error) setAiError(result.error);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : String(e));
      setUsedAI(false);
    } finally {
      setBusy(false);
    }
  };

  const copyPrompt = (id: string) => {
    const ch = characters.find((c) => c.id === id);
    if (!ch) return;
    navigator.clipboard.writeText(buildCharacterImagePrompt(project, ch));
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const genImage = async (id: string) => {
    const ch = characters.find((c) => c.id === id);
    if (!ch) return;
    const prompt = buildCharacterImagePrompt(project, ch);
    // Regeneration keeps the approved portrait as the reference so identity holds.
    const references = ch.imageSlot?.imageData
      ? [`data:${ch.imageSlot.imageMimeType ?? 'image/png'};base64,${ch.imageSlot.imageData}`]
      : [];
    if (imageAI) {
      setImgLoading(id);
      setImgError(null);
      try {
        const result = await aiGenerateImage(prompt, project.aspectRatio, providersState, references);
        if (result && result.imageData) {
          attachImage('character', id, { prompt, queuedAt: new Date().toISOString(), imageData: result.imageData, imageMimeType: result.mimeType, providerId: result.providerId, model: result.model });
        } else if (result?.error) {
          setImgError(result.error);
          attachImage('character', id, { prompt, queuedAt: new Date().toISOString(), error: result.error });
        }
      } catch (e) {
        setImgError(e instanceof Error ? e.message : String(e));
      } finally {
        setImgLoading(null);
      }
    } else {
      attachImage('character', id, { prompt, queuedAt: new Date().toISOString() });
    }
  };

  const startEdit = (id: string, current: string) => { setDraft(current); setEditId(id); };
  const saveEdit = () => {
    if (editId) updateCharacter(editId, { description: draft });
    setEditId(null);
  };

  return (
    <div className="p-6 md:p-8 animate-fade-in-up">
      <StageTracker stages={stages} currentStage="characters" onNavigate={onNavigate} />
      <div className="mt-6">
        <StageHeader
          title="Character Studio"
          subtitle="Cast generated from the approved story"
          onBack={onBack}
          backLabel="Back"
          onApprove={characters.length > 0 ? onApprove : undefined}
        >
          <button onClick={generateAll} disabled={busy} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-9 px-4 rounded-lg text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-glow-sm transition-all disabled:opacity-40">
            {busy ? <RefreshCw size={14} className="animate-spin" /> : <Sparkles size={14} />}
            {characters.length > 0 ? 'Regenerate Characters' : 'Generate Characters'}
          </button>
        </StageHeader>
      </div>

      {usedAI && !aiError && !busy && (
        <div className="text-[10px] font-bold text-success flex items-center gap-1.5 mb-3">
          <Check size={12} /> Cast generated via AI provider
        </div>
      )}
      {aiError && !busy && (
        <div className="text-[10px] font-bold text-warning flex items-center gap-1.5 mb-3 max-w-2xl">
          <AlertCircle size={12} /> AI unavailable — used built-in Creative Brain. {aiError}
        </div>
      )}

      {characters.length === 0 ? (
        <EmptyState message="No cast yet. Generate the complete story-specific cast — protagonist, antagonist and allies with full profiles." onGenerate={generateAll} busy={busy} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 max-w-6xl">
          {characters.map((ch) => {
            const open = openId === ch.id;
            return (
              <div key={ch.id} className={`rounded-2xl border transition-all bg-app-card ${open ? 'border-primary/40 shadow-glow-sm sm:col-span-2 lg:col-span-3' : 'border-white/5 hover:border-white/15'}`}>
                <button onClick={() => setOpenId(open ? null : ch.id)} className="w-full flex items-center gap-4 p-5 text-left">
                  <div className="w-11 h-11 rounded-full bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                    <Users size={18} className="text-white/40" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] font-black text-primary uppercase tracking-wider">{ch.role}</div>
                    <div className="text-sm font-bold text-white">{ch.name}</div>
                    {!open && <p className="text-xs text-secondary line-clamp-1 mt-0.5">{ch.description}</p>}
                  </div>
                  <ChevronDown size={16} className={`text-white/30 transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>
                {open && (
                  <div className="px-5 pb-5 border-t border-white/5 pt-4 space-y-4">
                    <Field label="Description" value={ch.description} editing={editId === ch.id} draft={editId === ch.id ? draft : ''} onDraftChange={setDraft}
                      onStartEdit={() => startEdit(ch.id, ch.description)} onSave={() => { if (editId === ch.id) { updateCharacter(ch.id, { description: draft }); setEditId(null); } }} onCancel={() => setEditId(null)} />
                    <Pair label="Background" value={ch.background} />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <Pair label="Personality" value={ch.personality} />
                      <Pair label="Appearance" value={ch.appearance} />
                      <Pair label="Relationships" value={ch.relationships} />
                      <Pair label="Voice Style" value={ch.voiceStyle} />
                    </div>
                    <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                      <div className="text-[10px] font-black text-secondary uppercase tracking-wider mb-1">Voice Prompt</div>
                      <p className="text-xs text-white/80 leading-relaxed">{ch.voicePrompt}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button onClick={() => void regenerateCharacter(ch.id)} disabled={busy} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-8 px-3 rounded-md bg-white/[0.05] border border-white/[0.08] text-xs font-bold text-white/70 hover:text-white hover:bg-white/[0.09] hover:border-white/15 transition-all">
                        <RefreshCw size={12} /> Regenerate
                      </button>
                      <button onClick={() => copyPrompt(ch.id)} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-8 px-3 rounded-md bg-white/[0.05] border border-white/[0.08] text-xs font-bold text-white/70 hover:text-white hover:bg-white/[0.09] hover:border-white/15 transition-all">
                        {copiedId === ch.id ? <Check size={12} className="text-success" /> : <Copy size={12} />} Copy Image Prompt
                      </button>
                      <button onClick={() => genImage(ch.id)} disabled={imgLoading === ch.id} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-8 px-3 rounded-md bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 hover:shadow-glow-sm disabled:opacity-40 transition-all">
                        {imgLoading === ch.id ? <RefreshCw size={12} className="animate-spin" /> : <ImageIcon size={12} />}
                        {imageAI ? 'Generate Image' : 'Save to Gallery'}
                      </button>
                    </div>
                    {ch.imageSlot?.imageData && (
                      <div className="rounded-xl overflow-hidden border border-white/10 mt-2">
                        <img src={`data:${ch.imageSlot.imageMimeType ?? 'image/png'};base64,${ch.imageSlot.imageData}`} alt={ch.name} className="w-full" />
                        <div className="text-[10px] font-bold text-success flex items-center gap-1.5 p-2">
                          <Check size={11} /> Image generated{ch.imageSlot.providerId ? ` via ${ch.imageSlot.providerId}` : ''}
                        </div>
                      </div>
                    )}
                    {ch.imageSlot && !ch.imageSlot.imageData && (
                      <div className="text-[10px] font-bold text-success flex items-center gap-1.5"><Check size={11} /> Image queued from prompt ({new Date(ch.imageSlot.queuedAt).toLocaleTimeString()})</div>
                    )}
                    {ch.imageSlot?.error && (
                      <div className="text-[10px] font-bold text-warning flex items-center gap-1.5"><AlertCircle size={11} /> {ch.imageSlot.error}</div>
                    )}
                    <PromptInspector
                      label="Exportable Prompt"
                      prompt={exportCharacterImagePrompt(
                        project, ch,
                        ch.appearance ? `Locked identity: ${ch.appearance}. Wardrobe and distinguishing features must match exactly.` : '',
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
      {approvals.characters && (
        <div className="mt-4 text-xs font-bold text-success flex items-center gap-2"><Check size={12} /> Cast approved.</div>
      )}
    </div>
  );

  async function regenerateCharacter(id: string) {
    if (!project || !story) return;
    setBusy(true);
    setAiError(null);
    try {
      const result = await aiGenerateCharacters(project, story, providersState, reference);
      if (result.error) {
        setAiError(result.error);
        return;
      }
      const currentIndex = characters.findIndex((x) => x.id === id);
      const current = characters[currentIndex];
      const source = result.data.find((c) => c.role === current?.role) ?? result.data[currentIndex];
      if (!source) {
        setAiError('The AI returned no replacement for this character. Try again.');
        return;
      }
      updateCharacter(id, { ...source, id });
      setUsedAI(result.usedAI);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
}

function Pair({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/[0.03] border border-white/5 p-3">
      <div className="text-[10px] font-black text-secondary uppercase tracking-wider mb-1">{label}</div>
      <p className="text-xs text-white/80 leading-relaxed">{value}</p>
    </div>
  );
}

function Field({ label, value, editing, draft, onDraftChange, onStartEdit, onSave, onCancel }: {
  label: string; value: string; editing: boolean; draft: string;
  onDraftChange: (v: string) => void; onStartEdit: () => void; onSave: () => void; onCancel: () => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <div className="text-[10px] font-black text-secondary uppercase tracking-wider">{label}</div>
        {!editing && (
          <button onClick={onStartEdit} className="text-white/40 hover:text-white"><Pencil size={12} /></button>
        )}
      </div>
      {editing ? (
        <div className="space-y-2">
          <textarea value={draft} onChange={(e) => onDraftChange(e.target.value)} rows={3} className="w-full bg-white/5 border border-primary/40 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none resize-none" />
          <div className="flex justify-end gap-2">
            <button onClick={onCancel} className="px-3 py-1.5 rounded-lg text-xs font-bold text-white/60 hover:text-white">Cancel</button>
            <button onClick={onSave} className="inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap h-8 px-3 rounded-md text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 transition-all"><Save size={12} /> Save</button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-white/80 leading-relaxed">{value}</p>
      )}
    </div>
  );
}

