import { startGitHubSignUpOrLogin } from '../../services/githubService'
import React, { useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CircleAlert,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
} from 'lucide-react'
import type { AuthMode, UserSession } from '../../types/auth'
import { apiRequest, authenticate, type AuthResponse } from '../../services/backend'
import AuthenticationHeroAnd from '../../sections/authentication-hero-and/App.jsx'
import '../../sections/authentication-hero-and/style.css'

interface AuthPageProps {
  initialMode?: AuthMode
  onAuthenticated: (session: UserSession, remember: boolean) => void
  onBack?: () => void
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export function AuthPage({ initialMode = 'sign-in', onAuthenticated, onBack }: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [organization, setOrganization] = useState('')
  const [agreedToTerms, setAgreedToTerms] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const isSignUp = mode === 'sign-up'

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    const trimmedEmail = email.trim().toLowerCase()
    if (!trimmedEmail) {
      setErrorMessage('Enter your email address.')
      return
    }
    if (!EMAIL_RE.test(trimmedEmail)) {
      setErrorMessage('Enter a valid email address.')
      return
    }
    if (!password) {
      setErrorMessage('Enter your password.')
      return
    }
    if (password.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.')
      return
    }
    if (isSignUp && !name.trim()) {
      setErrorMessage('Enter your full name.')
      return
    }
    if (isSignUp && !agreedToTerms) {
      setErrorMessage('Accept the Terms of Service to create your workspace.')
      return
    }

    setIsLoading(true)
    try {
      const result = await authenticate(isSignUp ? 'sign-up' : 'sign-in', {
        email: trimmedEmail,
        password,
        ...(isSignUp ? { name: name.trim(), organization: organization.trim() } : {}),
      })
      onAuthenticated({ ...result.user, method: 'password', accessToken: result.accessToken }, rememberMe)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to sign in. Try again.')
    } finally {
      setIsLoading(false)
    }
  }

  const [githubReady, setGithubReady] = useState<boolean | null>(null)
  const [reloadProviders, retryProviders] = useState(0)
  const [googleFailed, setGoogleFailed] = useState(false)
  React.useEffect(() => {
    const reason = new URLSearchParams(window.location.search).get('github_error')
    if (reason) {
      const messages: Record<string, string> = {
        cancelled: 'GitHub sign-in was cancelled. You can try again.',
        existing: 'This email already has an account. Use the original sign-in method.',
        verify: 'Verify your GitHub email before signing in.',
      }
      setErrorMessage(messages[reason] ?? 'GitHub sign-in failed. Try again.')
      window.history.replaceState(null, '', '/login')
    }
  }, [])
  React.useEffect(() => {
    let active = true
    const check = () =>
      apiRequest<{ enabled: boolean }>('/auth/github/available', {
        cache: 'no-store',
        signal: AbortSignal.timeout(10000),
      })
        .then((info) => {
          if (active) setGithubReady(info.enabled === true)
        })
        .catch(() => {
          if (active) setGithubReady(false)
        })
    void check()
    window.addEventListener('online', check)
    return () => {
      active = false
      window.removeEventListener('online', check)
    }
  }, [reloadProviders])

  const [pendingGoogle, setPendingGoogle] = useState('')
  const [linkPassword, setLinkPassword] = useState('')
  const googleButton = React.useRef<HTMLDivElement>(null)
  const googleLogin = React.useRef(async (_credential: string, _password?: string) => {})
  googleLogin.current = async (credential, password) => {
    if (isLoading) return
    setErrorMessage(null)
    setIsLoading(true)
    try {
      const result = await apiRequest<AuthResponse>('/auth/google', {
        method: 'POST',
        body: JSON.stringify({ credential, password }),
      })
      onAuthenticated({ ...result.user, method: 'sso', accessToken: result.accessToken }, rememberMe)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google sign-in failed.'
      if (message.startsWith('Confirm your existing')) setPendingGoogle(credential)
      else setErrorMessage(message)
    } finally {
      setIsLoading(false)
    }
  }

  React.useEffect(() => {
    const el = googleButton.current
    if (!el) return
    let timer = 0
    let attempt = 0
    let script: HTMLScriptElement | null = null
    const detach = () => {
      window.clearTimeout(timer)
      script?.removeEventListener('load', render)
      script?.removeEventListener('error', failed)
    }
    function failed() {
      detach()
      if (!el) return
      script?.remove()
      el.replaceChildren()
      if (++attempt < 2) {
        el.textContent = 'Reconnecting to Google…'
        timer = window.setTimeout(load, 1200)
      } else setGoogleFailed(true)
    }
    function render() {
      if (!el) return
      const id = (window as any).google?.accounts?.id
      if (!id) return failed()
      detach()
      try {
        id.initialize({
          client_id: '964529799745-6nbnil9ho0oo1kn1qba2lhe9fm3c2st0.apps.googleusercontent.com',
          callback: ({ credential }: { credential: string }) => googleLogin.current(credential),
        })
        el.replaceChildren()
        id.renderButton(el, {
          theme: 'outline',
          size: 'large',
          type: 'standard',
          shape: 'rectangular',
          text: 'signin',
          logo_alignment: 'left',
          locale: 'en',
          width: Math.max(130, Math.min(200, el.clientWidth || 168)),
        })
      } catch {
        failed()
      }
    }
    function load() {
      if (!el) return
      setGoogleFailed(false)
      if ((window as any).google?.accounts?.id) return render()
      el.textContent = 'Loading Google sign-in…'
      script =
        document.querySelector<HTMLScriptElement>('#google-identity') ??
        document.createElement('script')
      script.addEventListener('load', render)
      script.addEventListener('error', failed)
      timer = window.setTimeout(failed, 12000)
      if (!script.isConnected) {
        script.id = 'google-identity'
        script.src = 'https://accounts.google.com/gsi/client?hl=en'
        script.async = true
        document.head.appendChild(script)
      }
    }
    load()
    return detach
  }, [reloadProviders])

  return (
    <div
      className="min-h-screen w-full bg-[var(--cs-canvas)] text-[var(--cs-ink)] font-sans flex flex-col justify-between"
    >
      {/* 72px Top Bar */}
      <header className="h-[72px] w-full bg-[var(--cs-surface)] border-b border-[var(--cs-border-subtle)]">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-12">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-[34px] items-center gap-2 rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface)] hover:bg-[var(--cs-hover)] px-3.5 text-[13px] font-medium text-[var(--cs-ink)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to home
          </button>

          <img
            src="/wordmark.svg"
            alt="CodeSentra AI"
            width="406"
            height="58"
            className="cs-logo-img h-auto w-32 sm:w-40"
          />
          <div className="hidden sm:block w-[112px]" aria-hidden />
        </div>
      </header>

      {/* Square Hairline Auth Card (DESIGN.md) */}
      <main className="w-full max-w-[460px] mx-auto px-5 py-12 my-auto">
        <div className="rounded-[10px] border border-[var(--cs-border)] bg-[var(--cs-surface)] p-7 space-y-5 shadow-[var(--cs-shadow-card)]">
          <div className="space-y-2 text-center">
            <img src="/mark.svg" alt="" width="44" height="44" className="cs-logo-img mx-auto mb-3" />
            <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--cs-ink)]">
              {isSignUp ? 'Create your workspace' : 'Sign in to CodeSentra AI'}
            </h1>
            <p className="text-[14px] text-[var(--cs-ink-muted)]">
              {isSignUp
                ? 'Import a repository and select tests for your next change.'
                : 'Open your projects and review changes.'}
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="border border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] p-3 text-[13px] text-[var(--cs-danger)] flex items-start gap-2"
            >
              <CircleAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Horizontal GitHub + Google Row */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 w-full items-center">
              <button
                type="button"
                disabled={!githubReady || isLoading}
                onClick={async () => {
                  setIsLoading(true)
                  setErrorMessage(null)
                  try {
                    sessionStorage.setItem('codesentra.github.remember', String(rememberMe))
                    await startGitHubSignUpOrLogin()
                  } catch (err) {
                    setErrorMessage(
                      err instanceof Error
                        ? err.message
                        : 'GitHub could not connect. Try Google or email.'
                    )
                    setIsLoading(false)
                  }
                }}
                className="flex items-center gap-2 justify-center h-[38px] w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface)] hover:bg-[var(--cs-hover)] transition-colors text-[13px] font-medium text-[var(--cs-ink)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.4-4-1.4-.5-1.4-1.3-1.8-1.3-1.8-1.1-.8.1-.8.1-.8 1.2.1 1.8 1.2 1.8 1.2 1.1 1.9 2.9 1.4 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.3.5-2.4 1.3-3.2-.2-.3-.6-1.6.1-3.2 0 0 1-.3 3.3 1.2a12 12 0 0 1 6 0C17.3 4.8 18.3 5 18.3 5c.7 1.6.3 2.9.1 3.2.8.8 1.3 1.9 1.3 3.2 0 4.7-2.8 5.7-5.5 6 .4.4.8 1.1.8 2.2v3.5c0 .3.2.7.8.6A12 12 0 0 0 12 .3" />
                </svg>
                <span>GitHub{githubReady === false ? ' · Off' : ''}</span>
              </button>
              <div
                className="w-full h-[38px] flex items-center justify-center overflow-hidden rounded-[6px] text-xs text-[var(--cs-ink-muted)]"
                ref={googleButton}
              />
            </div>

            {isSignUp && (
              <p className="text-[11.5px] text-center text-[var(--cs-ink-muted)]">
                By continuing with GitHub or Google, you agree to the{' '}
                <span className="text-[var(--cs-ink)] underline">Terms of Service</span> and{' '}
                <span className="text-[var(--cs-ink)] underline">Privacy Policy</span>.
              </p>
            )}

            {googleFailed && (
              <div role="status" className="text-[13px] text-center text-[var(--cs-ink-muted)]">
                Google could not load.{' '}
                <button
                  type="button"
                  className="underline text-[var(--cs-ink)] cursor-pointer"
                  onClick={() => retryProviders((v) => v + 1)}
                >
                  Retry Google
                </button>
              </div>
            )}

            {pendingGoogle && (
              <form
                className="grid gap-3 text-[13px] text-[var(--cs-ink)] border border-[var(--cs-border)] bg-[var(--cs-canvas)] p-4"
                onSubmit={(e) => {
                  e.preventDefault()
                  void googleLogin.current(pendingGoogle, linkPassword)
                }}
              >
                <label htmlFor="auth-link-password">
                  Confirm your existing CodeSentra password to link Google.
                  <input
                    id="auth-link-password"
                    className="mt-2 w-full border border-[var(--cs-border)] bg-[var(--cs-surface)] p-2.5 text-[var(--cs-ink)] focus:border-[var(--cs-accent-border)] focus:outline-none"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={linkPassword}
                    onChange={(e) => setLinkPassword(e.target.value)}
                  />
                </label>
                <button
                  disabled={isLoading}
                  className="h-[36px] rounded-[6px] bg-[var(--cs-btn-primary-bg)] text-[var(--cs-btn-primary-fg)] font-medium cursor-pointer"
                >
                  Link Google and sign in
                </button>
                <button
                  type="button"
                  className="text-[var(--cs-ink-muted)] hover:text-[var(--cs-ink)] cursor-pointer"
                  onClick={() => {
                    setPendingGoogle('')
                    setLinkPassword('')
                    setErrorMessage(null)
                  }}
                >
                  Cancel
                </button>
              </form>
            )}
          </div>

          <div className="relative flex items-center justify-center">
            <div className="w-full border-t border-[var(--cs-border)]" />
            <span className="absolute bg-[var(--cs-surface)] px-3 text-[11px] font-mono uppercase tracking-[0.06em] text-[var(--cs-ink-muted)]">
              Or continue with email
            </span>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {isSignUp && (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="auth-name" className="block text-[13px] font-medium text-[var(--cs-ink)]">
                    Full name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--cs-ink-muted)]" />
                    <input
                      id="auth-name"
                      name="name"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Mercer"
                      disabled={isLoading}
                      className="w-full border border-[var(--cs-border)] bg-[var(--cs-canvas)] py-2.5 pl-9 pr-3 text-[14px] text-[var(--cs-ink)] placeholder:text-[var(--cs-ink-muted)] focus:border-[var(--cs-accent-border)] focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-organization"
                    className="block text-[13px] font-medium text-[var(--cs-ink)]"
                  >
                    Company or organization
                  </label>
                  <div className="relative">
                    <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--cs-ink-muted)]" />
                    <input
                      id="auth-organization"
                      name="organization"
                      type="text"
                      autoComplete="organization"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      placeholder="Platform Engineering"
                      disabled={isLoading}
                      className="w-full border border-[var(--cs-border)] bg-[var(--cs-canvas)] py-2.5 pl-9 pr-3 text-[14px] text-[var(--cs-ink)] placeholder:text-[var(--cs-ink-muted)] focus:border-[var(--cs-accent-border)] focus:outline-none transition-colors"
                    />
                  </div>
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <label htmlFor="auth-email" className="block text-[13px] font-medium text-[var(--cs-ink)]">
                Email address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--cs-ink-muted)]" />
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  disabled={isLoading}
                  className="w-full border border-[var(--cs-border)] bg-[var(--cs-canvas)] py-2.5 pl-9 pr-3 text-[14px] text-[var(--cs-ink)] placeholder:text-[var(--cs-ink-muted)] focus:border-[var(--cs-accent-border)] focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auth-password" className="block text-[13px] font-medium text-[var(--cs-ink)]">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--cs-ink-muted)]" />
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  disabled={isLoading}
                  className="w-full border border-[var(--cs-border)] bg-[var(--cs-canvas)] py-2.5 pl-9 pr-11 text-[14px] text-[var(--cs-ink)] placeholder:text-[var(--cs-ink-muted)] focus:border-[var(--cs-accent-border)] focus:outline-none transition-colors"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center text-[var(--cs-ink-muted)] hover:text-[var(--cs-ink)] transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              <label
                htmlFor="auth-remember"
                className="flex items-center gap-2 cursor-pointer select-none text-[13px] text-[var(--cs-ink-muted)] hover:text-[var(--cs-ink)]"
              >
                <input
                  id="auth-remember"
                  name="rememberMe"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 cursor-pointer accent-[var(--cs-accent)]"
                />
                <span>Keep me signed in</span>
              </label>

              {isSignUp && (
                <label
                  htmlFor="auth-terms"
                  className="flex items-start gap-2 text-[12px] text-[var(--cs-ink-muted)] cursor-pointer pt-0.5"
                >
                  <input
                    id="auth-terms"
                    type="checkbox"
                    checked={agreedToTerms}
                    onChange={(e) => setAgreedToTerms(e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 cursor-pointer accent-[var(--cs-accent)]"
                  />
                  <span>
                    I agree to the <span className="text-[var(--cs-ink)] underline">Terms of Service</span> and{' '}
                    <span className="text-[var(--cs-ink)] underline">Privacy Policy</span>.
                  </span>
                </label>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full inline-flex h-[40px] items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#2563EB,#1D4ED8)] hover:bg-[linear-gradient(135deg,#1D4ED8,#1E40AF)] shadow-[var(--cs-shadow-blue)] text-[13.5px] font-medium text-white transition-all cursor-pointer disabled:opacity-60"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Signing in…</span>
                </>
              ) : (
                <>
                  <span>{isSignUp ? 'Create workspace' : 'Sign in'}</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="text-center pt-1 text-[13px] text-[var(--cs-ink-muted)]">
            {isSignUp ? (
              <span>
                Already have a workspace?{' '}
                <button
                  type="button"
                  onClick={() => {
                    window.history.replaceState(null, '', '/login')
                    setMode('sign-in')
                    setErrorMessage(null)
                  }}
                  className="font-medium text-[var(--cs-ink)] underline decoration-[var(--cs-accent-border)] cursor-pointer"
                >
                  Sign in
                </button>
              </span>
            ) : (
              <span>
                No account yet?{' '}
                <button
                  type="button"
                  onClick={() => {
                    window.history.replaceState(null, '', '/signup')
                    setMode('sign-up')
                    setErrorMessage(null)
                  }}
                  className="font-medium text-[var(--cs-ink)] underline decoration-[var(--cs-accent-border)] cursor-pointer"
                >
                  Create workspace
                </button>
              </span>
            )}
          </div>
        </div>
      </main>

      <section
        aria-label="Authentication hero and interactive product demo"
        className="w-full border-t border-[var(--cs-border-subtle)] bg-white"
      >
        <div className="authentication-hero-and-root">
          <AuthenticationHeroAnd />
        </div>
      </section>

      <footer className="w-full border-t border-[var(--cs-border-subtle)] bg-[var(--cs-surface)] py-5 text-center text-[12px] text-[var(--cs-ink-muted)]">
        CodeSentra AI · Repository analysis and regression test selection
      </footer>
    </div>
  )
}
