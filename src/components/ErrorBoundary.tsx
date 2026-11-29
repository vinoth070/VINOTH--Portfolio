import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('Application error boundary caught an error:', error.message);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0C0C0C] text-[#D7E2EA] px-6 flex items-center justify-center">
          <div className="max-w-md w-full rounded-3xl border border-[#D7E2EA]/20 bg-[#121212] p-7 text-center flex flex-col gap-4">
            <h1 className="text-xl font-black uppercase tracking-tight">
              Something went wrong
            </h1>
            <p className="text-sm text-[#D7E2EA]/70 leading-relaxed">
              The portfolio encountered an unexpected error. Refresh the page to
              restore the latest published view.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mx-auto px-6 py-2.5 rounded-full bg-[#D7E2EA] text-[#0C0C0C] text-xs font-semibold uppercase tracking-widest cursor-pointer"
            >
              Reload Portfolio
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
