import React from 'react'
import { motion, useScroll, useSpring } from 'motion/react'
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Check,
  FileDiff,
  GitBranch,
  HardDriveUpload,
  Layers,
  Link as LinkIcon,
  LogIn,
  Minus,
  Network,
  Play,
  Shield,
  UserPlus,
} from 'lucide-react'
import type { AuthMode } from '../../types/auth'
import { CinematicHero } from './CinematicHero'
import { EngineInspector, SpotlightCard } from './LandingShowcase'
import { GitHubLogo } from '../ui/BrandLogos'
import { ShinyButton } from '../ui/shiny-button'

interface LandingPageProps {
  onAuth: (mode: AuthMode) => void
  onExploreDemo?: () => void
}

const CAPABILITIES = [
  {
    id: '01',
    icon: FileDiff,
    title: 'Code change analysis',
    body: 'Compare two revisions and inspect modified files, hunks, and functions side by side.',
    sample: 'git diff base..head',
  },
  {
    id: '02',
    icon: Network,
    title: 'Dependency mapping',
    body: 'Trace imports and caller relationships to see how a single change propagates.',
    sample: 'Callers: 0-hop, 1-hop, 2-hop',
  },
  {
    id: '03',
    icon: Activity,
    title: 'Change impact',
    body: 'Highlight modules affected by a revision alongside the code evidence behind each link.',
    sample: 'Blast radius across modules',
  },
  {
    id: '04',
    icon: Layers,
    title: 'Regression test selection',
    body: 'Rank candidate tests with Random Forest scoring and adjust your selection threshold.',
    sample: 'Score-ordered test queue',
  },
  {
    id: '05',
    icon: Shield,
    title: 'Risk scoring',
    body: 'Estimate commit defect risk using churn, test ratio, and structural change features.',
    sample: 'Low / Medium / High / Critical',
  },
  {
    id: '06',
    icon: Play,
    title: 'Verification runs',
    body: 'Review test plans, dispatch repository checks, or import local Docker run receipts.',
    sample: 'plan.json + run receipts',
  },
] as const

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Import code',
    body: 'Connect a GitHub repository, paste a public HTTPS URL, or upload a project ZIP snapshot.',
  },
  {
    step: '02',
    title: 'Compare revisions',
    body: 'Inspect additions, deletions, and unified or split patches between any base and target ref.',
  },
  {
    step: '03',
    title: 'Trace impact',
    body: 'Map callers, dependents, and changed symbols in the dependency and impact views.',
  },
  {
    step: '04',
    title: 'Select tests',
    body: 'Review ranked regression test candidates and move straight into triage or CI verification.',
  },
] as const

const INTEGRATIONS = [
  {
    kind: 'github' as const,
    title: 'Connect GitHub',
    body: 'Track branches, compare commits, inspect inline diffs, and review Actions workflows directly.',
    cta: 'Connect GitHub',
    hint: 'OAuth or device authorization',
  },
  {
    kind: 'url' as const,
    title: 'Public repository URL',
    body: 'Analyze any public GitHub repository over HTTPS without configuring personal tokens.',
    cta: 'Import URL',
    hint: 'Zero token setup required',
  },
  {
    kind: 'zip' as const,
    title: 'Project ZIP archive',
    body: 'Upload baseline and updated snapshots directly for isolated offline revision comparison.',
    cta: 'Upload snapshot',
    hint: 'Supports .zip, .tar.gz, .tgz',
  },
] as const

const STACK_LOGOS = [
  {
    name: 'GitHub',
    src: '/logos/github.svg',
    href: 'https://github.com',
    role: 'Source & Actions',
  },
  {
    name: 'Supabase',
    src: '/logos/supabase.svg',
    href: 'https://supabase.com',
    role: 'Database & Events',
  },
  {
    name: 'Cloudflare',
    src: '/logos/cloudflare.svg',
    href: 'https://www.cloudflare.com',
    role: 'Edge Workers & KV',
  },
  {
    name: 'Vercel',
    src: '/logos/vercel.svg',
    href: 'https://vercel.com',
    role: 'API & Hosting',
  },
  {
    name: 'Google Gemini',
    src: '/logos/googlegemini.svg',
    href: 'https://ai.google.dev',
    role: 'AI Auto-Fix',
  },
] as const

export function LandingPage({ onAuth, onExploreDemo }: LandingPageProps) {
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 220, damping: 30, restDelta: 0.001 })

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id)
    if (el) el.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <div
      className="min-h-screen w-full bg-[var(--cs-canvas)] text-[var(--cs-ink)] font-sans antialiased"
    >
      {/* Crisp Slate-Blue Sticky Header + Scroll Progress Beam */}
      <header className="sticky top-0 z-40 h-[64px] w-full bg-[var(--cs-header-bg)] backdrop-blur-md border-b border-[var(--cs-border)]">
        <motion.div
          aria-hidden="true"
          style={{ scaleX, transformOrigin: '0% 50%' }}
          className="absolute bottom-[-1px] left-0 right-0 h-[2px] bg-[linear-gradient(90deg,#1D4ED8,#3B82F6,#F97316,#FB923C)] pointer-events-none"
        />
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-12">
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault()
              scrollToSection('overview')
            }}
            className="flex items-center shrink-0"
            aria-label="CodeSentra AI home"
          >
            <img
              src="/wordmark.svg"
              alt="CodeSentra AI"
              width="406"
              height="58"
              className="cs-logo-img h-auto w-[clamp(116px,28vw,176px)]"
            />
          </a>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
            {[
              { id: 'capabilities', label: 'Capabilities' },
              { id: 'workflow', label: 'Workflow' },
              { id: 'import', label: 'Import' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="rounded-[6px] px-3 py-1.5 text-[13px] font-medium text-[var(--cs-ink-muted)] hover:text-[var(--cs-accent-deep)] hover:bg-[var(--cs-active)] transition-colors cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onAuth('sign-in')}
              className="inline-flex h-[34px] items-center gap-1.5 rounded-[7px] border border-[var(--cs-border)] bg-[var(--cs-surface)] hover:bg-[var(--cs-active)] hover:border-[var(--cs-accent-border)] hover:text-[var(--cs-accent-deep)] px-3.5 text-[13px] font-medium text-[var(--cs-ink-secondary)] transition-colors cursor-pointer shadow-[var(--cs-shadow-sm)]"
            >
              <LogIn className="hidden sm:block h-3.5 w-3.5" />
              Sign in
            </button>
            <ShinyButton size="sm" onClick={() => onAuth('sign-up')}>
              <UserPlus className="hidden sm:block h-3.5 w-3.5" />
              Start building
            </ShinyButton>
          </div>
        </div>
      </header>

      <main>
        {/* HERO: Animated royal-blue & sunset-orange dependency graph video with frosted obsidian Roboto card */}
        <section
          id="overview"
          className="relative w-full h-[calc(100svh-64px)] min-h-[540px] max-h-[840px] overflow-hidden bg-[#040914] border-b border-blue-950/60"
        >
          <div className="absolute inset-0 z-0">
            <CinematicHero videoSrc="/hero-cinematic-4k.mp4?v=4" />
          </div>

          {/* Subtle left scrim keeps Roboto typography razor-clear without dimming the graph */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-[1] w-full max-w-[660px] bg-[linear-gradient(90deg,rgba(4,9,20,0.68)_0%,rgba(4,9,20,0.30)_58%,rgba(4,9,20,0)_100%)]"
          />

          <div className="relative z-10 mx-auto flex h-full max-w-[1440px] flex-col justify-center px-5 py-10 sm:px-8 lg:px-12">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="cs-hero-card max-w-[468px] rounded-[16px] p-7 sm:p-8"
              style={{ fontFamily: "'Roboto', system-ui, sans-serif" }}
            >
              <div className="relative z-10 inline-flex items-center gap-2 rounded-full border border-orange-400/40 bg-orange-500/14 px-3 py-1 text-[12px] font-medium text-orange-200 mb-5">
                <span className="h-2 w-2 rounded-full bg-orange-400 cs-pulse-dot-orange" />
                CodeSentra AI · Change impact &amp; regression
              </div>
              <h1
                className="relative z-10 text-[34px] sm:text-[44px] font-bold tracking-[-0.025em] leading-[1.08] text-white"
                style={{ fontFamily: "'Roboto', system-ui, sans-serif" }}
              >
                Understand every code change<span className="text-orange-400">.</span>
              </h1>
              <p className="relative z-10 mt-4 text-[15px] font-normal leading-[1.64] text-slate-300">
                Compare revisions, trace module dependencies, select targeted regression tests, and resolve failures from one workspace.
              </p>
              <div className="relative z-10 mt-7 flex flex-wrap items-center gap-3">
                <ShinyButton onClick={() => onAuth('sign-up')}>
                  Open workspace
                  <ArrowRight className="h-4 w-4" />
                </ShinyButton>
                {onExploreDemo && (
                  <button
                    type="button"
                    onClick={onExploreDemo}
                    className="inline-flex h-[40px] items-center gap-2 rounded-full border border-orange-400/35 bg-white/[0.06] hover:bg-orange-500/15 hover:border-orange-300/65 px-5 text-[13px] font-medium text-slate-100 backdrop-blur-sm transition-colors cursor-pointer"
                  >
                    Explore demo
                  </button>
                )}
              </div>
              <div className="relative z-10 mt-6 pt-4 border-t border-white/10 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-sky-400" strokeWidth={2.5} />
                  Diff &amp; impact trace
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-orange-400" strokeWidth={2.5} />
                  Random Forest ranking
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-emerald-400" strokeWidth={2.5} />
                  CI verification
                </span>
              </div>
            </motion.div>
          </div>

          {/* Live graph micro-legend anchored bottom-right on desktop */}
          <div className="cs-float-slow pointer-events-none hidden lg:flex items-center gap-4 absolute bottom-6 right-10 z-10 rounded-full border border-white/15 bg-[#071126]/80 backdrop-blur-md px-4 py-2 text-[11.5px] font-mono text-slate-200 shadow-[0_12px_30px_-10px_rgba(0,0,0,0.65)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-sky-400" />
              Modified / caller
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-orange-400" />
              Risk hotspot
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Selected tests
            </span>
          </div>
        </section>

        {/* Clickable Infrastructure & Stack Logos Strip */}
        <section
          aria-label="Powered by"
          className="w-full bg-[var(--cs-surface-subtle)] border-b border-[var(--cs-border)] py-8"
        >
          <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 flex flex-col items-center gap-4">
            <span className="text-[12px] font-medium text-[var(--cs-ink-muted)]">
              Built and deployed with
            </span>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {STACK_LOGOS.map((item) => (
                <a
                  key={item.name}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Open ${item.name} (${item.role})`}
                  className="cs-hover-card group inline-flex items-center gap-2.5 rounded-[8px] border border-[var(--cs-border)] bg-[var(--cs-surface)] px-4 py-2.5 text-[13px] font-medium text-[var(--cs-ink)] hover:text-[var(--cs-accent-deep)] no-underline"
                >
                  <img
                    src={item.src}
                    alt={`${item.name} logo`}
                    width="18"
                    height="18"
                    className="h-[18px] w-[18px] shrink-0 object-contain"
                  />
                  <span>{item.name}</span>
                  <span className="hidden sm:inline text-[11px] font-normal text-[var(--cs-ink-muted)]">
                    · {item.role}
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-[var(--cs-ink-muted)] opacity-60 group-hover:opacity-100 group-hover:text-[var(--cs-accent)] transition-all" />
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* Interactive Dark-Navy Regression Engine Inspector */}
        <EngineInspector />

        {/* SECTION 2: Asymmetric Bento Capabilities Grid */}
        <section id="capabilities" className="w-full bg-[var(--cs-surface)] border-b border-[var(--cs-border-subtle)]">
          <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.45 }}
              className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between"
            >
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-2 text-[12px] font-medium text-[var(--cs-accent-deep)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--cs-accent)]" />
                  Capabilities
                </div>
                <h2 className="mt-2.5 text-[28px] sm:text-[36px] font-semibold tracking-[-0.025em] leading-[1.15] text-[var(--cs-ink)]">
                  Source-level clarity before every test run.
                </h2>
              </div>
              <p className="max-w-md text-[14.5px] leading-[1.58] text-[var(--cs-ink-muted)]">
                CodeSentra maps what changed, what depends on it, and which regression tests matter most.
              </p>
            </motion.div>

            <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5">
              {CAPABILITIES.map(({ id, icon: Icon, title, body, sample }, idx) => {
                const span =
                  idx === 0
                    ? 'lg:col-span-7'
                    : idx === 1
                    ? 'lg:col-span-5'
                    : idx === 5
                    ? 'lg:col-span-12'
                    : 'lg:col-span-4'
                return (
                  <motion.div
                    key={id}
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.15 }}
                    transition={{ duration: 0.4, delay: Math.min(idx * 0.05, 0.25) }}
                    className={span}
                  >
                    <SpotlightCard
                      className={`h-full rounded-[12px] bg-white p-6 sm:p-7 border border-[var(--cs-border)] shadow-[var(--cs-shadow-sm)] flex ${
                        idx === 5 ? 'flex-col lg:flex-row lg:items-center lg:justify-between gap-6' : 'flex-col justify-between gap-6'
                      }`}
                    >
                      <div className={idx === 5 ? 'max-w-xl' : ''}>
                        <div className="flex items-center justify-between gap-3">
                          <span className="inline-flex h-10 w-10 items-center justify-center rounded-[9px] bg-[linear-gradient(135deg,#E0ECFF,#EEF4FF)] border border-[var(--cs-accent-border)]/45 text-[var(--cs-accent-deep)]">
                            <Icon className="h-5 w-5" strokeWidth={1.75} />
                          </span>
                          <span className="font-mono text-[11px] text-[var(--cs-ink-muted)] tabular-nums">{id}</span>
                        </div>
                        <h3 className="mt-5 text-[17px] font-semibold text-[var(--cs-ink)] leading-[1.32]">
                          {title}
                        </h3>
                        <p className="mt-2 text-[14px] leading-[1.6] text-[var(--cs-ink-muted)]">
                          {body}
                        </p>
                      </div>

                      {idx === 0 && (
                        <div className="grid grid-cols-3 gap-2 pt-2">
                          <div className="h-2 rounded-full bg-emerald-200 overflow-hidden"><div className="h-full w-4/5 bg-emerald-500 rounded-full" /></div>
                          <div className="h-2 rounded-full bg-rose-200 overflow-hidden"><div className="h-full w-2/5 bg-rose-500 rounded-full" /></div>
                          <div className="h-2 rounded-full bg-blue-200 overflow-hidden"><div className="h-full w-3/4 bg-blue-500 rounded-full" /></div>
                        </div>
                      )}

                      {idx === 1 && (
                        <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--cs-accent-deep)]">
                          <span className="rounded-full bg-[var(--cs-active)] border border-[var(--cs-accent-border)]/40 px-2.5 py-0.5">0-hop</span>
                          <span className="h-px flex-1 bg-blue-200" />
                          <span className="rounded-full bg-[var(--cs-active)] border border-[var(--cs-accent-border)]/40 px-2.5 py-0.5">1-hop</span>
                          <span className="h-px flex-1 bg-blue-200" />
                          <span className="rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 px-2.5 py-0.5">Tests</span>
                        </div>
                      )}

                      {idx === 4 && (
                        <div className="flex items-center gap-1.5 text-[11px] font-medium">
                          <span className="rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 px-2 py-0.5">Low</span>
                          <span className="rounded-full bg-amber-50 border border-amber-200 text-amber-700 px-2 py-0.5">Medium</span>
                          <span className="rounded-full bg-rose-50 border border-rose-200 text-rose-700 px-2 py-0.5">High</span>
                          <span className="rounded-full bg-rose-100 border border-rose-300 text-rose-800 px-2 py-0.5">Critical</span>
                        </div>
                      )}

                      {idx === 5 ? (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {['plan.json', 'CI Dispatch', 'Static Checks', 'Gemini Patch', 'Re-run'].map((chip, cIdx) => (
                            <React.Fragment key={chip}>
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--cs-border)] bg-[var(--cs-canvas)] px-3 py-1.5 font-mono text-[12px] text-[var(--cs-ink)]">
                                <GitBranch className="h-3 w-3 text-[var(--cs-accent)]" />
                                {chip}
                              </span>
                              {cIdx < 4 && <ArrowRight className="h-3.5 w-3.5 text-[var(--cs-border-strong)]" />}
                            </React.Fragment>
                          ))}
                        </div>
                      ) : (
                        <div className="border-t border-[var(--cs-border-subtle)] pt-3.5">
                          <code className="inline-flex items-center rounded-[6px] bg-[var(--cs-canvas)] border border-[var(--cs-border-subtle)] px-2.5 py-1 font-mono text-[12px] text-[var(--cs-accent-deep)]">
                            {sample}
                          </code>
                        </div>
                      )}
                    </SpotlightCard>
                  </motion.div>
                )
              })}
            </div>

            {/* Structured Comparison Table */}
            <div className="mt-16">
              <div className="mb-4 flex items-center justify-between">
                <div className="text-[14px] font-semibold text-[var(--cs-ink)]">
                  Review workflow comparison
                </div>
                <span className="text-[12px] text-[var(--cs-ink-muted)]">
                  Traditional CI vs CodeSentra AI
                </span>
              </div>
              <div className="cs-table-wrap rounded-[10px]">
                <table className="cs-table">
                  <thead>
                    <tr>
                      <th className="w-[22%]">Stage</th>
                      <th className="w-[36%]">Manual full-suite CI</th>
                      <th className="w-[42%] text-[var(--cs-accent-deep)]">CodeSentra AI</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ['Diff inspection', 'Raw commit log across unrelated files', 'Unified and split inline diff with syntax highlights'],
                      ['Blast radius', 'Guess affected modules manually', '0-hop / 1-hop dependency graph and caller trace'],
                      ['Test selection', 'Run entire regression suite on every push', 'ML-ranked candidate tests with score cutoff'],
                      ['Error fixing', 'Copy logs locally, edit, commit manually', 'Built-in diagnostics, Gemini patch review, push and re-run'],
                    ].map(([stage, manual, cs]) => (
                      <tr key={stage}>
                        <td className="font-medium text-[var(--cs-ink)]">{stage}</td>
                        <td className="text-[var(--cs-ink-muted)]">
                          <span className="inline-flex items-start gap-2">
                            <Minus className="h-4 w-4 shrink-0 mt-0.5 text-[var(--cs-border-strong)]" />
                            <span>{manual}</span>
                          </span>
                        </td>
                        <td className="text-[var(--cs-ink)] bg-[rgba(224,236,255,0.28)]">
                          <span className="inline-flex items-start gap-2 font-medium text-[var(--cs-accent-deep)]">
                            <Check className="h-4 w-4 shrink-0 mt-0.5 text-[var(--cs-accent)]" strokeWidth={2.25} />
                            <span>{cs}</span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: Workflow — connected 4-step timeline */}
        <section id="workflow" className="w-full bg-[var(--cs-canvas)] border-b border-[var(--cs-border)]">
          <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 text-[12px] font-medium text-[var(--cs-accent-deep)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--cs-accent)]" />
                Workflow
              </div>
              <h2 className="mt-2.5 text-[28px] sm:text-[34px] font-semibold tracking-[-0.02em] leading-[1.18] text-[var(--cs-ink)]">
                Four steps from revision to test plan.
              </h2>
            </div>

            <div className="relative mt-12">
              <div
                aria-hidden="true"
                className="hidden lg:block absolute top-5 left-12 right-12 h-[2px] bg-[linear-gradient(90deg,#2563EB,#93C5FD,#2563EB)] opacity-45"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {WORKFLOW_STEPS.map((st, idx) => (
                  <div
                    key={st.step}
                    style={{ animationDelay: `${idx * 60}ms` }}
                    className="cs-fade-up cs-hover-card relative rounded-[10px] bg-white p-6 border border-[var(--cs-border)] shadow-[var(--cs-shadow-sm)]"
                  >
                    <div className="relative z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[linear-gradient(135deg,#2563EB,#1D4ED8)] font-mono text-[12px] font-medium text-white shadow-[0_6px_16px_-4px_rgba(37,99,235,0.45)] tabular-nums">
                      {st.step}
                    </div>
                    <h3 className="mt-5 text-[16px] font-semibold text-[var(--cs-ink)]">{st.title}</h3>
                    <p className="mt-2 text-[14px] leading-[1.58] text-[var(--cs-ink-muted)]">
                      {st.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: Integrations — alternating light surface */}
        <section id="import" className="w-full bg-[var(--cs-surface)] border-b border-[var(--cs-border)]">
          <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-2 text-[12px] font-medium text-[var(--cs-accent-deep)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--cs-accent)]" />
                  Integration
                </div>
                <h2 className="mt-2.5 text-[28px] sm:text-[34px] font-semibold tracking-[-0.02em] leading-[1.18] text-[var(--cs-ink)]">
                  Start with your code.
                </h2>
              </div>
              <p className="max-w-md text-[14.5px] leading-[1.58] text-[var(--cs-ink-muted)]">
                Bring in repositories via OAuth, public HTTPS links, or offline project archives.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-5">
              {INTEGRATIONS.map(({ kind, title, body, cta, hint }) => (
                <div
                  key={title}
                  className="cs-cap-card rounded-[10px] bg-white p-7 border border-[var(--cs-border)] flex flex-col justify-between gap-7 shadow-[var(--cs-shadow-sm)]"
                >
                  <div>
                    <div className="inline-flex h-11 w-11 items-center justify-center rounded-[9px] bg-[var(--cs-canvas)] border border-[var(--cs-border)]">
                      {kind === 'github' ? (
                        <GitHubLogo size={22} variant="dark" />
                      ) : kind === 'url' ? (
                        <LinkIcon className="h-5 w-5 text-[var(--cs-accent-deep)]" strokeWidth={1.8} />
                      ) : (
                        <HardDriveUpload className="h-5 w-5 text-[var(--cs-accent-deep)]" strokeWidth={1.8} />
                      )}
                    </div>
                    <h3 className="mt-5 text-[17px] font-semibold text-[var(--cs-ink)]">{title}</h3>
                    <p className="mt-2 text-[14px] leading-[1.6] text-[var(--cs-ink-muted)]">
                      {body}
                    </p>
                  </div>
                  <div className="pt-4 border-t border-[var(--cs-border-subtle)] flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onAuth('sign-in')}
                      className="inline-flex h-[36px] items-center gap-2 rounded-[7px] border border-[var(--cs-border-strong)] bg-[var(--cs-surface)] hover:bg-[var(--cs-active)] hover:border-[var(--cs-accent)] hover:text-[var(--cs-accent-deep)] px-4 text-[13px] font-medium text-[var(--cs-ink)] transition-colors cursor-pointer"
                    >
                      {cta}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    <span className="text-[11px] text-[var(--cs-ink-muted)] text-right">{hint}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 5: High-Impact Deep Royal-Blue Closing CTA with subtle orbiting rings */}
        <section className="cs-cta-band w-full overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 top-1/2 -translate-y-1/2 h-[420px] w-[420px] rounded-full border border-blue-400/25 cs-orbit-ring"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-8 top-1/2 -translate-y-1/2 h-[280px] w-[280px] rounded-full border border-orange-400/30 cs-orbit-ring-slow"
          />
          <div className="relative z-10 mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-24 flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-orange-400/35 bg-orange-500/15 px-3 py-1 text-[12px] font-medium text-orange-200 mb-4">
                <span className="h-1.5 w-1.5 rounded-full bg-orange-300" />
                Ready for your next revision
              </div>
              <h2 className="text-[28px] sm:text-[36px] font-semibold tracking-[-0.02em] leading-[1.15] text-white">
                Make every code change easier to review.
              </h2>
              <p className="mt-3 text-[15px] leading-[1.6] text-slate-300">
                Revision diffing, impact tracing, and regression test selection in one workspace.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <ShinyButton size="lg" onClick={() => onAuth('sign-in')}>
                Open CodeSentra AI
                <ArrowRight className="h-4 w-4" />
              </ShinyButton>
              <button
                type="button"
                onClick={() => onAuth('sign-up')}
                className="inline-flex h-[46px] items-center gap-2 rounded-full border border-white/25 bg-white/10 hover:bg-white/20 px-6 text-[14px] font-medium text-white backdrop-blur-sm transition-colors cursor-pointer"
              >
                Create account
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Dark Grounded Footer with clickable CodeSentra AI & real stack logos */}
      <footer className="cs-footer-dark w-full py-10">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 flex flex-col gap-6 md:flex-row md:items-center md:justify-between text-[13px] text-slate-400">
          <div className="flex flex-wrap items-center gap-4">
            <a
              href="#overview"
              onClick={(e) => {
                e.preventDefault()
                scrollToSection('overview')
              }}
              aria-label="Back to top — CodeSentra AI"
              className="inline-flex items-center rounded-[6px] px-1 py-0.5 hover:bg-white/10 transition-colors"
            >
              <img src="/wordmark.svg" alt="CodeSentra AI" width="406" height="58" className="h-auto w-36" />
            </a>
            <span className="hidden sm:inline text-slate-400">Code change impact and regression test selection</span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {STACK_LOGOS.map((item) => (
              <a
                key={item.name}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                title={`Open ${item.name}`}
                aria-label={`Open ${item.name}`}
                className="inline-flex h-9 items-center gap-2 rounded-[7px] border border-white/12 bg-white/95 px-3 text-[12px] font-medium text-[#0F172A] hover:bg-white hover:border-blue-400 transition-colors"
              >
                <img
                  src={item.src}
                  alt={`${item.name} logo`}
                  width="16"
                  height="16"
                  className="h-4 w-4 shrink-0 object-contain"
                />
                <span>{item.name}</span>
              </a>
            ))}
            <span className="ml-1 inline-flex items-center gap-2 font-mono text-[12px] text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Ready
            </span>
          </div>
        </div>
      </footer>
    </div>
  )
}
