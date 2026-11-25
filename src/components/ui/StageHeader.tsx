import { ArrowRight, ArrowLeft } from 'lucide-react';
import { Button } from './Button';

interface StageHeaderProps {
  title: string;
  subtitle: string;
  onApprove?: () => void;
  onBack: () => void;
  backLabel?: string;
  approveLabel?: string;
  children?: React.ReactNode;
}

export function StageHeader({ title, subtitle, onApprove, onBack, backLabel = 'Back', approveLabel = 'Approve & Continue', children }: StageHeaderProps) {
  return (
    <div className="mb-6">
      <button
        onClick={onBack}
        className="flex items-center gap-1.5 mb-4 text-xs font-bold text-white/50 hover:text-white transition-colors"
      >
        <ArrowLeft size={14} />
        {backLabel}
      </button>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight">{title}</h1>
          <p className="text-sm text-secondary">{subtitle}</p>
        </div>
        <div className="flex items-center gap-3">
          {children}
          {onApprove && (
            <Button variant="primary" onClick={onApprove} className="h-8 px-4 text-[11px]">
              {approveLabel}
              <ArrowRight size={13} strokeWidth={3} />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
