import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  CircleDot,
  Clock,
  ExternalLink,
  GitBranch,
  GitPullRequest,
  Loader2,
  PlayCircle,
  RefreshCw,
  XCircle,
} from 'lucide-react'
import { apiRequest } from '../../services/backend'
import { loadPullMergeStatus, repositoryCoordinates, type PullMergeStatus } from '../../services/repositoryBrowser'
import type { ChangesetAnalysis, PageId } from '../../types/analysis'
import { AutomationStatusCard } from './AutomationStatusCard'

type ActivityKind = 'issues' | 'pulls' | 'actions'

interface ActivityItem {
  id?: number
  number?: number
  title: string
  name?: string
  state?: string
  status?: string
  conclusion?: string | null
  draft?: boolean
  author?: string | null
  comments?: number
  labels?: string[]
  branch?: string | null
  base?: string
  target?: string
  baseRef?: string | null
  headRef?: string | null
  updatedAt?: string | null
  htmlUrl?: string | null
}

interface DiffPatch {
  path: string
  patch: string | null
}

interface Props {
  changeset: ChangesetAnalysis
  kind: ActivityKind
  query: string
  onNavigate: (page: PageId) => void
}

function formatDate(value?: string | null): string {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function RepoActivityPage({ changeset, kind, query, onNavigate }: Props) {
  const coords = repositoryCoordinates(changeset.repositoryUrl)
  const [items, setItems] = useState<ActivityItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stateFilter, setStateFilter] = useState<'all' | 'open' | 'closed'>('all')
  const [selectedPr, setSelectedPr] = useState<ActivityItem | null>(null)
  const [patches, setPatches] = useState<DiffPatch[] | null>(null)
  const [diffLoading, setDiffLoading] = useState(false)
  const [diffError, setDiffError] = useState<string | null>(null)
  const [mergeStatus, setMergeStatus] = useState<PullMergeStatus | null>(null)

  const repoPath = coords
    ? `/github/repos/${encodeURIComponent(coords.owner)}/${encodeURIComponent(coords.repo)}`
    : null
  const githubBaseUrl = coords ? `https://github.com/${coords.owner}/${coords.repo}` : null

  const load = useCallback(async () => {
    if (!repoPath) return
    setLoading(true)
    setError(null)
    setSelectedPr(null)
    setPatches(null)
    setDiffError(null)
    try {
      const data = await apiRequest<ActivityItem[]>(`${repoPath}/history/${kind}`)
      setItems(Array.isArray(data) ? data : [])
    } catch (e) {
      setItems([])
      setError(e instanceof Error ? e.message : `Could not load ${kind}.`)
    } finally {
      setLoading(false)
    }
  }, [repoPath, kind])

  useEffect(() => {
    setStateFilter('all')
    void load()
  }, [load])

  const loadPrDiff = async (pr: ActivityItem) => {
    if (!repoPath || !pr.base || !pr.target) return
    setSelectedPr(pr)
    setDiffLoading(true)
    setDiffError(null)
    setPatches(null)
    setMergeStatus(null)
    if (coords && pr.number) {
      void loadPullMergeStatus(coords.owner, coords.repo, pr.number)
        .then(setMergeStatus)
        .catch(() => setMergeStatus(null))
    }
    try {
      const params = new URLSearchParams({ base: pr.base, target: pr.target, single: 'false' })
      const rows = await apiRequest<DiffPatch[]>(`${repoPath}/diff?${params}`)
      setPatches(Array.isArray(rows) ? rows : [])
    } catch (e) {
      setDiffError(e instanceof Error ? e.message : 'Diff unavailable.')
    } finally {
      setDiffLoading(false)
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items.filter((item) => {
      if (kind !== 'actions' && stateFilter !== 'all' && (item.state || 'open') !== stateFilter) {
        return false
      }
      if (!q) return true
      return (
        item.title.toLowerCase().includes(q) ||
        (item.author || '').toLowerCase().includes(q) ||
        (item.branch || '').toLowerCase().includes(q) ||
        String(item.number || '').includes(q)
      )
    })
  }, [items, kind, query, stateFilter])

  const tabs: { id: ActivityKind; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
    { id: 'issues', label: 'Issues', icon: CircleDot },
    { id: 'pulls', label: 'Pull requests', icon: GitPullRequest },
    { id: 'actions', label: 'Actions', icon: PlayCircle },
  ]

  const meta = {
    issues: { title: 'Issues', empty: 'No issues found for this repository.', urlSuffix: '/issues' },
    pulls: { title: 'Pull requests', empty: 'No pull requests found for this repository.', urlSuffix: '/pulls' },
    actions: { title: 'Actions', empty: 'No workflow runs found for this repository.', urlSuffix: '/actions' },
  }[kind]

  const statusBadge = (item: ActivityItem) => {
    if (kind === 'actions') {
      const label = item.conclusion || item.status || 'unknown'
      const isOk = item.conclusion === 'success'
      const isFail = item.conclusion === 'failure' || item.conclusion === 'timed_out'
      const Icon = isOk ? CheckCircle2 : isFail ? XCircle : Clock
      const color = isOk ? 'var(--cs-ok)' : isFail ? 'var(--cs-danger)' : 'var(--cs-warn)'
      return (
        <span
          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize"
          style={{ borderColor: `${color}55`, background: `${color}18`, color }}
        >
          <Icon size={12} />
          {label.replace(/_/g, ' ')}
        </span>
      )
    }
    const isOpen = item.state !== 'closed'
    const color = item.draft ? 'var(--cs-ink-muted)' : isOpen ? 'var(--cs-ok)' : 'var(--cs-warn)'
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize"
        style={{ borderColor: `${color}55`, background: `${color}18`, color }}
      >
        {item.draft ? 'Draft' : isOpen ? 'Open' : 'Closed'}
      </span>
    )
  }

  return (
    <div className="space-y-5">
      <div className="cs-panel">
        <div className="cs-panel-header flex-wrap gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-lg font-semibold tracking-tight text-[var(--cs-ink)]">
              {meta.title}
            </h1>
            {coords && (
              <span className="text-xs text-[var(--cs-ink-muted)] truncate">
                {coords.owner}/{coords.repo}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1 rounded-full border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] p-1">
              {tabs.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onNavigate(id)}
                  aria-current={kind === id ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
                    kind === id
                      ? 'bg-[var(--cs-accent-tint)] text-[var(--cs-ink)] border border-[var(--cs-accent-border)]'
                      : 'text-[var(--cs-ink-muted)] hover:text-[var(--cs-ink)] border border-transparent'
                  }`}
                >
                  <Icon size={13} />
                  {label}
                </button>
              ))}
            </div>
            <button
              className="cs-button"
              onClick={() => void load()}
              disabled={loading || !repoPath}
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
            {githubBaseUrl && (
              <a
                className="cs-button"
                href={githubBaseUrl + meta.urlSuffix}
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub <ExternalLink size={13} />
              </a>
            )}
          </div>
        </div>

        {kind !== 'actions' && (
          <div className="flex items-center gap-2 border-b border-[var(--cs-border)] px-5 py-2.5">
            {(['all', 'open', 'closed'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStateFilter(s)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition cursor-pointer ${
                  stateFilter === s
                    ? 'bg-[var(--cs-accent-tint)] text-[var(--cs-ink)]'
                    : 'text-[var(--cs-ink-muted)] hover:text-[var(--cs-ink)]'
                }`}
              >
                {s}
              </button>
            ))}
            <span className="ml-auto text-xs text-[var(--cs-ink-muted)]">
              {filtered.length} {filtered.length === 1 ? 'item' : 'items'}
            </span>
          </div>
        )}

        {!repoPath ? (
          <div className="cs-list-empty">
            <AlertCircle size={16} />
            <span>Import or connect a GitHub repository to view live {meta.title.toLowerCase()} inside CodeSentra.</span>
            <button className="cs-button cs-primary" onClick={() => onNavigate('import-project')}>
              Import project
            </button>
          </div>
        ) : loading ? (
          <div className="cs-list-empty">
            <Loader2 size={16} className="animate-spin text-amber-400" />
            <span>Loading {meta.title.toLowerCase()} from GitHub…</span>
          </div>
        ) : error ? (
          <div className="cs-list-empty">
            <AlertCircle size={16} className="text-red-400" />
            <span>{error}</span>
            <button className="cs-button" onClick={() => void load()}>Try again</button>
          </div>
        ) : !filtered.length ? (
          <div className="cs-list-empty">
            <span>{query ? 'No matching entries.' : meta.empty}</span>
          </div>
        ) : (
          <div className="divide-y divide-[var(--cs-border-subtle)]">
            {filtered.map((item, idx) => (
              <div
                key={item.id ?? item.number ?? idx}
                className="flex flex-col gap-2 px-5 py-3.5 transition hover:bg-[var(--cs-hover)] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    {statusBadge(item)}
                    <span className="text-sm font-medium text-[var(--cs-ink)] break-words">
                      {item.title}
                    </span>
                    {item.number != null && (
                      <span className="text-xs font-mono text-[var(--cs-ink-muted)]">#{item.number}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 flex-wrap text-xs text-[var(--cs-ink-muted)]">
                    {item.author && <span>@{item.author}</span>}
                    {item.updatedAt && <span>{formatDate(item.updatedAt)}</span>}
                    {kind === 'pulls' && item.baseRef && item.headRef && (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--cs-ink-muted)]">
                        <GitBranch size={11} className="text-amber-400" />
                        {item.headRef} → {item.baseRef}
                      </span>
                    )}
                    {kind === 'actions' && item.branch && (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--cs-ink-muted)]">
                        <GitBranch size={11} className="text-amber-400" />
                        {item.branch}
                        {item.target ? ` · ${item.target.slice(0, 7)}` : ''}
                      </span>
                    )}
                    {kind === 'issues' && item.labels?.map((lbl) => (
                      <span
                        key={lbl}
                        className="rounded-full border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] px-2 py-0.5 text-[11px] text-[var(--cs-ink-secondary)]"
                      >
                        {lbl}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {kind === 'pulls' && item.base && item.target && (
                    <button
                      className="cs-button"
                      onClick={() => void loadPrDiff(item)}
                    >
                      Inspect diff
                    </button>
                  )}
                  {item.htmlUrl && (
                    <a
                      className="cs-button"
                      href={item.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${item.title} on GitHub`}
                    >
                      <ExternalLink size={13} />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {kind === 'pulls' && selectedPr && (
        <div className="cs-panel">
          <div className="cs-panel-header flex-wrap gap-2">
            <div>
              <GitPullRequest size={15} />
              <strong>
                PR #{selectedPr.number} · {selectedPr.title}
              </strong>
              {mergeStatus && (
                <span
                  className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize"
                  style={{
                    borderColor: mergeStatus.merged
                      ? 'rgba(168,85,247,0.45)'
                      : mergeStatus.mergeableState === 'dirty'
                        ? 'rgba(239,68,68,0.5)'
                        : mergeStatus.mergeableState === 'clean'
                          ? 'rgba(34,197,94,0.45)'
                          : 'rgba(245,158,11,0.45)',
                    background: mergeStatus.merged
                      ? 'rgba(168,85,247,0.12)'
                      : mergeStatus.mergeableState === 'dirty'
                        ? 'rgba(239,68,68,0.12)'
                        : mergeStatus.mergeableState === 'clean'
                          ? 'rgba(34,197,94,0.12)'
                          : 'rgba(245,158,11,0.12)',
                    color: mergeStatus.merged
                      ? '#6b21a8'
                      : mergeStatus.mergeableState === 'dirty'
                        ? 'var(--cs-danger)'
                        : mergeStatus.mergeableState === 'clean'
                          ? 'var(--cs-ok)'
                          : 'var(--cs-warn)',
                  }}
                >
                  {mergeStatus.merged
                    ? 'Merged'
                    : mergeStatus.mergeableState === 'dirty'
                      ? 'Merge conflict'
                      : mergeStatus.mergeableState === 'clean'
                        ? 'Clean · Ready to merge'
                        : mergeStatus.mergeableState.replace(/_/g, ' ')}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button className="cs-button cs-primary" onClick={() => onNavigate('code-comparison')}>
                Open review workspace
              </button>
              <button className="cs-button" onClick={() => { setSelectedPr(null); setPatches(null) }}>
                Close
              </button>
            </div>
          </div>
          {diffLoading ? (
            <div className="cs-list-empty">
              <Loader2 size={15} className="animate-spin text-amber-400" />
              <span>Loading PR diff…</span>
            </div>
          ) : diffError ? (
            <div className="cs-list-empty">
              <AlertCircle size={15} className="text-red-400" />
              <span>{diffError}</span>
            </div>
          ) : patches && patches.length ? (
            <div className="divide-y divide-[var(--cs-border-subtle)]">
              {patches.map((row) => (
                <details key={row.path} className="group">
                  <summary className="cursor-pointer px-5 py-3 text-xs font-mono text-[var(--cs-ink)] hover:bg-[var(--cs-hover)]">
                    {row.path}
                  </summary>
                  <pre className="cs-code-preview">
                    {row.patch
                      ? row.patch.split('\n').map((line, i) => (
                          <div
                            key={i}
                            style={{
                              color: line.startsWith('+')
                                ? 'var(--cs-ok)'
                                : line.startsWith('-')
                                  ? 'var(--cs-danger)'
                                  : line.startsWith('@@')
                                    ? 'var(--cs-warn)'
                                    : 'inherit',
                            }}
                          >
                            {line}
                          </div>
                        ))
                      : 'Patch unavailable (binary or omitted by GitHub).'}
                  </pre>
                </details>
              ))}
            </div>
          ) : (
            <div className="cs-list-empty">No file patches returned for this pull request.</div>
          )}
        </div>
      )}

      {kind === 'actions' && <AutomationStatusCard />}
    </div>
  )
}
