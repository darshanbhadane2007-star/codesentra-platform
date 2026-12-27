import React, { useState } from 'react'
import {
  Activity,
  ArrowRight,
  FileCode2,
  FileDiff,
  FolderGit2,
  HardDriveUpload,
  Layers,
  Link as LinkIcon,
  LogIn,
  Network,
  Play,
  Shield,
  UserPlus,
} from 'lucide-react'
import type { AuthMode } from '../../types/auth'
import { CinematicHero } from './CinematicHero'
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
    icon: FolderGit2,
    title: 'Connect GitHub',
    body: 'Track branches, compare commits, inspect inline diffs, and review Actions workflows directly.',
    cta: 'Connect GitHub',
  },
  {
    icon: LinkIcon,
    title: 'Public repository URL',
    body: 'Analyze any public GitHub repository over HTTPS without configuring personal tokens.',
    cta: 'Import URL',
  },
  {
    icon: HardDriveUpload,
    title: 'Project ZIP archive',
    body: 'Upload baseline and updated snapshots directly for isolated offline revision comparison.',
    cta: 'Upload snapshot',
  },
] as const

const STACK_LOGOS = [
  {
    name: 'GitHub',
    src: '/logos/github.svg',
    href: 'https://github.com/darshanbhadane2007-star/AI_CODE_CHANGE_REGRESSION',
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
    href: 'https://codesentra-edge.darshanbhadane2007.workers.dev',
    role: 'Edge Workers & KV',
  },
  {
    name: 'Vercel',
    src: '/logos/vercel.svg',
    href: 'https://codesentra-darshan.vercel.app',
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
  const [activeTab, setActiveTab] = useState<'diff' | 'graph' | 'tests'>('diff')

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id)
    if (el) el.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <div
      className="min-h-screen w-full bg-[var(--cs-canvas)] text-[var(--cs-ink)] font-sans antialiased"
    >
      {/* Crisp Slate-Blue Sticky Header */}
      <header className="sticky top-0 z-40 h-[64px] w-full bg-[var(--cs-header-bg)] backdrop-blur-md border-b border-[var(--cs-border)]">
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
              { id: 'showcase', label: 'Showcase' },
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
        {/* HERO: Unobstructed, crisp TRUE 4K (3840x2160) video filling the band */}
        <section
          id="overview"
          className="relative w-full h-[calc(100svh-64px)] min-h-[520px] max-h-[820px] overflow-hidden bg-[#0f172a] border-b border-[var(--cs-border)]"
        >
          <div className="absolute inset-0 z-0">
            <CinematicHero
              videoSrc="/hero-cinematic-4k.mp4"
              className="brightness-[1.06] contrast-[1.06] saturate-[1.1]"
            />
          </div>

          {/* Clean animated bottom-left slate card — no Capabilities button */}
          <div className="relative z-10 mx-auto flex h-full max-w-[1440px] flex-col justify-end px-5 pb-8 sm:px-8 sm:pb-12 lg:px-12">
            <div className="cs-fade-up max-w-lg rounded-[10px] bg-[rgba(244,248,253,0.92)] backdrop-blur-md border border-[rgba(147,181,242,0.75)] p-6 shadow-[0_14px_38px_-14px_rgba(15,23,42,0.42)]">
              <div className="inline-flex items-center gap-2 text-[12px] font-mono text-[var(--cs-accent-deep)] mb-2.5">
                <span className="h-2 w-2 rounded-full bg-[var(--cs-accent)] cs-pulse-dot" />
                CodeSentra AI · Change impact &amp; regression selection
              </div>
              <h1 className="text-[30px] sm:text-[40px] font-semibold tracking-[-0.03em] leading-[1.08] text-[var(--cs-ink)]">
                Understand every code change.
              </h1>
              <p className="mt-2.5 text-[15px] leading-[1.58] text-[var(--cs-ink-secondary)]">
                Compare revisions, trace module dependencies, select targeted regression tests, and auto-fix failures from one workspace.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <ShinyButton onClick={() => onAuth('sign-up')}>
                  Open workspace
                  <ArrowRight className="h-4 w-4" />
                </ShinyButton>
                {onExploreDemo && (
                  <button
                    type="button"
                    onClick={onExploreDemo}
                    className="inline-flex h-[38px] items-center gap-2 rounded-full border border-[var(--cs-border-strong)] bg-[var(--cs-surface)] hover:bg-[var(--cs-active)] hover:border-[var(--cs-accent)] hover:text-[var(--cs-accent-deep)] px-5 text-[13px] font-medium text-[var(--cs-ink)] transition-colors cursor-pointer"
                  >
                    Explore demo
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Clickable Infrastructure & Stack Logos Strip */}
        <section
          aria-label="Powered by"
          className="w-full bg-[var(--cs-surface-subtle)] border-b border-[var(--cs-border)] py-7"
        >
          <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 flex flex-col items-center gap-4">
            <span className="text-[11px] font-mono font-medium uppercase tracking-[0.08em] text-[var(--cs-ink-muted)]">
              Built &amp; deployed with
            </span>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {STACK_LOGOS.map((item) => (
                <a
                  key={item.name}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Open ${item.name} (${item.role})`}
                  className="cs-hover-card inline-flex items-center gap-2.5 rounded-[8px] border border-[var(--cs-border)] bg-[var(--cs-surface)] px-4 py-2 text-[13px] font-medium text-[var(--cs-ink)] hover:text-[var(--cs-accent-deep)] no-underline"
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
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 2: Capabilities — DESIGN.md pure surface 3-col square grid w/ 1px hairline dividers */}
        <section id="capabilities" className="w-full bg-[var(--cs-surface)] border-b border-[var(--cs-border-subtle)]">
          <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
            <div className="max-w-2xl">
              <div className="text-[12px] font-medium text-[var(--cs-ink-muted)] tracking-[0.04em] uppercase">
                Capabilities
              </div>
              <h2 className="mt-3 text-[28px] sm:text-[36px] font-semibold tracking-[-0.025em] leading-[1.15] text-[var(--cs-ink)]">
                Source-level clarity before every test run.
              </h2>
              <p className="mt-4 text-[16px] leading-[1.6] text-[var(--cs-ink-muted)]">
                CodeSentra maps what changed, what depends on it, and which regression tests matter most.
              </p>
            </div>

            <div className="mt-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {CAPABILITIES.map(({ id, icon: Icon, title, body, sample }) => (
                <div
                  key={id}
                  className="cs-hover-card rounded-[8px] bg-[var(--cs-surface)] p-6 border border-[var(--cs-border)] flex flex-col justify-between gap-6"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-[7px] bg-[var(--cs-active)] border border-[var(--cs-accent-border)]/40 text-[var(--cs-accent-deep)]">
                        <Icon className="h-5 w-5" strokeWidth={1.75} />
                      </span>
                      <span className="font-mono text-[11px] text-[var(--cs-ink-muted)] tabular-nums">{id}</span>
                    </div>
                    <h3 className="mt-5 text-[17px] font-semibold text-[var(--cs-ink)] leading-[1.35]">
                      {title}
                    </h3>
                    <p className="mt-2 text-[14px] leading-[1.6] text-[var(--cs-ink-muted)]">
                      {body}
                    </p>
                  </div>
                  <code className="block border-t border-[var(--cs-border-subtle)] pt-3.5 font-mono text-[12px] text-[var(--cs-accent-deep)]">
                    {sample}
                  </code>
                </div>
              ))}
            </div>

            {/* Structured Comparison Table */}
            <div className="mt-14">
              <div className="mb-4 text-[13px] font-semibold text-[var(--cs-ink)]">
                Review workflow comparison
              </div>
              <div className="cs-table-wrap">
                <table className="cs-table">
                  <thead>
                    <tr>
                      <th>Stage</th>
                      <th>Manual Full-Suite CI</th>
                      <th>CodeSentra AI</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ['Diff inspection', 'Raw commit log across unrelated files', 'Unified / split inline diff with syntax highlights'],
                      ['Blast radius', 'Guess affected modules manually', '0-hop / 1-hop dependency graph & caller trace'],
                      ['Test selection', 'Run entire regression suite on every push', 'ML-ranked candidate tests with score cutoff'],
                      ['Error fixing', 'Copy logs locally, edit, commit manually', 'Built-in diagnostics, Gemini patch review, push & re-run'],
                    ].map(([stage, manual, cs]) => (
                      <tr key={stage}>
                        <td className="font-medium text-[var(--cs-ink)]">{stage}</td>
                        <td className="text-[var(--cs-ink-muted)]">{manual}</td>
                        <td className="text-[var(--cs-accent-deep)] font-medium">{cs}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: Workflow — warm off-white alternating band, 4-col hairline strip */}
        <section id="workflow" className="w-full bg-[var(--cs-canvas)] border-b border-[var(--cs-border-subtle)]">
          <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
            <div className="max-w-2xl">
              <div className="text-[12px] font-medium text-[var(--cs-ink-muted)] tracking-[0.04em] uppercase">
                Workflow
              </div>
              <h2 className="mt-3 text-[28px] sm:text-[36px] font-semibold tracking-[-0.025em] leading-[1.15] text-[var(--cs-ink)]">
                Four steps from revision to test plan.
              </h2>
            </div>

            <div className="mt-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-[var(--cs-border-subtle)]">
              {WORKFLOW_STEPS.map((st, idx) => (
                <div
                  key={st.step}
                  className={`p-8 bg-[var(--cs-surface)] border-b border-r border-[var(--cs-border-subtle)] ${
                    idx === 0 ? 'border-l' : ''
                  }`}
                >
                  <div className="font-mono text-[12px] text-[var(--cs-ink-muted)] pb-3 border-b-2 border-[var(--cs-accent)] inline-block">
                    {st.step}
                  </div>
                  <h3 className="mt-5 text-[18px] font-medium text-[var(--cs-ink)]">{st.title}</h3>
                  <p className="mt-2.5 text-[14px] leading-[1.6] text-[var(--cs-ink-muted)]">
                    {st.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 4: Product Showcase — interactive tabs with 2px #ff5e1f active underline */}
        <section id="showcase" className="w-full bg-[var(--cs-surface)] border-b border-[var(--cs-border-subtle)]">
          <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
            <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between border-b border-[var(--cs-border-subtle)] pb-6">
              <div className="max-w-xl">
                <div className="text-[12px] font-medium text-[var(--cs-ink-muted)] tracking-[0.04em] uppercase">
                  Workspace preview
                </div>
                <h2 className="mt-2 text-[28px] sm:text-[32px] font-semibold tracking-[-0.02em] text-[var(--cs-ink)]">
                  Inspect diffs, dependencies, and test rankings.
                </h2>
              </div>

              <div role="tablist" aria-label="Product showcase" className="flex items-center gap-6 overflow-x-auto">
                {(
                  [
                    { key: 'diff', label: 'Source diff' },
                    { key: 'graph', label: 'Dependency trace' },
                    { key: 'tests', label: 'Test selection' },
                  ] as const
                ).map((t) => {
                  const active = activeTab === t.key
                  return (
                    <button
                      key={t.key}
                      id={`showcase-tab-${t.key}`}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-controls={`showcase-panel-${t.key}`}
                      onClick={() => setActiveTab(t.key)}
                      className={`pb-3 text-[14px] font-medium border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--cs-accent)] text-[var(--cs-ink)]'
                          : 'border-transparent text-[var(--cs-ink-muted)] hover:text-[var(--cs-ink)]'
                      }`}
                    >
                      {t.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div
              role="tabpanel"
              id={`showcase-panel-${activeTab}`}
              aria-labelledby={`showcase-tab-${activeTab}`}
              key={activeTab}
              className="cs-fade-in mt-8 rounded-[8px] border border-[var(--cs-border)] bg-[var(--cs-surface)] shadow-[var(--cs-shadow-card)] overflow-hidden"
            >
              {activeTab === 'diff' && (
                <div>
                  <div className="flex items-center justify-between border-b border-[var(--cs-border)] bg-[var(--cs-surface)] px-5 py-3 text-[12px] font-mono text-[var(--cs-ink-muted)]">
                    <span className="inline-flex items-center gap-2 text-[var(--cs-ink)] font-medium">
                      <FileCode2 className="h-4 w-4" />
                      services/payment_gateway.py
                    </span>
                    <span>Lines 142–158 · illustrative sample</span>
                  </div>
                  <div className="overflow-x-auto p-5 font-mono text-[13px] leading-[1.8]">
                    <div className="text-[var(--cs-ink-muted)]">
                      @@ -142,5 +142,6 @@ def process_transaction(amount, currency):
                    </div>
                    <div className="text-[var(--cs-ink-secondary)]">
                      {'      ledger_entry = self.ledger.draft(amount, currency)'}
                    </div>
                    <div className="bg-[var(--cs-diff-del-bg)] text-[var(--cs-danger)] px-2 -mx-2">
                      {'-   if not self.gateway.is_active: raise GatewayDown()'}
                    </div>
                    <div className="bg-[var(--cs-diff-add-bg)] text-[var(--cs-ok)] px-2 -mx-2">
                      {'+   if not self.gateway.is_active or self.gateway.degraded:'}
                    </div>
                    <div className="bg-[var(--cs-diff-add-bg)] text-[var(--cs-ok)] px-2 -mx-2">
                      {'+       return self.fallback_router.route(ledger_entry)'}
                    </div>
                    <div className="text-[var(--cs-ink-secondary)]">
                      {'      return self.gateway.dispatch(ledger_entry)'}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'graph' && (
                <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--cs-border)]">
                  {[
                    { hop: '0-hop modified', name: 'PaymentGateway', fn: 'process_transaction()', active: true },
                    { hop: '1-hop caller', name: 'CheckoutService', fn: 'submit_order()', active: false },
                    { hop: 'Downstream store', name: 'LedgerDB', fn: 'commit_entry()', active: false },
                  ].map((node) => (
                    <div key={node.name} className="p-8 bg-[var(--cs-surface)]">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-mono border ${
                          node.active
                            ? 'bg-[var(--cs-accent-tint)] border-[var(--cs-accent-border)] text-[var(--cs-ink)]'
                            : 'bg-[var(--cs-canvas)] border-[var(--cs-border)] text-[var(--cs-ink-muted)]'
                        }`}
                      >
                        {node.hop}
                      </span>
                      <div className="mt-4 font-mono text-[16px] font-semibold text-[var(--cs-ink)]">
                        {node.name}
                      </div>
                      <div className="mt-1 font-mono text-[13px] text-[var(--cs-ink-muted)]">
                        {node.fn}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activeTab === 'tests' && (
                <div className="divide-y divide-[var(--cs-border)] bg-[var(--cs-surface)]">
                  {[
                    { name: 'test_fallback_router_on_gateway_degraded.py', reason: 'Direct caller', score: '98%' },
                    { name: 'test_checkout_concurrency.py', reason: '1-hop dependency', score: '89%' },
                    { name: 'test_ledger_draft_rollback.py', reason: 'State integrity', score: '74%' },
                  ].map((t) => (
                    <div
                      key={t.name}
                      className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 font-mono text-[13px]"
                    >
                      <span className="text-[var(--cs-ink)] truncate">{t.name}</span>
                      <div className="flex items-center gap-4">
                        <span className="text-[12px] font-sans text-[var(--cs-ink-muted)]">{t.reason}</span>
                        <span className="rounded-full bg-[var(--cs-accent-tint)] border border-[var(--cs-accent-border)] px-2.5 py-0.5 text-[12px] text-[var(--cs-ink)]">
                          {t.score}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* SECTION 5: Integrations — warm off-white alternating band */}
        <section id="import" className="w-full bg-[var(--cs-canvas)] border-b border-[var(--cs-border-subtle)]">
          <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
            <div className="max-w-2xl">
              <div className="text-[12px] font-medium text-[var(--cs-ink-muted)] tracking-[0.04em] uppercase">
                Integration
              </div>
              <h2 className="mt-3 text-[28px] sm:text-[36px] font-semibold tracking-[-0.025em] leading-[1.15] text-[var(--cs-ink)]">
                Start with your code.
              </h2>
            </div>

            <div className="mt-14 grid grid-cols-1 md:grid-cols-3 border-t border-l border-[var(--cs-border-subtle)]">
              {INTEGRATIONS.map(({ icon: Icon, title, body, cta }) => (
                <div
                  key={title}
                  className="bg-[var(--cs-surface)] p-8 border-r border-b border-[var(--cs-border-subtle)] flex flex-col justify-between gap-8"
                >
                  <div>
                    <Icon className="h-6 w-6 text-[var(--cs-ink)]" strokeWidth={1.6} />
                    <h3 className="mt-6 text-[18px] font-medium text-[var(--cs-ink)]">{title}</h3>
                    <p className="mt-2.5 text-[14px] leading-[1.6] text-[var(--cs-ink-muted)]">
                      {body}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAuth('sign-in')}
                    className="self-start inline-flex h-[34px] items-center gap-2 rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface)] hover:bg-[var(--cs-hover)] px-3.5 text-[13px] font-medium text-[var(--cs-ink)] transition-colors cursor-pointer"
                  >
                    {cta}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 6: Final CTA — pure surface band */}
        <section className="w-full bg-[var(--cs-surface)] border-b border-[var(--cs-border-subtle)]">
          <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-24 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="max-w-xl">
              <h2 className="text-[28px] sm:text-[36px] font-semibold tracking-[-0.025em] leading-[1.15] text-[var(--cs-ink)]">
                Make every code change easier to review.
              </h2>
              <p className="mt-3 text-[15px] text-[var(--cs-ink-muted)]">
                Revision diffing, impact tracing, and regression test selection in one workspace.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <ShinyButton onClick={() => onAuth('sign-in')}>
                Open CodeSentra AI
                <ArrowRight className="h-4 w-4" />
              </ShinyButton>
              <button
                type="button"
                onClick={() => onAuth('sign-up')}
                className="inline-flex h-[38px] items-center gap-2 rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface)] hover:bg-[var(--cs-hover)] px-5 text-[13px] font-medium text-[var(--cs-ink)] transition-colors cursor-pointer"
              >
                Create account
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer with clickable CodeSentra AI & real stack logos */}
      <footer className="w-full bg-[var(--cs-surface-subtle)] border-t border-[var(--cs-border)] py-10">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 flex flex-col gap-6 md:flex-row md:items-center md:justify-between text-[13px] text-[var(--cs-ink-muted)]">
          <div className="flex flex-wrap items-center gap-4">
            <a
              href="#overview"
              onClick={(e) => {
                e.preventDefault()
                scrollToSection('overview')
              }}
              aria-label="Back to top — CodeSentra AI"
              className="inline-flex items-center rounded-[6px] px-1 py-0.5 hover:bg-[var(--cs-hover)] transition-colors"
            >
              <img src="/wordmark.svg" alt="CodeSentra AI" width="406" height="58" className="cs-logo-img h-auto w-36" />
            </a>
            <span className="hidden sm:inline">Code change impact &amp; regression test selection</span>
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
                className="inline-flex h-9 items-center gap-2 rounded-[7px] border border-[var(--cs-border)] bg-[var(--cs-surface)] px-3 text-[12px] font-medium text-[var(--cs-ink-secondary)] hover:border-[var(--cs-accent-border)] hover:bg-[var(--cs-active)] hover:text-[var(--cs-accent-deep)] transition-colors"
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
            <span className="ml-1 inline-flex items-center gap-2 font-mono text-[12px] text-[var(--cs-ok)]">
              <span className="h-2 w-2 rounded-full bg-[var(--cs-ok-dot)]" />
              Ready
            </span>
          </div>
        </div>
      </footer>
    </div>
  )
}
