import { Plus, Search, Bell, LogOut, Loader2, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';
import type { SaveStatus } from '../lib/db';

interface HeaderProps {
  projectTitle: string | null;
  onCreateProject: () => void;
  onSearch: () => void;
  saveStatus: SaveStatus | null;
  saveError: string | null;
  onRetrySave: () => void;
  userEmail: string;
  onSignOut: () => Promise<void>;
}

function SaveIndicator({ status, error, onRetry }: { status: SaveStatus; error: string | null; onRetry: () => void }) {
  if (status === 'saving') {
    return (
      <span role="status" className="flex items-center gap-1.5 text-[11px] font-bold text-white/60">
        <Loader2 size={12} className="animate-spin" /> Saving...
      </span>
    );
  }
  if (status === 'saved') {
    return (
      <span role="status" className="flex items-center gap-1.5 text-[11px] font-bold text-success">
        <CheckCircle2 size={12} /> Saved
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span role="alert" className="flex items-center gap-2 text-[11px] font-bold text-danger" title={error ?? undefined}>
        <AlertTriangle size={12} /> Not saved
        <button onClick={onRetry} className="flex items-center gap-1 px-2 py-1 rounded-md border border-danger/40 text-white/80 hover:bg-danger/10 transition-colors">
          <RefreshCw size={11} /> Retry
        </button>
      </span>
    );
  }
  return null;
}

export function Header({
  projectTitle, onCreateProject, onSearch, saveStatus, saveError, onRetrySave, userEmail, onSignOut,
}: HeaderProps) {
  return (
    <header className="h-16 shrink-0 bg-black/95 border-b border-white/5 backdrop-blur-md flex items-center justify-between px-4 md:px-6 z-40">
      {/* Left: breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="text-white/40 font-bold hidden sm:inline">Higgsfield Studio</span>
          {projectTitle && (
            <>
              <span className="text-white/20 hidden sm:inline">/</span>
              <span className="text-white font-bold truncate max-w-[160px] md:max-w-[240px]">{projectTitle}</span>
            </>
          )}
        </div>
        {saveStatus && (
          <SaveIndicator status={saveStatus} error={saveError} onRetry={onRetrySave} />
        )}
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-2 md:gap-3">
        <button
          onClick={onSearch}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 text-[13px] font-bold text-white/60 hover:text-white hover:bg-white/10 hover:border-white/20 transition-colors"
        >
          <Search size={14} />
          <span className="hidden md:inline">Search</span>
        </button>

        <button
          className="flex items-center justify-center w-9 h-9 rounded-lg border border-white/10 bg-white/5 text-white/60 hover:text-white hover:bg-white/10 transition-colors"
          data-tooltip="Notifications"
        >
          <Bell size={15} />
        </button>

        <button
          onClick={onCreateProject}
          className="inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap bg-primary text-primary-foreground h-9 px-4 rounded-lg font-bold text-xs hover:shadow-glow-sm hover:bg-primary/90 active:scale-[0.98] transition-all"
        >
          <Plus size={14} strokeWidth={3} />
          <span className="hidden md:inline">New Project</span>
        </button>

        <div className="hidden md:block max-w-[180px] truncate text-[11px] font-bold text-white/50" title={userEmail}>
          {userEmail}
        </div>
        <button
          onClick={() => void onSignOut()}
          className="flex items-center justify-center gap-2 h-9 px-3 rounded-lg border border-white/10 bg-white/5 text-[13px] font-bold text-white/60 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          data-tooltip="Sign out"
        >
          <LogOut size={14} />
          <span className="hidden lg:inline">Sign out</span>
        </button>
      </div>
    </header>
  );
}
