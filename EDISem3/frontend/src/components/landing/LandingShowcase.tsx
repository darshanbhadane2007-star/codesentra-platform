import React, { useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import {
  CheckCircle2,
  Cpu,
  GitBranch,
  Network,
  ShieldAlert,
  SlidersHorizontal,
  Terminal,
} from 'lucide-react'

interface SpotlightCardProps {
  children: React.ReactNode
  className?: string
}

export function SpotlightCard({ children, className = '' }: SpotlightCardProps) {
  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--spot-x', `${e.clientX - rect.left}px`)
    e.currentTarget.style.setProperty('--spot-y', `${e.clientY - rect.top}px`)
  }

  return (
    <div onMouseMove={handleMove} className={`cs-spotlight-card ${className}`}>
      {children}
    </div>
  )
}

type InspectorTab = 'graph' | 'ranking' | 'risk'

const GRAPH_NODES = [
  {
    id: 'auth',
    label: 'auth_service.py',
    role: '0-hop · Modified source',
    detail: 'Changed symbol detected in diff. Seeds caller traversal and test matching.',
    tone: 'blue',
    x: 110,
    y: 140,
  },
  {
    id: 'gateway',
    label: 'PAYMENT_GATEWAY',
    role: '1-hop · Direct caller',
    detail: 'Imports auth_service directly. Included in blast-radius analysis.',
    tone: 'sky',
    x: 330,
    y: 66,
  },
  {
    id: 'checkout',
    label: 'CHECKOUT_API',
    role: '2-hop · Downstream',
    detail: 'Reached via PAYMENT_GATEWAY call path. Linked to integration tests.',
    tone: 'amber',
    x: 330,
    y: 214,
  },
  {
    id: 'test1',
    label: 'test_auth_lock.py',
    role: 'Selected · Direct test',
    detail: 'Matches modified module path and imports auth_service directly.',
    tone: 'green',
    x: 550,
    y: 100,
  },
  {
    id: 'test2',
    label: 'test_checkout.py',
    role: 'Selected · Impact test',
    detail: 'Covers downstream checkout route affected at 2-hop distance.',
    tone: 'green',
    x: 550,
    y: 196,
  },
] as const

const SAMPLE_TESTS = [
  { id: 'test_auth_lock.py', reason: 'Direct import match', score: 0.96 },
  { id: 'test_session_rotate.py', reason: 'Modified module name', score: 0.84 },
  { id: 'test_checkout_flow.py', reason: '2-hop caller path', score: 0.68 },
  { id: 'test_billing_summary.py', reason: 'Shared package dir', score: 0.44 },
  { id: 'test_static_assets.py', reason: 'Convention only', score: 0.18 },
] as const

export function EngineInspector() {
  const [tab, setTab] = useState<InspectorTab>('graph')
  const [activeNodeId, setActiveNodeId] = useState<string>('auth')
  const [threshold, setThreshold] = useState<number>(0.5)

  const activeNode = GRAPH_NODES.find((n) => n.id === activeNodeId) ?? GRAPH_NODES[0]
  const selectedCount = SAMPLE_TESTS.filter((t) => t.score >= threshold).length

  return (
    <section className="cs-engine-band w-full overflow-hidden border-y border-blue-900/60">
      <div className="relative z-10 mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/35 bg-blue-500/15 px-3 py-1 text-[12px] font-medium text-blue-200">
              <Cpu className="h-3.5 w-3.5 text-blue-300" />
              Inside the regression engine
            </div>
            <h2 className="mt-4 text-[30px] sm:text-[38px] font-semibold tracking-[-0.025em] leading-[1.12] text-white">
              Interactive analysis from diff to verified patch.
            </h2>
            <p className="mt-3 text-[15px] leading-[1.6] text-slate-300 max-w-xl">
              Explore how CodeSentra maps dependency hops, adjusts test selection thresholds, and estimates commit defect risk using trained models.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Engine preview modes"
            className="inline-flex flex-wrap items-center gap-1 rounded-[10px] border border-white/15 bg-slate-950/60 p-1 backdrop-blur-md self-start lg:self-auto"
          >
            {(
              [
                { id: 'graph', label: 'Impact graph', icon: Network },
                { id: 'ranking', label: 'ML threshold', icon: SlidersHorizontal },
                { id: 'risk', label: 'Risk & auto-fix', icon: ShieldAlert },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const isActive = tab === id
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setTab(id)}
                  className={`relative inline-flex h-9 items-center gap-2 rounded-[7px] px-3.5 text-[13px] font-medium transition-colors cursor-pointer ${
                    isActive ? 'text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="cs-engine-tab-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-[7px] bg-[linear-gradient(135deg,#2563EB,#1D4ED8)] shadow-[0_6px_18px_-4px_rgba(37,99,235,0.65)]"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10 whitespace-nowrap">{label}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="mt-10 rounded-[14px] border border-blue-400/25 bg-[#081329]/85 backdrop-blur-md shadow-[0_28px_70px_-24px_rgba(0,0,0,0.72)] overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/10 bg-slate-950/50 px-5 py-3 text-[12px] font-mono text-slate-300">
            <span className="inline-flex items-center gap-2">
              <Terminal className="h-3.5 w-3.5 text-blue-400" />
              {tab === 'graph'
                ? 'impact-trace · click any node to inspect propagation'
                : tab === 'ranking'
                ? 'random-forest-selector · drag slider to preview cutoff'
                : 'git-jit-defects · 360,463 commits across 48 repositories'}
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Interactive preview
            </span>
          </div>

          <AnimatePresence mode="wait">
            {tab === 'graph' && (
              <motion.div
                key="graph"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="grid grid-cols-1 lg:grid-cols-12"
              >
                <div className="lg:col-span-8 p-4 sm:p-6 overflow-x-auto">
                  <svg
                    viewBox="0 0 660 280"
                    className="w-full min-w-[520px] h-auto"
                    role="img"
                    aria-label="Interactive dependency propagation graph"
                  >
                    <g fill="none" strokeWidth="2">
                      <path d="M190 140 C245 140 245 66 250 66" stroke="#60A5FA" className="cs-flow-line" strokeOpacity="0.85" />
                      <path d="M190 140 C245 140 245 214 250 214" stroke="#F59E0B" className="cs-flow-line" strokeOpacity="0.85" />
                      <path d="M410 66 C450 66 445 100 470 100" stroke="#34D399" className="cs-flow-line" strokeOpacity="0.85" />
                      <path d="M410 214 C445 214 445 196 470 196" stroke="#34D399" className="cs-flow-line" strokeOpacity="0.85" />
                      <path d="M190 140 C320 140 340 100 470 100" stroke="#38BDF8" className="cs-flow-line" strokeOpacity="0.45" />
                    </g>

                    {GRAPH_NODES.map((node) => {
                      const isSelected = node.id === activeNode.id
                      const stroke =
                        node.tone === 'green'
                          ? '#22C55E'
                          : node.tone === 'amber'
                          ? '#F59E0B'
                          : node.tone === 'sky'
                          ? '#38BDF8'
                          : '#3B82F6'
                      const fill =
                        node.tone === 'green'
                          ? '#0E281F'
                          : node.tone === 'amber'
                          ? '#2B2112'
                          : '#10244A'
                      return (
                        <g
                          key={node.id}
                          role="button"
                          tabIndex={0}
                          aria-label={`${node.label}: ${node.role}`}
                          aria-pressed={isSelected}
                          transform={`translate(${node.x - 80}, ${node.y - 28})`}
                          onClick={() => setActiveNodeId(node.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              setActiveNodeId(node.id)
                            }
                          }}
                          className="cursor-pointer focus:outline-none"
                        >
                          {isSelected && (
                            <rect
                              x="-5"
                              y="-5"
                              width="170"
                              height="66"
                              rx="12"
                              fill="none"
                              stroke={stroke}
                              strokeOpacity="0.55"
                              strokeWidth="2"
                            />
                          )}
                          <rect
                            x="0"
                            y="0"
                            width="160"
                            height="56"
                            rx="9"
                            fill={fill}
                            stroke={stroke}
                            strokeWidth={isSelected ? '2' : '1.4'}
                          />
                          <circle cx="16" cy="21" r="4" fill={stroke} />
                          <text
                            x="27"
                            y="25"
                            fill="#F8FAFC"
                            fontSize="11.5"
                            fontFamily="'JetBrains Mono Variable', monospace"
                            fontWeight="500"
                          >
                            {node.label.length > 16 ? `${node.label.slice(0, 15)}…` : node.label}
                          </text>
                          <text
                            x="16"
                            y="43"
                            fill="#94A3B8"
                            fontSize="9.5"
                            fontFamily="'Google Sans Flex Variable', sans-serif"
                          >
                            {node.role.split(' · ')[0]}
                          </text>
                        </g>
                      )
                    })}
                  </svg>
                </div>

                <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-white/10 bg-slate-950/40 p-6 flex flex-col justify-between gap-5">
                  <div>
                    <span className="inline-flex rounded-full border border-blue-400/35 bg-blue-500/15 px-2.5 py-0.5 font-mono text-[11px] text-blue-200">
                      {activeNode.role}
                    </span>
                    <h3 className="mt-4 font-mono text-[16px] font-semibold text-white">
                      {activeNode.label}
                    </h3>
                    <p className="mt-2 text-[14px] leading-[1.6] text-slate-300">
                      {activeNode.detail}
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-4 border-t border-white/10 text-center font-mono">
                    <div className="rounded-[7px] bg-white/5 px-2 py-2">
                      <div className="text-[11px] text-slate-400">Hops</div>
                      <div className="text-[14px] text-blue-300">0–2</div>
                    </div>
                    <div className="rounded-[7px] bg-white/5 px-2 py-2">
                      <div className="text-[11px] text-slate-400">Nodes</div>
                      <div className="text-[14px] text-white">5</div>
                    </div>
                    <div className="rounded-[7px] bg-white/5 px-2 py-2">
                      <div className="text-[11px] text-slate-400">Tests</div>
                      <div className="text-[14px] text-emerald-300">2</div>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {tab === 'ranking' && (
              <motion.div
                key="ranking"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="p-6 sm:p-8"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/10">
                  <div>
                    <div className="text-[14px] font-semibold text-white">
                      Interactive score threshold
                    </div>
                    <div className="text-[13px] text-slate-400 mt-0.5">
                      Sample candidates illustrating how threshold adjustment filters your run queue.
                    </div>
                  </div>
                  <div className="flex items-center gap-4 min-w-[240px]">
                    <input
                      type="range"
                      min="0.1"
                      max="0.95"
                      step="0.05"
                      value={threshold}
                      onChange={(e) => setThreshold(Number(e.target.value))}
                      aria-label="Selection score threshold"
                      className="w-full accent-blue-500 cursor-pointer"
                    />
                    <span className="font-mono text-[13px] text-blue-200 bg-blue-500/20 border border-blue-400/35 rounded-[6px] px-2.5 py-1 tabular-nums min-w-[54px] text-center">
                      {Math.round(threshold * 100)}%
                    </span>
                  </div>
                </div>

                <div className="mt-5 space-y-2.5">
                  {SAMPLE_TESTS.map((item) => {
                    const selected = item.score >= threshold
                    return (
                      <div
                        key={item.id}
                        className={`rounded-[8px] border px-4 py-3 flex flex-wrap items-center justify-between gap-3 transition-all ${
                          selected
                            ? 'border-emerald-400/35 bg-emerald-500/10'
                            : 'border-white/10 bg-white/[0.03] opacity-65'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <CheckCircle2
                            className={`h-4 w-4 shrink-0 ${selected ? 'text-emerald-400' : 'text-slate-500'}`}
                          />
                          <div className="min-w-0">
                            <div className="font-mono text-[13px] text-white truncate">{item.id}</div>
                            <div className="text-[12px] text-slate-400">{item.reason}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 w-full sm:w-auto">
                          <div className="flex-1 sm:w-32 h-2 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                selected ? 'bg-emerald-400' : 'bg-slate-500'
                              }`}
                              style={{ width: `${Math.round(item.score * 100)}%` }}
                            />
                          </div>
                          <span className="font-mono text-[12px] text-white tabular-nums w-10 text-right">
                            {Math.round(item.score * 100)}%
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>

                <div className="mt-5 text-[12px] font-mono text-slate-300">
                  Selected: <span className="text-emerald-300">{selectedCount}</span> of {SAMPLE_TESTS.length} sample tests at ≥ {Math.round(threshold * 100)}% cutoff
                </div>
              </motion.div>
            )}

            {tab === 'risk' && (
              <motion.div
                key="risk"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-6"
              >
                <div className="rounded-[10px] border border-white/10 bg-white/[0.03] p-6">
                  <div className="text-[12px] font-mono text-blue-300">JIT Defect Risk Model</div>
                  <h3 className="mt-2 text-[18px] font-semibold text-white">
                    Trained on git-jit-defects
                  </h3>
                  <p className="mt-2 text-[14px] leading-[1.6] text-slate-300">
                    Predicts commit risk levels (<span className="text-emerald-300">low</span>,{' '}
                    <span className="text-amber-300">medium</span>,{' '}
                    <span className="text-rose-300">high / critical</span>) from real structural churn features.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    {['nfiles', 'lines_added', 'lines_deleted', 'hunks', 'ndirs', 'test_ratio', 'msg_ref'].map((f) => (
                      <code
                        key={f}
                        className="rounded-[5px] border border-blue-400/25 bg-blue-500/10 px-2.5 py-1 text-[11.5px] font-mono text-blue-200"
                      >
                        {f}
                      </code>
                    ))}
                  </div>
                </div>

                <div className="rounded-[10px] border border-white/10 bg-white/[0.03] p-6">
                  <div className="text-[12px] font-mono text-emerald-300">Validated Auto-Fix Flow</div>
                  <h3 className="mt-2 text-[18px] font-semibold text-white">
                    Review before committing
                  </h3>
                  <div className="mt-4 space-y-2.5">
                    {[
                      '1. Run static AST / syntax / bracket diagnostics',
                      '2. Request minimal JSON patch from Gemini',
                      '3. Parse & validate patch before showing diff',
                      '4. Commit to a new fix branch & re-run Actions',
                    ].map((step) => (
                      <div
                        key={step}
                        className="flex items-center gap-2.5 rounded-[7px] border border-white/10 bg-slate-950/50 px-3.5 py-2.5 text-[13px] text-slate-200"
                      >
                        <GitBranch className="h-3.5 w-3.5 shrink-0 text-blue-400" />
                        <span>{step}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  )
}
