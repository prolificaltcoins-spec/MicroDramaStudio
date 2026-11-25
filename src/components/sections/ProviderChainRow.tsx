import { ArrowDown, ArrowUp, CheckCircle2, FlaskConical, RefreshCw, Trash2, XCircle, AlertTriangle } from 'lucide-react';
import { Dropdown } from '@/components/ui/Dropdown';
import { PROVIDERS, modelPlaceholder, MODEL_HINTS, type ChainEntry, type Capability } from '@/lib/providers';

const KNOWN_STT_MODELS = ['whisper-large-v3', 'whisper-large-v3-turbo', 'distil-whisper-large-v3-en'];

function isSttModel(modelId: string): boolean {
  return KNOWN_STT_MODELS.some((m) => modelId.includes(m));
}

function isKnownTtsModel(providerId: string, modelId: string): boolean {
  const hints = MODEL_HINTS[providerId]?.audio;
  return !!hints && hints.some((h) => modelId.includes(h));
}

export interface TestOutcome {
  ok: boolean;
  msg: string;
  httpStatus?: number;
  attempts?: { providerId: string; error: string; httpStatus?: number }[];
}

interface ProviderChainRowProps {
  entry: ChainEntry;
  index: number;
  total: number;
  capability: Capability;
  testOutcome?: TestOutcome;
  testing: boolean;
  onChange: (patch: Partial<ChainEntry>) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
  onTest: () => void;
}

const inputCls = 'w-full bg-white/[0.04] border border-white/[0.06] rounded-lg px-2.5 py-1.5 text-white text-xs placeholder:text-white/25 focus:outline-none focus:border-primary/40 transition-colors';
const labelCls = 'text-[9px] font-bold text-secondary uppercase tracking-wider mb-1 block';
const iconBtnCls = 'p-1 rounded text-white/35 hover:text-white hover:bg-white/5 transition-colors disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-white/35';

export function ProviderChainRow({
  entry, index, total, capability, testOutcome, testing, onChange, onMove, onRemove, onTest,
}: ProviderChainRowProps) {
  const compatible = PROVIDERS.filter((p) => p.capabilities.includes(capability));
  const meta = PROVIDERS.find((p) => p.id === entry.providerId);

  const handleProviderChange = (providerId: string) => {
    const next = PROVIDERS.find((p) => p.id === providerId);
    onChange({ providerId, baseUrl: next?.defaultBaseUrl ?? '', accountId: next?.needsAccountId ? entry.accountId : '' });
  };

  return (
    <div className={`rounded-lg bg-white/[0.03] ring-1 ring-white/[0.06] px-3.5 py-3 transition-opacity ${entry.enabled ? '' : 'opacity-55'}`}>
      <div className="flex items-center gap-2.5">
        <span className={`flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-black shrink-0 ${index === 0 ? 'bg-primary text-primary-foreground' : 'bg-white/10 text-white/70'}`}>
          {index + 1}
        </span>
        <div className="flex-1 min-w-0">
          <div className={`text-[9px] font-bold uppercase tracking-wider ${index === 0 ? 'text-primary' : 'text-secondary'}`}>
            {index === 0 ? 'Primary provider' : `Fallback ${index}`}
          </div>
        </div>
        <button onClick={() => onMove(-1)} disabled={index === 0} className={iconBtnCls} aria-label="Move up" title="Move up">
          <ArrowUp size={14} />
        </button>
        <button onClick={() => onMove(1)} disabled={index === total - 1} className={iconBtnCls} aria-label="Move down" title="Move down">
          <ArrowDown size={14} />
        </button>
        <button
          onClick={() => onChange({ enabled: !entry.enabled })}
          className={`relative w-8 h-4 rounded-full transition-colors shrink-0 ${entry.enabled ? 'bg-primary' : 'bg-white/10'}`}
          aria-label={entry.enabled ? 'Disable provider' : 'Enable provider'}
          title={entry.enabled ? 'Disable' : 'Enable'}
        >
          <span
            className="absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all"
            style={{ left: entry.enabled ? '18px' : '2px' }}
          />
        </button>
        <button onClick={onRemove} className={iconBtnCls + ' hover:text-error hover:bg-error/10'} aria-label="Remove provider" title="Remove">
          <Trash2 size={13} />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 mt-3">
        <div>
          <label className={labelCls}>Provider</label>
          <Dropdown
            options={compatible.map((p) => ({ value: p.id, label: p.name }))}
            value={entry.providerId}
            onChange={handleProviderChange}
            searchable
          />
        </div>
        <div>
          <label className={labelCls}>Model ID</label>
          <input
            value={entry.modelId}
            onChange={(e) => onChange({ modelId: e.target.value })}
            className={inputCls}
            placeholder={modelPlaceholder(entry.providerId, capability)}
            list={`models-${entry.providerId}-${capability}`}
          />
          <datalist id={`models-${entry.providerId}-${capability}`}>
            {(MODEL_HINTS[entry.providerId]?.[capability] ?? []).map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>
        <div>
          <label className={labelCls}>Base URL / Endpoint</label>
          <input value={entry.baseUrl} onChange={(e) => onChange({ baseUrl: e.target.value })} className={inputCls} placeholder={meta?.defaultBaseUrl ?? 'https://'} />
        </div>
        {meta?.needsAccountId && (
          <div>
            <label className={labelCls}>Cloudflare Account ID</label>
            <input value={entry.accountId} onChange={(e) => onChange({ accountId: e.target.value })} className={inputCls} placeholder="Your account ID" />
          </div>
        )}
      </div>

      {capability === 'audio' && entry.modelId && isSttModel(entry.modelId) && (
        <div className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-error/5 border border-error/15 px-2.5 py-1.5">
          <AlertTriangle size={11} className="text-error shrink-0 mt-0.5" />
          <span className="text-[10px] font-bold text-error leading-relaxed">
            "{entry.modelId}" is a speech-to-text (transcription) model, not a text-to-speech model. It cannot generate audio. Use a TTS model instead.
          </span>
        </div>
      )}
      {capability === 'audio' && entry.modelId && !isSttModel(entry.modelId) && !isKnownTtsModel(entry.providerId, entry.modelId) && (
        <div className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-warning/5 border border-warning/15 px-2.5 py-1.5">
          <AlertTriangle size={11} className="text-warning shrink-0 mt-0.5" />
          <span className="text-[10px] font-bold text-warning leading-relaxed">
            This model is not a recognized TTS model for {PROVIDERS.find(p => p.id === entry.providerId)?.name ?? entry.providerId}. It may not produce audio. Test the connection to verify.
          </span>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
        <div className="text-[10px] font-bold text-secondary">
          {meta && <>Key secret: <code className="font-mono text-primary">{meta.secretName}</code></>}
        </div>
        <button
          onClick={onTest}
          disabled={testing}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold text-primary border border-primary/25 hover:bg-primary/10 transition-colors disabled:opacity-50 shrink-0"
        >
          {testing ? <RefreshCw size={10} className="animate-spin" /> : <FlaskConical size={10} />}
          {testing ? 'Testing…' : 'Test connection'}
        </button>
      </div>

      {testOutcome && (
        <div className={`mt-3 rounded-lg p-3 ${testOutcome.ok ? 'bg-success/5 border border-success/20' : 'bg-error/5 border border-error/20'}`}>
          <div className="flex items-start gap-2">
            {testOutcome.ok
              ? <CheckCircle2 size={14} className="text-success shrink-0 mt-0.5" />
              : <XCircle size={14} className="text-error shrink-0 mt-0.5" />}
            <div className="flex-1 min-w-0">
              <span className={`text-[11px] font-bold ${testOutcome.ok ? 'text-success' : 'text-error'}`}>
                {testOutcome.msg}
              </span>
              {!testOutcome.ok && testOutcome.httpStatus && (
                <span className="text-[10px] font-bold text-secondary ml-2 tabular-nums">
                  HTTP {testOutcome.httpStatus}
                </span>
              )}
              {!testOutcome.ok && testOutcome.attempts && testOutcome.attempts.length > 0 && (
                <div className="mt-1.5 space-y-1">
                  {testOutcome.attempts.map((a, i) => {
                    const pName = PROVIDERS.find(p => p.id === a.providerId)?.name ?? a.providerId;
                    return (
                      <div key={i} className="text-[10px] text-secondary leading-relaxed">
                        <span className="font-bold text-white/70">{pName}</span>
                        {a.httpStatus && <span className="text-secondary"> · HTTP {a.httpStatus}</span>}
                        <span> — {a.error}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
