import React, { useMemo, useState } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  FileCode2,
  FlaskConical,
  FolderTree,
  Maximize2,
  ShieldAlert,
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
  const [filter, setFilter] = useState<'all' | 'above' | 'selected'>('all')
  const [zoom, setZoom] = useState(1)

  const selectedIds = useMemo(() => new Set(chosen.map((t) => t.id)), [chosen])
  const q = query.trim().toLowerCase()

  const { nodes, edges, width, height, stats } = useMemo(() => {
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
    const rowGap = 54
    const topPad = 68
    const H = Math.max(460, topPad + maxRows * rowGap + 40)
    const W = 1040

    const colX = { file: 160, module: 520, test: 880 }
    const distributeY = (idx: number, count: number) => {
      if (count <= 1) return H / 2
      const span = Math.max(rowGap, H - topPad - 50)
      const step = Math.min(rowGap, span / (count - 1))
      const total = step * (count - 1)
      return topPad + (span - total) / 2 + idx * step
    }

    const builtNodes: GraphNode[] = []
    const builtEdges: GraphEdge[] = []

    const fileMap = new Map<string, GraphNode>()
    files.forEach((f, i) => {
      const churn = f.additions + f.deletions
      const node: GraphNode = {
        id: `f:${f.path}`,
        kind: 'file',
        label: shortLabel(f.path),
        fullPath: f.path,
        x: colX.file,
        y: distributeY(i, files.length),
        meta: `${f.status} · +${f.additions} −${f.deletions}`,
        status: f.status,
        churn,
      }
      builtNodes.push(node)
      fileMap.set(f.path, node)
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

    // File -> Module edges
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

    // Test nodes + Module -> Test edges (based on real path/token overlap)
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
          weight: Math.max(0.2, Math.min(1, t.confidence)),
        })
      })
    })

    return {
      nodes: builtNodes,
      edges: builtEdges,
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

  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes])
  const connected = useMemo(() => {
    if (!activeId) return null
    const set = new Set<string>([activeId])
    const edgeSet = new Set<string>()
    edges.forEach((e) => {
      if (e.from === activeId || e.to === activeId) {
        set.add(e.from)
        set.add(e.to)
        edgeSet.add(e.id)
      }
    })
    // One more hop for full blast-radius highlight
    edges.forEach((e) => {
      if (set.has(e.from) || set.has(e.to)) {
        if (edgeSet.size < 40) {
          edgeSet.add(e.id)
          set.add(e.from)
          set.add(e.to)
        }
      }
    })
    return { nodes: set, edges: edgeSet }
  }, [activeId, edges])

  const activeNode = activeId ? nodeById.get(activeId) ?? null : null

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-800 pb-4">
        <div>
          <span className="cs-micro">Live Blast-Radius Graph</span>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-100">
            Change Impact &amp; Dependency Map
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Tracing <code className="text-amber-300">{changeset.repo}</code> ·{' '}
            <code className="text-zinc-300">{changeset.baseBranch}</code> →{' '}
            <code className="text-zinc-300">{changeset.branch}</code>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'above', 'selected'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                filter === f
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                  : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {f === 'all' ? 'All tests' : f === 'above' ? `Score ≥ ${Math.round(threshold * 100)}%` : 'Selected only'}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="cs-panel p-4">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <FileCode2 size={14} className="text-amber-400" /> Changed files
          </div>
          <div className="mt-2 text-2xl font-semibold text-zinc-100">{stats.files}</div>
        </div>
        <div className="cs-panel p-4">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <FolderTree size={14} className="text-amber-400" /> Affected modules
          </div>
          <div className="mt-2 text-2xl font-semibold text-zinc-100">{stats.modules}</div>
        </div>
        <div className="cs-panel p-4">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <FlaskConical size={14} className="text-emerald-400" /> Mapped tests
          </div>
          <div className="mt-2 text-2xl font-semibold text-zinc-100">{stats.tests}</div>
        </div>
        <div className="cs-panel p-4">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <ShieldAlert size={14} className={changeset.overallRiskScore >= 65 ? 'text-red-400' : 'text-amber-400'} />
            Change risk
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold text-zinc-100">{changeset.overallRiskScore}</span>
            <span className="text-xs text-zinc-500 uppercase">/ 100 · {changeset.overallRiskLevel}</span>
          </div>
        </div>
      </div>

      {/* Interactive Graph + Side Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_280px] gap-4 items-start">
        <section className="cs-panel overflow-hidden">
          <div className="cs-panel-header flex-wrap gap-2">
            <div className="flex items-center gap-2 text-xs text-zinc-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Changed files
              </span>
              <span className="text-zinc-600">→</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-zinc-400" /> Modules
              </span>
              <span className="text-zinc-600">→</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> Tests
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                className="cs-button"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}
              >
                <ZoomOut size={13} />
              </button>
              <span className="min-w-[44px] text-center font-mono text-xs text-zinc-400">
                {Math.round(zoom * 100)}%
              </span>
              <button
                className="cs-button"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2)))}
              >
                <ZoomIn size={13} />
              </button>
              <button className="cs-button" onClick={() => { setZoom(1); setActiveId(null) }}>
                <Maximize2 size={13} /> Reset
              </button>
            </div>
          </div>

          {!nodes.length ? (
            <div className="cs-list-empty">
              <span>No changed files or tests match this filter.</span>
            </div>
          ) : (
            <div className="overflow-auto bg-[#070709]" style={{ maxHeight: 620 }}>
              <svg
                viewBox={`0 0 ${width} ${height}`}
                style={{
                  width: `${Math.round(zoom * 100)}%`,
                  minWidth: 760,
                  display: 'block',
                  backgroundImage:
                    'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)',
                  backgroundSize: '22px 22px',
                }}
                role="img"
                aria-label="Interactive dependency impact graph"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setActiveId(null)
                }}
              >
                {/* Column headers */}
                <text x="160" y="34" textAnchor="middle" fill="#a1a1aa" fontSize="11" fontWeight="600" letterSpacing="1.2">
                  CHANGED FILES
                </text>
                <text x="520" y="34" textAnchor="middle" fill="#a1a1aa" fontSize="11" fontWeight="600" letterSpacing="1.2">
                  MODULES
                </text>
                <text x="880" y="34" textAnchor="middle" fill="#a1a1aa" fontSize="11" fontWeight="600" letterSpacing="1.2">
                  RANKED TESTS
                </text>

                {/* Bezier Edges */}
                {edges.map((e) => {
                  const a = nodeById.get(e.from)
                  const b = nodeById.get(e.to)
                  if (!a || !b) return null
                  const x1 = a.x + 104
                  const x2 = b.x - 104
                  const cx = (x1 + x2) / 2
                  const isHi = !connected || connected.edges.has(e.id)
                  const stroke = connected?.edges.has(e.id)
                    ? '#fbbf24'
                    : b.kind === 'test' && b.selected
                      ? '#22c55e'
                      : '#52525b'
                  return (
                    <path
                      key={e.id}
                      d={`M ${x1} ${a.y} C ${cx} ${a.y}, ${cx} ${b.y}, ${x2} ${b.y}`}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={connected?.edges.has(e.id) ? 2.4 : 1.1 + e.weight * 1.4}
                      strokeOpacity={isHi ? (connected ? 0.92 : 0.42 + e.weight * 0.35) : 0.08}
                    />
                  )
                })}

                {/* Nodes */}
                {nodes.map((n) => {
                  const isActive = activeId === n.id
                  const isDimmed = connected !== null && !connected.nodes.has(n.id)
                  const accent =
                    n.kind === 'file'
                      ? n.status === 'deleted'
                        ? '#f87171'
                        : n.status === 'added'
                          ? '#22c55e'
                          : '#f59e0b'
                      : n.kind === 'test'
                        ? n.selected
                          ? '#22c55e'
                          : '#71717a'
                        : '#a1a1aa'
                  return (
                    <g
                      key={n.id}
                      transform={`translate(${n.x - 104}, ${n.y - 20})`}
                      style={{ cursor: 'pointer', opacity: isDimmed ? 0.22 : 1, transition: 'opacity 160ms ease' }}
                      onClick={() => setActiveId(isActive ? null : n.id)}
                    >
                      <rect
                        width={208}
                        height={40}
                        rx={10}
                        fill={isActive ? '#1b1b22' : '#101015'}
                        stroke={isActive ? '#fbbf24' : accent}
                        strokeWidth={isActive ? 2 : 1}
                        strokeOpacity={isActive ? 1 : 0.65}
                      />
                      <circle cx={14} cy={20} r={4} fill={accent} />
                      <text x={26} y={17} fill="#f4f4f5" fontSize="11.5" fontWeight="600">
                        {n.label}
                      </text>
                      <text x={26} y={31} fill="#8e8e98" fontSize="9.8">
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
        <aside className="cs-panel p-5 space-y-4">
          <h2 className="text-sm font-semibold text-zinc-100">
            {activeNode ? 'Selected Node' : 'Inspector'}
          </h2>
          {activeNode ? (
            <div className="space-y-3 text-xs">
              <div>
                <span className="cs-tag uppercase">{activeNode.kind}</span>
              </div>
              <div className="font-mono text-zinc-100 break-all leading-relaxed">
                {activeNode.fullPath}
              </div>
              <div className="text-zinc-400">{activeNode.meta}</div>
              {activeNode.reason && (
                <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-zinc-300 leading-relaxed">
                  {activeNode.reason}
                </div>
              )}
              {activeNode.kind === 'test' && (
                <div className="flex items-center gap-1.5 text-emerald-400">
                  <CheckCircle2 size={13} />
                  {activeNode.selected ? 'Included in Test Plan' : 'Excluded by threshold / override'}
                </div>
              )}
              <button className="cs-button w-full justify-between" onClick={() => setActiveId(null)}>
                Clear selection
              </button>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-zinc-400">
              Click any file, module, or test node in the graph to highlight its connected blast radius and inspect details.
            </p>
          )}
          <div className="border-t border-zinc-800 pt-4 space-y-2">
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
