import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error) {
    console.error('SanctuaryCast ErrorBoundary:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let friendly = this.state.message;
    try {
      const parsed = JSON.parse(this.state.message);
      if (parsed?.error && parsed?.operationType) {
        friendly = `Cloud sync permission notice during ${parsed.operationType} on ${parsed.path || 'database'}: ${parsed.error}`;
      }
    } catch {
      // Keep original text
    }

    return (
      <div className="min-h-screen bg-[#0B0D11] text-[#F2F4F8] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-[#13161C] border border-white/10 rounded-xl p-8 space-y-5">
          <div className="flex items-center gap-3 text-[#E4B352]">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h1 className="text-lg font-semibold text-white">Studio Recovery</h1>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed break-words">{friendly}</p>
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#D99B26] text-[#0B0D11] hover:bg-[#EAB308] transition-colors cursor-pointer"
            >
              Continue Session
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-white/15 text-slate-200 hover:bg-white/5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reload Studio
            </button>
          </div>
        </div>
      </div>
    );
  }
}
