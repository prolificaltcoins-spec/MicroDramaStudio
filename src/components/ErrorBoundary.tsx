import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Movie Studio recovered from a render error', error, info.componentStack);
  }

  private retry = (): void => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      return (
        <main className="min-h-screen bg-app-bg text-white flex items-center justify-center p-6">
          <section className="w-full max-w-lg rounded-3xl border border-danger/25 bg-app-card p-8 text-center shadow-3xl">
            <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-danger/30 bg-danger/10">
              <AlertTriangle size={24} className="text-danger" />
            </div>
            <p className="text-[10px] font-black uppercase tracking-[0.24em] text-danger">Workspace recovered</p>
            <h1 className="mt-2 text-xl font-black text-white">Something interrupted this view</h1>
            <p className="mt-3 text-sm leading-6 text-secondary">
              Your saved project is still safe. Retry this view, or return to the dashboard and reopen the project.
            </p>
            <p className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left text-xs leading-5 text-white/60 break-words">
              {this.state.error.message || 'Unexpected studio error'}
            </p>
            <button onClick={this.retry} className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-xs font-bold text-primary-foreground transition-all hover:bg-primary/90">
              <RefreshCw size={14} /> Retry view
            </button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
