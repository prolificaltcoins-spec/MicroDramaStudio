import { useState } from 'react';
import { CheckCircle2, Plus, RefreshCw, Save } from 'lucide-react';
import {
  PROVIDERS, saveProviderChain, testChainEntry,
  type Capability, type ChainEntry,
} from '@/lib/providers';
import { ProviderChainRow, type TestOutcome } from './ProviderChainRow';

const DESCRIPTIONS: Record<Capability, string> = {
  text: 'Powers the Creative Brain for stories, episodes, characters, locations, scenes, animation prompts and audio scripts.',
  image: 'Creates the stills for scenes, characters and locations in the Image Studio.',
  audio: 'Turns audio scripts into spoken voice in the Audio Studio.',
};

interface ProviderChainPanelProps {
  capability: Capability;
  entries: ChainEntry[];
  savedEntries: ChainEntry[];
  onChange: (entries: ChainEntry[]) => void;
  onSaved: (entries: ChainEntry[]) => void;
}

function newEntry(capability: Capability): ChainEntry {
  const first = PROVIDERS.find((p) => p.capabilities.includes(capability));
  return {
    id: crypto.randomUUID(),
    capability,
    providerId: first?.id ?? '',
    modelId: '',
    baseUrl: first?.defaultBaseUrl ?? '',
    accountId: '',
    enabled: true,
  };
}

function normalize(entries: ChainEntry[]): ChainEntry[] {
  return entries.map((e) => ({ ...e, modelId: e.modelId.trim(), baseUrl: e.baseUrl.trim(), accountId: e.accountId.trim() }));
}

function findProblem(entries: ChainEntry[]): string | null {
  for (const e of entries) {
    const name = PROVIDERS.find((p) => p.id === e.providerId)?.name;
    if (!name) return 'Choose a provider for every row.';
    if (!e.modelId.trim()) return `Enter a model ID for ${name}.`;
    if (PROVIDERS.find((p) => p.id === e.providerId)?.needsAccountId && !e.accountId.trim()) {
      return `${name} needs an account ID.`;
    }
  }
  return null;
}

export function ProviderChainPanel({ capability, entries, savedEntries, onChange, onSaved }: ProviderChainPanelProps) {
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, TestOutcome>>({});

  const isDirty = JSON.stringify(entries) !== JSON.stringify(savedEntries);

  const updateEntry = (id: string, patch: Partial<ChainEntry>) => {
    onChange(entries.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  };

  const moveEntry = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= entries.length) return;
    const next = [...entries];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  const removeEntry = (id: string) => {
    onChange(entries.filter((e) => e.id !== id));
    setOutcomes((o) => Object.fromEntries(Object.entries(o).filter(([key]) => key !== id)));
  };

  const handleTest = async (entry: ChainEntry) => {
    const problem = findProblem([entry]);
    if (problem) {
      setOutcomes((o) => ({ ...o, [entry.id]: { ok: false, msg: problem } }));
      return;
    }
    setTesting(entry.id);
    setOutcomes((o) => ({ ...o, [entry.id]: { ok: false, msg: 'Testing…' } }));
    const res = await testChainEntry(normalize([entry])[0]);
    setOutcomes((o) => ({
      ...o,
      [entry.id]: res.ok
        ? { ok: true, msg: `Working${res.model ? ` with ${res.model}` : ''}` }
        : { ok: false, msg: res.error ?? 'Test failed', httpStatus: res.httpStatus, attempts: res.attempts },
    }));
    setTesting(null);
  };

  const handleSave = async () => {
    const problem = findProblem(entries);
    if (problem) {
      setSaveError(problem);
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const normalized = normalize(entries);
      await saveProviderChain(capability, normalized);
      onSaved(normalized);
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 2000);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-5">
      <p className="text-sm text-secondary leading-relaxed max-w-2xl">{DESCRIPTIONS[capability]}</p>

      {entries.length === 0 && (
        <div className="rounded-xl border border-dashed border-white/10 px-6 py-10 text-center">
          <p className="text-sm font-bold text-white">No providers yet</p>
          <p className="text-xs text-secondary mt-1">Add a provider. The first one becomes the primary, and anything added after it becomes a fallback.</p>
        </div>
      )}

      <div className="space-y-3">
        {entries.map((entry, index) => (
          <ProviderChainRow
            key={entry.id}
            entry={entry}
            index={index}
            total={entries.length}
            capability={capability}
            testOutcome={outcomes[entry.id]}
            testing={testing === entry.id}
            onChange={(patch) => updateEntry(entry.id, patch)}
            onMove={(dir) => moveEntry(index, dir)}
            onRemove={() => removeEntry(entry.id)}
            onTest={() => handleTest(entry)}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
        <button
          onClick={() => onChange([...entries, newEntry(capability)])}
          className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-8 px-3 rounded-md text-xs font-bold text-primary border border-dashed border-primary/40 hover:bg-primary/10 hover:border-primary transition-all"
        >
          <Plus size={14} /> Add Fallback
        </button>

        <div className="flex items-center gap-4">
          <span className="text-[11px] font-bold">
            {saveError ? (
              <span className="text-error">{saveError}</span>
            ) : isDirty ? (
              <span className="text-warning">Unsaved changes</span>
            ) : (
              <span className="text-secondary">All changes saved</span>
            )}
          </span>
          <button
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-9 px-5 rounded-lg text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-glow-sm active:scale-[0.98] transition-all disabled:opacity-40"
          >
            {saving ? <RefreshCw size={14} className="animate-spin" /> : justSaved ? <CheckCircle2 size={14} /> : <Save size={14} />}
            {saving ? 'Saving…' : justSaved ? 'Saved' : 'Save Configuration'}
          </button>
        </div>
      </div>
    </section>
  );
}
