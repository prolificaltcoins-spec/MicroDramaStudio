import { useState } from 'react';
import { Image as ImageIcon, Download, Trash2, Filter } from 'lucide-react';
import { useProject } from '../../lib/projectContext';
import type { AspectRatio } from '../../types';

export function Gallery() {
  const { project, imageHistory, characters, locations, scenes, removeImageHistory } = useProject();
  const [filter, setFilter] = useState<'all' | AspectRatio>('all');

  const arFromProject = project?.aspectRatio ?? '16:9';

  const generated = imageHistory.map((g) => ({
    id: g.id, label: g.prompt.slice(0, 50) + (g.prompt.length > 50 ? '…' : ''),
    aspectRatio: g.aspectRatio as AspectRatio, source: 'generated' as const,
    imageData: g.imageData, imageMimeType: g.imageMimeType,
  }));

  const attached: { id: string; label: string; aspectRatio: AspectRatio; source: 'attached'; imageData?: string; imageMimeType?: string }[] = [];
  characters.forEach((c) => {
    if (c.imageSlot) attached.push({ id: `char-${c.id}`, label: `${c.name} (character)`, aspectRatio: arFromProject, source: 'attached', imageData: c.imageSlot.imageData, imageMimeType: c.imageSlot.imageMimeType });
  });
  locations.forEach((l) => {
    if (l.imageSlot) attached.push({ id: `loc-${l.id}`, label: `${l.name} (location)`, aspectRatio: arFromProject, source: 'attached', imageData: l.imageSlot.imageData, imageMimeType: l.imageSlot.imageMimeType });
  });
  scenes.forEach((s) => {
    if (s.imageSlot) attached.push({ id: `scn-${s.id}`, label: `EP${s.episodeNumber}·SC${s.sceneNumber} ${s.title}`, aspectRatio: arFromProject, source: 'attached', imageData: s.imageSlot.imageData, imageMimeType: s.imageSlot.imageMimeType });
  });

  const allImages = [...generated, ...attached];
  const filtered = filter === 'all' ? allImages : allImages.filter((img) => img.aspectRatio === filter);

  const aspectClass = (ar: AspectRatio) =>
    ar === '9:16' ? 'aspect-[9/16]' : ar === '1:1' ? 'aspect-square' : ar === '21:9' ? 'aspect-[21/9]' : ar === '4:5' ? 'aspect-[4/5]' : 'aspect-video';

  return (
    <div className="p-6 md:p-8 animate-fade-in-up">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight mb-1">Gallery</h1>
          <p className="text-sm text-secondary">{filtered.length} saved prompts & assets {project ? `for ${project.title}` : 'across projects'}</p>
        </div>
        <div className="flex items-center gap-2">
          <Filter size={14} className="text-secondary" />
          {(['all', '16:9', '9:16', '1:1', '21:9', '4:5'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${filter === f ? 'bg-primary/15 text-primary border border-primary/30' : 'bg-white/5 text-secondary hover:text-white border border-white/10'}`}
            >
              {f === 'all' ? 'All' : f}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <ImageIcon size={40} className="text-white/10 mb-3" />
          <p className="text-sm text-secondary">{allImages.length === 0 ? 'No images yet. Generate images in the studios to see them here.' : 'No images found for this filter.'}</p>
        </div>
      ) : (
        <div className="columns-2 md:columns-3 lg:columns-4 gap-3 [column-fill:_balance]">
          {filtered.map((img) => (
            <div
              key={img.id}
              className="group relative mb-3 break-inside-avoid rounded-2xl overflow-hidden bg-app-card border border-white/5 hover:border-primary/30 transition-all cursor-pointer"
            >
              <div className={`relative ${aspectClass(img.aspectRatio)} bg-gradient-to-br from-white/5 to-white/[0.02] flex items-center justify-center thumb-hero`}>
                {img.imageData ? (
                  <img src={`data:${img.imageMimeType ?? 'image/png'};base64,${img.imageData}`} alt={img.label} className="h-full w-full object-cover" />
                ) : <ImageIcon size={32} className="text-white/10" />}
                <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                  <button
                    onClick={() => {
                      if (img.imageData) {
                        const a = document.createElement('a');
                        a.href = `data:${img.imageMimeType ?? 'image/png'};base64,${img.imageData}`;
                        a.download = `image-${img.id}.${(img.imageMimeType ?? 'image/png').split('/')[1] ?? 'png'}`;
                        a.click();
                      } else {
                        const blob = new Blob([img.label], { type: 'text/plain' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url; a.download = `prompt-${img.id}.txt`; a.click();
                        URL.revokeObjectURL(url);
                      }
                    }}
                    className="w-7 h-7 rounded-lg bg-black/60 backdrop-blur-md border border-white/10 flex items-center justify-center hover:bg-primary hover:text-black transition-all"
                    data-tooltip={img.imageData ? 'Download image' : 'Download prompt'}
                  >
                    <Download size={12} />
                  </button>
                  <button
                    onClick={() => { if (img.source === 'generated') removeImageHistory(img.id); }}
                    className="w-7 h-7 rounded-lg bg-black/60 backdrop-blur-md border border-white/10 flex items-center justify-center hover:bg-danger hover:text-white transition-all"
                    data-tooltip={img.source === 'generated' ? 'Remove' : 'Managed in its studio'}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
                <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10">
                  <span className="text-[10px] font-bold text-white/80">{img.aspectRatio}</span>
                </div>
                <div className="absolute bottom-2 left-2">
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-black border ${img.source === 'generated' ? 'bg-primary/10 border-primary/20 text-primary' : 'bg-success/10 border-success/20 text-success'}`}>
                    {img.source}
                  </span>
                </div>
              </div>
              <div className="p-2.5">
                <p className="text-xs font-bold text-white truncate">{img.label}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
