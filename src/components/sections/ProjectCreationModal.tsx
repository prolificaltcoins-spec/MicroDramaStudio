import { useMemo, useState } from 'react';
import { Check, ArrowRight, ArrowLeft, Plus, Minus, Sparkles, X, Loader2, AlertTriangle, Search } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Dropdown } from '../ui/Dropdown';
import { Button } from '../ui/Button';
import { GENRES, subgenreDescription } from '../../lib/genres';
import type { StoryFormat, AspectRatio, ProjectConfig } from '../../types';

interface ProjectCreationModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (config: ProjectConfig) => Promise<void>;
}

const EPISODE_OPTIONS = [6, 8, 10, 12, 16, 20, 24, 30];
const DURATION_OPTIONS = [1, 2, 3, 5, 8, 10, 15, 20];
const SCENE_OPTIONS = [3, 4, 5, 6, 8, 10, 12];

export function ProjectCreationModal({ open, onClose, onCreate }: ProjectCreationModalProps) {
  const [step, setStep] = useState(0); // 0: format, 1: details (genres/title/production)
  const [format, setFormat] = useState<StoryFormat | null>(null);
  const [genres, setGenres] = useState<string[]>([]);
  const [subgenres, setSubgenres] = useState<string[]>([]);
  const [genreSearch, setGenreSearch] = useState('');
  const [browseGenre, setBrowseGenre] = useState('romance');
  const [title, setTitle] = useState('');
  const [premise, setPremise] = useState('');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [episodes, setEpisodes] = useState(10);
  const [duration, setDuration] = useState(3);
  const [scenesPerEpisode, setScenesPerEpisode] = useState(5);
  const [hookText, setHookText] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const reset = () => {
    setStep(0);
    setFormat(null);
    setGenres([]);
    setSubgenres([]);
    setGenreSearch('');
    setBrowseGenre('romance');
    setTitle('');
    setPremise('');
    setAspectRatio('16:9');
    setEpisodes(10);
    setDuration(3);
    setScenesPerEpisode(5);
    setHookText('');
    setCreateError(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleCreate = async () => {
    if (!canCreate || creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      await onCreate({
        title: title.trim(),
        format: format || 'dialogue',
        genres,
        subgenres,
        aspectRatio,
        episodes,
        durationPerEpisode: duration,
        scenesPerEpisode,
        premise: format === 'recap' ? '' : premise.trim(),
        hook: hookText.trim() || undefined,
        createdAt: new Date().toISOString(),
      });
      reset();
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setCreating(false);
    }
  };

  const toggleGenre = (id: string) => {
    setBrowseGenre(id);
    setGenres((prev) => {
      if (prev.includes(id)) {
        const removed = GENRES.find((g) => g.id === id);
        setSubgenres((sg) => (removed ? sg.filter((s) => !removed.subgenres.includes(s)) : sg));
        return prev.filter((x) => x !== id);
      }
      return [...prev, id];
    });
  };

  const toggleSubgenre = (s: string) => {
    const parent = GENRES.find((g) => g.subgenres.includes(s));
    if (parent) {
      setBrowseGenre(parent.id);
      setGenres((prev) => (prev.includes(parent.id) ? prev : [...prev, parent.id]));
    }
    setSubgenres((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  };

  const canProceedFormat = format !== null;
  const hasCoreDetails = title.trim().length > 0 && genres.length > 0 && episodes >= 1 && duration >= 1;
  const canCreate = format === 'recap'
    ? hasCoreDetails && hookText.trim().length > 0
    : hasCoreDetails && premise.trim().length > 0;

  const activeGenres = GENRES.filter((g) => genres.includes(g.id));
  const selectedBrowseGenre = GENRES.find((g) => g.id === browseGenre) ?? GENRES[0];
  const normalizedSearch = genreSearch.trim().toLowerCase();
  const visibleGenres = useMemo(() => {
    if (!normalizedSearch) return GENRES;
    return GENRES.filter((genre) =>
      genre.label.toLowerCase().includes(normalizedSearch) ||
      genre.subgenres.some((subgenre) => subgenre.toLowerCase().includes(normalizedSearch)),
    );
  }, [normalizedSearch]);
  const visibleSubgenres = useMemo(() => {
    const source = normalizedSearch
      ? GENRES.flatMap((genre) => genre.subgenres.map((subgenre) => ({ subgenre, genre })))
        .filter(({ subgenre, genre }) =>
          subgenre.toLowerCase().includes(normalizedSearch) || genre.label.toLowerCase().includes(normalizedSearch),
        )
      : selectedBrowseGenre.subgenres.map((subgenre) => ({ subgenre, genre: selectedBrowseGenre }));
    return source;
  }, [normalizedSearch, selectedBrowseGenre]);

  const aspectRatios: { value: AspectRatio; label: string }[] = [
    { value: '16:9', label: 'Landscape' },
    { value: '9:16', label: 'Vertical' },
    { value: '1:1', label: 'Square' },
  ];

  const steps = format === 'recap' ? ['Format', 'Details'] : ['Format', 'Details'];

  return (
    <Modal open={open} onClose={handleClose} maxWidth="max-w-5xl" title="Create New Project">
      <div className="p-6 flex flex-col min-h-0 flex-1">
        {/* Step indicator */}
        <div className="flex items-center gap-2 mb-8 shrink-0">
          {steps.map((s, idx) => (
            <div key={s} className="flex items-center gap-2 flex-1">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-black transition-all ${
                idx < step ? 'bg-success text-black' : idx === step ? 'bg-primary text-primary-foreground' : 'bg-white/5 text-white/40'
              }`}>
                {idx < step ? <Check size={12} strokeWidth={4} /> : idx + 1}
              </div>
              <span className={`text-xs font-bold whitespace-nowrap ${idx === step ? 'text-white' : 'text-white/40'}`}>{s}</span>
              {idx < steps.length - 1 && <div className={`h-px flex-1 ${idx < step ? 'bg-success/30' : 'bg-white/10'}`} />}
            </div>
          ))}
        </div>

        <div className="min-h-[280px] overflow-y-auto pr-1 -mr-1">
          {step === 0 && (
            <div className="space-y-3 animate-fade-in">
              <p className="text-sm text-secondary mb-4">Choose your story format:</p>
              {[
                { id: 'recap' as const, label: 'Recap Drama', desc: 'Narrator-led recap told across the episodes you choose. No character dialogue.' },
                { id: 'dialogue' as const, label: 'Normal Dialogue Drama', desc: 'Episode-based, dialogue-driven storytelling with full scenes.' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setFormat(opt.id)}
                  className={`w-full text-left p-4 rounded-2xl border transition-all ${
                    format === opt.id
                      ? 'bg-primary/10 border-primary/40 shadow-glow-sm'
                      : 'bg-white/5 border-white/10 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className={`text-sm font-bold ${format === opt.id ? 'text-primary' : 'text-white'}`}>{opt.label}</div>
                      <div className="text-xs text-secondary mt-1">{opt.desc}</div>
                    </div>
                    {format === opt.id && <Check size={18} className="text-primary" />}
                  </div>
                </button>
              ))}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5 animate-fade-in">
              {/* Title */}
              <div>
                <label className="text-xs font-bold text-secondary uppercase tracking-wider mb-2 block">Movie Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter your movie title"
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm placeholder:text-muted focus:outline-none focus:border-primary/50 transition-colors"
                />
              </div>

              {/* Premise / details — Dialogue only */}
              {format === 'dialogue' && (
                <div>
                  <label className="text-xs font-bold text-secondary uppercase tracking-wider mb-2 block">Story Details</label>
                  <textarea
                    value={premise}
                    onChange={(e) => setPremise(e.target.value)}
                    placeholder="Describe your idea — the situation, the characters, the world, the central tension..."
                    rows={3}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm placeholder:text-muted focus:outline-none focus:border-primary/50 transition-colors resize-none"
                  />
                </div>
              )}

              {/* Opening hook — Recap only */}
              {format === 'recap' && (
                <div>
                  <label className="text-xs font-bold text-secondary uppercase tracking-wider mb-2 block">Opening Hook</label>
                  <textarea
                    value={hookText}
                    onChange={(e) => setHookText(e.target.value)}
                    placeholder="Describe the opening hook — the gripping moment that starts your recap movie..."
                    rows={2}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm placeholder:text-muted focus:outline-none focus:border-primary/50 transition-colors resize-none"
                  />
                </div>
              )}

              {/* Genres with subgenres */}
              <div className="space-y-5">
                <div>
                  <div className="flex items-end justify-between gap-4 mb-3">
                    <div>
                      <label htmlFor="genre-search" className="text-xs font-bold text-secondary uppercase tracking-[0.18em] block">
                        Genres &amp; Subgenres
                      </label>
                      <p className="text-xs text-muted mt-1">Choose one or more genres, then refine them with subgenres.</p>
                    </div>
                    {(genres.length > 0 || subgenres.length > 0) && (
                      <span className="text-[11px] font-semibold text-primary whitespace-nowrap">
                        {genres.length + subgenres.length} selected
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/35" aria-hidden="true" />
                    <input
                      id="genre-search"
                      type="search"
                      value={genreSearch}
                      onChange={(e) => setGenreSearch(e.target.value)}
                      placeholder="Search genres, e.g. revenge, ghost, hospital"
                      className="w-full h-12 bg-[#111416] border border-white/[0.12] rounded-2xl pl-11 pr-4 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/30 transition-all"
                    />
                  </div>
                </div>

                <div className="relative -mx-1">
                  <div className="no-scrollbar flex gap-2 overflow-x-auto px-1 pb-1 snap-x" aria-label="Genre categories">
                    {visibleGenres.map((g) => {
                      const selected = genres.includes(g.id);
                      const browsing = !normalizedSearch && browseGenre === g.id;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => toggleGenre(g.id)}
                          aria-pressed={selected}
                          className={`shrink-0 snap-start rounded-full border px-4 py-2.5 text-sm font-semibold transition-all duration-200 ${
                            selected || browsing
                              ? 'border-primary/70 bg-primary/10 text-primary shadow-[0_0_20px_rgba(57,211,139,0.08)]'
                              : 'border-white/[0.12] bg-white/[0.025] text-white/65 hover:border-white/25 hover:bg-white/[0.05] hover:text-white'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            {g.label}
                            {selected && <Check size={13} strokeWidth={3} aria-hidden="true" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {visibleGenres.length === 0 && <p className="px-1 py-3 text-sm text-muted">No matching genres found.</p>}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {visibleSubgenres.map(({ subgenre, genre }) => {
                    const selected = subgenres.includes(subgenre);
                    return (
                      <button
                        key={`${genre.id}-${subgenre}`}
                        type="button"
                        onClick={() => toggleSubgenre(subgenre)}
                        aria-pressed={selected}
                        className={`group relative min-h-[142px] rounded-2xl border p-5 text-left transition-all duration-200 ${
                          selected
                            ? 'border-primary/60 bg-primary/[0.07] shadow-[0_10px_30px_rgba(57,211,139,0.07)]'
                            : 'border-white/[0.12] bg-[#111416] hover:border-white/25 hover:bg-[#15191a]'
                        }`}
                      >
                        <span className={`absolute right-5 top-5 flex h-5 w-5 items-center justify-center rounded-full border transition-all ${
                          selected ? 'border-primary bg-primary text-[#0c1110]' : 'border-white/25 bg-transparent group-hover:border-white/45'
                        }`}>
                          {selected && <Check size={12} strokeWidth={4} aria-hidden="true" />}
                        </span>
                        <span className="block pr-8 text-[15px] font-bold leading-5 text-white">{subgenre}</span>
                        <span className="mt-3 block pr-3 text-xs leading-5 text-white/55">{subgenreDescription(subgenre)}</span>
                        <span className={`mt-4 inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold tracking-wide ${
                          selected ? 'bg-primary/15 text-primary' : 'bg-white/[0.06] text-white/45'
                        }`}>{genre.label}</span>
                      </button>
                    );
                  })}
                </div>
                {visibleSubgenres.length === 0 && <p className="py-8 text-center text-sm text-muted">No matching subgenres found.</p>}

                {(genres.length > 0 || subgenres.length > 0) && (
                  <div className="flex flex-wrap gap-1.5 border-t border-white/[0.08] pt-4">
                    {activeGenres.map((g) => (
                      <span key={g.id} className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5 text-[10px] font-bold text-primary">
                        {g.label}
                        <button type="button" aria-label={`Remove ${g.label}`} onClick={() => toggleGenre(g.id)} className="hover:text-white"><X size={11} /></button>
                      </span>
                    ))}
                    {subgenres.map((s) => (
                      <span key={s} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-[10px] font-semibold text-white/65">
                        {s}
                        <button type="button" aria-label={`Remove ${s}`} onClick={() => toggleSubgenre(s)} className="hover:text-danger"><X size={11} /></button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Aspect ratio */}
              <div>
                <label className="text-xs font-bold text-secondary uppercase tracking-wider mb-2 block">Aspect Ratio</label>
                <div className="grid grid-cols-3 gap-2">
                  {aspectRatios.map((ar) => (
                    <button
                      key={ar.value}
                      onClick={() => setAspectRatio(ar.value)}
                      className={`p-3 rounded-xl border text-center transition-all ${
                        aspectRatio === ar.value
                          ? 'bg-primary/10 border-primary/40 text-primary'
                          : 'bg-white/5 border-white/10 text-white/70 hover:border-white/20'
                      }`}
                    >
                      <div className="text-xs font-bold">{ar.value}</div>
                      <div className="text-[10px] text-muted">{ar.label}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Episode controls */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-bold text-secondary uppercase tracking-wider mb-2 block">Episode Count</label>
                  <div className="flex items-center gap-2">
                    <Stepper
                      value={episodes}
                      onChange={(v) => setEpisodes(Math.min(100, Math.max(1, v)))}
                    />
                    <Dropdown
                      options={[{ value: '', label: 'Preset…' }, ...EPISODE_OPTIONS.map((n) => ({ value: String(n), label: `${n} episodes` }))]}
                      value={EPISODE_OPTIONS.includes(episodes) ? String(episodes) : ''}
                      onChange={(v) => v && setEpisodes(parseInt(v))}
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-bold text-secondary uppercase tracking-wider mb-2 block">Duration / Episode</label>
                  <div className="flex items-center gap-2">
                    <Stepper
                      value={duration}
                      onChange={(v) => setDuration(Math.min(60, Math.max(1, v)))}
                      suffix="min"
                    />
                    <Dropdown
                      options={[{ value: '', label: 'Preset…' }, ...DURATION_OPTIONS.map((n) => ({ value: String(n), label: `${n} min` }))]}
                      value={DURATION_OPTIONS.includes(duration) ? String(duration) : ''}
                      onChange={(v) => v && setDuration(parseInt(v))}
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-bold text-secondary uppercase tracking-wider mb-2 block">Scenes / Episode</label>
                  <div className="flex items-center gap-2">
                    <Stepper
                      value={scenesPerEpisode}
                      onChange={(v) => setScenesPerEpisode(Math.min(30, Math.max(1, v)))}
                    />
                    <Dropdown
                      options={[{ value: '', label: 'Preset…' }, ...SCENE_OPTIONS.map((n) => ({ value: String(n), label: `${n} scenes` }))]}
                      value={SCENE_OPTIONS.includes(scenesPerEpisode) ? String(scenesPerEpisode) : ''}
                      onChange={(v) => v && setScenesPerEpisode(parseInt(v))}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {createError && (
          <div role="alert" className="flex items-start gap-2.5 mt-6 p-3 rounded-xl border border-danger/30 bg-danger/10 text-xs text-white/85 shrink-0">
            <AlertTriangle size={14} className="text-danger shrink-0 mt-0.5" />
            <span>Your project was not saved, so it has not been opened. {createError}</span>
          </div>
        )}

        {/* Nav buttons */}
        <div className="flex items-center justify-between mt-8 pt-4 border-t border-white/5 shrink-0">
          <button
            onClick={() => (step === 0 ? handleClose() : setStep(step - 1))}
            disabled={creating}
            className="flex items-center gap-2 text-sm font-bold text-white/60 hover:text-white transition-colors disabled:opacity-40"
          >
            <ArrowLeft size={16} />
            {step === 0 ? 'Cancel' : 'Back'}
          </button>
          {step === 0 ? (
            <Button variant="primary" onClick={() => canProceedFormat && setStep(1)} disabled={!canProceedFormat} className="h-8 px-4">
              Continue
              <ArrowRight size={13} strokeWidth={3} />
            </Button>
          ) : (
            <Button variant="primary" onClick={() => void handleCreate()} disabled={!canCreate || creating} className="h-9 px-5 disabled:opacity-65">
              {creating ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              {creating ? 'Saving project...' : 'Create Project'}
            </Button>
          )}
        </div>

      </div>
    </Modal>
  );
}



function Stepper({ value, onChange, suffix }: { value: number; onChange: (v: number) => void; suffix?: string }) {
  return (
    <div className="flex items-center rounded-lg border border-white/[0.08] bg-white/[0.04] overflow-hidden shrink-0">
      <button
        onClick={() => onChange(value - 1)}
        className="w-8 h-8 flex items-center justify-center text-white/50 hover:text-white hover:bg-white/[0.08] transition-colors"
      >
        <Minus size={12} />
      </button>
      <input type="number" min={1} value={value} aria-label="Custom count"
        onChange={(e) => { const v = parseInt(e.target.value, 10); if (!Number.isNaN(v)) onChange(v); }}
        className="w-24 min-w-[6rem] px-2 bg-transparent text-center text-xs font-bold text-white tabular-nums focus:outline-none" />
      {suffix ? <span className="text-[10px] text-muted pr-1">{suffix}</span> : null}
      <button
        onClick={() => onChange(value + 1)}
        className="w-8 h-8 flex items-center justify-center text-white/50 hover:text-white hover:bg-white/[0.08] transition-colors"
      >
        <Plus size={12} />
      </button>
    </div>
  );
}
