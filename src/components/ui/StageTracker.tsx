import { Check } from 'lucide-react';
import type { SectionId, ProductionStage } from '../../types';

interface StageTrackerProps {
  stages: ProductionStage[];
  currentStage: SectionId;
  onNavigate: (stage: SectionId) => void;
}

export function StageTracker({ stages, currentStage, onNavigate }: StageTrackerProps) {
  return (
    <div className="relative z-0 flex flex-wrap items-center gap-y-2 gap-x-1 md:gap-x-2 py-1">
      {stages.map((stage, idx) => {
        const isCurrent = stage.id === currentStage;
        const isCompleted = stage.status === 'completed';
        const isPending = stage.status === 'pending';

        return (
          <div key={stage.id} className="flex items-center shrink-0">
            <button
              onClick={() => onNavigate(stage.id)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                isCurrent
                  ? 'bg-primary/15 text-primary border border-primary/30'
                  : isCompleted
                    ? 'text-success hover:bg-white/5'
                    : 'text-white/40 hover:bg-white/5 hover:text-white/70'
              }`}
            >
              <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${
                isCurrent
                  ? 'bg-primary text-primary-foreground'
                  : isCompleted
                    ? 'bg-success/20 text-success'
                    : 'bg-white/5 text-white/40'
              }`}>
                {isCompleted ? <Check size={10} strokeWidth={4} /> : idx + 1}
              </span>
              {stage.label}
            </button>
            {idx < stages.length - 1 && (
              <div className={`w-4 md:w-6 h-px mx-0.5 ${isCompleted ? 'bg-success/30' : 'bg-white/10'}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}
