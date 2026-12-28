import React from 'react'

interface ErrorBoundaryState {
  hasError: boolean
  message: string
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    }
  }

  componentDidCatch(error: Error): void {
    console.error('CodeSentra UI ErrorBoundary caught error:', error)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="mx-auto my-12 max-w-lg rounded-[10px] border border-[var(--cs-danger-border)] bg-[var(--cs-surface)] p-6 text-center shadow-[var(--cs-shadow-card)]"
        >
          <h2 className="text-[18px] font-semibold text-[var(--cs-ink)]">
            This view could not load
          </h2>
          <p className="mt-2 text-[13.5px] text-[var(--cs-ink-muted)]">
            {this.state.message}
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-[36px] items-center rounded-[7px] bg-[var(--cs-btn-primary-bg)] px-4 text-[13px] font-medium text-white cursor-pointer hover:bg-[var(--cs-btn-primary-hover)]"
            >
              Reload page
            </button>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="inline-flex h-[36px] items-center rounded-[7px] border border-[var(--cs-border)] bg-white px-4 text-[13px] font-medium text-[var(--cs-ink)] cursor-pointer hover:bg-[var(--cs-hover)]"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
