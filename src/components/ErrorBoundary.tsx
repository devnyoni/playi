import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Hitilafu isiyotarajiwa imetokea.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('nyoni-play UI error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#0C0C0E] p-6 text-[#F4F3EF]">
          <div className="max-w-md rounded-2xl border border-white/10 bg-[#141417] p-8 text-center">
            <h1 className="font-display text-2xl font-bold text-[#F4F3EF]">
              Samahani, tatizo limetokea
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#A1A1AA]">
              Jaribu kupakia upya ukurasa ili kuendelea kutumia nyoni-play.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 rounded-lg bg-[#E5A03D] px-5 py-2.5 text-sm font-semibold text-[#1A140A] transition-colors hover:bg-[#F0B95B]"
            >
              Pakia Upya
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
