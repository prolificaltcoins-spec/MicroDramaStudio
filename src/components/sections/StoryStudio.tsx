import { useState } from 'react';
import { Sparkles, Pencil, Check, RefreshCw, Save, AlertCircle } from 'lucide-react';
import { StageHeader } from '../ui/StageHeader';
import { StageTracker } from '../ui/StageTracker';
import { aiGenerateStory, readableProfile } from '../../lib/aiGeneration';
import { useProject } from '../../lib/projectContext';
import { GENRE_LABELS } from '../../lib/genres';
import { NoProjectState } from './EpisodeStudio';
import type { SectionId, ProductionStage } from '../../types';

interface StoryStudioProps {
  stages: ProductionStage[];
  onNavigate: (section: SectionId) => void;
  onBack: () => void;
  onApprove: () => void;
  onCreateProject: () => void;
  goDashboard: () => void;
}

export function StoryStudio({ stages, onNavigate, onBack, onApprove, onCreateProject, goDashboard }: StoryStudioProps) {
  const { project, story, setStory, approveStory, storyApproved, providersState } = useProject();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [generating, setGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [usedAI, setUsedAI] = useState(false);

  if (!project) return <NoProjectState onCreateProject={onCreateProject} onGoDashboard={goDashboard} />;

  const handleGenerate = async () => {
    setGenerating(true);
    setAiError(null);
    try {
      const result = await aiGenerateStory(project, story ? story.version : 0, providersState);
      setStory(result.data);
      setUsedAI(result.usedAI);
      if (result.error) setAiError(result.error);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : String(e));
    } finally {
      setGenerating(false);
    }
  };

  const startEdit = () => {
    if (!story) return;
    setDraft(JSON.stringify({
      hook: story.hook, logline: story.logline, setting: story.setting, protagonist: story.protagonist,
      antagonist: story.antagonist, conflict: story.conflict, actOne: story.actOne,
      actTwo: story.actTwo, actThree: story.actThree, twist: story.twist, resolution: story.resolution,
      fullStory: story.fullStory,
    }, null, 2));
    setEditing(true);
  };

  const saveEdit = () => {
    if (!story) return;
    try {
      const parsed = JSON.parse(draft);
      setStory({
        ...story,
        hook: String(parsed.hook ?? story.hook),
        logline: String(parsed.logline ?? story.logline),
        setting: String(parsed.setting ?? story.setting),
        protagonist: readableProfile(parsed.protagonist ?? story.protagonist),
        antagonist: readableProfile(parsed.antagonist ?? story.antagonist),
        conflict: String(parsed.conflict ?? story.conflict),
        actOne: String(parsed.actOne ?? story.actOne),
        actTwo: String(parsed.actTwo ?? story.actTwo),
        actThree: String(parsed.actThree ?? story.actThree),
        twist: String(parsed.twist ?? story.twist),
        resolution: String(parsed.resolution ?? story.resolution),
        fullStory: String(parsed.fullStory ?? story.fullStory),
      });
      setEditing(false);
    } catch {
      // keep the editor open on invalid JSON
    }
  };

  const hasStory = story !== null;

  return (
    <div className="p-6 md:p-8 animate-fade-in-up">
      <StageTracker stages={stages} currentStage="story" onNavigate={onNavigate} />
      <div className="mt-6">
        <StageHeader
          title="Story Studio"
          subtitle={hasStory ? `Review the generated story for “${project.title}”` : 'Generate your movie story from the project details'}
          onBack={onBack}
          backLabel="Back to Dashboard"
          onApprove={hasStory ? onApprove : undefined}
        >
          {hasStory && !editing && (
            <>
              <button
                onClick={startEdit}
                className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-9 px-4 rounded-lg text-xs font-bold text-white/80 hover:text-white bg-white/5 border border-white/10 hover:border-white/20 hover:bg-white/[0.09] transition-all"
              >
                <Pencil size={14} />
                Edit Story
              </button>
              <button
                onClick={handleGenerate}
                className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-9 px-4 rounded-lg text-xs font-bold text-white/80 hover:text-white bg-white/5 border border-white/10 hover:border-white/20 hover:bg-white/[0.09] transition-all"
              >
                <RefreshCw size={14} />
                Regenerate
              </button>
            </>
          )}
        </StageHeader>
      </div>

      {!hasStory ? (
        <div className="max-w-3xl mx-auto mt-10 flex flex-col items-center text-center gap-5 p-8 rounded-3xl border border-white/5 bg-app-card">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center">
            <Sparkles size={26} className="text-primary" />
          </div>
          <div>
            <h2 className="text-lg font-black text-white mb-2">Ready to build “{project.title}”</h2>
            <p className="text-sm text-secondary leading-relaxed max-w-md">
              This will generate a complete story from your premise, genres and details — plot, characters, conflict, twist and resolution.
            </p>
          </div>
          <button
            onClick={handleGenerate}
            disabled={generating}
            className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-10 px-5 rounded-lg text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-glow-sm active:scale-[0.98] transition-all disabled:opacity-40"
          >
            {generating ? 'Generating…' : (
              <>
                <Sparkles size={16} />
                Generate Story
              </>
            )}
          </button>
          {usedAI && !aiError && (
            <div className="text-[10px] font-bold text-success flex items-center gap-1.5 mt-2">
              <Check size={12} /> Generated via AI provider
            </div>
          )}
          {aiError && (
            <div className="text-[10px] font-bold text-warning flex items-center gap-1.5 mt-2 max-w-md">
              <AlertCircle size={12} /> Story generation failed. Your previous story is unchanged. {aiError}
            </div>
          )}
        </div>
      ) : editing ? (
        <div className="max-w-4xl space-y-4">
          <div className="bg-app-card border border-primary/30 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-primary uppercase tracking-wider">Editing story fields</span>
              <span className="text-[10px] text-muted">JSON — one field per story element</span>
            </div>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={22}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-xs font-mono focus:outline-none focus:border-primary/50 transition-colors resize-none leading-relaxed"
            />
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setEditing(false)} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-9 px-4 rounded-lg text-xs font-bold text-white/60 hover:text-white hover:bg-white/5 transition-all">Cancel</button>
              <button onClick={saveEdit} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-9 px-5 py-2.5 rounded-lg text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-glow-sm active:scale-[0.98] transition-all">
                <Save size={14} /> Save Changes
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="max-w-4xl space-y-4">
          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-6 text-center">
            <div className="text-xs font-black text-primary uppercase tracking-[0.3em] mb-2">Generated Title</div>
            <h2 className="text-2xl md:text-3xl font-black text-white tracking-tight">{story.title}</h2>
          </div>
          <StoryCard label="Opening Hook" text={story.hook} accent />
          <StoryCard label="Logline" text={story.logline} />
          <StoryCard label="Complete Story" text={story.fullStory} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <StoryCard label="Protagonist" text={story.protagonist} />
            <StoryCard label="Antagonist" text={story.antagonist} />
          </div>
          <StoryCard label="Setting" text={story.setting} />
          <StoryCard label="Act One" text={story.actOne} />
          <StoryCard label="Act Two" text={story.actTwo} />
          <StoryCard label="Act Three" text={story.actThree} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <StoryCard label="Central Conflict" text={story.conflict} />
            <StoryCard label="Major Twist" text={story.twist} />
          </div>
          <StoryCard label="Ending" text={story.resolution} />
          {storyApproved && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-success/10 border border-success/20">
              <Check size={14} className="text-success" />
              <span className="text-xs font-bold text-success">Story approved — you can still edit or regenerate; downstream studios use this story.</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function StoryCard({ label, text, accent }: { label: string; text: string; accent?: boolean }) {
  return (
    <div className={`rounded-2xl border p-5 ${accent ? 'bg-primary/5 border-primary/20' : 'bg-app-card border-white/5'}`}>
      <div className="text-xs font-bold uppercase tracking-wider mb-2 text-primary">{label}</div>
      <p className="text-sm text-white/90 leading-relaxed whitespace-pre-wrap">{readableProfile(text)}</p>
    </div>
  );
}

// Genres helper retained for subtitle context
export function genreSummary(genres: string[]): string {
  return genres.map((g) => GENRE_LABELS[g] ?? g).join(', ');
}
