import { useCallback, useEffect, useState } from 'react';
import { AudioLines, BookOpen, ImageIcon, RefreshCw } from 'lucide-react';
import { loadProviderChains, type Capability, type ProviderChains } from '@/lib/providers';
import { CAPABILITIES } from '@/lib/providerTypes';
import { ProviderChainPanel } from './ProviderChainPanel';

const TAB_META: Record<Capability, { label: string; icon: typeof BookOpen }> = {
  text: { label: 'TEXT', icon: BookOpen },
  image: { label: 'IMAGE', icon: ImageIcon },
  audio: { label: 'AUDIO', icon: AudioLines },
};

export function ProviderSettings() {
  const [tab, setTab] = useState<Capability>('text');
  const [saved, setSaved] = useState<ProviderChains | null>(null);
  const [drafts, setDrafts] = useState<ProviderChains | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const chains = await loadProviderChains();
      setSaved(chains);
      setDrafts(chains);
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  if (loadError) {
    return (
      <div className="space-y-4 py-8">
        <p className="text-sm text-error">Could not load provider settings: {loadError}</p>
        <button onClick={() => void load()} className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-9 px-5 py-2.5 rounded-lg text-xs font-bold text-primary border border-primary/30 hover:bg-primary/10 transition-colors">
          <RefreshCw size={12} /> Try again
        </button>
      </div>
    );
  }

  if (!saved || !drafts) {
    return <div className="py-8 text-sm text-secondary">Loading provider settings…</div>;
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h2 className="text-lg font-black text-white tracking-tight">API Providers</h2>
        <p className="text-sm text-secondary leading-relaxed max-w-2xl">
          Each tab is a separate chain. Studios try the primary provider first and move down the list if it fails. API keys
          stay in Supabase Edge Function Secrets and are never stored in the app.
        </p>
      </div>

      <div role="tablist" className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl bg-white/[0.04] ring-1 ring-white/5">
        {CAPABILITIES.map((cap) => {
          const { label, icon: Icon } = TAB_META[cap];
          const active = tab === cap;
          const count = drafts[cap].length;
          return (
            <button
              key={cap}
              role="tab"
              aria-selected={active}
              onClick={() => setTab(cap)}
              className={`group flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-3 px-4 py-3.5 rounded-xl transition-all duration-300 ${
                active
                  ? 'bg-primary text-primary-foreground shadow-glow'
                  : 'text-secondary hover:text-white hover:bg-white/5'
              }`}
            >
              <Icon size={16} className={active ? '' : 'text-primary/70 group-hover:text-primary'} />
              <span className="text-xs font-black tracking-[0.2em]">{label}</span>
              <span className={`text-[10px] font-bold ${active ? 'text-primary-foreground/70' : 'text-white/30'}`}>
                {count} {count === 1 ? 'provider' : 'providers'}
              </span>
            </button>
          );
        })}
      </div>

      <ProviderChainPanel
        capability={tab}
        entries={drafts[tab]}
        savedEntries={saved[tab]}
        onChange={(entries) => setDrafts((d) => (d ? { ...d, [tab]: entries } : d))}
        onSaved={(entries) => {
          setSaved((s) => (s ? { ...s, [tab]: entries } : s));
          setDrafts((d) => (d ? { ...d, [tab]: entries } : d));
        }}
      />
    </div>
  );
}
