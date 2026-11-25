import { useState } from 'react';
import { Copy, Check, ChevronDown, FileText, Settings2, Layers } from 'lucide-react';
import type { ExportablePrompt } from '../../lib/promptExport';

interface Props {
  label: string;
  prompt: ExportablePrompt;
  defaultOpen?: boolean;
}

export function PromptInspector({ label, prompt, defaultOpen = false }: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const [copied, setCopied] = useState<string | null>(null);

  const copy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 2000);
  };

  const CopyBtn = ({ text, id, className = '' }: { text: string; id: string; className?: string }) => (
    <button
      onClick={() => copy(text, id)}
      className={`inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap h-7 px-2.5 rounded-md bg-white/[0.05] border border-white/[0.08] text-[10px] font-bold text-white/60 hover:text-white hover:bg-white/[0.09] hover:border-white/15 transition-all ${className}`}
    >
      {copied === id ? <Check size={11} className="text-success" /> : <Copy size={11} />}
      {copied === id ? 'Copied' : 'Copy'}
    </button>
  );

  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-white/[0.03] transition-colors"
      >
        <FileText size={13} className="text-primary shrink-0" />
        <span className="text-[10px] font-black text-secondary uppercase tracking-wider flex-1">{label}</span>
        <ChevronDown size={13} className={`text-white/30 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="px-3 pb-3 space-y-2.5 border-t border-white/[0.04] pt-2.5">
          {/* Creative prompt */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[9px] font-black text-white/40 uppercase tracking-wider flex items-center gap-1">
                <Layers size={10} /> Creative Prompt
              </span>
              <CopyBtn text={prompt.creativePrompt} id="creative" />
            </div>
            <pre className="whitespace-pre-wrap text-[11px] text-white/75 leading-relaxed font-mono bg-white/[0.03] rounded-lg p-2.5 border border-white/[0.04] max-h-44 overflow-y-auto">
              {prompt.creativePrompt || '(empty)'}
            </pre>
          </div>

          {/* Provider settings */}
          {prompt.providerSettings && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[9px] font-black text-white/40 uppercase tracking-wider flex items-center gap-1">
                  <Settings2 size={10} /> Provider Settings
                </span>
                <CopyBtn text={prompt.providerSettings} id="settings" />
              </div>
              <pre className="whitespace-pre-wrap text-[10px] text-white/50 leading-relaxed font-mono bg-white/[0.02] rounded-lg p-2.5 border border-white/[0.04]">
                {prompt.providerSettings}
              </pre>
            </div>
          )}

          {/* Full prompt (creative + settings combined) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[9px] font-black text-white/40 uppercase tracking-wider">
                Full Exportable Prompt
              </span>
              <CopyBtn text={prompt.fullPrompt} id="full" className="bg-primary/10 border-primary/20 text-primary hover:bg-primary/20" />
            </div>
            <pre className="whitespace-pre-wrap text-[10px] text-white/55 leading-relaxed font-mono bg-white/[0.02] rounded-lg p-2.5 border border-white/[0.04] max-h-32 overflow-y-auto">
              {prompt.fullPrompt || '(empty)'}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
