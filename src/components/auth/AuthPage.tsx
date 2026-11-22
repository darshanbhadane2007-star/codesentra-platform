import React, { useMemo, useState } from 'react'
import {
  ArrowRight,
  Building2,
  Check,
  CircleAlert,
  Eye,
  EyeOff,
  Fingerprint,
  GitPullRequestArrow,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react'
import type { AuthMethod, AuthMode, UserSession } from '../../types/auth'
import { buildRuntimeSavedSeries } from '../../data/chartSeries'
import { PeakChartPanel } from '../charts/PeakChartPanel'
import { ShinyButton } from '../ui/ShinyButton'

interface AuthPageProps {
  initialMode?: AuthMode
  onAuthenticated: (session: UserSession, remember: boolean) => void
  /** Return to the landing page. */
  onBack?: () => void
}

type FieldName = 'name' | 'email' | 'organization' | 'password' | 'terms'
type Errors = Partial<Record<FieldName, string>>

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const DEMO_USER: UserSession = {
  name: 'Elena Vance',
  email: 'elena.vance@acme.dev',
  organization: 'Acme Commerce',
  method: 'passkey',
}

function nameFromEmail(email: string) {
  const local = email.split('@')[0] ?? ''
  const words = local.split(/[._-]+/).filter(Boolean)
  if (words.length === 0) return 'Pulse User'
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

function orgFromEmail(email: string) {
  const domain = email.split('@')[1]?.split('.')[0] ?? ''
  return domain ? domain.charAt(0).toUpperCase() + domain.slice(1) : 'Personal workspace'
}

function passwordStrength(pw: string) {
  if (!pw) return { score: 0, label: 'Use 8 or more characters' }
  let score = 0
  if (pw.length >= 8) score += 1
  if (pw.length >= 12) score += 1
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 1
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score += 1
  if (pw.length < 8) return { score: 1, label: 'Too short' }
  return { score, label: ['Too short', 'Weak', 'Fair', 'Strong', 'Excellent'][score] }
}

function validate(
  mode: AuthMode,
  v: { name: string; email: string; password: string; terms: boolean }
): Errors {
  const errors: Errors = {}
  if (mode === 'sign-up' && v.name.trim().length < 2) errors.name = 'Enter your full name.'
  if (!v.email.trim()) errors.email = 'Enter your work email.'
  else if (!EMAIL_RE.test(v.email.trim())) errors.email = 'That email doesn’t look right.'
  if (!v.password) errors.password = 'Enter your password.'
  else if (v.password.length < 8) errors.password = 'Passwords are at least 8 characters.'
  if (mode === 'sign-up' && !v.terms) errors.terms = 'Accept the terms to create a workspace.'
  return errors
}

/* ---------- small building blocks ---------- */

function BrandMark({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  return (
    <div className="flex items-center gap-3">
      <div
        className={`flex h-10 w-10 items-center justify-center rounded-[12px] ${
          tone === 'dark'
            ? 'bg-[#fdfdf9] shadow-[0_6px_14px_-6px_rgba(36,51,42,0.45)]'
            : 'bg-sage shadow-[0_1px_0_rgba(255,255,255,0.25)_inset,0_6px_14px_-6px_rgba(47,69,53,0.55)]'
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          className={`h-5 w-5 ${tone === 'dark' ? 'text-sage-deep' : 'text-white'}`}
          fill="none"
          aria-hidden
        >
          <path
            d="M4 12h4l2.5-6 3.5 12 2.5-6H20"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <div className="flex items-center gap-2">
        <span className={`text-[18px] font-bold tracking-tight ${tone === 'dark' ? 'text-[#f6f5ef]' : 'text-ink'}`}>
          Subject7
        </span>
        <span
          className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] ${
            tone === 'dark'
              ? 'border-white/20 bg-white/10 text-sage-pale'
              : 'border-sage/30 bg-sage/10 text-sage-deep'
          }`}
        >
          Pulse AI
        </span>
      </div>
    </div>
  )
}

interface FieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  error?: string
  hint?: React.ReactNode
  trailing?: React.ReactNode
  labelAside?: React.ReactNode
}

function Field({ id, label, icon: Icon, error, hint, trailing, labelAside, ...input }: FieldProps) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-medium text-ink-soft">
          {label}
        </label>
        {labelAside}
      </div>
      <div className="relative">
        <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`w-full rounded-[12px] border bg-paper py-3 pl-10 text-[14px] font-normal text-ink placeholder:text-faint transition-shadow focus:outline-none focus:ring-4 ${
            trailing ? 'pr-11' : 'pr-3.5'
          } ${
            error
              ? 'border-danger/60 focus:border-danger focus:ring-danger/10'
              : 'border-line hover:border-faint focus:border-sage focus:ring-sage/12'
          }`}
          {...input}
        />
        {trailing}
      </div>
      {error ? (
        <p id={`${id}-error`} className="flex items-center gap-1.5 text-[12px] font-medium text-danger-ink">
          <CircleAlert className="h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      ) : hint ? (
        <div id={`${id}-hint`}>{hint}</div>
      ) : null}
    </div>
  )
}

/* ---------- page ---------- */

export function AuthPage({ initialMode = 'sign-in', onAuthenticated, onBack }: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [organization, setOrganization] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(true)
  const [terms, setTerms] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const [pending, setPending] = useState<AuthMethod | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [ssoError, setSsoError] = useState<string | null>(null)

  const isSignUp = mode === 'sign-up'
  const errors = attempted ? validate(mode, { name, email, password, terms }) : {}
  const emailError = errors.email ?? ssoError ?? undefined
  const strength = passwordStrength(password)
  const chartSeries = useMemo(() => buildRuntimeSavedSeries(93, 'PR #4821'), [])

  const switchMode = (next: AuthMode) => {
    if (next === mode) return
    setMode(next)
    setAttempted(false)
    setNotice(null)
    setSsoError(null)
    setPassword('')
    setShowPassword(false)
  }

  const finish = (method: AuthMethod, session: UserSession) => {
    setPending(method)
    window.setTimeout(() => onAuthenticated(session, remember), method === 'passkey' ? 1100 : 850)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (pending) return
    setAttempted(true)
    setSsoError(null)
    setNotice(null)
    const found = validate(mode, { name, email, password, terms })
    if (Object.keys(found).length > 0) return
    const cleanEmail = email.trim().toLowerCase()
    finish('password', {
      name: isSignUp ? name.trim() : nameFromEmail(cleanEmail),
      email: cleanEmail,
      organization: (isSignUp && organization.trim()) || orgFromEmail(cleanEmail),
      method: 'password',
    })
  }

  const handleSso = () => {
    if (pending) return
    setNotice(null)
    const cleanEmail = email.trim().toLowerCase()
    if (!EMAIL_RE.test(cleanEmail)) {
      setSsoError('Enter your work email so we can find your SSO provider.')
      return
    }
    setSsoError(null)
    finish('sso', {
      name: (isSignUp && name.trim()) || nameFromEmail(cleanEmail),
      email: cleanEmail,
      organization: (isSignUp && organization.trim()) || orgFromEmail(cleanEmail),
      method: 'sso',
    })
  }

  const handlePasskey = () => {
    if (pending) return
    setSsoError(null)
    setNotice(null)
    finish('passkey', DEMO_USER)
  }

  const handleForgot = () => {
    setSsoError(null)
    if (!EMAIL_RE.test(email.trim())) {
      setSsoError('Enter your work email first and we’ll send a reset link.')
      return
    }
    setNotice(`If an account exists for ${email.trim().toLowerCase()}, a reset link is on its way.`)
  }

  const strengthColor =
    strength.score <= 1 ? 'bg-danger' : strength.score === 2 ? 'bg-ochre' : 'bg-sage'

  return (
    <div className="min-h-screen bg-canvas text-ink lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* Brand panel */}
      <aside className="relative hidden overflow-hidden bg-sage-deep text-[#f1f4ee] lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:justify-between lg:gap-8 lg:self-start lg:p-12 xl:p-14">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.22]"
          style={{
            backgroundImage: 'radial-gradient(rgba(241,244,238,0.4) 1px, transparent 1px)',
            backgroundSize: '22px 22px',
            maskImage: 'radial-gradient(ellipse at 70% 40%, black 10%, transparent 70%)',
            WebkitMaskImage: 'radial-gradient(ellipse at 70% 40%, black 10%, transparent 70%)',
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-48 -top-48 h-[720px] w-[720px]"
          style={{
            background: 'radial-gradient(circle at center, rgba(212,227,208,0.28) 0%, rgba(212,227,208,0.1) 38%, transparent 68%)',
          }}
        />

        <div className="relative">
          <button
            type="button"
            onClick={onBack}
            disabled={!onBack}
            aria-label="Back to home"
            className="rounded-[14px] cursor-pointer disabled:cursor-default"
          >
            <BrandMark tone="dark" />
          </button>
        </div>

        <div className="relative space-y-8">
          <div className="max-w-[520px] space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-sage-pale">
              <Sparkles className="h-3.5 w-3.5" />
              Change impact &amp; regression intelligence
            </div>
            <h2 className="text-[30px] font-bold leading-[1.12] tracking-tight text-[#f6f5ef] xl:text-[34px]">
              Know what your change breaks{' '}
              <span className="text-sage-pale">before CI does.</span>
            </h2>
            <p className="text-[15px] sm:text-[16px] leading-[26px] text-[#dbe5d9] font-normal">
              Pulse AI traces every pull request through your call graph, scores merge risk, and
              runs only the regression tests that matter.
            </p>
          </div>

          <div className="grid grid-cols-1 items-center gap-8 xl:grid-cols-[minmax(0,280px)_minmax(0,1fr)] [@media(max-height:780px)]:hidden">
            <div className="max-w-[280px]">
              <PeakChartPanel
                series={chartSeries}
                defaultPeriod="Weekly"
                title="CI runtime saved"
                valueSuffix="%"
                updatedText="Live · acme/commerce-core"
                tone="sage"
                maxWidth={280}
              />
            </div>
            <ul className="space-y-5">
              {[
                {
                  icon: GitPullRequestArrow,
                  title: 'AST + call-graph impact',
                  body: 'Every modified symbol traced to callers, workers, and schemas.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Explainable risk scores',
                  body: 'Weighted signals you can audit, not a black-box verdict.',
                },
                {
                  icon: Sparkles,
                  title: 'Targeted regression runs',
                  body: '1,842 tests ranked per PR in 1.4 seconds.',
                },
              ].map((item) => (
                <li key={item.title} className="flex gap-3.5">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border border-white/20 bg-white/10">
                    <item.icon className="h-4 w-4 text-sage-pale" />
                  </span>
                  <div>
                    <div className="text-[14px] font-medium text-[#f6f5ef]">{item.title}</div>
                    <div className="mt-0.5 text-[13px] leading-[20px] text-[#dbe5d9] font-normal">{item.body}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="relative grid grid-cols-3 divide-x divide-white/15 border-t border-white/15 pt-6 [@media(max-height:940px)]:hidden">
          {[
            { value: '99.4%', label: 'Defect capture' },
            { value: '584 hrs', label: 'CI reclaimed / qtr' },
            { value: '0', label: 'Escaped Sev-1s' },
          ].map((s) => (
            <div key={s.label} className="px-5 first:pl-0">
              <div className="text-[20px] font-semibold text-[#f6f5ef]">{s.value}</div>
              <div className="mt-0.5 text-[12px] text-[#dbe5d9] font-normal">{s.label}</div>
            </div>
          ))}
        </div>
      </aside>

      {/* Form panel */}
      <main className="flex min-h-screen flex-col px-6 py-8 sm:px-10 lg:px-16 lg:py-10">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            disabled={!onBack}
            aria-label="Back to home"
            className="rounded-[14px] cursor-pointer disabled:cursor-default lg:hidden"
          >
            <BrandMark />
          </button>
          <div className="ml-auto hidden items-center gap-2 whitespace-nowrap rounded-full border border-line bg-paper px-3 py-1.5 text-[12px] font-medium text-ink-soft sm:inline-flex">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sage opacity-50" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-sage" />
            </span>
            All systems operational
          </div>
        </div>

        <div className="mx-auto my-auto w-full max-w-[440px] py-10">
          {/* Mode switch */}
          <div
            role="tablist"
            aria-label="Authentication"
            className="mb-8 grid grid-cols-2 gap-1 rounded-[14px] border border-line bg-mist p-1"
          >
            {(
              [
                ['sign-in', 'Sign in'],
                ['sign-up', 'Create account'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => switchMode(m)}
                className={`rounded-[10px] py-2 text-[13px] font-medium transition-colors cursor-pointer ${
                  mode === m
                    ? 'border border-line bg-paper text-ink shadow-[0_1px_2px_rgba(36,51,42,0.08)]'
                    : 'border border-transparent text-muted hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <h1 className="text-[28px] sm:text-[32px] font-bold leading-[1.2] tracking-tight text-ink">
              {isSignUp ? (
                <>
                  Create your <span className="text-sage">workspace</span>
                </>
              ) : (
                <>
                  Welcome <span className="text-sage">back</span>
                </>
              )}
            </h1>
            <p className="text-[14px] sm:text-[15px] leading-[24px] text-muted font-normal">
              {isSignUp
                ? 'Start analyzing pull requests in minutes. Connect a repository after sign-up.'
                : 'Sign in to review change impact and run targeted regression suites.'}
            </p>
          </div>

          {/* Alternative methods */}
          <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <ShinyButton
              variant="secondary"
              size="md"
              className="w-full"
              onClick={handleSso}
              disabled={pending !== null}
            >
              {pending === 'sso' ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <KeyRound className="h-4 w-4" />
              )}
              {pending === 'sso' ? 'Redirecting…' : 'SAML SSO'}
            </ShinyButton>
            <ShinyButton
              variant="secondary"
              size="md"
              className="w-full"
              onClick={handlePasskey}
              disabled={pending !== null}
            >
              {pending === 'passkey' ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <Fingerprint className="h-4 w-4" />
              )}
              {pending === 'passkey' ? 'Verifying…' : 'Passkey'}
            </ShinyButton>
          </div>

          <div className="my-7 flex items-center gap-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            <span className="h-px flex-1 bg-line" />
            or with email
            <span className="h-px flex-1 bg-line" />
          </div>

          <form noValidate onSubmit={handleSubmit} className="space-y-5">
            {isSignUp && (
              <Field
                id="auth-name"
                label="Full name"
                icon={UserRound}
                autoComplete="name"
                placeholder="Elena Vance"
                value={name}
                onChange={(e) => setName(e.target.value)}
                error={errors.name}
              />
            )}

            <Field
              id="auth-email"
              label="Work email"
              icon={Mail}
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                if (ssoError) setSsoError(null)
              }}
              error={emailError}
            />

            {isSignUp && (
              <Field
                id="auth-org"
                label="Organization"
                icon={Building2}
                autoComplete="organization"
                placeholder="Acme Commerce"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                labelAside={<span className="text-[12px] text-muted">Optional</span>}
              />
            )}

            <Field
              id="auth-password"
              label="Password"
              icon={LockKeyhole}
              type={showPassword ? 'text' : 'password'}
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              placeholder={isSignUp ? 'At least 8 characters' : '••••••••'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
              labelAside={
                !isSignUp && (
                  <button
                    type="button"
                    onClick={handleForgot}
                    className="text-[12px] font-semibold text-sage-deep underline-offset-4 hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )
              }
              trailing={
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-[8px] text-muted hover:bg-mist hover:text-ink cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
              hint={
                isSignUp ? (
                  <div className="space-y-1.5 pt-0.5">
                    <div className="grid grid-cols-4 gap-1.5" aria-hidden>
                      {[1, 2, 3, 4].map((i) => (
                        <span
                          key={i}
                          className={`h-1 rounded-full transition-colors ${
                            password && i <= strength.score ? strengthColor : 'bg-well'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-[12px] text-muted">
                      Strength: <span className="font-semibold text-ink-soft">{strength.label}</span>
                      {password.length > 0 && password.length < 12 && ' · 12+ characters is better'}
                    </p>
                  </div>
                ) : undefined
              }
            />

            {isSignUp ? (
              <div className="space-y-1.5">
                <label className="flex cursor-pointer items-start gap-2.5 text-[13px] leading-[20px] text-ink-soft">
                  <input
                    type="checkbox"
                    checked={terms}
                    onChange={(e) => setTerms(e.target.checked)}
                    aria-invalid={errors.terms ? true : undefined}
                    aria-describedby={errors.terms ? 'auth-terms-error' : undefined}
                    className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-sage"
                  />
                  <span>
                    I agree to the <span className="font-semibold text-sage-deep">Terms of Service</span> and{' '}
                    <span className="font-semibold text-sage-deep">Data Processing Addendum</span>.
                  </span>
                </label>
                {errors.terms && (
                  <p id="auth-terms-error" className="flex items-center gap-1.5 pl-6.5 text-[12px] font-medium text-danger-ink">
                    <CircleAlert className="h-3.5 w-3.5 shrink-0" />
                    {errors.terms}
                  </p>
                )}
              </div>
            ) : (
              <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-ink-soft">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="h-4 w-4 cursor-pointer accent-sage"
                />
                Keep me signed in on this device
              </label>
            )}

            {notice && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-[12px] border border-sage/30 bg-sage/8 px-3.5 py-3 text-[13px] leading-[20px] text-sage-ink"
              >
                <Check className="mt-0.5 h-4 w-4 shrink-0" />
                {notice}
              </div>
            )}

            <ShinyButton type="submit" variant="primary" size="lg" className="w-full" disabled={pending !== null}>
              {pending === 'password' ? (
                <>
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                  {isSignUp ? 'Creating workspace…' : 'Signing in…'}
                </>
              ) : (
                <>
                  {isSignUp ? 'Create workspace' : 'Sign in to Pulse AI'}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </ShinyButton>
          </form>

          <p className="mt-6 text-center text-[14px] text-muted">
            {isSignUp ? 'Already have a workspace?' : 'New to Pulse AI?'}{' '}
            <button
              type="button"
              onClick={() => switchMode(isSignUp ? 'sign-in' : 'sign-up')}
              className="font-semibold text-sage-deep underline-offset-4 hover:underline cursor-pointer"
            >
              {isSignUp ? 'Sign in' : 'Create an account'}
            </button>
          </p>
        </div>

        <footer className="flex flex-col gap-2 border-t border-line pt-5 text-[12px] text-muted sm:flex-row sm:items-center sm:justify-between">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-sage" />
            Demo mode: any work email and 8+ character password signs you in. Passwords are never
            stored; only your name, email, and organization stay in this browser.
          </span>
          <span className="shrink-0">© 2025 Subject7</span>
        </footer>
      </main>
    </div>
  )
}
