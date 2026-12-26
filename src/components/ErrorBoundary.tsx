import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught application error:', error, info.componentStack);
  }

  public render() {
    if (this.state.hasError) {
      let readable = 'Something went wrong while loading this view.';
      if (this.state.message.includes('Quota exceeded')) {
        readable =
          'Daily database quota reached. Your local changes remain available until the quota resets at midnight Pacific.';
      } else if (this.state.message.includes('Missing or insufficient permissions')) {
        readable = 'Access to your saved cloud data was denied. Please sign out and sign back in.';
      }
      return (
        <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-surface border border-hairline rounded-xl p-6 space-y-4">
            <h1 className="font-display text-lg font-bold text-ink">Unable to render view</h1>
            <p className="text-sm text-ink-secondary">{readable}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 text-sm font-medium text-white bg-transit hover:bg-transit-hover rounded-lg cursor-pointer"
            >
              Try again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
