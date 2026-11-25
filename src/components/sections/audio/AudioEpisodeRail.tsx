import { AlertCircle, Check, Copy, Loader2, Volume2 } from 'lucide-react';

export interface EpisodeNavItem {
  id: string;
  episodeNumber: number;
  label: string;
  sublabel: string;
  hasAudio: boolean;
  isRendering: boolean;
  hasError: boolean;
  segmentCount: number;
  renderedCount: number;
}

interface AudioEpisodeRailProps {
  items: EpisodeNavItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCopyFullScript: () => void;
  copied: boolean;
}

export function AudioEpisodeRail({ items, selectedId, onSelect, onCopyFullScript, copied }: AudioEpisodeRailProps) {
  return (
    <nav className="rounded-2xl border border-white/[0.06] bg-white/[0.015] p-3">
      <div className="flex items-center justify-between px-2.5 pb-3 pt-1.5">
        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-secondary">Episodes</span>
        <span className="text-[10px] font-bold tabular-nums text-muted">{items.length}</span>
      </div>

      <ol className="space-y-1">
        {items.map((item) => {
          const active = selectedId === item.id;
          return (
            <li key={item.id}>
              <button onClick={() => onSelect(item.id)}
                className={`group flex w-full items-start gap-3 rounded-xl px-2.5 py-3 text-left transition-colors ${
                  active ? 'bg-primary/10 ring-1 ring-primary/25' : 'hover:bg-white/[0.04]'
                }`}>
                <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-black tabular-nums ${
                  active ? 'bg-primary text-primary-foreground' : 'bg-white/[0.06] text-white/60 group-hover:text-white'
                }`}>
                  {item.episodeNumber}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-xs font-bold ${active ? 'text-primary' : 'text-white/85'}`}>{item.label}</span>
                  <span className="mt-0.5 block truncate text-[11px] text-secondary">{item.sublabel}</span>
                  <span className="mt-1.5 flex items-center gap-2 text-[10px] font-bold text-muted">
                    {item.isRendering && <Loader2 size={10} className="animate-spin text-primary" />}
                    {item.hasError && <AlertCircle size={10} className="text-warning" />}
                    {item.hasAudio && !item.isRendering && <Volume2 size={10} className="text-success" />}
                    {!item.hasAudio && !item.isRendering && !item.hasError && <span className="h-2 w-2 rounded-full border border-white/20" />}
                    <span className="tabular-nums">{item.renderedCount}/{item.segmentCount} rendered</span>
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="mt-3 border-t border-white/5 px-2.5 pt-3">
        <button onClick={onCopyFullScript}
          className="flex w-full items-center gap-2 py-1.5 text-[11px] font-bold text-secondary transition-colors hover:text-white">
          {copied ? <Check size={12} className="text-success" /> : <Copy size={12} />}
          Copy Full Script
        </button>
      </div>
    </nav>
  );
}
