import React, { useState } from 'react'
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cpu,
  FileCode2,
  FileDiff,
  Fingerprint,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Layers,
  Lock,
  LogIn,
  Network,
  Play,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react'
import type { AuthMode } from '../../types/auth'
import { ShinyButton } from '../ui/ShinyButton'
import { CinematicHero } from './CinematicHero'

interface LandingPageProps {
  onAuth: (mode: AuthMode) => void
  onExploreDemo?: () => void
}

export function LandingPage({ onAuth, onExploreDemo }: LandingPageProps) {
  const [activeShowcaseTab, setActiveShowcaseTab] = useState<'dashboard' | 'diff' | 'graph' | 'risk'>('diff')
  const [activeStep, setActiveStep] = useState<number>(1)

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' })
    }
  }

  return (
    <div className="min-h-screen w-full bg-[#000000] text-[#EDEDED] font-sans antialiased selection:bg-white/20 selection:text-white">
      {/* =========================================================================
          SECTION 1: FULL-SCREEN CINEMATIC HERO (CLEAN VIDEO)
      ========================================================================== */}
      <section className="relative h-[100svh] min-h-[640px] w-full overflow-hidden bg-[#000000]">
        {/* Crisp 1080p Cinematic Background Video */}
        <CinematicHero videoSrc="/hero-cinematic.mp4" />

        {/* Cinematic Scrims for Perfect Legibility */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-36"
          style={{ background: 'linear-gradient(180deg, rgba(5,8,13,0.85) 0%, rgba(5,8,13,0) 100%)' }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 75% 65% at 50% 50%, rgba(5,8,13,0.4) 0%, rgba(5,8,13,0.8) 75%, rgba(5,8,13,0.95) 100%)',
          }}
        />

        {/* Sticky-Aware Top Navigation */}
        <header className="absolute inset-x-0 top-0 z-20 flex h-20 items-center justify-between px-6 sm:px-10 lg:px-16">
          {/* Logo & Brand Mark */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[6px] border border-[#4169E1]/40 bg-[#111111] shadow-[0_0_20px_rgba(65,105,225,0.25)]">
              <svg viewBox="0 0 24 24" className="h-5 w-5 text-[#EDEDED]" fill="none">
                <path
                  d="M4 12h4l2.5-6 3.5 12 2.5-6H20"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div>
              <span className="font-mono text-[15px] font-bold tracking-tight text-white">
                UPSTREAM<span className="text-[#EDEDED]">.RTS</span>
              </span>
              <span className="block font-mono text-[10px] text-[#666666] tracking-wider uppercase">
                AI Regression Testing
              </span>
            </div>
          </div>

          {/* Center Navigation Links */}
          <nav className="hidden lg:flex items-center gap-8 font-sans text-[13.5px] font-medium text-[#878787]">
            <button
              type="button"
              onClick={() => scrollToSection('metrics')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('platform')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Capabilities
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('showcase')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Interactive Demo
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('workflow')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Architecture
            </button>
          </nav>

          {/* Action CTAs: Removed "Explore Demo" on top as requested */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onAuth('sign-in')}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#2E2E2E] bg-[#000000] hover:bg-[#111111] hover:border-[#454545] px-3.5 py-1.5 text-button-12 font-medium text-[#EDEDED] transition-colors cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" />
              Sign in
            </button>
            <button
              type="button"
              onClick={() => onAuth('sign-up')}
              className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#EDEDED] hover:bg-white active:bg-[#D4D4D4] px-3.5 py-1.5 text-button-12 font-medium text-black border border-[#EDEDED] transition-colors cursor-pointer"
            >
              Get Started
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        {/* Hero Overlay Center Content (Ramotion Upstream aesthetic) */}
        <div className="relative z-10 flex h-full flex-col items-center justify-center px-6 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#4169E1]/30 bg-[#111111] px-4 py-1.5 backdrop-blur-md shadow-none mb-6">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full rounded-full bg-[#EDEDED] animate-ping opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#EDEDED]" />
            </span>
            <span className="font-mono text-[12px] font-medium tracking-wide text-[#93C5FD]">
              Intelligent Regression Test Selection (RTS) Platform
            </span>
          </div>

          <h1 className="max-w-4xl text-[44px] sm:text-[60px] lg:text-[72px] font-bold tracking-tight text-white leading-[1.05]">
            Accelerate Releases.{' '}
            <span className="bg-gradient-to-r from-[#60A5FA] via-[#38BDF8] to-[#818CF8] bg-clip-text text-transparent">
              Eliminate Test Fatigue.
            </span>
          </h1>

          <p className="mt-5 max-w-2xl text-[16px] sm:text-[18px] leading-[28px] text-[#878787]">
            Automate code-change regression testing using deep AST syntax traversal and machine-learned
            blast radius scoring. Execute only the tests that matter without sacrificing safety.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => onAuth('sign-up')}
              className="inline-flex items-center justify-center gap-2 rounded-[6px] bg-[#EDEDED] hover:bg-white active:bg-[#D4D4D4] px-5 py-2.5 text-button-14 font-medium text-black border border-[#EDEDED] transition-colors cursor-pointer"
            >
              Get Started Now
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('showcase')}
              className="inline-flex items-center justify-center gap-2 rounded-[6px] border border-[#2E2E2E] bg-[#000000] hover:bg-[#111111] hover:border-[#454545] px-5 py-2.5 text-button-14 font-medium text-[#EDEDED] transition-colors cursor-pointer"
            >
              <Play className="h-4 w-4 text-[#38BDF8] fill-current" />
              Interactive Platform Demo
            </button>
          </div>

          {/* Scroll Down Indicator */}
          <button
            type="button"
            onClick={() => scrollToSection('metrics')}
            className="absolute bottom-8 flex flex-col items-center gap-1.5 font-mono text-[11px] text-[#666666] hover:text-[#878787] transition-colors cursor-pointer animate-bounce"
          >
            <span>EXPLORE PLATFORM</span>
            <ChevronDown className="h-4 w-4 text-[#EDEDED]" />
          </button>
        </div>
      </section>

      {/* =========================================================================
          SECTION 2: RAMOTION UPSTREAM METRICS & KPI STRIP
      ========================================================================== */}
      <section id="metrics" className="relative border-y border-[#2E2E2E] bg-[#000000] py-16">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="grid grid-cols-2 gap-8 md:grid-cols-4">
            {[
              {
                value: '88.5%',
                label: 'Test Runtime Reduction',
                desc: 'Pruned redundant regression suites using sub-line AST impact paths.',
                color: 'text-[#38BDF8]',
              },
              {
                value: '0.08s',
                label: 'AST Analysis Latency',
                desc: 'Instant blast-radius graph generation on every commit and PR push.',
                color: 'text-[#818CF8]',
              },
              {
                value: '99.4%',
                label: 'Defect Capture Confidence',
                desc: 'Verified by predictive ML models trained on 100k+ historical PR runs.',
                color: 'text-[#34D399]',
              },
              {
                value: '$420k+',
                label: 'Annual Compute Savings',
                desc: 'Drastically reduced cloud test runner minutes across engineering fleets.',
                color: 'text-[#F59E0B]',
              },
            ].map((kpi, idx) => (
              <div
                key={idx}
                className="relative rounded-[6px] border border-[#2E2E2E] bg-[#0A0A0A] p-6 backdrop-blur-sm shadow-none"
              >
                <div className={`font-mono text-[36px] lg:text-[44px] font-bold tracking-tight ${kpi.color}`}>
                  {kpi.value}
                </div>
                <div className="mt-1 font-sans text-[14px] font-semibold text-[#EDEDED]">
                  {kpi.label}
                </div>
                <div className="mt-2 font-sans text-[12px] text-[#878787] leading-[18px]">
                  {kpi.desc}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 3: BENTO GRID CAPABILITIES (UPSTREAM FEATURE SYSTEM)
      ========================================================================== */}
      <section id="platform" className="py-24 lg:py-32 border-b border-[#2E2E2E] bg-[#000000]">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="max-w-2xl">
            <div className="font-mono text-[12px] font-semibold text-[#EDEDED] tracking-wider uppercase">
              Core Capabilities
            </div>
            <h2 className="mt-2 text-[32px] sm:text-[42px] font-bold text-white tracking-tight leading-[1.15]">
              Engineered for Complex Enterprise Microservices
            </h2>
            <p className="mt-4 text-[16px] text-[#878787] leading-[26px]">
              Traditional test runners execute everything blindly. Upstream.RTS inspects the syntax,
              understands dependencies, and scores real regression risk.
            </p>
          </div>

          <div className="mt-16 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {/* Bento Card 1: AST Semantic Analysis */}
            <div className="group rounded-[6px] border border-[#2E2E2E] bg-[#0A0A0A] p-7 transition-all duration-300 hover:border-[#454545] hover:shadow-none">
              <div className="flex h-12 w-12 items-center justify-center rounded-[12px] border border-[#38BDF8]/30 bg-[#38BDF8]/10 text-[#38BDF8]">
                <FileDiff className="h-6 w-6" />
              </div>
              <h3 className="mt-5 text-[18px] font-bold text-white">
                AST Semantic Diffing
              </h3>
              <p className="mt-2 text-[14px] leading-[22px] text-[#878787]">
                Inspects compiler AST nodes to differentiate whitespace, docstring edits, and cosmetic
                refactors from true logic mutations and signature breaks.
              </p>
              <div className="mt-6 rounded-[6px] border border-[#2E2E2E] bg-[#000000] p-3 font-mono text-[11px] text-[#38BDF8]">
                <code>def authorize(token) → AST_NODE_MUTATED</code>
              </div>
            </div>

            {/* Bento Card 2: Blast-Radius & Service Topology */}
            <div className="group rounded-[6px] border border-[#2E2E2E] bg-[#0A0A0A] p-7 transition-all duration-300 hover:border-[#454545] hover:shadow-none">
              <div className="flex h-12 w-12 items-center justify-center rounded-[12px] border border-[#818CF8]/30 bg-[#818CF8]/10 text-[#818CF8]">
                <Network className="h-6 w-6" />
              </div>
              <h3 className="mt-5 text-[18px] font-bold text-white">
                Deep Blast Radius Mapping
              </h3>
              <p className="mt-2 text-[14px] leading-[22px] text-[#878787]">
                Maps real-time ripple effects through downstream consumers, gRPC services, ORM entities,
                and event queues affected by your changes.
              </p>
              <div className="mt-6 rounded-[6px] border border-[#2E2E2E] bg-[#000000] p-3 font-mono text-[11px] text-[#818CF8]">
                <code>PaymentService ──► UserDB ──► LedgerAPI</code>
              </div>
            </div>

            {/* Bento Card 3: Machine-Learned Risk Engine */}
            <div className="group rounded-[6px] border border-[#2E2E2E] bg-[#0A0A0A] p-7 transition-all duration-300 hover:border-[#454545] hover:shadow-none">
              <div className="flex h-12 w-12 items-center justify-center rounded-[12px] border border-[#34D399]/30 bg-[#34D399]/10 text-[#34D399]">
                <Cpu className="h-6 w-6" />
              </div>
              <h3 className="mt-5 text-[18px] font-bold text-white">
                SHAP-Explainable Risk Engine
              </h3>
              <p className="mt-2 text-[14px] leading-[22px] text-[#878787]">
                Predictive risk scoring models classify changed files by cyclomatic churn, author history,
                and test flakiness with full mathematical explainability.
              </p>
              <div className="mt-6 rounded-[6px] border border-[#2E2E2E] bg-[#000000] p-3 font-mono text-[11px] text-[#34D399]">
                <code>Risk: 0.12 (Low) · Confidence: 99.4%</code>
              </div>
            </div>

            {/* Bento Card 4: Parallel Ephemeral Workers */}
            <div className="group rounded-[6px] border border-[#2E2E2E] bg-[#0A0A0A] p-7 transition-all duration-300 hover:border-[#454545] hover:shadow-none">
              <div className="flex h-12 w-12 items-center justify-center rounded-[12px] border border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#F59E0B]">
                <Zap className="h-6 w-6" />
              </div>
              <h3 className="mt-5 text-[18px] font-bold text-white">
                Ephemeral Parallel Runners
              </h3>
              <p className="mt-2 text-[14px] leading-[22px] text-[#878787]">
                Executes only the selected test cases across isolated containerized workers, finishing in
                seconds rather than 45-minute blocking CI runs.
              </p>
              <div className="mt-6 rounded-[6px] border border-[#2E2E2E] bg-[#000000] p-3 font-mono text-[11px] text-[#F59E0B]">
                <code>Workers: 8 nodes · Duration: 14.2s</code>
              </div>
            </div>

            {/* Bento Card 5: Smart Flaky Test Quarantine */}
            <div className="group rounded-[6px] border border-[#2E2E2E] bg-[#0A0A0A] p-7 transition-all duration-300 hover:border-[#454545] hover:shadow-none">
              <div className="flex h-12 w-12 items-center justify-center rounded-[12px] border border-[#EC4899]/30 bg-[#EC4899]/10 text-[#EC4899]">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <h3 className="mt-5 text-[18px] font-bold text-white">
                Flaky Test Quarantine
              </h3>
              <p className="mt-2 text-[14px] leading-[22px] text-[#878787]">
                Automatically quarantines non-deterministic tests using historical probability models,
                preventing false CI blocks and developer frustration.
              </p>
              <div className="mt-6 rounded-[6px] border border-[#2E2E2E] bg-[#000000] p-3 font-mono text-[11px] text-[#EC4899]">
                <code>3 Flaky Tests Auto-Quarantined</code>
              </div>
            </div>

            {/* Bento Card 6: Audit-Ready Compliance Ledger */}
            <div className="group rounded-[6px] border border-[#2E2E2E] bg-[#0A0A0A] p-7 transition-all duration-300 hover:border-[#454545] hover:shadow-none">
              <div className="flex h-12 w-12 items-center justify-center rounded-[12px] border border-[#60A5FA]/30 bg-[#60A5FA]/10 text-[#60A5FA]">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h3 className="mt-5 text-[18px] font-bold text-white">
                SOC2 & ISO Compliance Ledger
              </h3>
              <p className="mt-2 text-[14px] leading-[22px] text-[#878787]">
                Generates cryptographically verifiable execution manifests proving that all modified
                code paths met enterprise validation standards before merge.
              </p>
              <div className="mt-6 rounded-[6px] border border-[#2E2E2E] bg-[#000000] p-3 font-mono text-[11px] text-[#60A5FA]">
                <code>Manifest: SHA256 verified · Export CSV/PDF</code>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 4: INTERACTIVE SAAS SHOWCASE (RAMOTION UPSTREAM PREVIEW)
      ========================================================================== */}
      <section id="showcase" className="py-24 lg:py-32 border-b border-[#2E2E2E] bg-[#000000]">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto">
            <div className="font-mono text-[12px] font-semibold text-[#EDEDED] tracking-wider uppercase">
              Interactive Product Showcase
            </div>
            <h2 className="mt-2 text-[32px] sm:text-[44px] font-bold text-white tracking-tight">
              Experience the Upstream.RTS Intelligence Engine
            </h2>
            <p className="mt-3 text-[16px] text-[#878787]">
              Inspect how the platform parses semantic pull requests, evaluates risk factors, and
              orchestrates test suites.
            </p>
          </div>

          {/* Upstream Showcase Tab Switcher */}
          <div className="mt-12 flex justify-center">
            <div className="inline-flex rounded-[12px] border border-[#2E2E2E] bg-[#0A0F1D] p-1.5 backdrop-blur-md">
              {[
                { id: 'diff', label: 'AST Code Comparison', icon: FileDiff },
                { id: 'dashboard', label: 'Executive Dashboard', icon: BarChart3 },
                { id: 'graph', label: 'Dependency Graph', icon: Network },
                { id: 'risk', label: 'AI Risk Engine', icon: Shield },
              ].map((tab) => {
                const Icon = tab.icon
                const isActive = activeShowcaseTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveShowcaseTab(tab.id as any)}
                    className={`flex items-center gap-2 rounded-[6px] px-4 py-2 text-[13px] font-medium transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#EDEDED] text-white shadow-[0_2px_12px_rgba(65,105,225,0.4)]'
                        : 'text-[#878787] hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{tab.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Interactive Screen Container */}
          <div className="mt-10 rounded-[6px] border border-[#2E2E2E] bg-[#0A0F1D] shadow-[0_12px_40px_rgba(0,0,0,0.6)] overflow-hidden">
            {/* Window Title Bar */}
            <div className="flex items-center justify-between border-b border-[#2E2E2E] bg-[#080C18] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="h-3 w-3 rounded-full bg-[#EF4444]/80" />
                <span className="h-3 w-3 rounded-full bg-[#F59E0B]/80" />
                <span className="h-3 w-3 rounded-full bg-[#10B981]/80" />
                <span className="ml-3 font-mono text-[12px] text-[#666666]">
                  upstream.rts / workspace / PR-142
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono text-[11px] text-[#34D399]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#10B981] animate-pulse" />
                Live Analysis Active
              </div>
            </div>

            {/* Tab 1: AST Code Diff View */}
            {activeShowcaseTab === 'diff' && (
              <div className="p-6 lg:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2E2E2E] pb-4">
                  <div>
                    <span className="font-mono text-[14px] font-semibold text-white">
                      payment_service.py
                    </span>
                    <span className="ml-3 font-mono text-[12px] text-[#666666]">
                      AST Class: PaymentProcessor · Lines 137–146
                    </span>
                  </div>
                  <span className="rounded-full border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-1 font-mono text-[11px] font-semibold text-[#F87171]">
                    Logic Change · High Impact
                  </span>
                </div>

                <div className="rounded-[6px] border border-[#2E2E2E] bg-[#000000] p-4 font-mono text-[13px] leading-[24px]">
                  <div className="text-[#666666]">@@ -139,7 +139,7 @@ def authorize_charge(self, payload):</div>
                  <div className="text-[#878787]">        session = self.vault.get_session(payload.token_id)</div>
                  <div className="bg-[#EF4444]/15 text-[#F87171] px-2 -mx-2 rounded">
                    -       if not session.is_authenticated:
                  </div>
                  <div className="bg-[#10B981]/15 text-[#34D399] px-2 -mx-2 rounded font-medium">
                    +       if not session.is_authenticated or session.is_expired():
                  </div>
                  <div className="text-[#878787]">            raise InvalidSessionError('Token expired or revoked')</div>
                  <div className="text-[#878787]">        return self.ledger.execute_charge(session.account_id, payload.amount)</div>
                </div>

                {/* Selected Test Cases for this diff */}
                <div className="space-y-2">
                  <div className="font-mono text-[12px] font-semibold text-[#878787] uppercase tracking-wider">
                    Targeted Test Selection (4 of 38 suites)
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {[
                      { name: 'test_expired_session_rejected.py', status: 'Direct AST Caller', time: '18ms' },
                      { name: 'test_checkout_idempotency.py', status: 'Downstream Caller', time: '42ms' },
                      { name: 'test_unauthorized_token.py', status: 'Exception Handler', time: '14ms' },
                      { name: 'test_payment_gateway_concurrency.py', status: 'Transaction Commit', time: '65ms' },
                    ].map((t, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between rounded-[6px] border border-[#2E2E2E] bg-[#080D1A] px-3.5 py-2 text-[12px] font-mono"
                      >
                        <span className="text-white truncate max-w-[220px]">{t.name}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-[#38BDF8] text-[10px]">{t.status}</span>
                          <span className="text-[#666666]">{t.time}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: Executive Dashboard View */}
            {activeShowcaseTab === 'dashboard' && (
              <div className="p-6 lg:p-8 space-y-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-[6px] border border-[#2E2E2E] bg-[#080D1A] p-4">
                    <div className="font-mono text-[11px] text-[#666666] uppercase">Test Time Saved</div>
                    <div className="mt-1 font-mono text-[28px] font-bold text-[#38BDF8]">88.5%</div>
                    <div className="text-[12px] text-[#878787]">Reduced 42m run to 4m 50s</div>
                  </div>
                  <div className="rounded-[6px] border border-[#2E2E2E] bg-[#080D1A] p-4">
                    <div className="font-mono text-[11px] text-[#666666] uppercase">Defect Capture Rate</div>
                    <div className="mt-1 font-mono text-[28px] font-bold text-[#34D399]">99.4%</div>
                    <div className="text-[12px] text-[#878787]">0 missed regressions in 90 days</div>
                  </div>
                  <div className="rounded-[6px] border border-[#2E2E2E] bg-[#080D1A] p-4">
                    <div className="font-mono text-[11px] text-[#666666] uppercase">Flaky Tests Suppressed</div>
                    <div className="mt-1 font-mono text-[28px] font-bold text-[#F59E0B]">14 Suites</div>
                    <div className="text-[12px] text-[#878787]">Quarantined non-deterministic tests</div>
                  </div>
                </div>

                <div className="rounded-[6px] border border-[#2E2E2E] bg-[#000000] p-4 space-y-2">
                  <div className="flex items-center justify-between text-[12px] font-mono text-[#878787]">
                    <span>CI Fleet Worker Allocation</span>
                    <span className="text-[#38BDF8]">4 parallel workers / 14s total</span>
                  </div>
                  <div className="h-3 w-full rounded-full bg-[#1E293B] overflow-hidden flex">
                    <div className="bg-[#38BDF8] h-full" style={{ width: '45%' }} />
                    <div className="bg-[#818CF8] h-full" style={{ width: '25%' }} />
                    <div className="bg-[#34D399] h-full" style={{ width: '20%' }} />
                    <div className="bg-[#F59E0B] h-full" style={{ width: '10%' }} />
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Dependency Graph View */}
            {activeShowcaseTab === 'graph' && (
              <div className="p-6 lg:p-8 space-y-6">
                <div className="flex items-center justify-between border-b border-[#2E2E2E] pb-4">
                  <span className="font-mono text-[13px] text-white">
                    Blast Radius Topology · 3 Service Nodes Implicated
                  </span>
                  <span className="font-mono text-[11px] text-[#818CF8]">Interactive Call Trace</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="rounded-[6px] border border-[#4169E1]/40 bg-[#111111] p-4 space-y-2">
                    <div className="flex items-center gap-2 font-mono text-[11px] text-[#38BDF8]">
                      <span className="h-2 w-2 rounded-full bg-[#38BDF8]" />
                      ORIGIN (CHANGED)
                    </div>
                    <div className="font-mono text-[14px] font-bold text-white">PaymentProcessor</div>
                    <div className="text-[12px] text-[#878787]">authorize_charge() modified</div>
                  </div>
                  <div className="rounded-[6px] border border-[#2E2E2E] bg-[#080D1A] p-4 space-y-2">
                    <div className="flex items-center gap-2 font-mono text-[11px] text-[#F59E0B]">
                      <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                      DOWNSTREAM CALLER
                    </div>
                    <div className="font-mono text-[14px] font-bold text-white">CheckoutService</div>
                    <div className="text-[12px] text-[#878787]">invokes authorization pipeline</div>
                  </div>
                  <div className="rounded-[6px] border border-[#2E2E2E] bg-[#080D1A] p-4 space-y-2">
                    <div className="flex items-center gap-2 font-mono text-[11px] text-[#34D399]">
                      <span className="h-2 w-2 rounded-full bg-[#34D399]" />
                      PERSISTENCE TIER
                    </div>
                    <div className="font-mono text-[14px] font-bold text-white">LedgerDB</div>
                    <div className="text-[12px] text-[#878787]">commit_transaction() verified</div>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 4: AI Risk Engine View */}
            {activeShowcaseTab === 'risk' && (
              <div className="p-6 lg:p-8 space-y-5">
                <div className="flex items-center justify-between border-b border-[#2E2E2E] pb-4">
                  <span className="font-mono text-[13px] text-white">
                    SHAP Factor Attribution · Overall Risk: 0.84 (High)
                  </span>
                  <span className="font-mono text-[11px] text-[#F59E0B]">Action Required</span>
                </div>
                <div className="space-y-3">
                  {[
                    { factor: 'AST Control Flow Complexity (+2 branches added)', impact: '+0.38 Risk', bar: '76%' },
                    { factor: 'Critical Security Domain (Auth & Payment Tokenization)', impact: '+0.32 Risk', bar: '64%' },
                    { factor: 'High Downstream Fan-Out (12 dependent microservices)', impact: '+0.14 Risk', bar: '28%' },
                  ].map((row, idx) => (
                    <div key={idx} className="space-y-1.5">
                      <div className="flex justify-between font-mono text-[12px]">
                        <span className="text-[#EDEDED]">{row.factor}</span>
                        <span className="text-[#F59E0B]">{row.impact}</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#1E293B] overflow-hidden">
                        <div className="h-full bg-[#F59E0B]" style={{ width: row.bar }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 5: THE 4-STEP UPSTREAM WORKFLOW
      ========================================================================== */}
      <section id="workflow" className="py-24 lg:py-32 border-b border-[#2E2E2E] bg-[#000000]">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="max-w-2xl">
            <div className="font-mono text-[12px] font-semibold text-[#EDEDED] tracking-wider uppercase">
              End-to-End Pipeline
            </div>
            <h2 className="mt-2 text-[32px] sm:text-[42px] font-bold text-white tracking-tight">
              From Pull Request to Verified Merge in Seconds
            </h2>
          </div>

          <div className="mt-16 grid grid-cols-1 gap-8 md:grid-cols-4">
            {[
              {
                step: '01',
                title: 'PR Ingestion',
                desc: 'Webhooks trigger AST diffing upon git push. Code changes are indexed at the AST function and token level.',
              },
              {
                step: '02',
                title: 'Graph Traversal',
                desc: 'Trace engine traverses downstream dependencies to build the precise blast radius across microservices.',
              },
              {
                step: '03',
                title: 'Suite Selection',
                desc: 'Machine-learning model selects the optimal test subset meeting your target confidence threshold.',
              },
              {
                step: '04',
                title: 'Execution & Audit',
                desc: 'Ephemeral runners execute targeted tests, stream real-time logs, and sign compliance verification manifests.',
              },
            ].map((st, idx) => (
              <div
                key={idx}
                className="relative rounded-[6px] border border-[#2E2E2E] bg-[#0A0A0A] p-6 hover:border-[#454545] transition-colors"
              >
                <div className="font-mono text-[32px] font-bold text-[#EDEDED]/80">{st.step}</div>
                <h3 className="mt-4 text-[17px] font-bold text-white">{st.title}</h3>
                <p className="mt-2 text-[13.5px] leading-[22px] text-[#878787]">{st.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 6: ENTERPRISE TRUST & COMPLIANCE STRIP
      ========================================================================== */}
      <section className="py-16 border-b border-[#2E2E2E] bg-[#000000]">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-8 text-[#666666] font-mono text-[13px]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#34D399]" />
              <span>SOC2 TYPE II CERTIFIED</span>
            </div>
            <div className="flex items-center gap-2">
              <Lock className="h-5 w-5 text-[#38BDF8]" />
              <span>END-TO-END ZERO TRUST ENCRYPTION</span>
            </div>
            <div className="flex items-center gap-2">
              <GitPullRequest className="h-5 w-5 text-[#818CF8]" />
              <span>GITHUB · GITLAB · BITBUCKET NATIVE</span>
            </div>
            <div className="flex items-center gap-2">
              <Terminal className="h-5 w-5 text-[#F59E0B]" />
              <span>JENKINS · CIRCLECI · KUBERNETES READY</span>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 7: HIGH-CONVERSION CTA SECTION (RAMOTION UPSTREAM STYLE)
      ========================================================================== */}
      <section className="py-24 lg:py-32 bg-[#000000]">
        <div className="mx-auto max-w-5xl px-6 lg:px-8">
          <div className="relative rounded-[6px] border border-[#2E2E2E] bg-[#0A0A0A] p-10 sm:p-16 text-center shadow-none overflow-hidden">
            <div
              aria-hidden
              className="pointer-events-none absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-[#EDEDED]/30 blur-3xl"
            />
            <h2 className="text-[32px] sm:text-[48px] font-bold text-white tracking-tight leading-[1.1]">
              Ready to eliminate 88% of your regression test runtime?
            </h2>
            <p className="mt-4 mx-auto max-w-xl text-[16px] text-[#878787] leading-[26px]">
              Deploy Upstream.RTS to your repositories in under 5 minutes. No code modifications
              or custom test framework rewrites required.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => onAuth('sign-up')}
                className="inline-flex items-center gap-2 rounded-[6px] bg-[#EDEDED] hover:bg-white active:bg-[#D4D4D4] px-6 py-3 text-button-14 font-medium text-black border border-[#EDEDED] transition-colors cursor-pointer"
              >
                Start Free Trial
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onAuth('sign-in')}
                className="inline-flex items-center gap-2 rounded-[6px] border border-[#2E2E2E] bg-[#000000] hover:bg-[#111111] hover:border-[#454545] px-6 py-3 text-button-14 font-medium text-[#EDEDED] transition-colors cursor-pointer"
              >
                Sign In to Workspace
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 8: MINIMALIST ENTERPRISE FOOTER
      ========================================================================== */}
      <footer className="border-t border-[#2E2E2E] bg-[#000000] py-12 text-[#666666] text-[13px]">
        <div className="mx-auto max-w-7xl px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <span className="font-mono font-bold text-white">UPSTREAM.RTS</span>
            <span>·</span>
            <span>Enterprise AI Code-Change Regression Platform</span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[12px] text-[#34D399]">
            <span className="h-2 w-2 rounded-full bg-[#10B981]" />
            All Systems Operational (99.99% Uptime)
          </div>
        </div>
      </footer>
    </div>
  )
}
