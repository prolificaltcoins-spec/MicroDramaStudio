import { useEffect, useState } from 'react';
import {
  Plus, Search, Trash2, FolderOpen, Film, Tv, RefreshCw, AlertTriangle,
} from 'lucide-react';
import { fetchProjects, type SavedProject } from '../../lib/db';
import { GENRE_LABELS } from '../../lib/genres';
import { useProject } from '../../lib/projectContext';
import type { SectionId } from '../../types';

interface DashboardProps {
  onNavigate: (section: SectionId) => void;
  onCreateProject: () => void;
}

type SortKey = 'updated' | 'title' | 'progress';

export function Dashboard({ onNavigate, onCreateProject }: DashboardProps) {
  const { openProject, deleteProject, project: activeProject } = useProject();
  const handleOpen = (p: SavedProject) => {
    openProject(p.id, p.data);
    // openProject computes the resume stage; navigate there directly instead of the dashboard
  };
  const [projects, setProjects] = useState<SavedProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('updated');
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setProjects(await fetchProjects());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load projects');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const progressOf = (p: SavedProject): number => {
    const approvals = p.data?.approvals ?? {};
    const keys = ['story', ...(p.data?.config?.format === 'dialogue' ? ['episodes'] : []), 'characters', 'locations', 'scenes', 'image', 'animation', 'audio'];
    const done = keys.filter((k) => approvals[k]).length;
    return Math.round((done / keys.length) * 100);
  };

  const thumbnailOf = (p: SavedProject): string | null => {
    const d = p.data;
    const slot = [...(d?.scenes ?? []), ...(d?.characters ?? []), ...(d?.locations ?? [])]
      .map((item) => item.imageSlot)
      .find((s) => s?.imageData);
    return slot?.imageData ? `data:${slot.imageMimeType ?? 'image/png'};base64,${slot.imageData}` : null;
  };

  const visible = projects
    .filter((p) => (p.data?.config?.title ?? '').toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => {
      if (sortKey === 'title') return (a.data.config.title ?? '').localeCompare(b.data.config.title ?? '');
      if (sortKey === 'progress') return progressOf(b) - progressOf(a);
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });

  const handleDelete = async (id: string) => {
    setConfirmId(null);
    try {
      await deleteProject(id);
      setProjects((prev) => prev.filter((p) => p.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete project');
    }
  };

  return (
    <div className="p-6 md:p-8 animate-fade-in-up">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight">Projects</h1>
          <p className="text-sm text-secondary mt-1">Every production you have saved, stored in your workspace database.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => void load()}
            className="flex items-center gap-2 px-3 py-2 rounded-lg border border-white/10 bg-white/5 text-xs font-bold text-white/60 hover:text-white hover:border-white/25 transition-colors"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
          <button
            onClick={onCreateProject}
            className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-9 px-5 py-2.5 rounded-lg text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-glow-sm active:scale-[0.98] transition-all"
          >
            <Plus size={14} strokeWidth={3} /> Create Project
          </button>
        </div>
      </div>

      {projects.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search projects by title…"
              className="w-full bg-white/5 border border-white/10 rounded-lg pl-9 pr-3 py-2 text-white text-xs font-bold placeholder:text-muted focus:outline-none focus:border-primary/50 transition-colors"
            />
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 p-1">
            {([['updated', 'Last updated'], ['title', 'Title'], ['progress', 'Progress']] as [SortKey, string][]).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setSortKey(key)}
                className={`px-3 py-1.5 rounded-md text-[11px] font-bold transition-colors ${sortKey === key ? 'bg-primary/15 text-primary' : 'text-white/50 hover:text-white'}`}
              >
                {label}
                {sortKey === key ? ' ↓' : ''}
              </button>
              ))}
          </div>
          <span className="text-[11px] font-bold text-white/40">
            {visible.length} of {projects.length} project{projects.length === 1 ? '' : 's'}
          </span>
        </div>
      )}

      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-app-card border border-white/5 animate-skeleton-pulse" />
          ))}
        </div>
      )}

      {error && (
        <div className="max-w-3xl mx-auto flex flex-col items-center text-center gap-3 p-8 rounded-2xl border border-danger/30 bg-danger/5 mt-4">
          <AlertTriangle size={22} className="text-danger" />
          <p className="text-sm text-white/80 font-bold">Could not load your projects.</p>
          <p className="text-xs text-secondary">{error}</p>
          <button onClick={() => void load()} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap mt-1 h-9 px-5 py-2.5 rounded-lg text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-glow-sm active:scale-[0.98] transition-all">Try Again</button>
        </div>
      )}

      {!loading && !error && visible.length === 0 && projects.length > 0 && (
        <div className="max-w-3xl mx-auto mt-10 p-10 rounded-2xl border border-white/10 bg-app-card text-center">
          <p className="text-sm text-secondary">No projects match "{query}".</p>
        </div>
      )}

      {!loading && !error && projects.length === 0 && (
        <div className="max-w-2xl mx-auto mt-16 flex flex-col items-center text-center gap-4 p-10 rounded-3xl border border-white/10 bg-app-card">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/25 flex items-center justify-center">
            <Film size={26} className="text-primary" />
          </div>
          <h2 className="text-xl font-black text-white">No projects yet</h2>
          <p className="text-sm text-secondary max-w-sm leading-relaxed">
            Create your first production — pick a format, choose genres from the Higgsfield Brain, and build the story, cast, scenes, images and audio.
          </p>
          <button onClick={onCreateProject} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-10 px-5 rounded-lg text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-glow-sm active:scale-[0.98] transition-all disabled:opacity-40">
            <Plus size={16} strokeWidth={3} /> Create Project
          </button>
        </div>
      )}

      {!loading && !error && visible.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visible.map((p) => {
            const cfg = p.data.config;
            const isReference = cfg.isReference === true;
            const isRecap = cfg.format === 'recap';
            const projectTypeLabel = isReference
              ? `Reference Movie ${isRecap ? 'Recap' : 'Dialogue'}`
              : isRecap ? 'Recap' : 'Dialogue';
            const isActive = activeProject?.title === cfg.title && activeProject?.createdAt === cfg.createdAt;
            const progress = progressOf(p);
            return (
              <div key={p.id} className={`rounded-2xl border bg-app-card transition-all hover:border-primary/30 ${confirmId === p.id ? 'border-danger/40' : 'border-white/5'}`}>
                <div className="relative h-24 rounded-t-2xl overflow-hidden bg-gradient-to-br from-primary/15 via-transparent to-accent/10 border-b border-white/5 flex items-end justify-between p-3">
                  {(() => {
                    const thumb = thumbnailOf(p);
                    return thumb ? <img src={thumb} alt="" className="absolute inset-0 w-full h-full object-cover opacity-70" /> : null;
                  })()}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
                  <span className={`relative flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] font-black uppercase tracking-wider ${isRecap ? 'bg-white/10 text-white/70' : 'bg-primary/20 text-primary'}`}>
                    {isRecap ? <Film size={10} /> : <Tv size={10} />}
                    {projectTypeLabel}
                  </span>
                  <span className="relative text-[10px] font-bold text-white/70">Updated {new Date(p.updated_at).toLocaleDateString()}</span>
                </div>
                <div className="p-4">
                  <div className="text-sm font-black text-white truncate">{cfg.title || 'Untitled'}</div>
                  <div className="flex flex-wrap gap-1 mt-2">
                    {cfg.genres.slice(0, 3).map((g) => (
                      <span key={g} className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-[9px] font-bold text-white/60">{GENRE_LABELS[g] ?? g}</span>
                    ))}
                    {cfg.genres.length > 3 && <span className="px-1.5 py-0.5 rounded bg-white/5 text-[9px] font-bold text-white/40">+{cfg.genres.length - 3}</span>}
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <div className="flex-1 h-1.5 rounded-full bg-white/5 overflow-hidden">
                      <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${progress}%` }} />
                    </div>
                    <span className="text-[10px] font-black text-white/50 tabular-nums">{progress}%</span>
                  </div>
                  <div className="flex items-center gap-2 mt-4">
                    <button
                      onClick={() => handleOpen(p)}
                      className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap flex-1 h-9 px-5 py-2.5 rounded-lg text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-glow-sm active:scale-[0.98] transition-all"
                    >
                      <FolderOpen size={12} /> {isActive ? 'Continue' : 'Open'}
                    </button>
                    {confirmId === p.id ? (
                      <div className="flex items-center gap-1">
                        <button onClick={() => void handleDelete(p.id)} className="inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap h-8 px-3 rounded-md bg-danger text-white text-[11px] font-bold hover:bg-danger/90 transition-all">Delete</button>
                        <button onClick={() => setConfirmId(null)} className="inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap h-8 px-3 rounded-md bg-white/5 border border-white/10 text-[11px] font-bold text-white/60 hover:text-white hover:bg-white/10 transition-all">Keep</button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmId(p.id)}
                        className="px-2.5 py-2 rounded-lg border border-white/10 text-white/50 hover:text-danger hover:border-danger/40 transition-colors"
                        data-tooltip="Delete project"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
