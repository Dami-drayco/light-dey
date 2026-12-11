import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] text-[#141413] p-6">
          <div className="max-w-md w-full bg-white border border-[#E5E2DC] rounded-lg p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#C81E1E]">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-lg font-bold tracking-tight text-[#141413]">
                Something interrupted LightDey
              </h2>
            </div>
            <p className="text-sm text-[#57544F] leading-relaxed">
              Your local tracker and offline reports are safe. Reload to restore the live status board.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#141413] hover:bg-[#2A2A28] text-white font-semibold text-sm transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Reload LightDey
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
