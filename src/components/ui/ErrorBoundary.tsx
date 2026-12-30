import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.error) readable = parsed.error;
    } catch {
      // plain text error message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error): void {
    console.error('UI ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F8FAFD] p-6 dark:bg-[#131314]">
          <div className="w-full max-w-md rounded-2xl border border-[#E0E3E7] bg-white p-8 text-center dark:border-[#3C4043] dark:bg-[#1E1F20]">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="font-display text-lg font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-[#5F6368] dark:text-[#A8ACB3]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#0B57D0] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0842A0]"
            >
              <RotateCcw className="h-4 w-4" />
              Reload workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
