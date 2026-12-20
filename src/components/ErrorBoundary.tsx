import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application error boundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-m3-bg flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-m3-surface rounded-command border border-m3-outline shadow-surface p-8 text-center">
            <span className="material-symbols-rounded text-[40px] text-rose-600" aria-hidden="true">
              error
            </span>
            <h1 className="text-xl font-extrabold text-m3-onSurface mt-3">
              Something went wrong
            </h1>
            <p className="text-xs sm:text-sm text-m3-onSurfaceVariant mt-2 break-words">
              Please reload the page to recover your Study World workspace.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-m3-onSurface text-white text-sm font-bold cursor-pointer hover:bg-slate-800 transition"
            >
              <span className="material-symbols-rounded text-[18px]" aria-hidden="true">
                refresh
              </span>
              Reload Study World
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
