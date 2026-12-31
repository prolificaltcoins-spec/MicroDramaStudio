import { useState } from 'react';
import { Youtube, CheckCircle2, XCircle, RefreshCw, Loader2 } from 'lucide-react';
import { testTranscriptProvider, EXPECTED_TRANSCRIPT_VERSION } from '@/lib/referenceStudio';

export function TranscriptProviderSettings() {
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; error?: string; functionVersion?: string } | null>(null);

  const runTest = async () => {
    setTesting(true);
    setResult(null);
    const res = await testTranscriptProvider();
    setResult(res);
    setTesting(false);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h2 className="text-lg font-black text-white tracking-tight flex items-center gap-2.5">
          <Youtube size={18} className="text-primary" /> Transcript API
        </h2>
        <p className="text-sm text-secondary leading-relaxed max-w-2xl">
          Used only by the Reference Movie Studio to extract transcripts from YouTube videos. Extraction tries FetchTranscript first, then Supadata as fallback (both free tiers reset monthly).
          Your API keys stay in Bolt database Secrets — they are never stored in the app, the database, or the browser.
        </p>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-white">FetchTranscript → Supadata (fallback)</p>
            <p className="text-xs text-secondary mt-1">
              Endpoint: <span className="text-white/70 font-mono">POST /youtube-transcript</span> (Supabase Edge Function) →
              <span className="text-white/70 font-mono"> api.fetchtranscript.com → api.supadata.ai</span> · Function version: <span className="text-white/70 font-mono">{result?.functionVersion ?? EXPECTED_TRANSCRIPT_VERSION}</span>
            </p>
          </div>
          <span className="shrink-0 px-2.5 py-1 rounded-full text-[10px] font-black bg-primary/10 border border-primary/25 text-primary">
            ENABLED
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => void runTest()}
            disabled={testing}
            className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap h-9 px-5 rounded-lg text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-glow-sm transition-all disabled:opacity-40"
          >
            {testing ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
            {testing ? 'Testing…' : 'Test Connection'}
          </button>
          <p className="text-[11px] text-secondary">
            Set <span className="font-mono text-white/70">FETCHTRANSCRIPT_API_KEY</span> and <span className="font-mono text-white/70">SUPADATA_API_KEY</span> in Bolt → database icon → Secrets to enable extraction.
          </p>
        </div>

        {result && (
          <div className={`p-3 rounded-xl text-xs font-bold flex items-start gap-2 ${result.ok ? 'bg-success/10 text-success border border-success/25' : 'bg-danger/10 text-danger border border-danger/25'}`}>
            {result.ok ? <CheckCircle2 size={14} className="shrink-0 mt-0.5" /> : <XCircle size={14} className="shrink-0 mt-0.5" />}
            <span>{result.ok ? 'Connection working — transcripts can be extracted.' : result.error ?? 'Test failed.'}</span>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
        <p className="text-xs font-black text-secondary uppercase tracking-[0.18em] mb-2">Replaceable adapter</p>
        <p className="text-xs text-secondary leading-relaxed">
          This provider is intentionally separate from the TEXT / IMAGE / AUDIO chains. To swap it for another transcript
          service, only the <span className="font-mono text-white/70">youtube-transcript</span> Edge Function changes —
          the Reference Movie Studio, analysis pipeline and all eight production studios stay untouched.
        </p>
      </div>
    </div>
  );
}
