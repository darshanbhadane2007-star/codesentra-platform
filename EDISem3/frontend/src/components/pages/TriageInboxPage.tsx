import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, GitBranch, HardDriveUpload, LogOut, Search, Settings, X } from 'lucide-react'
import { apiRequest } from '../../services/backend'
import { ShinyButton } from '../ui/shiny-button'
import type { ChangesetAnalysis, DiffFile, DiffLine, PageId, RegressionTestCase } from '../../types/analysis'
import type { UserSession } from '../../types/auth'

type TriageStatus = 'flagged' | 'review' | 'clean'
type FilterKey = 'all' | TriageStatus
type ViewMode = 'unified' | 'split'

interface ParsedLine {
  type: 'ctx' | 'add' | 'del'
  oldNum: number | null
  newNum: number | null
  text: string
  note?: {
    id: string
    severity: TriageStatus
    body: string
    testPath?: string
  }
}

interface ParsedHunk {
  header: string
  lines: ParsedLine[]
}

interface TriageInboxPageProps {
  user: UserSession
  changesets: ChangesetAnalysis[]
  selectedChangesetId: string
  selectedTests: RegressionTestCase[]
  globalQuery: string
  onGlobalQueryChange: (q: string) => void
  onSelectChangeset: (id: string) => void
  onNavigate: (page: PageId) => void
  onSignOut: () => void
}

const OVERRIDES_KEY = 'codesentra.triage.overrides.v1'
const DISMISSED_KEY = 'codesentra.triage.dismissedNotes.v1'

const NAV_ITEMS: { id: PageId; label: string }[] = [
  { id: 'triage', label: 'Triage inbox' },
  { id: 'dashboard', label: 'Code' },
  { id: 'projects', label: 'Projects' },
  { id: 'issues', label: 'Issues' },
  { id: 'pulls', label: 'Pull requests' },
  { id: 'actions', label: 'Actions' },
  { id: 'impact-analysis', label: 'Impact' },
  { id: 'test-selection', label: 'Test plan' },
  { id: 'test-results', label: 'Test runs' },
  { id: 'ai-risk', label: 'Risk' },
  { id: 'reports', label: 'Reports' },
  { id: 'import-project', label: 'Import project' },
  { id: 'settings', label: 'Settings' },
]

function readStoredMap<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function baseStatusOf(c: ChangesetAnalysis): TriageStatus {
  if (c.overallRiskLevel === 'critical' || c.overallRiskLevel === 'high') return 'flagged'
  if (c.overallRiskLevel === 'medium') return 'review'
  return 'clean'
}

function statusMeta(status: TriageStatus) {
  if (status === 'flagged') {
    return { label: 'REGRESSION', dot: '#EF4444', text: '#F87171', bg: 'rgba(239,68,68,0.12)', border: 'rgba(239,68,68,0.3)' }
  }
  if (status === 'review') {
    return { label: 'REVIEW', dot: '#F59E0B', text: '#FBBF24', bg: 'rgba(245,158,11,0.12)', border: 'rgba(245,158,11,0.3)' }
  }
  return { label: 'CLEAN', dot: '#22C55E', text: '#4ADE80', bg: 'rgba(34,197,94,0.12)', border: 'rgba(34,197,94,0.3)' }
}

function changeLetter(status: DiffFile['status']): string {
  if (status === 'added') return 'A'
  if (status === 'deleted') return 'D'
  return 'M'
}

function parseUnifiedPatch(patch: string): ParsedHunk[] {
  const rawLines = patch.split('\n')
  const hunks: ParsedHunk[] = []
  let current: ParsedHunk | null = null
  let oldLine = 0
  let newLine = 0

  for (const raw of rawLines) {
    const hunkMatch = raw.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/)
    if (hunkMatch) {
      current = { header: raw, lines: [] }
      hunks.push(current)
      oldLine = Number(hunkMatch[1])
      newLine = Number(hunkMatch[2])
      continue
    }
    if (!current) {
      current = { header: '@@ patch @@', lines: [] }
      hunks.push(current)
    }
    if (raw.startsWith('\\ No newline')) continue
    if (raw.startsWith('+')) {
      current.lines.push({ type: 'add', oldNum: null, newNum: newLine++, text: raw.slice(1) })
    } else if (raw.startsWith('-')) {
      current.lines.push({ type: 'del', oldNum: oldLine++, newNum: null, text: raw.slice(1) })
    } else {
      const content = raw.startsWith(' ') ? raw.slice(1) : raw
      current.lines.push({ type: 'ctx', oldNum: oldLine++, newNum: newLine++, text: content })
    }
  }
  return hunks
}

function diffLinesToHunks(lines: DiffLine[]): ParsedHunk[] {
  if (!lines.length) return []
  return [
    {
      header: `@@ -${lines[0].oldLine ?? 1} +${lines[0].newLine ?? 1} @@`,
      lines: lines.map((l) => ({
        type: l.type === 'added' ? 'add' : l.type === 'removed' ? 'del' : 'ctx',
        oldNum: l.oldLine ?? null,
        newNum: l.newLine ?? null,
        text: l.content,
        note: l.annotation
          ? {
              id: l.annotation.id,
              severity:
                l.annotation.severity === 'critical' || l.annotation.severity === 'high'
                  ? 'flagged'
                  : l.annotation.severity === 'medium'
                    ? 'review'
                    : 'clean',
              body: l.annotation.summary,
              testPath: l.annotation.linkedTestIds[0],
            }
          : undefined,
      })),
    },
  ]
}

const KEYWORDS = new Set([
  'export', 'import', 'from', 'function', 'return', 'const', 'let', 'var', 'if', 'else',
  'try', 'catch', 'finally', 'async', 'await', 'void', 'new', 'typeof', 'null', 'undefined',
  'false', 'true', 'def', 'class', 'None', 'True', 'False', 'for', 'in', 'with', 'as',
  'elif', 'raise', 'pass', 'and', 'or', 'not', 'it', 'describe', 'expect', 'interface', 'type',
])

const TOKEN_RE = /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\/\/.*$|#.*$|\b[A-Za-z_][A-Za-z0-9_]*\b|\b\d+(?:\.\d+)?\b)/

function renderHighlighted(text: string): React.ReactNode {
  if (!text) return ' '
  const parts = text.split(TOKEN_RE)
  return parts.map((part, idx) => {
    if (!part) return null
    if (part.startsWith('//') || part.startsWith('#')) {
      return (
        <span key={idx} className="tok-cmt">
          {part}
        </span>
      )
    }
    if (
      (part.startsWith('"') && part.endsWith('"')) ||
      (part.startsWith("'") && part.endsWith("'")) ||
      (part.startsWith('`') && part.endsWith('`'))
    ) {
      return (
        <span key={idx} className="tok-str">
          {part}
        </span>
      )
    }
    if (KEYWORDS.has(part)) {
      return (
        <span key={idx} className="tok-kw">
          {part}
        </span>
      )
    }
    if (/^\d+(?:\.\d+)?$/.test(part)) {
      return (
        <span key={idx} className="tok-num">
          {part}
        </span>
      )
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>
  })
}

function splitPairs(lines: ParsedLine[]): Array<{ left: ParsedLine | null; right: ParsedLine | null }> {
  const pairs: Array<{ left: ParsedLine | null; right: ParsedLine | null }> = []
  let i = 0
  while (i < lines.length) {
    const cur = lines[i]
    if (cur.type === 'ctx') {
      pairs.push({ left: cur, right: cur })
      i++
    } else {
      const dels: ParsedLine[] = []
      const adds: ParsedLine[] = []
      while (i < lines.length && lines[i].type === 'del') {
        dels.push(lines[i])
        i++
      }
      while (i < lines.length && lines[i].type === 'add') {
        adds.push(lines[i])
        i++
      }
      const max = Math.max(dels.length, adds.length)
      for (let j = 0; j < max; j++) {
        pairs.push({ left: dels[j] ?? null, right: adds[j] ?? null })
      }
    }
  }
  return pairs
}

function diffTotalsOf(c: ChangesetAnalysis): { added: number; removed: number; files: number } {
  if (c.analysis) {
    return {
      added: c.analysis.linesAdded ?? 0,
      removed: c.analysis.linesDeleted ?? 0,
      files: c.analysis.changedFilesCount ?? c.diffFiles.length,
    }
  }
  return {
    added: c.diffFiles.reduce((acc, f) => acc + f.additions, 0),
    removed: c.diffFiles.reduce((acc, f) => acc + f.deletions, 0),
    files: c.diffFiles.length,
  }
}

export function TriageInboxPage({
  user,
  changesets,
  selectedChangesetId,
  selectedTests,
  globalQuery,
  onGlobalQueryChange,
  onSelectChangeset,
  onNavigate,
  onSignOut,
}: TriageInboxPageProps) {
  const [filter, setFilter] = useState<FilterKey>('all')
  const [selectedFileIdx, setSelectedFileIdx] = useState(0)
  const [viewMode, setViewMode] = useState<ViewMode>('unified')
  const [menuOpen, setMenuOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [overrides, setOverrides] = useState<Record<string, TriageStatus>>(() =>
    readStoredMap<Record<string, TriageStatus>>(OVERRIDES_KEY, {})
  )
  const [dismissed, setDismissed] = useState<string[]>(() => readStoredMap<string[]>(DISMISSED_KEY, []))
  const [patchCache, setPatchCache] = useState<Record<string, Map<string, string | null>>>({})
  const [patchLoading, setPatchLoading] = useState<Record<string, boolean>>({})
  const [patchError, setPatchError] = useState<Record<string, string>>({})
  const [healthState, setHealthState] = useState<{ ok: boolean | null; ms: number | null }>({
    ok: null,
    ms: null,
  })

  const searchRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const toastTimer = useRef<number | null>(null)

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 1800)
  }, [])

  const effectiveStatus = useCallback(
    (c: ChangesetAnalysis): TriageStatus => overrides[c.id] ?? baseStatusOf(c),
    [overrides]
  )

  const filtered = useMemo(() => {
    const q = globalQuery.trim().toLowerCase()
    return changesets.filter((c) => {
      const st = effectiveStatus(c)
      if (filter !== 'all' && st !== filter) return false
      if (!q) return true
      return (
        c.title.toLowerCase().includes(q) ||
        c.repo.toLowerCase().includes(q) ||
        c.prNumber.toLowerCase().includes(q) ||
        c.branch.toLowerCase().includes(q) ||
        c.commitSha.toLowerCase().includes(q) ||
        c.diffFiles.some((f) => f.path.toLowerCase().includes(q))
      )
    })
  }, [changesets, effectiveStatus, filter, globalQuery])

  const activeChangeset = useMemo(
    () =>
      filtered.find((c) => c.id === selectedChangesetId) ??
      changesets.find((c) => c.id === selectedChangesetId) ??
      filtered[0] ??
      changesets[0] ??
      null,
    [changesets, filtered, selectedChangesetId]
  )

  // Check real API health for the tiny footer status bar
  useEffect(() => {
    let cancelled = false
    const start = performance.now()
    fetch('/api/health', { cache: 'no-store' })
      .then((res) => {
        if (!cancelled) {
          setHealthState({ ok: res.ok, ms: Math.round(performance.now() - start) })
        }
      })
      .catch(() => {
        if (!cancelled) setHealthState({ ok: false, ms: null })
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Close views dropdown on outside click
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (e.target instanceof Node && !menuRef.current?.contains(e.target)) {
        setMenuOpen(false)
      }
    }
    window.addEventListener('pointerdown', onPointerDown)
    return () => window.removeEventListener('pointerdown', onPointerDown)
  }, [])

  // Reset selected file index when comparison changes
  useEffect(() => {
    setSelectedFileIdx(0)
  }, [activeChangeset?.id])

  // Auto-load real inline diff patch from backend when selecting a GitHub-backed comparison
  useEffect(() => {
    const c = activeChangeset
    if (!c || !c.repositoryUrl || !c.analysis?.resolvedBase || !c.analysis?.resolvedTarget) return
    if (patchCache[c.id] || patchLoading[c.id] || patchError[c.id]) return
    if (c.diffFiles.some((f) => f.lines.length > 0)) return

    let cancelled = false
    const repoPath = '/github/repos/' + c.repo.split('/').map(encodeURIComponent).join('/')
    const single = c.baseBranch === c.branch
    const params = new URLSearchParams({
      base: c.analysis.resolvedBase,
      target: c.analysis.resolvedTarget,
      single: String(single),
    })
    setPatchLoading((prev) => ({ ...prev, [c.id]: true }))
    apiRequest<{ path: string; patch: string | null }[]>(`${repoPath}/diff?${params}`)
      .then((rows) => {
        if (cancelled) return
        setPatchCache((prev) => ({
          ...prev,
          [c.id]: new Map(rows.map((r) => [r.path, r.patch])),
        }))
      })
      .catch((err) => {
        if (cancelled) return
        setPatchError((prev) => ({
          ...prev,
          [c.id]: err instanceof Error ? err.message : 'Diff unavailable.',
        }))
      })
      .finally(() => {
        if (!cancelled) setPatchLoading((prev) => ({ ...prev, [c.id]: false }))
      })
    return () => {
      cancelled = true
    }
  }, [activeChangeset, patchCache, patchError, patchLoading])

  // Global keyboard shortcuts (j/k navigate, u split/unified, / search, Escape blur)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = document.activeElement
      const inInput = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
      if (e.key === '/' && !inInput) {
        e.preventDefault()
        searchRef.current?.focus()
        return
      }
      if (inInput) {
        if (e.key === 'Escape') target.blur()
        return
      }
      if (e.key === 'Escape') {
        setMenuOpen(false)
        return
      }
      if (e.key === 'u') {
        setViewMode((prev) => (prev === 'unified' ? 'split' : 'unified'))
        return
      }
      if ((e.key === 'j' || e.key === 'k') && filtered.length > 0) {
        const idx = filtered.findIndex((c) => c.id === activeChangeset?.id)
        const nextIdx =
          e.key === 'j' ? Math.min(filtered.length - 1, idx + 1) : Math.max(0, (idx === -1 ? 0 : idx) - 1)
        onSelectChangeset(filtered[nextIdx].id)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeChangeset?.id, filtered, onSelectChangeset])

  const counts = useMemo(
    () => ({
      all: changesets.length,
      flagged: changesets.filter((c) => effectiveStatus(c) === 'flagged').length,
      review: changesets.filter((c) => effectiveStatus(c) === 'review').length,
      clean: changesets.filter((c) => effectiveStatus(c) === 'clean').length,
    }),
    [changesets, effectiveStatus]
  )

  const setStatusOverride = (id: string, next: TriageStatus | null) => {
    setOverrides((prev) => {
      const copy = { ...prev }
      if (next === null) delete copy[id]
      else copy[id] = next
      try {
        window.localStorage.setItem(OVERRIDES_KEY, JSON.stringify(copy))
      } catch {}
      return copy
    })
  }

  const dismissNote = (noteId: string) => {
    setDismissed((prev) => {
      const next = prev.includes(noteId) ? prev : [...prev, noteId]
      try {
        window.localStorage.setItem(DISMISSED_KEY, JSON.stringify(next))
      } catch {}
      return next
    })
    showToast('Note dismissed')
  }

  const copyPrNote = (c: ChangesetAnalysis) => {
    const totals = diffTotalsOf(c)
    const status = effectiveStatus(c)
    const testPaths = (c.id === selectedChangesetId ? selectedTests : c.tests.slice(0, 5)).map((t) => t.filePath)
    const md = [
      `### ${c.prNumber}: ${c.title}`,
      `- **Status:** ${statusMeta(status).label}`,
      `- **Branch:** \`${c.branch}\` → \`${c.baseBranch}\` (\`${c.commitSha}\`)`,
      `- **Diff:** +${totals.added} / -${totals.removed} (${totals.files} files)`,
      `- **Summary:** ${c.aiSummary}`,
      testPaths.length ? `- **Affected tests:** ${testPaths.map((p) => `\`${p}\``).join(', ')}` : '',
    ]
      .filter(Boolean)
      .join('\n')

    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(md)
        .then(() => showToast('Copied PR note'))
        .catch(() => showToast('Copy failed'))
    } else {
      const ta = document.createElement('textarea')
      ta.value = md
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      try {
        document.execCommand('copy')
        showToast('Copied PR note')
      } catch {
        showToast('Copy failed')
      }
      document.body.removeChild(ta)
    }
  }

  const reloadPatch = (c: ChangesetAnalysis) => {
    setPatchCache((prev) => {
      const copy = { ...prev }
      delete copy[c.id]
      return copy
    })
    setPatchError((prev) => {
      const copy = { ...prev }
      delete copy[c.id]
      return copy
    })
  }

  const renderInlineNote = (note: NonNullable<ParsedLine['note']>) => {
    if (dismissed.includes(note.id)) return null
    const isFlagged = note.severity === 'flagged'
    const borderLeft = isFlagged ? '#F87171' : '#FBBF24'
    const bg = isFlagged ? 'rgba(239, 68, 68, 0.1)' : 'rgba(245, 158, 11, 0.1)'
    const labelColor = isFlagged ? '#F87171' : '#FBBF24'
    const labelText = isFlagged ? 'REGRESSION RISK' : 'REVIEW NOTE'
    return (
      <div
        className="mx-3 my-2 px-3 py-2.5 border border-[#27272A] rounded-[3px] font-sans text-[12.5px] leading-[1.5]"
        style={{ borderLeft: `2px solid ${borderLeft}`, backgroundColor: bg }}
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="font-mono text-[10px] font-medium tracking-[0.06em]" style={{ color: labelColor }}>
            {labelText}
          </span>
          <button
            type="button"
            onClick={() => dismissNote(note.id)}
            className="text-[11px] text-[#A1A1AA] hover:text-[#FAFAFA] underline underline-offset-2 cursor-pointer"
          >
            Dismiss note
          </button>
        </div>
        <p className="text-[#FAFAFA] mb-1">{note.body}</p>
        {note.testPath && (
          <div className="font-mono text-[11px] text-[#A1A1AA]">
            Affected test: <span className="text-[#FAFAFA]">{note.testPath}</span>
          </div>
        )}
      </div>
    )
  }

  const renderFileHunks = (c: ChangesetAnalysis, file: DiffFile) => {
    const preParsed = file.lines.length > 0 ? diffLinesToHunks(file.lines) : null
    const rawPatch = patchCache[c.id]?.get(file.path)
    const hunks = preParsed ?? (rawPatch ? parseUnifiedPatch(rawPatch) : null)

    if (patchLoading[c.id]) {
      return <div className="p-6 font-mono text-[12px] text-[#A1A1AA]">Loading inline diff…</div>
    }
    if (patchError[c.id]) {
      return (
        <div className="p-6 text-[13px] text-[#A1A1AA] space-y-2">
          <p>{patchError[c.id]}</p>
          <button
            type="button"
            onClick={() => reloadPatch(c)}
            className="h-[28px] px-2.5 text-[12px] font-medium text-[#FAFAFA] bg-[#18181B] border border-[#3F3F46] rounded-[3px] hover:bg-[#18181B] cursor-pointer"
          >
            Retry diff load
          </button>
        </div>
      )
    }
    if (!hunks || hunks.length === 0) {
      return (
        <div className="p-6 text-[13px] text-[#A1A1AA] space-y-2">
          <p>
            {c.repositoryUrl
              ? 'No textual patch returned for this file (binary, generated, or omitted by upstream).'
              : 'No inline patch saved for this comparison.'}
          </p>
          {c.repositoryUrl && c.analysis?.resolvedBase && (
            <button
              type="button"
              onClick={() => reloadPatch(c)}
              className="h-[28px] px-2.5 text-[12px] font-medium text-[#FAFAFA] bg-[#18181B] border border-[#3F3F46] rounded-[3px] hover:bg-[#18181B] cursor-pointer"
            >
              Load inline diff
            </button>
          )}
        </div>
      )
    }

    // Attach a concise risk note from real analysis onto the first changed hunk line when flagged/review
    const status = effectiveStatus(c)
    const noteId = `risk-${c.id}-${file.id}`
    const firstRiskTest =
      c.tests.find(
        (t) =>
          t.targetModule === file.path ||
          t.linkedEntities?.some((e) => file.path.includes(e)) ||
          t.filePath.includes(file.path.split('/').pop()?.replace(/\.[^.]+$/, '') || '__none__')
      )?.filePath ?? c.tests[0]?.filePath
    const riskNote: ParsedLine['note'] =
      !preParsed && status !== 'clean' && !dismissed.includes(noteId)
        ? {
            id: noteId,
            severity: status,
            body: `Change risk ${c.overallRiskScore}/100 (${c.overallRiskLevel})${c.analysis?.defectRisk?.modelUsed ? ` · ${c.analysis.defectRisk.modelUsed}` : ''}. ${c.tests.length} candidate test file${c.tests.length === 1 ? '' : 's'} discovered for review.`,
            testPath: firstRiskTest,
          }
        : undefined

    let attachedNote = false

    return hunks.map((hunk, hIdx) => (
      <div key={hIdx}>
        <div className="px-3 py-1.5 bg-[#111113] border-b border-[#27272A] font-mono text-[11.5px] text-[#A1A1AA]">
          {hunk.header}
        </div>
        <div className="w-full overflow-x-auto">
          {viewMode === 'unified' ? (
            <table className="w-full border-collapse font-mono text-[12.5px] leading-[1.6] tabular-nums">
              <tbody>
                {hunk.lines.map((line, lIdx) => {
                  const isAdd = line.type === 'add'
                  const isDel = line.type === 'del'
                  const rowClass = isAdd ? 'diff-add' : isDel ? 'diff-del' : 'bg-[#09090B]'
                  const gutClass = isAdd
                    ? 'diff-add-gutter'
                    : isDel
                      ? 'diff-del-gutter'
                      : 'text-[#A1A1AA] bg-[#111113]'
                  const sign = isAdd ? '+' : isDel ? '-' : ' '
                  const signColor = isAdd ? 'text-[#4ADE80]' : isDel ? 'text-[#F87171]' : 'text-[#A1A1AA]'
                  const autoNote = !attachedNote && riskNote && (isAdd || isDel) ? riskNote : undefined
                  if (autoNote) attachedNote = true
                  const noteToShow = line.note ?? autoNote
                  return (
                    <React.Fragment key={lIdx}>
                      <tr className={rowClass}>
                        <td className={`w-[44px] min-w-[44px] px-2 text-right select-none text-[11px] border-r border-[#27272A] ${gutClass}`}>
                          {line.oldNum ?? ''}
                        </td>
                        <td className={`w-[44px] min-w-[44px] px-2 text-right select-none text-[11px] border-r border-[#27272A] ${gutClass}`}>
                          {line.newNum ?? ''}
                        </td>
                        <td className={`w-[22px] min-w-[22px] text-center select-none ${signColor}`}>{sign}</td>
                        <td className="px-2 whitespace-pre text-[#FAFAFA]">{renderHighlighted(line.text)}</td>
                      </tr>
                      {noteToShow && !dismissed.includes(noteToShow.id) && (
                        <tr className="bg-[#09090B]">
                          <td colSpan={4} className="p-0 border-y border-[#27272A]">
                            {renderInlineNote(noteToShow)}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  )
                })}
              </tbody>
            </table>
          ) : (
            <table className="w-full border-collapse font-mono text-[12.5px] leading-[1.6] tabular-nums table-fixed min-w-[720px]">
              <tbody>
                {splitPairs(hunk.lines).map((pair, pIdx) => {
                  const L = pair.left
                  const R = pair.right
                  const lBg = L ? (L.type === 'del' ? 'diff-del' : 'bg-[#09090B]') : 'bg-[#111113]'
                  const rBg = R ? (R.type === 'add' ? 'diff-add' : 'bg-[#09090B]') : 'bg-[#111113]'
                  const lGut = L?.type === 'del' ? 'diff-del-gutter' : 'text-[#A1A1AA] bg-[#111113]'
                  const rGut = R?.type === 'add' ? 'diff-add-gutter' : 'text-[#A1A1AA] bg-[#111113]'
                  const autoNote = !attachedNote && riskNote && (R?.type === 'add' || L?.type === 'del') ? riskNote : undefined
                  if (autoNote) attachedNote = true
                  const noteToShow = R?.note ?? autoNote
                  return (
                    <React.Fragment key={pIdx}>
                      <tr>
                        <td className={`w-[40px] px-2 text-right select-none text-[11px] border-r border-[#27272A] ${lGut}`}>
                          {L?.oldNum ?? ''}
                        </td>
                        <td className={`w-1/2 px-2 whitespace-pre overflow-hidden text-ellipsis border-r border-[#27272A] ${lBg} text-[#FAFAFA]`}>
                          {L ? (
                            <>
                              <span className={`mr-1 select-none ${L.type === 'del' ? 'text-[#F87171]' : ''}`}>
                                {L.type === 'del' ? '-' : ' '}
                              </span>
                              {renderHighlighted(L.text)}
                            </>
                          ) : null}
                        </td>
                        <td className={`w-[40px] px-2 text-right select-none text-[11px] border-r border-[#27272A] ${rGut}`}>
                          {R?.newNum ?? ''}
                        </td>
                        <td className={`w-1/2 px-2 whitespace-pre overflow-hidden text-ellipsis ${rBg} text-[#FAFAFA]`}>
                          {R ? (
                            <>
                              <span className={`mr-1 select-none ${R.type === 'add' ? 'text-[#4ADE80]' : ''}`}>
                                {R.type === 'add' ? '+' : ' '}
                              </span>
                              {renderHighlighted(R.text)}
                            </>
                          ) : null}
                        </td>
                      </tr>
                      {noteToShow && !dismissed.includes(noteToShow.id) && (
                        <tr className="bg-[#09090B]">
                          <td colSpan={4} className="p-0 border-y border-[#27272A]">
                            {renderInlineNote(noteToShow)}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    ))
  }

  const groups: { key: TriageStatus; heading: string }[] = [
    { key: 'flagged', heading: 'FLAGGED REGRESSIONS' },
    { key: 'review', heading: 'NEEDS REVIEW' },
    { key: 'clean', heading: 'PASSED' },
  ]

  const activeFile = activeChangeset?.diffFiles[Math.min(selectedFileIdx, Math.max(0, activeChangeset.diffFiles.length - 1))] ?? null
  const activeStatus = activeChangeset ? effectiveStatus(activeChangeset) : 'clean'
  const activeOriginal = activeChangeset ? baseStatusOf(activeChangeset) : 'clean'
  const activeMeta = statusMeta(activeStatus)
  const activeTotals = activeChangeset ? diffTotalsOf(activeChangeset) : { added: 0, removed: 0, files: 0 }

  return (
    <div className="cs-triage h-screen overflow-hidden flex flex-col bg-[#09090B] text-[#FAFAFA] antialiased">
      {/* 1. Slim 44px Top Bar */}
      <header className="h-[44px] shrink-0 flex items-center justify-between gap-4 px-3.5 bg-[#111113] border-b border-[#27272A]">
        {/* Left: Repo breadcrumb + Workspace View Switcher */}
        <div className="flex items-center gap-2 min-w-0 relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-label="Open workspace navigation"
            className="flex items-center gap-1.5 min-w-0 px-1.5 py-1 rounded-[3px] hover:bg-[#18181B] transition-colors cursor-pointer"
          >
            <svg
              className="w-4 h-4 text-[#A1A1AA] shrink-0"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M2.5 3.5A1.5 1.5 0 0 1 4 2h8a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 12 14H4a1.5 1.5 0 0 1-1.5-1.5v-9Z" />
              <path d="M2.5 10.5h11M5.5 5.5h5M5.5 8h3" />
            </svg>
            <span className="text-[13px] font-medium tracking-[-0.01em] text-[#FAFAFA] truncate max-w-[180px] sm:max-w-[260px]">
              {activeChangeset?.repo || 'CodeSentra'}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
          </button>
          <span className="text-[#A1A1AA] text-[13px] hidden sm:inline">/</span>
          <span className="font-mono text-[12px] text-[#A1A1AA] bg-[#18181B] border border-[#27272A] px-1.5 py-0.5 rounded-[3px] hidden sm:inline truncate max-w-[120px]">
            {activeChangeset?.baseBranch || 'main'}
          </span>

          {menuOpen && (
            <div className="absolute left-0 top-[calc(100%+6px)] w-[210px] bg-[#111113] border border-[#27272A] rounded-[3px] shadow-sm py-1 z-50">
              <div className="px-3 py-1.5 border-b border-[#27272A] text-[11px] text-[#A1A1AA] truncate">
                {user.name} · {user.email}
              </div>
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    onNavigate(item.id)
                  }}
                  className={`w-full text-left px-3 py-1.5 text-[12.5px] transition-colors cursor-pointer ${
                    item.id === 'triage'
                      ? 'bg-[#18181B] font-medium text-[#FAFAFA]'
                      : 'text-[#A1A1AA] hover:bg-[#111113] hover:text-[#FAFAFA]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              <div className="my-1 border-t border-[#27272A]" />
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onSignOut()
                }}
                className="w-full text-left px-3 py-1.5 text-[12.5px] text-[#F87171] hover:bg-[#FEF2F2] flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </div>
          )}
        </div>

        {/* Center: Underline tab filters */}
        <nav className="h-full flex items-center gap-5 shrink-0" aria-label="Status filters">
          {(
            [
              { key: 'all', label: 'All' },
              { key: 'flagged', label: 'Flagged' },
              { key: 'review', label: 'Review' },
              { key: 'clean', label: 'Clean' },
            ] as const
          ).map((t) => {
            const active = filter === t.key
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setFilter(t.key)}
                className={`h-full inline-flex items-center gap-1.5 text-[12.5px] font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-[#FAFAFA] text-[#FAFAFA]'
                    : 'border-transparent text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                <span>{t.label}</span>
                <span className={`font-mono text-[11px] tabular-nums ${active ? 'text-[#A1A1AA]' : 'text-[#A1A1AA]'}`}>
                  {counts[t.key]}
                </span>
              </button>
            )
          })}
        </nav>

        {/* Right: Minimal search input */}
        <div className="relative flex items-center w-[160px] sm:w-[240px] shrink-0">
          <Search className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-2.5 pointer-events-none" />
          <input
            ref={searchRef}
            type="text"
            value={globalQuery}
            onChange={(e) => onGlobalQueryChange(e.target.value)}
            placeholder="Filter PRs, files, SHA..."
            aria-label="Filter pull requests, files, or SHA"
            autoComplete="off"
            className="w-full h-[28px] pl-8 pr-7 text-[12px] bg-[#111113] border border-[#27272A] rounded-[3px] text-[#FAFAFA] placeholder:text-[#71717A] focus:outline-none focus:border-[#FAFAFA] transition-colors"
          />
          {globalQuery ? (
            <button
              type="button"
              onClick={() => onGlobalQueryChange('')}
              aria-label="Clear filter"
              className="absolute right-1.5 text-[#A1A1AA] hover:text-[#FAFAFA] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd className="font-mono text-[10px] text-[#A1A1AA] border border-[#27272A] bg-[#111113] px-1 rounded-[2px] absolute right-1.5 pointer-events-none">
              /
            </kbd>
          )}
        </div>
      </header>

      {/* Visible Feature Navigation Bar */}
      <nav aria-label="Workspace features" className="h-[36px] shrink-0 flex items-center gap-1 px-3.5 bg-[#0D0D10] border-b border-[#27272A] overflow-x-auto">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            className={`px-2.5 h-full shrink-0 inline-flex items-center text-[12px] font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              item.id === 'triage'
                ? 'border-[#FAFAFA] text-[#FAFAFA]'
                : 'border-transparent text-[#A1A1AA] hover:text-[#FAFAFA]'
            }`}
          >
            {item.label}
          </button>
        ))}
        <div className="flex-1" />
        <button
          type="button"
          onClick={onSignOut}
          className="px-2.5 h-full shrink-0 inline-flex items-center gap-1.5 text-[12px] font-medium text-[#A1A1AA] hover:text-[#F87171] whitespace-nowrap cursor-pointer"
        >
          <LogOut className="w-3 h-3" />
          Sign out
        </button>
      </nav>

      {/* 2. Main Split Workspace */}
      <main className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Pane: Triage Inbox */}
        <aside className="w-[260px] md:w-[310px] lg:w-[360px] shrink-0 flex flex-col border-r border-[#27272A] bg-[#09090B] min-h-0">
          <div className="flex-1 overflow-y-auto divide-y divide-[#27272A]">
            {filtered.length === 0 ? (
              <div className="p-6 text-[12.5px] text-[#A1A1AA] space-y-3">
                <p>
                  {changesets.length === 0
                    ? 'No repositories imported yet. Import a project to start reviewing changes.'
                    : 'No pull requests or comparisons match the current filter.'}
                </p>
                {changesets.length === 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('import-project')}
                    className="h-[28px] px-2.5 text-[12px] font-medium text-[#FAFAFA] bg-[#18181B] border border-[#3F3F46] rounded-[3px] hover:bg-[#18181B] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <HardDriveUpload className="w-3.5 h-3.5" />
                    Import project
                  </button>
                )}
              </div>
            ) : (
              groups.map((g) => {
                const items = filtered.filter((c) => effectiveStatus(c) === g.key)
                if (!items.length) return null
                return (
                  <div key={g.key}>
                    <div className="px-3.5 py-2 bg-[#111113] text-[10.5px] font-medium tracking-[0.06em] uppercase text-[#A1A1AA] tabular-nums border-b border-[#27272A]">
                      {g.heading} · {items.length}
                    </div>
                    <div className="divide-y divide-[#27272A]">
                      {items.map((c) => {
                        const active = c.id === activeChangeset?.id
                        const st = effectiveStatus(c)
                        const meta = statusMeta(st)
                        const totals = diffTotalsOf(c)
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => onSelectChangeset(c.id)}
                            className={`w-full text-left px-3.5 py-2.5 flex flex-col gap-1 transition-colors relative cursor-pointer ${
                              active ? 'bg-[#18181B]' : 'bg-[#09090B] hover:bg-[#111113]'
                            }`}
                          >
                            {active && <span className="absolute left-0 top-0 bottom-0 w-[2px] bg-[#FAFAFA]" />}
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-[6px] h-[6px] rounded-full shrink-0"
                                style={{ backgroundColor: meta.dot }}
                              />
                              <span className="text-[13px] font-medium text-[#FAFAFA] truncate">{c.title}</span>
                            </div>
                            <div className="pl-[14px] flex items-center justify-between gap-2 text-[11px] text-[#A1A1AA] font-mono tabular-nums">
                              <span className="truncate">
                                {c.prNumber} · {c.branch} · {c.commitSha}
                              </span>
                              <span className="shrink-0 font-sans text-[#A1A1AA]">{c.timestamp}</span>
                            </div>
                            <div className="pl-[14px] flex items-center gap-2.5 text-[11px] font-mono tabular-nums">
                              <span className="text-[#4ADE80]">+{totals.added}</span>
                              <span className="text-[#F87171]">-{totals.removed}</span>
                              <span className="text-[#A1A1AA]">·</span>
                              <span className="font-sans text-[#A1A1AA]">
                                {totals.files} {totals.files === 1 ? 'file' : 'files'}
                              </span>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </aside>

        {/* Right Pane: Diff & Triage Inspector */}
        <section className="flex-1 flex flex-col min-w-0 bg-[#09090B] overflow-hidden">
          {!activeChangeset ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <GitBranch className="w-6 h-6 text-[#A1A1AA]" />
              <p className="text-[13px] text-[#A1A1AA]">Select a repository or import a project to inspect diffs.</p>
              <button
                type="button"
                onClick={() => onNavigate('import-project')}
                className="h-[28px] px-3 text-[12px] font-medium text-[#FAFAFA] bg-[#18181B] border border-[#3F3F46] rounded-[3px] hover:bg-[#18181B] cursor-pointer"
              >
                Import repository
              </button>
            </div>
          ) : (
            <>
              {/* Header */}
              <div className="px-5 py-3.5 border-b border-[#27272A] bg-[#09090B] shrink-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h1 className="text-[15px] font-semibold tracking-[-0.015em] text-[#FAFAFA]">
                        {activeChangeset.title}
                      </h1>
                      <span className="font-mono text-[13px] text-[#A1A1AA] tabular-nums">
                        {activeChangeset.prNumber}
                      </span>
                      <span
                        className="font-mono text-[10px] font-medium tracking-[0.06em] px-1.5 py-0.5 rounded-[3px] border"
                        style={{
                          color: activeMeta.text,
                          backgroundColor: activeMeta.bg,
                          borderColor: activeMeta.border,
                        }}
                      >
                        {activeMeta.label}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 font-mono text-[11.5px] text-[#A1A1AA] tabular-nums flex-wrap">
                      <span>{activeChangeset.branch}</span>
                      <span className="text-[#A1A1AA]">→</span>
                      <span>{activeChangeset.baseBranch}</span>
                      <span className="text-[#D4D4D8]">·</span>
                      <span>{activeChangeset.commitSha}</span>
                      <span className="text-[#D4D4D8]">·</span>
                      <span className="text-[#4ADE80]">+{activeTotals.added}</span>
                      <span className="text-[#F87171]">-{activeTotals.removed}</span>
                    </div>
                  </div>

                  {/* Flat 3px-radius Action Buttons */}
                  <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                    <button
                      type="button"
                      onClick={() => setViewMode((v) => (v === 'unified' ? 'split' : 'unified'))}
                      className="h-[28px] px-2.5 text-[12px] font-medium text-[#FAFAFA] bg-[#18181B] border border-[#3F3F46] rounded-[3px] hover:bg-[#18181B] transition-colors cursor-pointer"
                    >
                      {viewMode === 'unified' ? 'Split view' : 'Unified view'}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyPrNote(activeChangeset)}
                      className="h-[28px] px-2.5 text-[12px] font-medium text-[#FAFAFA] bg-[#18181B] border border-[#3F3F46] rounded-[3px] hover:bg-[#18181B] transition-colors cursor-pointer"
                    >
                      Copy PR note
                    </button>
                    <ShinyButton
                      type="button"
                      onClick={() => onNavigate('test-results')}
                      className="h-[28px] px-2.5 py-0 text-[12px] rounded-[3px]"
                    >
                      Re-run tests
                    </ShinyButton>
                    {activeStatus !== 'clean' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setStatusOverride(activeChangeset.id, 'clean')
                          showToast(`${activeChangeset.prNumber} moved to Passed`)
                        }}
                        className="h-[28px] px-2.5 text-[12px] font-medium text-[#FAFAFA] bg-[#18181B] border border-[#3F3F46] rounded-[3px] hover:bg-[#18181B] transition-colors cursor-pointer"
                      >
                        Mark false positive
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (activeOriginal !== 'clean') {
                            setStatusOverride(activeChangeset.id, null)
                            showToast(`Restored ${activeChangeset.prNumber} status`)
                          }
                        }}
                        className="h-[28px] px-2.5 text-[12px] font-medium text-[#A1A1AA] bg-[#111113] border border-[#27272A] rounded-[3px] hover:bg-[#18181B] hover:text-[#FAFAFA] transition-colors cursor-pointer"
                      >
                        {activeOriginal !== 'clean' ? 'Restore flag' : 'Passed'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigate('settings')}
                      aria-label="Open settings"
                      className="h-[28px] w-[28px] inline-flex items-center justify-center text-[#A1A1AA] bg-[#111113] border border-[#27272A] rounded-[3px] hover:bg-[#18181B] hover:text-[#FAFAFA] transition-colors cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Concise 1-line Engineering Summary Bar */}
              <div className="px-5 py-2 bg-[#111113] border-b border-[#27272A] text-[12.5px] text-[#A1A1AA] shrink-0 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: activeMeta.dot }} />
                <span className="truncate">{activeChangeset.aiSummary}</span>
              </div>

              {/* Inner 2-pane Split */}
              <div className="flex-1 flex min-h-0 overflow-hidden">
                {/* Changed Files Rail */}
                <div className="w-[180px] xl:w-[220px] shrink-0 border-r border-[#27272A] bg-[#111113] overflow-y-auto">
                  <div className="px-3 py-2 text-[10.5px] font-medium tracking-[0.06em] uppercase text-[#A1A1AA] border-b border-[#27272A] tabular-nums">
                    Changed files · {activeChangeset.diffFiles.length}
                  </div>
                  <div className="divide-y divide-[#27272A]">
                    {activeChangeset.diffFiles.length === 0 ? (
                      <div className="p-3 text-[12px] text-[#A1A1AA]">No changed files recorded.</div>
                    ) : (
                      activeChangeset.diffFiles.map((f, idx) => {
                        const isSelected = idx === selectedFileIdx
                        const shortName = f.path.split('/').pop() || f.path
                        const dir = f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/') + 1) : ''
                        const dotColor = activeStatus === 'flagged' ? '#F87171' : '#FBBF24'
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setSelectedFileIdx(idx)}
                            className={`w-full text-left px-3 py-2 flex flex-col gap-0.5 transition-colors relative cursor-pointer ${
                              isSelected ? 'bg-[#09090B]' : 'hover:bg-[#18181B]'
                            }`}
                          >
                            {isSelected && <span className="absolute left-0 top-0 bottom-0 w-[2px] bg-[#FAFAFA]" />}
                            <div className="flex items-center justify-between gap-2 min-w-0">
                              <span className="flex items-center gap-1.5 min-w-0">
                                <span className="font-mono text-[10px] font-medium text-[#A1A1AA] border border-[#27272A] bg-[#09090B] px-1 rounded-[2px] shrink-0">
                                  {changeLetter(f.status)}
                                </span>
                                <span className="font-mono text-[11.5px] text-[#FAFAFA] truncate">{shortName}</span>
                              </span>
                              {activeStatus !== 'clean' && (
                                <span
                                  className="w-[5px] h-[5px] rounded-full shrink-0"
                                  style={{ backgroundColor: dotColor }}
                                />
                              )}
                            </div>
                            <div className="pl-[22px] flex items-center justify-between gap-1 font-mono text-[10.5px] text-[#A1A1AA] tabular-nums">
                              <span className="truncate">{dir}</span>
                              <span className="shrink-0">
                                <span className="text-[#4ADE80]">+{f.additions}</span>{' '}
                                <span className="text-[#F87171]">-{f.deletions}</span>
                              </span>
                            </div>
                          </button>
                        )
                      })
                    )}
                  </div>
                </div>

                {/* Code Diff Viewer */}
                <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-[#09090B]">
                  {activeFile ? (
                    <>
                      <div className="px-3.5 py-2 border-b border-[#27272A] bg-[#09090B] flex items-center justify-between font-mono text-[12px] shrink-0">
                        <span className="text-[#FAFAFA] font-medium truncate">{activeFile.path}</span>
                        <span className="text-[11px] tabular-nums shrink-0 flex items-center gap-2">
                          <span className="text-[#4ADE80]">+{activeFile.additions}</span>
                          <span className="text-[#F87171]">-{activeFile.deletions}</span>
                        </span>
                      </div>
                      <div className="flex-1 overflow-auto">{renderFileHunks(activeChangeset, activeFile)}</div>
                    </>
                  ) : (
                    <div className="flex-1 flex items-center justify-center p-6 text-[13px] text-[#A1A1AA]">
                      No changed files to display for this comparison.
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      </main>

      {/* 3. Tiny 28px Status Footer */}
      <footer className="h-[28px] shrink-0 flex items-center justify-between px-3.5 bg-[#111113] border-t border-[#27272A] font-mono text-[11px] text-[#A1A1AA] tabular-nums">
        <div className="truncate">
          <span>j/k navigate</span>
          <span className="mx-2 text-[#D4D4D8]">·</span>
          <span>u split/unified</span>
          <span className="mx-2 text-[#D4D4D8]">·</span>
          <span>/ search</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span
            className="inline-block w-1.5 h-1.5 rounded-full"
            style={{
              backgroundColor:
                healthState.ok === null ? '#A1A1AA' : healthState.ok ? '#4ADE80' : '#F87171',
            }}
          />
          <span>
            {healthState.ok === null
              ? 'Checking API…'
              : healthState.ok
                ? `API ok${healthState.ms !== null ? ` · ${healthState.ms}ms` : ''}`
                : 'API unreachable'}
          </span>
        </div>
      </footer>

      {/* Flat Monochrome Toast */}
      <div
        className={`fixed bottom-10 right-5 px-3 py-1.5 bg-[#FAFAFA] text-[#09090B] font-mono text-[11px] rounded-[3px] border border-[#FAFAFA] transition-all duration-150 z-50 ${
          toast ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1 pointer-events-none'
        }`}
        role="status"
        aria-live="polite"
      >
        {toast ?? ''}
      </div>
    </div>
  )
}
