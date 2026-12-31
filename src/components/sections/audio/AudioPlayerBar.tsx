import { Pause, Play, Square, Download } from 'lucide-react';
import { type MutableRefObject } from 'react';
import { formatDuration, playableAudio } from '@/lib/audioExport';
import type { AudioScriptItem } from '@/types';

export interface AudioPlayerBarProps {
  item: AudioScriptItem;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  waveform: number[];
  audioRef: MutableRefObject<HTMLAudioElement | null>;
  onTogglePlay: () => void;
  onStop: () => void;
  onSeek: (time: number) => void;
  onDownload: () => void;
  onTimeUpdate: () => void;
  onLoadedMetadata: () => void;
  onEnded: () => void;
}

export function AudioPlayerBar(props: AudioPlayerBarProps) {
  const { item, isPlaying, currentTime, duration, waveform, audioRef,
    onTogglePlay, onStop, onSeek, onDownload, onTimeUpdate, onLoadedMetadata, onEnded } = props;

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;
  const progressIndex = duration > 0 ? Math.floor((currentTime / duration) * waveform.length) : 0;

  return (
    <div className="sticky bottom-0 z-30 border-t border-white/10 bg-app-panel/95 backdrop-blur-xl">
      <audio ref={audioRef}
        src={item.audioData ? (() => { const p = playableAudio(item.audioData, item.audioMimeType ?? 'audio/mp3'); return `data:${p.mimeType};base64,${p.base64}`; })() : undefined}
        onTimeUpdate={onTimeUpdate} onLoadedMetadata={onLoadedMetadata} onEnded={onEnded}
        autoPlay className="hidden" />

      <div className="mx-auto flex max-w-[1320px] flex-wrap items-center gap-x-5 gap-y-3 px-6 py-3.5 md:px-8">
        <div className="flex shrink-0 items-center gap-2">
          <button onClick={onTogglePlay} aria-label={isPlaying ? 'Pause' : 'Play'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-all hover:bg-primary/90 hover:shadow-glow-sm">
            {isPlaying ? <Pause size={16} /> : <Play size={16} className="ml-0.5" />}
          </button>
          <button onClick={onStop} aria-label="Stop"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 transition-colors hover:bg-white/10">
            <Square size={12} className="text-white/60" />
          </button>
        </div>

        <div className="min-w-[140px] max-w-[220px] shrink-0">
          <div className="truncate text-[10px] font-black uppercase tracking-wider text-secondary">{item.characterName ?? 'Narrator'}</div>
          <div className="truncate text-xs font-bold text-white">{item.sceneLabel}</div>
        </div>

        <div className="flex min-w-[200px] flex-1 items-center gap-3">
          <span className="shrink-0 text-[10px] font-bold tabular-nums text-secondary">{formatDuration(currentTime)}</span>
          <div className="relative flex h-10 flex-1 cursor-pointer items-center gap-px"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const pct = (e.clientX - rect.left) / rect.width;
              onSeek(pct * duration);
            }}>
            {waveform.length > 0 ? waveform.map((peak, i) => (
              <div key={i}
                className={`flex-1 rounded-full transition-colors ${i < progressIndex ? 'bg-primary' : 'bg-white/15'}`}
                style={{ height: `${Math.max(8, peak * 32)}px` }} />
            )) : (
              <div className="relative h-1 flex-1 rounded-full bg-white/10">
                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} />
              </div>
            )}
          </div>
          <span className="shrink-0 text-[10px] font-bold tabular-nums text-secondary">{formatDuration(duration)}</span>
        </div>

        <button onClick={onDownload}
          className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-success/25 bg-success/10 px-3 text-[11px] font-bold text-success transition-colors hover:bg-success/20">
          <Download size={12} /> Download
        </button>
      </div>
    </div>
  );
}
