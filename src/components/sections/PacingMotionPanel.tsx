import { useEffect, useMemo, useState } from 'react';
import { Gauge, Film, AlertTriangle, CheckCircle2, Timer } from 'lucide-react';
import { useProject } from '../../lib/projectContext';
import { stripTtsBanner } from '../../lib/promptExport';
import {
  estimatePacing, formatDuration, clampVoiceSpeed, MOTION_STYLES, motionStyleInfo,
  MIN_VOICE_SPEED, MAX_VOICE_SPEED,
} from '../../lib/studioFeatures';
import { DEFAULT_PACING } from '../../types';
import type { AudioScriptItem } from '../../types';

interface Props {
  episodeNumber: number;
  /** Script lines for the current episode (spoken text drives the estimate). */
  scriptItems: AudioScriptItem[];
  /** Extra sync hook, e.g. Audio Studio's local global-speed state. */
  onSpeedChange?: (speed: number) => void;
}

/**
 * Pacing control + motion-style selector, shared by Audio Studio and Creator
 * Tools. Both settings are stored per project in data.creatorTools (existing
 * project JSON — no DB schema change) and are written into the episode
 * export bundle. The speed slider also drives the actual narrator/character
 * voice speeds used when rendering audio.
 */
export function PacingMotionPanel({ episodeNumber, scriptItems, onSpeedChange }: Props) {
  const { creatorTools, setCreatorTools, setVoiceSettings, characterVoices, setCharacterVoices } = useProject();
  const pacing = useMemo(
    () => ({ ...DEFAULT_PACING, ...creatorTools.pacing, voiceSpeed: clampVoiceSpeed(creatorTools.pacing?.voiceSpeed ?? DEFAULT_PACING.voiceSpeed) }),
    [creatorTools.pacing],
  );
  const motion = motionStyleInfo(creatorTools.motionStyle);
  const estimate = useMemo(
    () => estimatePacing(scriptItems.map((a) => stripTtsBanner(a.text)), pacing),
    [scriptItems, pacing],
  );

  const [targetText, setTargetText] = useState(String(pacing.targetDurationSeconds));
  useEffect(() => { setTargetText(String(pacing.targetDurationSeconds)); }, [pacing.targetDurationSeconds]);

  const applySpeed = (speed: number) => {
    const clamped = clampVoiceSpeed(speed);
    setCreatorTools({ pacing: { ...pacing, voiceSpeed: clamped } });
    // Keep the voices that actually render in step with the pacing slider.
    setVoiceSettings({ speed: clamped });
    if (characterVoices.length) setCharacterVoices(characterVoices.map((cv) => ({ ...cv, speed: clamped })));
    onSpeedChange?.(clamped);
  };

  const commitTarget = (raw: string) => {
    const value = Number(raw);
    if (Number.isFinite(value) && value > 0) {
      setCreatorTools({ pacing: { ...pacing, targetDurationSeconds: Math.round(value) } });
    }
  };

  const stat = 'rounded-lg bg-black/25 px-3 py-2';
  const statLabel = 'text-[9px] font-black uppercase tracking-wider text-white/40';
  const statValue = 'text-sm font-black text-white tabular-nums';

  return (
    <section className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5 space-y-4">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Pacing */}
        <div className="space-y-4">
          <h2 className="flex items-center gap-2 text-sm font-black text-white">
            <Gauge size={16} className="text-primary" /> Pacing — Episode {episodeNumber}
          </h2>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="pacing-voice-speed" className="text-[10px] font-black uppercase tracking-wider text-white/50">
                Voice speed
              </label>
              <span className="text-xs font-black tabular-nums text-primary">{pacing.voiceSpeed.toFixed(2)}×</span>
            </div>
            <input
              id="pacing-voice-speed" type="range"
              min={MIN_VOICE_SPEED} max={MAX_VOICE_SPEED} step={0.05}
              value={pacing.voiceSpeed}
              onChange={(e) => applySpeed(parseFloat(e.target.value))}
              className="h-1 w-full cursor-pointer accent-primary"
            />
            <div className="mt-1 flex justify-between text-[9px] font-bold text-white/35 tabular-nums">
              <span>{MIN_VOICE_SPEED}× slower</span><span>1.00×</span><span>{MAX_VOICE_SPEED}× faster</span>
            </div>
            <p className="mt-1 text-[11px] text-white/40">
              Applies to the narrator and all character voices when audio is rendered.
            </p>
          </div>

          <div className="flex items-end gap-3">
            <div>
              <label htmlFor="pacing-target" className="mb-1.5 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-white/50">
                <Timer size={10} /> Target duration (seconds)
              </label>
              <input
                id="pacing-target" type="number" min={5} max={3600} step={5}
                value={targetText}
                onChange={(e) => { setTargetText(e.target.value); commitTarget(e.target.value); }}
                onBlur={() => setTargetText(String(pacing.targetDurationSeconds))}
                className="h-9 w-28 rounded-md border border-white/[0.1] bg-white/[0.05] px-2 text-sm font-bold text-white tabular-nums"
              />
            </div>
            <p className="pb-2 text-[11px] text-white/40 tabular-nums">= {formatDuration(pacing.targetDurationSeconds)}</p>
          </div>

          {estimate.wordCount === 0 ? (
            <p className="text-xs text-white/50">
              No script lines for Episode {episodeNumber} yet — the runtime estimate appears once this
              episode has a script. Speed and target are saved to the project either way.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className={stat}><p className={statLabel}>Script words</p><p className={statValue}>{estimate.wordCount}</p></div>
                <div className={stat}><p className={statLabel}>Est. pace</p><p className={statValue}>{Math.round(estimate.effectiveWpm)} wpm</p></div>
                <div className={stat}><p className={statLabel}>Est. runtime</p><p className={statValue}>{formatDuration(estimate.estimatedSeconds)}</p></div>
                <div className={stat}><p className={statLabel}>Max words</p><p className={statValue}>{estimate.maxWordsForTarget}</p></div>
              </div>
              {estimate.fits ? (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-100">
                  <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
                  <span>
                    Fits the {pacing.targetDurationSeconds}s target at {pacing.voiceSpeed.toFixed(2)}× with about{' '}
                    {Math.round(pacing.targetDurationSeconds - estimate.estimatedSeconds)}s to spare
                    {estimate.wordsOfHeadroom > 0 ? ` (room for ~${estimate.wordsOfHeadroom} more words)` : ''}.
                  </span>
                </div>
              ) : (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-100">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                  <span>
                    <b>Too long for the target:</b> about {formatDuration(estimate.estimatedSeconds)} vs{' '}
                    {pacing.targetDurationSeconds}s at {pacing.voiceSpeed.toFixed(2)}× (~{Math.round(estimate.overBySeconds)}s over).
                    Trim suggestion: cut about <b>{estimate.wordsToCut} words</b> (to {estimate.maxWordsForTarget} or fewer),{' '}
                    {estimate.requiredSpeed <= MAX_VOICE_SPEED
                      ? <>raise the speed to about {estimate.requiredSpeed.toFixed(2)}×, or extend the target to about {Math.ceil(estimate.estimatedSeconds)}s.</>
                      : <>or extend the target to about {Math.ceil(estimate.estimatedSeconds)}s — even {MAX_VOICE_SPEED}× would not be fast enough for this script.</>}
                  </span>
                </div>
              )}
              <p className="text-[11px] text-white/40">
                Estimate from word count (~{Math.round(estimate.effectiveWpm)} words/min at this speed).
                Real rendered pace varies by provider and voice — check the final audio before publishing.
              </p>
            </>
          )}
        </div>

        {/* Motion style */}
        <div className="space-y-4">
          <h2 className="flex items-center gap-2 text-sm font-black text-white">
            <Film size={16} className="text-primary" /> Motion style (export / render)
          </h2>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Motion style">
            {MOTION_STYLES.map((m) => (
              <button
                key={m.id} type="button" role="radio" aria-checked={motion.id === m.id}
                onClick={() => setCreatorTools({ motionStyle: m.id })}
                className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
                  motion.id === m.id
                    ? 'border-primary bg-primary/10'
                    : 'border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06]'
                }`}
              >
                <span className={`text-xs font-black ${motion.id === m.id ? 'text-primary' : 'text-white'}`}>
                  {m.label}{motion.id === m.id ? ' ✓' : ''}
                </span>
                <span className="mt-0.5 block text-[11px] leading-snug text-white/50">{m.note}</span>
              </button>
            ))}
          </div>
          <p className="text-[11px] leading-relaxed text-white/40">
            Saved per project and written into the episode export bundle (README, render-settings.txt and
            animation-prompts.txt) for your external assembler. The studio itself does not render video,
            so this guides assembly rather than changing anything already generated.
          </p>
        </div>
      </div>
    </section>
  );
}
