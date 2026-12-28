import { startGitHubSignUpOrLogin } from '../../services/githubService'
import React, { useEffect, useRef, useState } from 'react'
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
import { GitHubLogo } from '../ui/BrandLogos'
import './auth-page.css'

interface AuthPageProps {
  initialMode?: AuthMode
  onAuthenticated: (session: UserSession, remember: boolean) => void
  onBack?: () => void
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

const MOSAIC_ITEMS = [
  {
    src: 'https://assets.21st.dev/42nd/studio/5e292a815f064ecbf4de80f6399988fb413a1b23d8a2a3d921854df03cf79cbc/assets/user-profile_2x.05rljjdinsruf.webp',
    style: { left: -240, top: -60, width: 620 },
  },
  {
    src: 'https://assets.21st.dev/42nd/studio/5e292a815f064ecbf4de80f6399988fb413a1b23d8a2a3d921854df03cf79cbc/assets/organization-list_2x.16lz1x64a1any.webp',
    style: { left: -10, top: 430, width: 340 },
  },
  {
    src: 'https://assets.21st.dev/42nd/studio/5e292a815f064ecbf4de80f6399988fb413a1b23d8a2a3d921854df03cf79cbc/assets/waitlist_2x.1_n8sh2w6ynyu.webp',
    style: { left: 450, top: -190, width: 340 },
  },
  {
    src: 'https://assets.21st.dev/42nd/studio/5e292a815f064ecbf4de80f6399988fb413a1b23d8a2a3d921854df03cf79cbc/assets/sign-in_2x.1gmw0wa141dem.webp',
    style: { left: 820, top: 300, width: 340 },
  },
  {
    src: 'https://assets.21st.dev/42nd/studio/5e292a815f064ecbf4de80f6399988fb413a1b23d8a2a3d921854df03cf79cbc/assets/create-organization_2x.1zyw5onyavff7.webp',
    style: { left: 840, top: -140, width: 340 },
  },
] as const

function CardGlowBorder() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    let lastDraw = 0
    let w = 0
    let h = 0
    let pts: Array<[number, number, number]> = []

    const measure = () => {
      w = canvas.clientWidth
      h = canvas.clientHeight
      if (!w || !h) return
      canvas.width = w
      canvas.height = h
      pts = []
      for (let y = 0; y < h; y += 6) {
        for (let x = 0; x < w; x += 6) {
          const edge = Math.min(x, y, w - x, h - y)
          if (edge > 34) continue
          const fade = Math.max(0, 1 - Math.abs(edge - 16) / 18)
          if (fade > 0.05) pts.push([x, y, fade])
        }
      }
    }

    const draw = (t: number) => {
      if (w && h) {
        ctx.clearRect(0, 0, w, h)
        for (let i = 0; i < pts.length; i++) {
          const [x, y, fade] = pts[i]
          const wave = 0.5 + 0.5 * Math.sin(x * 0.032 + y * 0.025 + t * 0.0016)
          ctx.fillStyle = `rgba(${56 + wave * 64},${125 + wave * 52},255,${fade * (0.14 + wave * 0.28)})`
          ctx.fillRect(x, y, 1.3, 1.3)
        }
      }
    }

    const tick = (now: number) => {
      if (!document.hidden && now - lastDraw >= 50) {
        lastDraw = now
        draw(now)
      }
      raf = requestAnimationFrame(tick)
    }

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { measure(); draw(performance.now()) }) : null
    ro?.observe(canvas)
    measure()
    draw(0)
    if (!reduce) raf = requestAnimationFrame(tick)

    return () => {
      ro?.disconnect()
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <div className="cs-auth-glow" aria-hidden="true">
      <i />
      <canvas ref={ref} />
    </div>
  )
}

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

  useEffect(() => {
    const reason = new URLSearchParams(window.location.search).get('github_error')
    if (reason) {
      const messages: Record<string, string> = {
        cancelled: 'GitHub sign-in was cancelled. You can try again.',
        existing: 'This email already has an account. Use the original sign-in method.',
        verify: 'Verify your GitHub email before signing in.',
      }
      setErrorMessage(messages[reason] ?? 'GitHub sign-in failed. Try again.')
      const cleanPath = window.location.pathname === '/signup' ? '/signup' : '/login'
      window.history.replaceState(null, '', cleanPath)
    }
  }, [])

  useEffect(() => {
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
  const googleButton = useRef<HTMLDivElement>(null)
  const googleLogin = useRef(async (_credential: string, _password?: string) => {})
  googleLogin.current = async (credential, linkPwd) => {
    if (isLoading) return
    setErrorMessage(null)
    setIsLoading(true)
    try {
      const result = await apiRequest<AuthResponse>('/auth/google', {
        method: 'POST',
        body: JSON.stringify({ credential, password: linkPwd }),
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

  useEffect(() => {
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
          text: isSignUp ? 'signup_with' : 'continue_with',
          logo_alignment: 'left',
          locale: 'en',
          width: Math.max(240, Math.min(352, el.clientWidth || 350)),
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
  }, [reloadProviders, isSignUp])

  return (
    <div className="cs-auth-shell font-sans antialiased">
      {/* Minimal Crisp Top Bar */}
      <header className="relative z-10 h-[64px] w-full border-b border-[#e8e8ee] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-12">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-[34px] items-center gap-2 rounded-[7px] border border-[#dcdce2] bg-white hover:bg-[#f4f5f8] px-3.5 text-[13px] font-medium text-[#18181b] transition-colors cursor-pointer"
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

      {/* Unified 21st.dev Login Stage with Mosaic Backdrop + Animated Glow Border */}
      <main className="cs-auth-stage">
        <div className="cs-auth-mosaic-mask" aria-hidden="true">
          <div className="cs-auth-mosaic">
            {MOSAIC_ITEMS.map((item, idx) => (
              <img key={idx} src={item.src} style={item.style} alt="" loading="lazy" />
            ))}
          </div>
        </div>

        <div className="cs-auth-panel-wrap">
          <CardGlowBorder />

          <div className="cs-auth-card">
            <div className="cs-auth-inner space-y-5">
              <div className="text-center space-y-1.5">
                <img src="/mark.svg" alt="CodeSentra AI" width="38" height="38" className="cs-logo-img mx-auto mb-2.5" />
                <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-[#131316]">
                  {isSignUp ? 'Create your account' : 'Sign in to CodeSentra AI'}
                </h1>
                <p className="text-[13px] text-[#6b6c7b]">
                  {isSignUp
                    ? 'Import a repository and select targeted regression tests.'
                    : 'Welcome back. Continue to your workspace.'}
                </p>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-[7px] border border-[#f5b8b8] bg-[#fceaea] p-3 text-[12.5px] text-[#b91c1c] flex items-start gap-2"
                >
                  <CircleAlert className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Stacked OAuth Buttons (21st.dev Card Style) */}
              <div className="space-y-2.5">
                <div
                  className="w-full min-h-[40px] flex items-center justify-center rounded-[7px] text-[12.5px] text-[#6b6c7b]"
                  ref={googleButton}
                />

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
                  className="cs-auth-oauth-btn"
                >
                  <GitHubLogo size={16} variant="dark" />
                  <span>
                    {isSignUp ? 'Sign up with GitHub' : 'Continue with GitHub'}
                    {githubReady === false ? ' · Unavailable' : ''}
                  </span>
                </button>

                {googleFailed && (
                  <div role="status" className="text-[12.5px] text-center text-[#6b6c7b] pt-1">
                    Google sign-in could not load.{' '}
                    <button
                      type="button"
                      className="underline text-[#1d4ed8] cursor-pointer"
                      onClick={() => retryProviders((v) => v + 1)}
                    >
                      Retry
                    </button>
                  </div>
                )}

                {pendingGoogle && (
                  <form
                    className="grid gap-3 rounded-[8px] border border-[#dcdce2] bg-[#f8f9fc] p-4 text-[13px] text-[#131316]"
                    onSubmit={(e) => {
                      e.preventDefault()
                      void googleLogin.current(pendingGoogle, linkPassword)
                    }}
                  >
                    <label htmlFor="auth-link-password">
                      Confirm your existing CodeSentra password to link Google.
                      <input
                        id="auth-link-password"
                        className="cs-auth-input mt-2 px-3"
                        type="password"
                        autoComplete="current-password"
                        required
                        value={linkPassword}
                        onChange={(e) => setLinkPassword(e.target.value)}
                      />
                    </label>
                    <button disabled={isLoading} className="cs-auth-submit">
                      Link Google and sign in
                    </button>
                    <button
                      type="button"
                      className="text-[#6b6c7b] hover:text-[#131316] cursor-pointer"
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

              <div className="flex items-center gap-3 text-[12px] text-[#8a8b99]">
                <span className="h-px flex-1 bg-[#ededf1]" />
                <span>or</span>
                <span className="h-px flex-1 bg-[#ededf1]" />
              </div>

              {/* Email / Password Form */}
              <form onSubmit={handleAuthSubmit} className="space-y-3.5">
                {isSignUp && (
                  <>
                    <div className="space-y-1.5">
                      <label htmlFor="auth-name" className="block text-[12.5px] font-medium text-[#27272e]">
                        Full name
                      </label>
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a8b99]" />
                        <input
                          id="auth-name"
                          name="name"
                          type="text"
                          autoComplete="name"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Alex Mercer"
                          disabled={isLoading}
                          className="cs-auth-input pl-9 pr-3"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="auth-organization" className="block text-[12.5px] font-medium text-[#27272e]">
                        Company or organization
                      </label>
                      <div className="relative">
                        <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a8b99]" />
                        <input
                          id="auth-organization"
                          name="organization"
                          type="text"
                          autoComplete="organization"
                          value={organization}
                          onChange={(e) => setOrganization(e.target.value)}
                          placeholder="Platform Engineering"
                          disabled={isLoading}
                          className="cs-auth-input pl-9 pr-3"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="auth-email" className="block text-[12.5px] font-medium text-[#27272e]">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a8b99]" />
                    <input
                      id="auth-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      disabled={isLoading}
                      className="cs-auth-input pl-9 pr-3"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="auth-password" className="block text-[12.5px] font-medium text-[#27272e]">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a8b99]" />
                    <input
                      id="auth-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={isSignUp ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      disabled={isLoading}
                      className="cs-auth-input pl-9 pr-10"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-[5px] text-[#747686] hover:text-[#131316] transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-2 pt-0.5">
                  <label
                    htmlFor="auth-remember"
                    className="flex items-center gap-2 cursor-pointer select-none text-[12.5px] text-[#5e5f6e] hover:text-[#131316]"
                  >
                    <input
                      id="auth-remember"
                      name="rememberMe"
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-3.5 w-3.5 cursor-pointer accent-[#2563eb]"
                    />
                    <span>Keep me signed in</span>
                  </label>

                  {isSignUp && (
                    <label
                      htmlFor="auth-terms"
                      className="flex items-start gap-2 text-[12px] text-[#6b6c7b] cursor-pointer"
                    >
                      <input
                        id="auth-terms"
                        type="checkbox"
                        checked={agreedToTerms}
                        onChange={(e) => setAgreedToTerms(e.target.checked)}
                        className="mt-0.5 h-3.5 w-3.5 cursor-pointer accent-[#2563eb]"
                      />
                      <span>
                        I agree to the <span className="text-[#131316] underline">Terms of Service</span> and{' '}
                        <span className="text-[#131316] underline">Privacy Policy</span>.
                      </span>
                    </label>
                  )}
                </div>

                <button type="submit" disabled={isLoading} className="cs-auth-submit mt-1">
                  {isLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{isSignUp ? 'Creating account…' : 'Signing in…'}</span>
                    </>
                  ) : (
                    <>
                      <span>{isSignUp ? 'Create account' : 'Continue'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>
            </div>

            <div className="cs-auth-footer">
              {isSignUp ? (
                <>
                  <span>Already have an account?</span>
                  <button
                    type="button"
                    onClick={() => {
                      window.history.replaceState(null, '', '/login')
                      setMode('sign-in')
                      setErrorMessage(null)
                    }}
                  >
                    Sign in
                  </button>
                </>
              ) : (
                <>
                  <span>Don’t have an account?</span>
                  <button
                    type="button"
                    onClick={() => {
                      window.history.replaceState(null, '', '/signup')
                      setMode('sign-up')
                      setErrorMessage(null)
                    }}
                  >
                    Sign up
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 w-full border-t border-[#e8e8ee] bg-white/90 py-4 text-center text-[12px] text-[#6b6c7b]">
        CodeSentra AI · Repository analysis and regression test selection
      </footer>
    </div>
  )
}
