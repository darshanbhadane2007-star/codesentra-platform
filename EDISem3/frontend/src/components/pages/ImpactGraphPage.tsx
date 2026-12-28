import React, { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  FileCode2,
  FlaskConical,
  FolderTree,
  Maximize2,
  Pause,
  Play,
  ShieldAlert,
  Activity,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import type { ChangesetAnalysis, PageId, RegressionTestCase } from '../../types/analysis'

interface Props {
  changeset: ChangesetAnalysis
  chosen: RegressionTestCase[]
  threshold: number
  query: string
  onNavigate: (page: PageId) => void
}

interface GraphNode {
  id: string
  kind: 'file' | 'module' | 'test'
  label: string
  fullPath: string
  x: number
  y: number
  meta: string
  score?: number
  selected?: boolean
  status?: string
  churn?: number
  reason?: string
}

interface GraphEdge {
  id: string
  from: string
  to: string
  weight: number
}

function shortLabel(path: string, max = 26): string {
  const parts = path.split('/')
  const name = parts[parts.length - 1] || path
  return name.length > max ? name.slice(0, max - 1) + '…' : name
}

function tokensOf(path: string): Set<string> {
  const stem = path.replace(/\.[^.]+$/, '').toLowerCase()
  const parts = stem.split(/[/\\._-]+/)
  const stop = new Set(['test', 'tests', 'spec', 'app', 'src', 'api', 'routes', 'services', 'edisem3', 'py', 'ts', 'tsx', 'js', 'jsx'])
  return new Set(parts.filter((p) => p.length >= 3 && !stop.has(p)))
}

function moduleOf(path: string): string {
  const parts = path.split('/')
  if (parts.length <= 1) return 'root'
  return parts.slice(0, Math.min(2, parts.length - 1)).join('/')
}

export function ImpactGraphPage({ changeset, chosen, threshold, query, onNavigate }: Props) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | 'above' | 'selected'>('all')
  const [zoom, setZoom] = useState(1)
  const [playing, setPlaying] = useState(true)
  const [autoTrace, setAutoTrace] = useState(false)

  const selectedIds = useMemo(() => new Set(chosen.map((t) => t.id)), [chosen])
  const q = query.trim().toLowerCase()

  const { nodes, edges, fileNodeIds, width, height, stats } = useMemo(() => {
    const files = changeset.diffFiles
      .filter((f) => !q || f.path.toLowerCase().includes(q))
      .slice(0, 18)

    const visibleTests = changeset.tests
      .filter((t) => {
        if (q && !t.filePath.toLowerCase().includes(q)) return false
        if (filter === 'selected') return selectedIds.has(t.id)
        if (filter === 'above') return t.confidence >= threshold
        return true
      })
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, 20)

    const modSet = new Set<string>()
    files.forEach((f) => modSet.add(moduleOf(f.path)))
    visibleTests.forEach((t) => {
      const m = moduleOf(t.filePath)
      if (modSet.size < 14) modSet.add(m)
    })
    const modules = Array.from(modSet).sort()

    const maxRows = Math.max(files.length, modules.length, visibleTests.length, 4)
    const rowGap = 56
    const topPad = 70
    const H = Math.max(480, topPad + maxRows * rowGap + 44)
    const W = 1040

    const colX = { file: 160, module: 520, test: 880 }
    const distributeY = (idx: number, count: number) => {
      if (count <= 1) return H / 2
      const span = Math.max(rowGap, H - topPad - 52)
      const step = Math.min(rowGap, span / (count - 1))
      const total = step * (count - 1)
      return topPad + (span - total) / 2 + idx * step
    }

    const builtNodes: GraphNode[] = []
    const builtEdges: GraphEdge[] = []
    const fIds: string[] = []

    files.forEach((f, i) => {
      const churn = f.additions + f.deletions
      const id = `f:${f.path}`
      fIds.push(id)
      builtNodes.push({
        id,
        kind: 'file',
        label: shortLabel(f.path),
        fullPath: f.path,
        x: colX.file,
        y: distributeY(i, files.length),
        meta: `${f.status} · +${f.additions} −${f.deletions}`,
        status: f.status,
        churn,
      })
    })

    const modMap = new Map<string, GraphNode>()
    modules.forEach((m, i) => {
      const node: GraphNode = {
        id: `m:${m}`,
        kind: 'module',
        label: shortLabel(m, 24),
        fullPath: m,
        x: colX.module,
        y: distributeY(i, modules.length),
        meta: 'Module / directory',
      }
      builtNodes.push(node)
      modMap.set(m, node)
    })

    files.forEach((f) => {
      const m = moduleOf(f.path)
      if (modMap.has(m)) {
        builtEdges.push({
          id: `fm:${f.path}->${m}`,
          from: `f:${f.path}`,
          to: `m:${m}`,
          weight: Math.min(1, 0.35 + (f.additions + f.deletions) / 200),
        })
      }
    })

    const fileTokens = files.map((f) => ({ path: f.path, mod: moduleOf(f.path), tokens: tokensOf(f.path) }))
    visibleTests.forEach((t, i) => {
      const isSel = selectedIds.has(t.id)
      const pct = Math.round(t.confidence * 100)
      const tNode: GraphNode = {
        id: `t:${t.id}`,
        kind: 'test',
        label: shortLabel(t.filePath),
        fullPath: t.filePath,
        x: colX.test,
        y: distributeY(i, visibleTests.length),
        meta: `${pct}% score · ${isSel ? 'Selected' : 'Skipped'}`,
        score: t.confidence,
        selected: isSel,
        reason: t.reason,
      }
      builtNodes.push(tNode)

      const tMod = moduleOf(t.filePath)
      const tToks = tokensOf(t.filePath)
      const matchedMods = new Set<string>()

      for (const ft of fileTokens) {
        if (ft.path === t.filePath) {
          matchedMods.add(ft.mod)
        } else {
          let shared = 0
          tToks.forEach((tok) => {
            if (ft.tokens.has(tok)) shared++
          })
          if (shared > 0 && modMap.has(ft.mod)) matchedMods.add(ft.mod)
        }
      }
      if (!matchedMods.size && modMap.has(tMod)) matchedMods.add(tMod)
      if (!matchedMods.size && modules.length && t.confidence >= threshold) {
        matchedMods.add(modules[0])
      }

      matchedMods.forEach((m) => {
        builtEdges.push({
          id: `mt:${m}->${t.id}`,
          from: `m:${m}`,
          to: tNode.id,
          weight: Math.max(0.25, Math.min(1, t.confidence)),
        })
      })
    })

    return {
      nodes: builtNodes,
      edges: builtEdges,
      fileNodeIds: fIds,
      width: W,
      height: H,
      stats: {
        files: changeset.diffFiles.length,
        modules: modules.length,
        tests: visibleTests.length,
        edges: builtEdges.length,
      },
    }
  }, [changeset, filter, q, selectedIds, threshold])

  // Auto-trace cycles through changed files to visualize blast radius live
  useEffect(() => {
    if (!autoTrace || !fileNodeIds.length) return
    let idx = Math.max(0, fileNodeIds.indexOf(activeId || ''))
    setActiveId(fileNodeIds[idx])
    const timer = window.setInterval(() => {
      idx = (idx + 1) % fileNodeIds.length
      setActiveId(fileNodeIds[idx])
    }, 2200)
    return () => window.clearInterval(timer)
  }, [autoTrace, fileNodeIds])

  const focusId = hoverId ?? activeId
  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes])

  const connected = useMemo(() => {
    if (!focusId) return null
    const set = new Set<string>([focusId])
    const edgeSet = new Set<string>()
    edges.forEach((e) => {
      if (e.from === focusId || e.to === focusId) {
        set.add(e.from)
        set.add(e.to)
        edgeSet.add(e.id)
      }
    })
    edges.forEach((e) => {
      if (set.has(e.from) || set.has(e.to)) {
        if (edgeSet.size < 45) {
          edgeSet.add(e.id)
          set.add(e.from)
          set.add(e.to)
        }
      }
    })
    return { nodes: set, edges: edgeSet }
  }, [focusId, edges])

  const activeNode = focusId ? nodeById.get(focusId) ?? null : null

  return (
    <div className="space-y-5 cs-fade-up">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--cs-border)] pb-4">
        <div>
          <span className="cs-micro inline-flex items-center gap-1.5">
            <span
              className={`h-1.5 w-1.5 rounded-full ${playing ? 'bg-[var(--cs-ink)]' : 'bg-[var(--cs-ink-muted)]'}`}
            />
            {autoTrace ? 'Auto-Tracing Blast Radius' : playing ? 'Live Signal Flow' : 'Paused'}
          </span>
          <h1 className="mt-2 text-[24px] font-semibold tracking-tight text-[var(--cs-ink)]">
            Change Impact &amp; Dependency Map
          </h1>
          <p className="mt-1 text-sm text-[var(--cs-ink-muted)]">
            Tracing <code className="text-[var(--cs-warn)]">{changeset.repo}</code> ·{' '}
            <code className="text-[var(--cs-ink-secondary)]">{changeset.baseBranch}</code> →{' '}
            <code className="text-[var(--cs-ink-secondary)]">{changeset.branch}</code>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'above', 'selected'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                filter === f
                  ? 'border-[var(--cs-accent-border)] bg-[var(--cs-accent-tint)] text-[var(--cs-ink)]'
                  : 'border-[var(--cs-border)] bg-[var(--cs-surface)] text-[var(--cs-ink-muted)] hover:text-[var(--cs-ink)] hover:border-[var(--cs-border-strong)]'
              }`}
            >
              {f === 'all' ? 'All tests' : f === 'above' ? `Score ≥ ${Math.round(threshold * 100)}%` : 'Selected only'}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Changed files', value: stats.files, icon: FileCode2, color: 'text-amber-400' },
          { label: 'Affected modules', value: stats.modules, icon: FolderTree, color: 'text-amber-400' },
          { label: 'Mapped tests', value: stats.tests, icon: FlaskConical, color: 'text-emerald-400' },
          {
            label: 'Change risk',
            value: `${changeset.overallRiskScore}/100`,
            sub: changeset.overallRiskLevel,
            icon: ShieldAlert,
            color: changeset.overallRiskScore >= 65 ? 'text-red-400' : 'text-amber-400',
          },
        ].map(({ label, value, sub, icon: Icon, color }) => (
          <div key={label} className="cs-panel cs-panel-hover p-4">
            <div className="flex items-center gap-2 text-xs text-[var(--cs-ink-muted)]">
              <Icon size={14} className={color} /> {label}
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-[var(--cs-ink)]">{value}</span>
              {sub && <span className="text-xs text-[var(--cs-ink-muted)] uppercase">{sub}</span>}
            </div>
          </div>
        ))}
      </div>

      {/* Interactive Animated Graph + Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_280px] gap-4 items-start">
        <section className="cs-panel overflow-hidden">
          <div className="cs-panel-header flex-wrap gap-2">
            <div className="flex items-center gap-2 text-xs text-[var(--cs-ink-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--cs-accent)]" /> Changed files
              </span>
              <span className="text-[var(--cs-ink-muted)]">→</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--cs-border-strong)]" /> Modules
              </span>
              <span className="text-[var(--cs-ink-muted)]">→</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--cs-ok-dot)]" /> Tests
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                className={`cs-button ${autoTrace ? 'cs-primary' : ''}`}
                onClick={() => {
                  const next = !autoTrace
                  setAutoTrace(next)
                  if (next) setPlaying(true)
                  else setActiveId(null)
                }}
              >
                <Activity size={13} /> {autoTrace ? 'Stop trace' : 'Auto-trace'}
              </button>
              <button
                className="cs-button"
                aria-label={playing ? 'Pause signal flow' : 'Play signal flow'}
                onClick={() => setPlaying((p) => !p)}
              >
                {playing ? <Pause size={13} /> : <Play size={13} />}
              </button>
              <button
                className="cs-button"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}
              >
                <ZoomOut size={13} />
              </button>
              <span className="min-w-[44px] text-center font-mono text-xs text-[var(--cs-ink-muted)]">
                {Math.round(zoom * 100)}%
              </span>
              <button
                className="cs-button"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2)))}
              >
                <ZoomIn size={13} />
              </button>
              <button className="cs-button" onClick={() => { setZoom(1); setActiveId(null); setAutoTrace(false) }}>
                <Maximize2 size={13} /> Reset
              </button>
            </div>
          </div>

          {!nodes.length ? (
            <div className="cs-list-empty">
              <span>No changed files or tests match this filter.</span>
            </div>
          ) : (
            <div className="overflow-auto bg-[var(--cs-canvas)]" style={{ maxHeight: 640 }}>
              <svg
                viewBox={`0 0 ${width} ${height}`}
                style={{
                  width: `${Math.round(zoom * 100)}%`,
                  minWidth: 760,
                  display: 'block',
                  backgroundImage:
                    'none',
                  backgroundSize: '24px 24px',
                }}
                role="img"
                aria-label="Animated interactive dependency impact graph"
                onClick={(e) => {
                  if (e.target === e.currentTarget) {
                    setActiveId(null)
                    setAutoTrace(false)
                  }
                }}
              >
                <defs>
                  <filter id="csGlowAmber" x="-60%" y="-60%" width="220%" height="220%">
                    <feGaussianBlur stdDeviation="3.2" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                  <filter id="csGlowGreen" x="-60%" y="-60%" width="220%" height="220%">
                    <feGaussianBlur stdDeviation="3" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* Column headers */}
                <text x="160" y="34" textAnchor="middle" fill="var(--cs-warn)" fontSize="11" fontWeight="700" letterSpacing="1.4">
                  CHANGED FILES
                </text>
                <text x="520" y="34" textAnchor="middle" fill="var(--cs-ink-muted)" fontSize="11" fontWeight="700" letterSpacing="1.4">
                  MODULES
                </text>
                <text x="880" y="34" textAnchor="middle" fill="var(--cs-ok)" fontSize="11" fontWeight="700" letterSpacing="1.4">
                  RANKED TESTS
                </text>

                {/* Animated Bezier Edges + Traveling Signal Pulses */}
                {edges.map((e, idx) => {
                  const a = nodeById.get(e.from)
                  const b = nodeById.get(e.to)
                  if (!a || !b) return null
                  const x1 = a.x + 104
                  const x2 = b.x - 104
                  const cx = (x1 + x2) / 2
                  const d = `M ${x1} ${a.y} C ${cx} ${a.y}, ${cx} ${b.y}, ${x2} ${b.y}`
                  const isHi = !connected || connected.edges.has(e.id)
                  const isSelectedEdge = connected?.edges.has(e.id)
                  const isGreen = b.kind === 'test' && b.selected
                  const stroke = isSelectedEdge ? 'var(--cs-warn)' : isGreen ? 'var(--cs-ok)' : 'var(--cs-border-strong)'
                  const dur = isSelectedEdge ? '1.35s' : `${(2.8 - e.weight * 0.9).toFixed(2)}s`
                  const begin = `${((idx * 0.23) % 2.4).toFixed(2)}s`

                  return (
                    <g key={e.id}>
                      {/* Base curve */}
                      <path
                        d={d}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={isSelectedEdge ? 2.4 : 1.0 + e.weight * 1.1}
                        strokeOpacity={isHi ? (connected ? 0.85 : 0.24 + e.weight * 0.25) : 0.05}
                        style={{ transition: 'stroke-opacity 180ms ease, stroke-width 180ms ease' }}
                      />
                      {/* Animated dashed energy flow overlay */}
                      {playing && isHi && (
                        <path
                          d={d}
                          fill="none"
                          stroke={isSelectedEdge ? '#fcd34d' : isGreen ? '#4ade80' : 'var(--cs-warn)'}
                          strokeWidth={isSelectedEdge ? 2 : 1.25}
                          strokeDasharray="6 14"
                          strokeOpacity={isSelectedEdge ? 0.95 : 0.52}
                          className="cs-edge-flow"
                          style={{ animationDuration: isSelectedEdge ? '0.9s' : '1.9s' }}
                        />
                      )}
                      {/* Traveling glowing signal dot */}
                      {playing && isHi && (idx < 36 || isSelectedEdge) && (
                        <circle
                          r={isSelectedEdge ? 3.8 : 2.5}
                          fill={isSelectedEdge ? '#fde68a' : isGreen ? '#86efac' : 'var(--cs-warn)'}
                          filter={isGreen && !isSelectedEdge ? 'url(#csGlowGreen)' : 'url(#csGlowAmber)'}
                          opacity={isSelectedEdge ? 1 : 0.88}
                        >
                          <animateMotion
                            dur={dur}
                            begin={begin}
                            repeatCount="indefinite"
                            path={d}
                          />
                        </circle>
                      )}
                    </g>
                  )
                })}

                {/* Nodes with hover spotlight & active pulse ring */}
                {nodes.map((n, idx) => {
                  const isActive = focusId === n.id
                  const isDimmed = connected !== null && !connected.nodes.has(n.id)
                  const accent =
                    n.kind === 'file'
                      ? n.status === 'deleted'
                        ? '#f87171'
                        : n.status === 'added'
                          ? 'var(--cs-ok)'
                          : 'var(--cs-warn)'
                      : n.kind === 'test'
                        ? n.selected
                          ? 'var(--cs-ok)'
                          : 'var(--cs-ink-muted)'
                        : 'var(--cs-ink-muted)'
                  return (
                    <g
                      key={n.id}
                      transform={`translate(${n.x - 104}, ${n.y - 21})`}
                      className="cs-graph-node"
                      style={{
                        cursor: 'pointer',
                        opacity: isDimmed ? 0.18 : 1,
                        transition: 'opacity 180ms ease, transform 180ms ease',
                        animationDelay: `${Math.min(idx * 25, 420)}ms`,
                      }}
                      onMouseEnter={() => setHoverId(n.id)}
                      onMouseLeave={() => setHoverId(null)}
                      onClick={() => {
                        setAutoTrace(false)
                        setActiveId(activeId === n.id ? null : n.id)
                      }}
                    >
                      {isActive && playing && (
                        <rect
                          x={-4}
                          y={-4}
                          width={216}
                          height={50}
                          rx={13}
                          fill="none"
                          stroke="#fbbf24"
                          strokeWidth={1.6}
                          className="cs-node-pulse"
                        />
                      )}
                      <rect
                        width={208}
                        height={42}
                        rx={10}
                        fill={isActive ? '#1c1c25' : '#0f0f14'}
                        stroke={isActive ? 'var(--cs-warn)' : accent}
                        strokeWidth={isActive ? 2 : 1}
                        strokeOpacity={isActive ? 1 : 0.65}
                      />
                      <circle
                        cx={14}
                        cy={21}
                        r={4.2}
                        fill={accent}
                        filter={isActive || (n.kind === 'test' && n.selected) ? 'url(#csGlowAmber)' : undefined}
                      />
                      <text x={26} y={18} fill="#f4f4f5" fontSize="11.5" fontWeight="600">
                        {n.label}
                      </text>
                      <text x={26} y={32} fill="#8e8e98" fontSize="9.8">
                        {n.meta}
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>
          )}
        </section>

        {/* Inspector Drawer */}
        <aside className="cs-panel cs-panel-hover p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[var(--cs-ink)]">
            {activeNode ? 'Selected Node' : 'Blast-Radius Inspector'}
          </h2>
          {activeNode ? (
            <div className="space-y-3 text-xs">
              <div>
                <span className="cs-tag uppercase">{activeNode.kind}</span>
              </div>
              <div className="font-mono text-[var(--cs-ink)] break-all leading-relaxed">
                {activeNode.fullPath}
              </div>
              <div className="text-[var(--cs-ink-muted)]">{activeNode.meta}</div>
              {activeNode.reason && (
                <div className="rounded-lg border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] p-3 text-[var(--cs-ink-secondary)] leading-relaxed">
                  {activeNode.reason}
                </div>
              )}
              {activeNode.kind === 'test' && (
                <div className="flex items-center gap-1.5 text-[var(--cs-ok)]">
                  <CheckCircle2 size={13} />
                  {activeNode.selected ? 'Included in Test Plan' : 'Excluded by threshold / override'}
                </div>
              )}
              <button className="cs-button w-full justify-between" onClick={() => { setActiveId(null); setAutoTrace(false) }}>
                Clear selection
              </button>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-[var(--cs-ink-muted)]">
              Hover or click any node to spotlight its live propagation path. Hit <strong className="text-[var(--cs-ink)]">Auto-trace</strong> to cycle through every changed file automatically.
            </p>
          )}
          <div className="border-t border-[var(--cs-border)] pt-4 space-y-2">
            <button className="cs-button w-full justify-between" onClick={() => onNavigate('test-selection')}>
              Open Test Plan <ArrowRight size={13} />
            </button>
            <button className="cs-button w-full justify-between" onClick={() => onNavigate('code-comparison')}>
              Inspect File Changes <ArrowRight size={13} />
            </button>
            <button className="cs-button w-full justify-between" onClick={() => onNavigate('test-results')}>
              Run Tests <ArrowRight size={13} />
            </button>
          </div>
        </aside>
      </div>
    </div>
  )
}
