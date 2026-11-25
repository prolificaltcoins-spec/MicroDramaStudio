import { useState, useMemo, useEffect } from 'react';
import {
  Youtube, ClipboardPaste, Sparkles, RefreshCw, Check, AlertCircle, Film,
  FileText, ArrowRight, Play, Users, MapPin, Clapperboard, Lightbulb, TrendingUp,
  MonitorPlay, Loader2, Shield, Wand2,
} from 'lucide-react';
import { StageHeader } from '../ui/StageHeader';
import { Button } from '../ui/Button';
import { fetchYouTubeTranscript, aiAnalyzeTranscript, aiGenerateBlueprint, blueprintToStory, planEpisodesFromTranscript } from '@/lib/referenceStudio';
import { useProject } from '@/lib/projectContext';
import type { SectionId, StoryFormat, AspectRatio, ProjectConfig, ReferenceState, GeneratedStory, ProductionMode, ReferenceAnalysis, ReferenceBlueprint } from '@/types';

interface Props {
  onNavigate: (section: SectionId) => void;
  onBack: () => void;
  onProceed: () => void;
}

const MIN_TRANSCRIPT_LENGTH = 200;
const ASPECT_OPTIONS: AspectRatio[] = ['16:9', '9:16', '1:1', '21:9', '4:5'];

type PipelineStep = 'idle' | 'analyzing' | 'blueprinting' | 'creating' | 'done' | 'error';

export function ReferenceMovieStudio({ onBack, onProceed }: Props) {
  const {
    project, projectId, reference, providersState,
    setReference, setReferenceTranscript, setReferenceStyle, setReferenceAnalysis, setReferenceBlueprint,
    createReferenceProject,
    startNewReferenceProject,
  } = useProject();

  const [inputTab, setInputTab] = useState<'youtube' | 'paste'>('youtube');
  const [youtubeUrl, setYoutubeUrl] = useState(reference?.transcript?.youtubeUrl ?? '');
  const [pastedText, setPastedText] = useState('');
  const [editedTranscript, setEditedTranscript] = useState(reference?.transcript?.content ?? '');
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [transcriptConfirmed, setTranscriptConfirmed] = useState(reference?.transcriptApproved ?? false);
  const [pipelineStep, setPipelineStep] = useState<PipelineStep>('idle');
  const [pipelineError, setPipelineError] = useState<string | null>(null);

  // Local production settings
  const [format, setFormatState] = useState<StoryFormat>(project?.format ?? reference?.style ?? 'recap');
  const [productionMode, setProductionModeState] = useState<ProductionMode>(
    project?.productionMode ?? reference?.productionMode ?? 'faithful'
  );
  const [episodes, setEpisodes] = useState(project?.episodes ?? 1);
  const [duration, setDuration] = useState(project?.durationPerEpisode ?? 8);
  // Auto-sync: while the user has not touched the controls, episodes/duration follow
  // the shared transcript-based plan. Any manual edit stops the auto-sync.
  const [manualOverride, setManualOverride] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(project?.aspectRatio ?? '16:9');
  const [customTitle, setCustomTitle] = useState('');

  const setFormat = (f: StoryFormat) => {
    setFormatState(f);
    setReferenceStyle(f);
  };

  const setProductionMode = (m: ProductionMode) => {
    setProductionModeState(m);
    setReference({ productionMode: m });
  };

  const transcript = reference?.transcript ?? null;
  const analysis = reference?.analysis ?? null;
  const blueprint = reference?.blueprint ?? null;

  const isReferenceProjectOpen = !!project && !!projectId && project.isReference === true && reference?.blueprintApproved;

  const videoIdMatch = youtubeUrl.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/);
  const isValidYoutubeUrl = !!videoIdMatch || /^[a-zA-Z0-9_-]{11}$/.test(youtubeUrl.trim());

  const effectiveTranscript = editedTranscript.trim() || transcript?.content?.trim() || '';
  const charCount = effectiveTranscript.length;

  // Same calculation for BOTH input methods — everything converges on effectiveTranscript
  const plan = useMemo(
    () => (effectiveTranscript.length >= MIN_TRANSCRIPT_LENGTH ? planEpisodesFromTranscript(effectiveTranscript, format) : null),
    [effectiveTranscript, format],
  );
  useEffect(() => {
    if (plan && !manualOverride) {
      setEpisodes(plan.episodes);
      setDuration(plan.durationPerEpisode);
    }
  }, [plan, manualOverride]);

  const canCreate = transcriptConfirmed && effectiveTranscript.length >= MIN_TRANSCRIPT_LENGTH && pipelineStep !== 'analyzing' && pipelineStep !== 'blueprinting' && pipelineStep !== 'creating';

  const handleExtract = async () => {
    setExtracting(true);
    setExtractError(null);
    const result = await fetchYouTubeTranscript(youtubeUrl.trim());
    setExtracting(false);
    if (!result.ok || !result.transcript) {
      setExtractError(result.error ?? 'Failed to extract transcript.');
      return;
    }
    setReferenceTranscript({
      source: 'youtube',
      youtubeUrl: youtubeUrl.trim(),
      videoId: result.videoId,
      content: result.transcript,
      extractedAt: new Date().toISOString(),
      metadata: result.metadata,
    });
    setEditedTranscript(result.transcript);
    setTranscriptConfirmed(false);
  };

  const handleSavePasted = () => {
    if (pastedText.trim().length < MIN_TRANSCRIPT_LENGTH) return;
    setReferenceTranscript({
      source: 'paste',
      content: pastedText.trim(),
      extractedAt: new Date().toISOString(),
    });
    setEditedTranscript(pastedText.trim());
    setTranscriptConfirmed(false);
  };

  const handleConfirmTranscript = () => {
    if (editedTranscript.trim().length < MIN_TRANSCRIPT_LENGTH) return;
    setReferenceTranscript({
      ...(transcript ?? { source: 'paste' as const, content: '' }),
      content: editedTranscript,
      extractedAt: transcript?.extractedAt ?? new Date().toISOString(),
    });
    setTranscriptConfirmed(true);
    setPipelineStep('idle');
    setPipelineError(null);
  };

  const handleReopenTranscript = () => {
    setTranscriptConfirmed(false);
    setPipelineStep('idle');
  };

  // ONE primary action: Analyse & Create Movie
  const handleAnalyseAndCreate = async () => {
    if (!canCreate) return;
    setPipelineStep('analyzing');
    setPipelineError(null);

    try {
      // Step 1: Analyse the transcript (always re-analyse to ensure fresh data from approved transcript)
      const transcriptForAnalysis = {
        ...(transcript ?? { source: 'paste' as const, content: '' }),
        content: effectiveTranscript,
      };
      const analyzeResult = await aiAnalyzeTranscript(transcriptForAnalysis, providersState);
      if (!analyzeResult.data || analyzeResult.error) {
        setPipelineError(analyzeResult.error ?? 'Analysis failed.');
        setPipelineStep('error');
        return;
      }
      setReferenceAnalysis(analyzeResult.data);
      const currentAnalysis = analyzeResult.data;

      // Step 2: Generate blueprint with the selected production mode
      setPipelineStep('blueprinting');
      const config: ProjectConfig = {
        title: customTitle.trim() || 'Reference Movie',
        format,
        genres: [],
        subgenres: [],
        aspectRatio,
        episodes,
        durationPerEpisode: duration,
        premise: currentAnalysis.premise,
        hook: format === 'recap' ? currentAnalysis.premise : undefined,
        isReference: true,
        productionMode,
        createdAt: new Date().toISOString(),
      };
      const bpResult = await aiGenerateBlueprint(currentAnalysis, format, config, providersState, productionMode);
      if (!bpResult.data || bpResult.error) {
        setPipelineError(bpResult.error ?? 'Blueprint generation failed.');
        setPipelineStep('error');
        return;
      }
      setReferenceBlueprint(bpResult.data);
      const currentBlueprint = bpResult.data;

      // Step 3: Build final project config from blueprint
      setPipelineStep('creating');
      const finalConfig: ProjectConfig = {
        title: customTitle.trim() || currentBlueprint.title.trim() || 'Reference Movie',
        format,
        genres: [],
        subgenres: [],
        aspectRatio,
        episodes,
        durationPerEpisode: duration,
        premise: currentBlueprint.premise.trim(),
        hook: format === 'recap' ? currentBlueprint.premise.trim() : undefined,
        isReference: true,
        productionMode,
        createdAt: new Date().toISOString(),
      };

      const derivedStory: GeneratedStory = blueprintToStory(currentBlueprint, currentAnalysis);

      const refState: ReferenceState = {
        transcript: transcript?.content?.trim() ? transcript : { source: 'paste', content: effectiveTranscript, extractedAt: new Date().toISOString() },
        transcriptApproved: true,
        style: format,
        productionMode,
        analysis: currentAnalysis,
        analysisApproved: true,
        blueprint: currentBlueprint,
        blueprintApproved: true,
      };

      await createReferenceProject(finalConfig, refState, derivedStory);
      setPipelineStep('done');
    } catch (e) {
      setPipelineError(e instanceof Error ? e.message : String(e));
      setPipelineStep('error');
    }
  };

  const isValidEpisodes = Number.isInteger(episodes) && episodes >= 1 && episodes <= 500;
  const isValidDuration = duration > 0 && duration <= 600;

  // --- Already-open reference project view ---
  if (isReferenceProjectOpen) {
    return (
      <div className="p-6 md:p-10 max-w-5xl mx-auto animate-fade-in-up">
        <StageHeader title="Reference Movie Studio" subtitle="Your reference movie project is ready" onBack={onBack} backLabel="Dashboard">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="secondary" onClick={startNewReferenceProject} className="h-9 px-4">
              <RefreshCw size={12} /> New Reference Project
            </Button>
            <Button variant="primary" onClick={onProceed} className="h-9 px-5">
              Open Story Development <ArrowRight size={13} strokeWidth={3} />
            </Button>
          </div>
        </StageHeader>
        {blueprint && (
          <div className="mt-6 space-y-4">
            <div className="p-5 rounded-2xl bg-gradient-to-br from-primary/10 to-transparent border border-primary/20">
              <div className="flex items-center gap-2 mb-1">
                <p className="text-[10px] font-black text-primary tracking-[0.2em] uppercase">
                  {project?.productionMode === 'original' ? 'Original Inspired by Reference' : 'Faithful Movie Recreation'}
                </p>
              </div>
              <h3 className="text-xl font-black text-white">{blueprint.title}</h3>
              <p className="text-sm text-white/80 mt-2 leading-relaxed">{blueprint.premise}</p>
            </div>
            {transcript && (
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                <p className="text-xs font-bold text-secondary uppercase tracking-wider mb-1">Source Transcript</p>
                <p className="text-xs text-white/60">
                  {transcript.source === 'youtube' ? `YouTube: ${transcript.metadata?.title ?? transcript.youtubeUrl}` : 'Pasted transcript'} — {transcript.content.length.toLocaleString()} chars
                </p>
              </div>
            )}
            <BlueprintView blueprint={blueprint} />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="p-6 md:p-10 max-w-5xl mx-auto animate-fade-in-up">
      <StageHeader
        title="Reference Movie Studio"
        subtitle="Base your production on a reference movie — via YouTube transcript or pasted text"
        onBack={onBack}
        backLabel="Dashboard"
      />

      {/* Step 1 — Source Transcript */}
      <Section title="1. Source Transcript" done={transcriptConfirmed}>
        <div className="flex gap-2 mb-5">
          <TabButton active={inputTab === 'youtube'} onClick={() => setInputTab('youtube')} icon={Youtube} label="YouTube URL" />
          <TabButton active={inputTab === 'paste'} onClick={() => setInputTab('paste')} icon={ClipboardPaste} label="Paste Transcript" />
        </div>

        {inputTab === 'youtube' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="url"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm placeholder:text-muted focus:outline-none focus:border-primary/50 transition-colors"
              />
              <Button variant="primary" onClick={() => void handleExtract()} disabled={!isValidYoutubeUrl || extracting} className="h-12 px-6">
                {extracting ? <RefreshCw size={14} className="animate-spin" /> : <Play size={14} />}
                {extracting ? 'Extracting…' : 'Extract Transcript'}
              </Button>
            </div>
            {youtubeUrl && !isValidYoutubeUrl && (
              <p className="text-xs text-warning flex items-center gap-2"><AlertCircle size={13} /> Enter a valid YouTube URL or 11-character video ID.</p>
            )}
            {extractError && (
              <div className="p-4 rounded-xl border border-danger/25 bg-danger/5 space-y-2">
                <p className="text-xs text-danger font-bold flex items-center gap-2"><AlertCircle size={13} /> {extractError}</p>
                <button onClick={() => setInputTab('paste')} className="text-xs text-primary font-bold underline">Switch to Paste Transcript instead</button>
              </div>
            )}
            {transcript?.source === 'youtube' && (
              <div className="p-3 rounded-xl bg-success/5 border border-success/20 flex flex-wrap gap-x-6 gap-y-1">
                {transcript.metadata?.title && <span className="text-xs text-success font-bold">{transcript.metadata.title}</span>}
                {transcript.metadata?.author && <span className="text-xs text-secondary">{transcript.metadata.author}</span>}
                {transcript.metadata?.lengthText && <span className="text-xs text-secondary">{transcript.metadata.lengthText}</span>}
                {transcript.videoId && <span className="text-xs text-secondary">ID: {transcript.videoId}</span>}
              </div>
            )}
          </div>
        )}

        {inputTab === 'paste' && (
          <div className="space-y-4">
            <textarea
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste the complete movie transcript here. Long transcripts are supported — the analysis works on the full text with chunking."
              rows={12}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm leading-relaxed placeholder:text-muted focus:outline-none focus:border-primary/50 transition-colors resize-y"
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-secondary">{pastedText.length.toLocaleString()} characters</span>
              <Button variant="secondary" onClick={handleSavePasted} disabled={pastedText.trim().length < MIN_TRANSCRIPT_LENGTH} className="h-9 px-5">
                <FileText size={13} /> Use This Transcript
              </Button>
            </div>
            {pastedText.trim().length > 0 && pastedText.trim().length < MIN_TRANSCRIPT_LENGTH && (
              <p className="text-xs text-warning flex items-center gap-2"><AlertCircle size={13} /> Transcripts need at least {MIN_TRANSCRIPT_LENGTH} characters to analyze.</p>
            )}
          </div>
        )}

        {transcript && (
          <div className="mt-6 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-secondary uppercase tracking-wider">Review &amp; Edit Transcript</label>
              <span className={`text-xs ${charCount >= MIN_TRANSCRIPT_LENGTH ? 'text-success' : 'text-warning'}`}>{charCount.toLocaleString()} chars</span>
            </div>
            <textarea
              value={editedTranscript}
              onChange={(e) => { setEditedTranscript(e.target.value); setTranscriptConfirmed(false); }}
              disabled={transcriptConfirmed}
              rows={10}
              className="w-full bg-white/[0.03] border border-white/10 rounded-xl px-4 py-3 text-white/85 text-xs leading-relaxed focus:outline-none focus:border-primary/50 transition-colors resize-y font-mono disabled:opacity-60"
            />
            <div className="flex flex-wrap gap-2 justify-end">
              {!transcriptConfirmed ? (
                <Button variant="primary" onClick={handleConfirmTranscript} disabled={editedTranscript.trim().length < MIN_TRANSCRIPT_LENGTH} className="h-9 px-5">
                  <Check size={13} /> Confirm Transcript
                </Button>
              ) : (
                <Button variant="secondary" onClick={handleReopenTranscript} className="h-9 px-4">
                  <RefreshCw size={12} /> Edit Again
                </Button>
              )}
            </div>
          </div>
        )}
      </Section>

      {/* Step 2 — Format Selection */}
      <Section title="2. Production Format" done={!!format}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {([
            { id: 'recap' as const, label: 'Recap Style', icon: Play, desc: 'Narrator-led. No character dialogue. Strong hook, chronological storytelling, emotional reveals.' },
            { id: 'dialogue' as const, label: 'Dialogue Style', icon: Users, desc: 'Dialogue-driven. Named characters, natural conversations, screenplay structure, actions and reactions.' },
          ]).map((opt) => (
            <button key={opt.id} onClick={() => setFormat(opt.id)}
              className={`text-left p-5 rounded-2xl border transition-all ${format === opt.id ? 'bg-primary/10 border-primary/40 shadow-glow-sm' : 'bg-white/[0.03] border-white/10 hover:border-white/20'}`}>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2.5">
                  <opt.icon size={16} className={format === opt.id ? 'text-primary' : 'text-secondary'} />
                  <span className={`text-sm font-black ${format === opt.id ? 'text-primary' : 'text-white'}`}>{opt.label}</span>
                </div>
                {format === opt.id && <Check size={16} className="text-primary" />}
              </div>
              <p className="text-xs text-secondary leading-relaxed">{opt.desc}</p>
            </button>
          ))}
        </div>
      </Section>

      {/* Step 3 — Production Mode Selection */}
      <Section title="3. Production Mode" done={!!productionMode}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ModeCard
            active={productionMode === 'faithful'}
            onClick={() => setProductionMode('faithful')}
            icon={Shield}
            label="Faithful Movie Recreation"
            desc="Recreate the reference movie faithfully. Preserve its original storyline, characters, relationships, major events, conflicts, twists, and ending. Use newly written narration or dialogue — not the original transcript verbatim."
          />
          <ModeCard
            active={productionMode === 'original'}
            onClick={() => setProductionMode('original')}
            icon={Wand2}
            label="Original Movie Inspired by Reference"
            desc="Create a genuinely new movie inspired by the reference's storytelling techniques, genre, themes, and cinematic approach. New storyline, characters, conflicts, and plot developments are allowed."
          />
        </div>
      </Section>

      {/* Step 4 — Production Settings */}
      <Section title="4. Production Settings">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 p-5 rounded-2xl bg-white/[0.02] border border-white/[0.07]">
          <div>
            <label className="text-xs font-bold text-secondary uppercase tracking-wider mb-2 block">Project Title (optional)</label>
            <input type="text" value={customTitle} onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Leave blank to let AI generate one"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm placeholder:text-muted focus:outline-none focus:border-primary/50 transition-colors" />
          </div>
          <div>
            <label className="text-xs font-bold text-secondary uppercase tracking-wider mb-2 block">Aspect Ratio</label>
            <div className="flex flex-wrap gap-2">
              {ASPECT_OPTIONS.map((ar) => (
                <button key={ar} onClick={() => setAspectRatio(ar)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${aspectRatio === ar ? 'bg-primary text-primary-foreground' : 'bg-white/[0.04] border border-white/10 text-secondary hover:text-white'}`}>
                  {ar}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="text-xs font-bold text-secondary uppercase tracking-wider mb-2 block">Episodes</label>
            <div className="flex items-center gap-3">
              <button onClick={() => { setManualOverride(true); setEpisodes(Math.max(1, episodes - 1)); }}
                className="w-9 h-9 rounded-lg bg-white/[0.04] border border-white/10 text-secondary hover:text-white flex items-center justify-center transition-colors shrink-0">
                –
              </button>
              <input type="number" min={1} max={500} value={episodes}
                onChange={(e) => { setManualOverride(true); const v = parseInt(e.target.value, 10); setEpisodes(Number.isNaN(v) ? 1 : Math.max(1, Math.min(500, v))); }}
                className="w-20 text-center bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm font-bold focus:outline-none focus:border-primary/50 transition-colors" />
              <button onClick={() => { setManualOverride(true); setEpisodes(Math.min(500, episodes + 1)); }}
                className="w-9 h-9 rounded-lg bg-white/[0.04] border border-white/10 text-secondary hover:text-white flex items-center justify-center transition-colors shrink-0">
                +
              </button>
              <span className="text-xs text-secondary">episodes</span>
            </div>
            {!isValidEpisodes && <p className="text-xs text-warning mt-1">Enter a whole number from 1 to 500.</p>}
          </div>
          <div>
            <label className="text-xs font-bold text-secondary uppercase tracking-wider mb-2 block">Minutes per Episode</label>
            <div className="flex items-center gap-3">
              <button onClick={() => { setManualOverride(true); setDuration(Math.max(1, Math.round((duration - 1) * 10) / 10)); }}
                className="w-9 h-9 rounded-lg bg-white/[0.04] border border-white/10 text-secondary hover:text-white flex items-center justify-center transition-colors shrink-0">
                –
              </button>
              <input type="number" min={1} max={600} step={1} value={duration}
                onChange={(e) => { setManualOverride(true); const v = parseFloat(e.target.value); setDuration(Number.isNaN(v) ? 1 : Math.max(1, Math.min(600, v))); }}
                className="w-20 text-center bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm font-bold focus:outline-none focus:border-primary/50 transition-colors" />
              <button onClick={() => { setManualOverride(true); setDuration(Math.min(600, Math.round((duration + 1) * 10) / 10)); }}
                className="w-9 h-9 rounded-lg bg-white/[0.04] border border-white/10 text-secondary hover:text-white flex items-center justify-center transition-colors shrink-0">
                +
              </button>
              <span className="text-xs text-secondary">minutes</span>
            </div>
            {!isValidDuration && <p className="text-xs text-warning mt-1">Enter a positive number of minutes (up to 600).</p>}
          </div>
          {plan && (
            <div className="md:col-span-2 p-3 rounded-xl bg-primary/5 border border-primary/20">
              <p className="text-xs font-bold text-primary">Recommended from transcript: {plan.episodes} episode{plan.episodes === 1 ? '' : 's'} × {plan.durationPerEpisode} min</p>
              <p className="text-[11px] text-secondary mt-1">{plan.wordCount.toLocaleString()} words ≈ {plan.estimatedRuntimeMinutes} min of finished narration. {plan.basis}. Adjust freely — this is a starting point, not a requirement.</p>
              {manualOverride && (episodes !== plan.episodes || duration !== plan.durationPerEpisode) && (
                <button onClick={() => setManualOverride(false)} className="text-[11px] font-bold text-primary underline mt-1">Use recommendation again</button>
              )}
            </div>
          )}
        </div>
      </Section>

      {/* Primary Action — Analyse & Create Movie */}
      {transcriptConfirmed && (
        <div className="mt-10 p-6 rounded-2xl bg-gradient-to-br from-primary/8 to-transparent border border-primary/20">
          <div className="flex items-center gap-3 mb-4">
            <MonitorPlay size={20} className="text-primary" />
            <div>
              <p className="text-sm font-black text-white">Ready to Generate</p>
              <p className="text-xs text-secondary mt-0.5">
                {format === 'recap' ? 'Recap' : 'Dialogue'} · {productionMode === 'faithful' ? 'Faithful Recreation' : 'Original Inspired'} · {episodes} eps · {duration}min each
              </p>
            </div>
          </div>

          {/* Progress display */}
          {pipelineStep !== 'idle' && pipelineStep !== 'done' && (
            <div className="mb-4 space-y-2">
              <ProgressRow label="Analysing transcript" active={pipelineStep === 'analyzing'} done={pipelineStep === 'blueprinting' || pipelineStep === 'creating'} />
              <ProgressRow label="Generating production blueprint" active={pipelineStep === 'blueprinting'} done={pipelineStep === 'creating'} />
              <ProgressRow label="Creating project & saving" active={pipelineStep === 'creating'} done={false} />
            </div>
          )}

          {pipelineError && (
            <div className="mb-4 p-3 rounded-xl border border-danger/25 bg-danger/5">
              <p className="text-xs text-danger font-bold flex items-start gap-2"><AlertCircle size={13} className="shrink-0 mt-0.5" /> {pipelineError}</p>
            </div>
          )}

          <Button variant="primary" onClick={() => void handleAnalyseAndCreate()} disabled={!canCreate || !isValidEpisodes || !isValidDuration} className="h-10 px-6">
            {pipelineStep === 'analyzing' || pipelineStep === 'blueprinting' || pipelineStep === 'creating' ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Sparkles size={14} />
            )}
            {pipelineStep === 'analyzing' ? 'Analysing transcript…' :
             pipelineStep === 'blueprinting' ? 'Generating blueprint…' :
             pipelineStep === 'creating' ? 'Creating project…' :
             pipelineStep === 'done' ? 'Complete!' :
             'Analyse & Create Movie'}
          </Button>
          {!transcriptConfirmed && (
            <p className="text-xs text-secondary mt-3">Confirm your transcript above to unlock generation.</p>
          )}
        </div>
      )}

      {/* Show analysis + blueprint results after generation */}
      {analysis && pipelineStep !== 'idle' && (
        <Section title="Analysis Result" done={pipelineStep === 'blueprinting' || pipelineStep === 'creating' || pipelineStep === 'done'}>
          <AnalysisView analysis={analysis} />
        </Section>
      )}
      {blueprint && (pipelineStep === 'done' || pipelineStep === 'error') && (
        <Section title="Production Blueprint" done={pipelineStep === 'done'}>
          <BlueprintView blueprint={blueprint} />
          {pipelineStep === 'done' && (
            <div className="mt-4 flex justify-end">
              <Button variant="primary" onClick={onProceed} className="h-9 px-5">
                Open Story Development <ArrowRight size={13} strokeWidth={3} />
              </Button>
            </div>
          )}
        </Section>
      )}
    </div>
  );
}

function ProgressRow({ label, active, done }: { label: string; active: boolean; done: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      {active ? <Loader2 size={13} className="text-primary animate-spin" /> : done ? <Check size={13} className="text-success" /> : <div className="w-3.5 h-3.5 rounded-full border border-white/20" />}
      <span className={`text-xs ${active ? 'text-primary font-bold' : done ? 'text-success' : 'text-secondary'}`}>{label}</span>
    </div>
  );
}

function ModeCard({ active, onClick, icon: Icon, label, desc }: { active: boolean; onClick: () => void; icon: React.ElementType; label: string; desc: string }) {
  return (
    <button onClick={onClick}
      className={`text-left p-5 rounded-2xl border transition-all ${active ? 'bg-primary/10 border-primary/40 shadow-glow-sm' : 'bg-white/[0.03] border-white/10 hover:border-white/20'}`}>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2.5">
          <Icon size={16} className={active ? 'text-primary' : 'text-secondary'} />
          <span className={`text-sm font-black ${active ? 'text-primary' : 'text-white'}`}>{label}</span>
        </div>
        {active && <Check size={16} className="text-primary" />}
      </div>
      <p className="text-xs text-secondary leading-relaxed">{desc}</p>
    </button>
  );
}

function Section({ title, done, children }: { title: string; done?: boolean; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <div className="flex items-center gap-3 mb-4">
        <h2 className="text-sm font-black text-white tracking-wider uppercase">{title}</h2>
        {done && <span className="text-[10px] font-black text-success flex items-center gap-1"><Check size={11} /> Done</span>}
      </div>
      {children}
    </section>
  );
}

function TabButton({ active, onClick, icon: Icon, label }: { active: boolean; onClick: () => void; icon: React.ElementType; label: string }) {
  return (
    <button onClick={onClick}
      className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all ${active ? 'bg-primary text-primary-foreground shadow-glow-sm' : 'bg-white/[0.04] border border-white/10 text-secondary hover:text-white'}`}>
      <Icon size={14} /> {label}
    </button>
  );
}

function AnalysisView({ analysis }: { analysis: ReferenceAnalysis }) {
  return (
    <div className="space-y-4">
      <Card icon={Lightbulb} title="Premise"><p>{analysis.premise}</p></Card>
      <Card icon={TrendingUp} title="Plot Progression"><p>{analysis.plotProgression}</p></Card>
      {analysis.majorTurningPoints.length > 0 && <Card title="Major Turning Points"><List items={analysis.majorTurningPoints} /></Card>}
      {analysis.characters.length > 0 && (
        <Card title="Characters">
          <div className="space-y-2">
            {analysis.characters.map((c, i) => (
              <div key={i} className="p-3 rounded-xl bg-white/[0.03] border border-white/5">
                <p className="text-xs font-black text-white">{c.name}</p>
                <p className="text-xs text-secondary mt-1">{c.motivation}</p>
                {c.relationships && <p className="text-xs text-secondary/80 mt-0.5">{c.relationships}</p>}
              </div>
            ))}
          </div>
        </Card>
      )}
      <Card title="Conflicts"><p>{analysis.conflicts}</p></Card>
      {analysis.episodeDevelopments.length > 0 && <Card title="Episode-Worthy Developments"><List items={analysis.episodeDevelopments} /></Card>}
      {analysis.cliffhangers.length > 0 && <Card title="Cliffhangers"><List items={analysis.cliffhangers} /></Card>}
      {analysis.settings.length > 0 && <Card icon={MapPin} title="Settings"><List items={analysis.settings} /></Card>}
      {analysis.themes.length > 0 && <Card title="Themes"><List items={analysis.themes} /></Card>}
      {analysis.aiInterpretations && (
        <Card title="AI Interpretations (not directly stated in transcript)">
          <p className="text-warning/90">{analysis.aiInterpretations}</p>
        </Card>
      )}
    </div>
  );
}

function BlueprintView({ blueprint }: { blueprint: ReferenceBlueprint }) {
  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-gradient-to-br from-primary/10 to-transparent border border-primary/20">
        <p className="text-[10px] font-black text-primary tracking-[0.2em] uppercase">Production</p>
        <h3 className="text-xl font-black text-white mt-1">{blueprint.title}</h3>
        <p className="text-sm text-white/80 mt-2 leading-relaxed">{blueprint.premise}</p>
      </div>
      <Card title="Storyline"><p>{blueprint.storyline}</p></Card>
      <Card title="Plot Progression"><p>{blueprint.plotProgression}</p></Card>
      {blueprint.characters.length > 0 && (
        <Card icon={Users} title="Characters">
          <div className="space-y-2">
            {blueprint.characters.map((c, i) => (
              <div key={i} className="p-3 rounded-xl bg-white/[0.03] border border-white/5">
                <p className="text-xs font-black text-white">{c.name} <span className="text-primary font-bold">· {c.role}</span></p>
                <p className="text-xs text-secondary mt-1">{c.personality}</p>
                {c.relationships && <p className="text-xs text-secondary/80 mt-0.5">{c.relationships}</p>}
              </div>
            ))}
          </div>
        </Card>
      )}
      <Card title="Conflicts"><p>{blueprint.conflicts}</p></Card>
      {blueprint.twists && <Card title="Twists"><p>{blueprint.twists}</p></Card>}
      {blueprint.locations.length > 0 && <Card icon={MapPin} title="Locations"><List items={blueprint.locations} /></Card>}
      {blueprint.worldBuilding && <Card title="World-Building"><p>{blueprint.worldBuilding}</p></Card>}
      {blueprint.visualDirection && <Card icon={Clapperboard} title="Visual Direction"><p>{blueprint.visualDirection}</p></Card>}
      {blueprint.episodeBreakdown.length > 0 && (
        <Card title={`Episode Breakdown (${blueprint.episodeBreakdown.length} episodes)`}>
          <div className="space-y-2">
            {blueprint.episodeBreakdown.map((ep) => (
              <div key={ep.number} className="p-3 rounded-xl bg-white/[0.03] border border-white/5">
                <p className="text-xs font-black text-white">EP{ep.number} · {ep.title}</p>
                <p className="text-xs text-secondary mt-1">{ep.synopsis}</p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function Card({ icon: Icon, title, children }: { icon?: React.ElementType; title: string; children: React.ReactNode }) {
  return (
    <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.07]">
      <div className="flex items-center gap-2 mb-2">
        {Icon && <Icon size={13} className="text-primary" />}
        <p className="text-[10px] font-black text-secondary uppercase tracking-[0.18em]">{title}</p>
      </div>
      <div className="text-xs text-white/80 leading-relaxed [&_p]:leading-relaxed">{children}</div>
    </div>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="space-y-1.5">
      {items.map((item, i) => (
        <li key={i} className="flex gap-2 text-xs text-white/80 leading-relaxed">
          <span className="text-primary mt-1">•</span> {item}
        </li>
      ))}
    </ul>
  );
}
