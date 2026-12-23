import { startGitHubSignUpOrLogin } from '../../services/githubService'
import React, { useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CircleAlert,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  User,
} from 'lucide-react'
import type { AuthMode, UserSession } from '../../types/auth'
import { apiRequest, authenticate, type AuthResponse } from '../../services/backend'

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
      setErrorMessage('Please enter your email address.')
      return
    }

    if (!EMAIL_RE.test(trimmedEmail)) {
      setErrorMessage('Please enter a valid email address.')
      return
    }

    if (!password) {
      setErrorMessage('Please enter your password.')
      return
    }

    if (password.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.')
      return
    }

    if (isSignUp && !name.trim()) {
      setErrorMessage('Please enter your full name.')
      return
    }

    if (isSignUp && !agreedToTerms) {
      setErrorMessage('Please accept the Terms of Service to create your workspace.')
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
      setErrorMessage(error instanceof Error ? error.message : 'Unable to sign in. Please try again.')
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
      setErrorMessage(messages[reason] ?? 'GitHub sign-in failed. Please try again.')
      window.history.replaceState(null, '', '/login')
    }
  }, [])
  React.useEffect(() => {
    let active = true
    const check = () => apiRequest<{enabled:boolean}>('/auth/github/available', {
      cache: 'no-store', signal: AbortSignal.timeout(10000),
    }).then(info => { if (active) setGithubReady(info.enabled === true) })
      .catch(() => { if (active) setGithubReady(false) })
    void check()
    window.addEventListener('online', check)
    return () => { active = false; window.removeEventListener('online', check) }
  }, [reloadProviders])
  const [pendingGoogle, setPendingGoogle] = useState('')
  const [linkPassword, setLinkPassword] = useState('')
  const googleButton = React.useRef<HTMLDivElement>(null)
  const googleLogin = React.useRef(async (_credential: string, _password?: string) => {})
  googleLogin.current = async (credential, password) => {
    if (isLoading) return
    if (isSignUp && !agreedToTerms) {
      setErrorMessage('Please accept the Terms of Service first.')
      return
    }
    setErrorMessage(null)
    setIsLoading(true)
    try {
      const result = await apiRequest<AuthResponse>('/auth/google', {
        method: 'POST', body: JSON.stringify({ credential, password }),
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
          theme: 'filled_black',
          size: 'large',
          type: 'standard',
          shape: 'rectangular',
          text: 'signin',
          logo_alignment: 'left',
          locale: 'en',
          width: Math.max(130, Math.min(200, el.clientWidth || 168)),
        })
      } catch { failed() }
    }
    function load() {
      if (!el) return
      setGoogleFailed(false)
      if ((window as any).google?.accounts?.id) return render()
      el.textContent = 'Loading Google sign-in…'
      script = document.querySelector<HTMLScriptElement>('#google-identity') ?? document.createElement('script')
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
    <div className="min-h-screen w-full bg-[#000000] text-[#A0A0A0] font-sans flex flex-col justify-between selection:bg-white/20 selection:text-white">
      {/* Top Bar with Back Navigation */}
      <div className="w-full max-w-7xl mx-auto px-6 py-6 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-[13px] font-medium text-[#878787] hover:text-[#EDEDED] transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to home
        </button>

        <img src="/wordmark.svg" alt="CodeSentra AI" width="406" height="58" className="h-auto shrink-0 w-36 sm:w-44" />
      </div>

      {/* Main Architectural Login Card (Hirael Login 01 Structure) */}
      <main className="w-full max-w-[460px] mx-auto px-6 py-10 my-auto">
        <div className="rounded-[6px] border border-[#2E2E2E] bg-[#000000] p-8 space-y-6">
          {/* Header & Typography (Strictly Roboto) */}
          <div className="space-y-2 text-center">
            <img src="/mark.svg" alt="" width="56" height="56" className="mx-auto mb-4 rounded-xl" />
            <h1 className="text-[22px] font-bold tracking-tight text-[#EDEDED] font-sans">
              {isSignUp ? 'Create your workspace' : 'Sign in to CodeSentra AI'}
            </h1>
            <p className="text-[13.5px] leading-relaxed text-[#878787]">
              {isSignUp
                ? 'Import a repository and choose tests for your next change.'
                : 'Open your projects and review changes.'}
            </p>
          </div>

          {/* Authentication feedback */}
          {errorMessage && (
            <div role="alert" className="rounded-[6px] border border-[#DC5555]/30 bg-[#DC5555]/10 p-3 text-[12.5px] text-[#DC5555] flex items-start gap-2">
              <CircleAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 w-full items-center">
              <button type="button" disabled={!githubReady || isLoading}
                onClick={async () => {
                  setIsLoading(true)
                  if (isSignUp && !agreedToTerms) {
                    setIsLoading(false)
                    setErrorMessage('Please accept the Terms of Service first.')
                    return
                  }
                  try {
                    sessionStorage.setItem('codesentra.github.remember', String(rememberMe))
                    await startGitHubSignUpOrLogin()
                  }
                  catch (err) { setErrorMessage(err instanceof Error ? err.message : 'GitHub could not connect. Try Google or email.'); setIsLoading(false) }
                }}
                className="flex items-center gap-2 justify-center h-[40px] w-full rounded-[4px] border border-[#8e918f]/60 bg-[#131314] hover:bg-[#1f1f22] transition-colors text-[14px] font-medium text-white cursor-pointer disabled:cursor-default disabled:text-zinc-400">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.4-4-1.4-.5-1.4-1.3-1.8-1.3-1.8-1.1-.8.1-.8.1-.8 1.2.1 1.8 1.2 1.8 1.2 1.1 1.9 2.9 1.4 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.3.5-2.4 1.3-3.2-.2-.3-.6-1.6.1-3.2 0 0 1-.3 3.3 1.2a12 12 0 0 1 6 0C17.3 4.8 18.3 5 18.3 5c.7 1.6.3 2.9.1 3.2.8.8 1.3 1.9 1.3 3.2 0 4.7-2.8 5.7-5.5 6 .4.4.8 1.1.8 2.2v3.5c0 .3.2.7.8.6A12 12 0 0 0 12 .3"/></svg>
                <span>GitHub{githubReady===false ? ' · Off' : ''}</span>
              </button>
              <div className="w-full h-[40px] flex items-center justify-center overflow-hidden rounded-[4px] text-xs text-[#878787]" ref={googleButton} />
            </div>
            {googleFailed && <div role="status" className="text-sm text-center">
              Google could not load. <button type="button" className="underline text-white"
                onClick={() => retryProviders(v => v + 1)}>Retry Google</button>
            </div>}
            {pendingGoogle && (
              <form className="grid gap-3 text-sm text-white" onSubmit={e => {
                e.preventDefault()
                void googleLogin.current(pendingGoogle, linkPassword)
              }}>
                <label>Confirm your existing CodeSentra password to link Google.
                  <input className="mt-2 w-full rounded bg-zinc-900 p-3" type="password"
                    autoComplete="current-password" required value={linkPassword}
                    onChange={e => setLinkPassword(e.target.value)} />
                </label>
                <button disabled={isLoading} className="rounded bg-white p-2 text-black">Link Google and sign in</button>
                <button type="button" onClick={() => { setPendingGoogle(''); setLinkPassword(''); setErrorMessage(null) }}>Cancel</button>
              </form>
            )}
          </div>

          <div className="relative flex items-center justify-center">
            <div className="w-full border-t border-[#2E2E2E]" />
            <span className="absolute bg-[#000000] px-3 text-[11px] font-mono uppercase tracking-[0.08em] text-[#878787]">
              Or continue with email
            </span>
          </div>

          {/* Form Fields */}
          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {isSignUp && (
              <>
                <div className="space-y-1.5">
                  <label className="block text-[13px] font-medium text-[#A0A0A0]">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#878787]" />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Mercer"
                      disabled={isLoading}
                      className="w-full rounded-[6px] border border-[#2E2E2E] bg-[#0A0A0A] py-2 pl-9 pr-3 text-[13.5px] text-[#EDEDED] placeholder-[#85858F] focus:border-[#EDEDED] focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="auth-organization" className="block text-[13px] font-medium text-[#A0A0A0]">
                    Company / Organization
                  </label>
                  <div className="relative">
                    <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#878787]" />
                    <input
                      id="auth-organization"
                      name="organization"
                      type="text"
                      autoComplete="organization"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      placeholder="Acme Platform Engineering"
                      disabled={isLoading}
                      className="w-full rounded-[6px] border border-[#2E2E2E] bg-[#0A0A0A] py-2 pl-9 pr-3 text-[13.5px] text-[#EDEDED] placeholder-[#85858F] focus:border-[#EDEDED] focus:outline-none transition-colors"
                    />
                  </div>
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <label htmlFor="auth-email" className="block text-[13px] font-medium text-[#A0A0A0]">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#878787]" />
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  disabled={isLoading}
                  className="w-full rounded-[6px] border border-[#2E2E2E] bg-[#0A0A0A] py-2 pl-9 pr-3 text-[13.5px] text-[#EDEDED] placeholder-[#85858F] focus:border-[#EDEDED] focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="auth-password" className="block text-[13px] font-medium text-[#A0A0A0]">
                  Password
                </label>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#878787]" />
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  disabled={isLoading}
                  className="w-full rounded-[6px] border border-[#2E2E2E] bg-[#0A0A0A] py-2 pl-9 pr-11 text-[13.5px] text-[#EDEDED] placeholder-[#85858F] focus:border-[#EDEDED] focus:outline-none transition-colors"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-[4px] text-[#878787] hover:text-[#EDEDED] transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Keep me signed in & Terms */}
            <div className="space-y-2.5 pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none text-[13px] text-[#878787] hover:text-[#A0A0A0]">
                <input
                  id="auth-remember"
                  name="rememberMe"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-[#2E2E2E] bg-[#0A0A0A] text-[#EDEDED] focus:ring-0 focus:ring-offset-0 cursor-pointer accent-[#EDEDED]"
                />
                <span>Keep me signed in</span>
              </label>

              {isSignUp && (
                <label className="flex items-start gap-2 text-[12px] text-[#878787] cursor-pointer pt-0.5">
                  <input
                    type="checkbox"
                    checked={agreedToTerms}
                    onChange={(e) => setAgreedToTerms(e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-[#2E2E2E] bg-[#0A0A0A] text-[#EDEDED] focus:ring-0 cursor-pointer accent-[#EDEDED]"
                  />
                  <span>
                    I agree to the <span className="text-[#EDEDED] underline">Terms of Service</span> and{' '}
                    <span className="text-[#EDEDED] underline">Privacy Policy</span>.
                  </span>
                </label>
              )}
            </div>

            {/* Primary Submit CTA */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-[6px] bg-[#EDEDED] hover:bg-white active:bg-[#D4D4D4] py-2 px-4 text-button-14 font-medium text-black border border-[#EDEDED] transition-colors cursor-pointer disabled:opacity-60"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Authenticating...</span>
                </>
              ) : (
                <>
                  <span>{isSignUp ? 'Create Workspace' : 'Sign in to Workspace'}</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* Switch Mode (Sign-in vs Sign-up) */}
          <div className="text-center pt-2 text-[13px] text-[#878787]">
            {isSignUp ? (
              <span>
                Already have a workspace?{' '}
                <button
                  type="button"
                  onClick={() => {
                    window.history.replaceState(null, '', '/login'); setMode('sign-in')
                    setErrorMessage(null)
                  }}
                  className="font-medium text-[#EDEDED] hover:underline cursor-pointer"
                >
                  Sign in
                </button>
              </span>
            ) : (
              <span>
                Don&apos;t have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    window.history.replaceState(null, '', '/signup'); setMode('sign-up')
                    setErrorMessage(null)
                  }}
                  className="font-medium text-[#EDEDED] hover:underline cursor-pointer"
                >
                  Create one now
                </button>
              </span>
            )}
          </div>
        </div>
      </main>

      {/* Subtle Footer */}
      <div className="w-full max-w-7xl mx-auto px-6 py-6 text-center text-[12px] text-[#878787] border-t border-[#2E2E2E]/50">
        CodeSentra AI · Repository analysis and test selection
      </div>
    </div>
  )
}

