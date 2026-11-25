import { useState } from 'react';
import { Check, Copy, Download, AlertCircle, Loader2, Layers, Pause, Play, Volume2, Waves, Film, Mic } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useProject } from '@/lib/projectContext';
import type { ExportProgress } from '@/lib/audioExport';
import type { AudioScriptItem } from '@/types';

export interface AudioEpisodeScriptProps {
  epNum: number;
  title: string;
  sceneMap: Map<string, AudioScriptItem[]>;
  copiedId: string | null;
  audioLoading: Set<string>;
  audioAI: boolean;
  bulkLoading: boolean;
  bulkProgress: { current: number; total: number };
  onGenerateEpisodeAudio: (epNum: number) => void;
  onCopyEpisodeScript: (epNum: number) => void;
  onCopySceneScript: (sceneLabel: string, epNum: number) => void;
  onRegenerateOne: (id: string) => void;
  onRenderAudio: (id: string) => void;
  onDownloadSceneAudio: (id: string, label?: string) => void;
  onDownloadEpisodeAudio: (epNum: number) => void;
  onPlay: (item: AudioScriptItem) => void;
  isPlaying: boolean;
  playerItemId: string | null;
  onTogglePlay: () => void;
  projectTitle: string;
  exportLoading: string | null;
  exportProgress: ExportProgress | null;
}

export function AudioEpisodeScript(props: AudioEpisodeScriptProps) {
  const { epNum, title, sceneMap, copiedId, audioLoading, audioAI, bulkLoading, bulkProgress,
    onGenerateEpisodeAudio, onCopyEpisodeScript, onCopySceneScript,
    onRegenerateOne, onRenderAudio, onDownloadSceneAudio, onDownloadEpisodeAudio,
    onPlay, isPlaying, playerItemId, onTogglePlay, projectTitle, exportLoading, exportProgress } = props;

  const allScripts = [...sceneMap.values()].flat();
  const renderedCount = allScripts.filter((s) => s.audioData).length;
  const exporting = exportLoading === `ep-${epNum}`;

  return (
    <section className="min-w-0">
      <header className="flex flex-col gap-5 border-b border-white/5 pb-6 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-primary">
            <Film size={12} /> Episode {epNum}
          </div>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-white break-words">{title}</h2>
          <p className="mt-1.5 text-xs text-secondary">{allScripts.length} segments · {renderedCount} rendered</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {audioAI && (
            <Button variant="primary" size="sm" onClick={() => onGenerateEpisodeAudio(epNum)} disabled={bulkLoading}>
              {bulkLoading ? <Loader2 size={11} className="animate-spin" /> : <Waves size={11} />}
              {bulkLoading ? `${bulkProgress.current}/${bulkProgress.total}` : 'Generate Episode Audio'}
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => onCopyEpisodeScript(epNum)}>
            {copiedId === `ep-${epNum}` ? <Check size={11} className="text-success" /> : <Copy size={11} />} Copy Episode
          </Button>
          {renderedCount > 0 && (
            <Button variant="success" size="sm" onClick={() => onDownloadEpisodeAudio(epNum)} disabled={exporting}>
              {exporting ? <Loader2 size={11} className="animate-spin" /> : <Download size={11} />}
              {exporting ? (exportProgress ? `${exportProgress.phase} ${exportProgress.current}/${exportProgress.total}` : 'Exporting…') : 'Download Episode'}
            </Button>
          )}
        </div>
      </header>

      {bulkLoading && (
        <div className="mt-4 h-0.5 overflow-hidden rounded-full bg-white/5">
          <div className="h-full bg-primary transition-all duration-300" style={{ width: `${bulkProgress.total > 0 ? (bulkProgress.current / bulkProgress.total) * 100 : 0}%` }} />
        </div>
      )}

      <div className="divide-y divide-white/5">
        {[...sceneMap.entries()].map(([sceneLabel, sceneScripts]) => (
          <div key={sceneLabel} className="py-8 first:pt-6">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <Layers size={13} className="shrink-0 text-primary" />
                <h3 className="truncate text-xs font-black uppercase tracking-[0.12em] text-white">{sceneLabel}</h3>
              </div>
              <button onClick={() => onCopySceneScript(sceneLabel, epNum)}
                className="flex shrink-0 items-center gap-1.5 text-[10px] font-bold text-secondary transition-colors hover:text-white">
                {copiedId === `scene-${sceneLabel}` ? <Check size={11} className="text-success" /> : <Copy size={11} />} Copy Scene
              </button>
            </div>
            <div className="space-y-6 border-l border-white/[0.06] pl-5">
              {sceneScripts.map((a) => (
                <ScriptLine key={a.id} item={a}
                  audioLoading={audioLoading.has(a.id)} audioAI={audioAI}
                  onRegenerate={() => onRegenerateOne(a.id)}
                  onRenderAudio={() => onRenderAudio(a.id)}
                  onDownloadAudio={() => onDownloadSceneAudio(a.id, `${projectTitle}-EP${epNum}-${a.characterName ?? 'narrator'}-${a.sceneLabel.replace(/[^a-z0-9]/gi, '-')}`)}
                  onPlay={() => onPlay(a)} isPlaying={isPlaying && playerItemId === a.id} onTogglePlay={onTogglePlay}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

interface ScriptLineProps {
  item: AudioScriptItem;
  audioLoading: boolean;
  audioAI: boolean;
  onRegenerate: () => void;
  onRenderAudio: () => void;
  onDownloadAudio: () => void;
  onPlay: () => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
}

function ScriptLine({ item, audioLoading, audioAI, onRegenerate, onRenderAudio, onDownloadAudio, onPlay, isPlaying, onTogglePlay }: ScriptLineProps) {
  const { updateAudioScript } = useProject();
  const [editing, setEditing] = useState(false);
  const hasAudio = !!item.audioData;
  const speaker = item.characterName ?? 'Narrator';

  return (
    <div className="group">
      <div className="mb-2 flex items-center gap-2.5">
        {hasAudio ? (
          <button onClick={() => { if (isPlaying) onTogglePlay(); else onPlay(); }}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-success/25 bg-success/10 transition-colors hover:bg-success/20">
            {isPlaying ? <Pause size={12} className="text-success" /> : <Play size={12} className="ml-0.5 text-success" />}
          </button>
        ) : (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5">
            <Mic size={12} className="text-white/40" />
          </div>
        )}
        <span className={`text-[11px] font-black uppercase tracking-wider ${item.characterName ? 'text-primary' : 'text-secondary'}`}>{speaker}</span>
        {audioLoading && <Loader2 size={11} className="animate-spin text-primary" />}
        {hasAudio && !audioLoading && <Volume2 size={11} className="text-success" />}
        {item.audioError && <AlertCircle size={11} className="text-warning" />}
      </div>

      {editing ? (
        <textarea value={item.text}
          onChange={(e) => updateAudioScript(item.id, { text: e.target.value, status: 'draft' })}
          rows={4} autoFocus onBlur={() => setEditing(false)}
          className="ml-[2.625rem] w-[calc(100%-2.625rem)] resize-none rounded-lg border border-primary/40 bg-white/5 px-3 py-2.5 text-sm leading-relaxed text-white focus:outline-none" />
      ) : (
        <p onClick={() => setEditing(true)} className="ml-[2.625rem] cursor-text text-sm leading-relaxed text-white/75 transition-colors hover:text-white">
          {item.text}
        </p>
      )}

      <div className="ml-[2.625rem] mt-2 flex flex-wrap items-center gap-1.5 opacity-100 transition-opacity md:opacity-60 md:group-hover:opacity-100">
        <button onClick={() => setEditing(true)} className="px-1.5 text-[10px] font-bold text-secondary transition-colors hover:text-white">Edit</button>
        <span className="text-muted">·</span>
        <button onClick={onRegenerate} className="px-1.5 text-[10px] font-bold text-secondary transition-colors hover:text-white">Regenerate</button>
        {audioAI && (<>
          <span className="text-muted">·</span>
          <button onClick={onRenderAudio} disabled={audioLoading} className="px-1.5 text-[10px] font-bold text-primary transition-colors hover:text-white disabled:opacity-40">
            {audioLoading ? 'Rendering…' : hasAudio ? 'Re-render' : 'Generate Audio'}
          </button>
        </>)}
        {hasAudio && (<>
          <span className="text-muted">·</span>
          <button onClick={onDownloadAudio} className="px-1.5 text-[10px] font-bold text-success transition-colors hover:text-white">Download</button>
        </>)}
      </div>

      {hasAudio && item.audioProviderId && (
        <div className="ml-[2.625rem] mt-2 text-[10px] font-bold text-success">
          Rendered via {item.audioProviderId}{item.audioModel ? ` (${item.audioModel})` : ''}
        </div>
      )}

      {item.audioError && (
        <div className="ml-[2.625rem] mt-2 flex items-center gap-1.5 text-[10px] font-bold text-warning">
          <AlertCircle size={10} /> {item.audioError}
        </div>
      )}
    </div>
  );
}
