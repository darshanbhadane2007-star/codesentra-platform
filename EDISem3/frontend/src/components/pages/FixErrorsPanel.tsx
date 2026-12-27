import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  Loader2,
  Play,
  Wrench,
  X,
} from 'lucide-react'
import { apiRequest } from '../../services/backend'
import { ShinyButton } from '../ui/shiny-button'

interface Diagnostic {
  path: string
  line: number
  severity: 'error' | 'warning' | 'info'
  message: string
}

interface FixFile {
  path: string
  sha: string
  original: string
  proposed: string
  summary: string
  changed: boolean
  diagnostics: Diagnostic[]
}

interface FixPlanResponse {
  mode: 'ai' | 'static'
  provider: string | null
  branch: string
  runId: number | null
  failedSteps: string[]
  diagnostics: Diagnostic[]
  files: FixFile[]
  note: string
}

interface CommitResult {
  branch: string
  baseBranch: string
  createdBranch: boolean
  committed: Array<{ path: string; commitSha: string; htmlUrl: string }>
  compareUrl: string
  dispatched: boolean
  actionsUrl?: string | null
  dispatchError?: string | null
}

interface Props {
  repoPath: string
  branch: string
  runId?: number
  workflowFile: string
  selectedFiles: string[]
  onCommitted: (result: CommitResult) => void
  onClose: () => void
}

function buildLineDiff(before: string, after: string) {
  const a = before.split('\n')
  const b = after.split('\n')
  const rows: Array<{ kind: 'ctx' | 'del' | 'add'; oldNo?: number; newNo?: number; text: string }> = []
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      rows.push({ kind: 'ctx', oldNo: i + 1, newNo: j + 1, text: a[i] })
      i++
      j++
    } else if (j < b.length && (i >= a.length || a[i] !== b[j + 1])) {
      if (i < a.length) {
        rows.push({ kind: 'del', oldNo: i + 1, text: a[i] })
        i++
      }
      if (j < b.length) {
        rows.push({ kind: 'add', newNo: j + 1, text: b[j] })
        j++
      }
    } else if (i < a.length) {
      rows.push({ kind: 'del', oldNo: i + 1, text: a[i] })
      i++
    }
    if (rows.length >= 600) break
  }
  return rows
}

export function FixErrorsPanel({
  repoPath,
  branch,
  runId,
  workflowFile,
  selectedFiles,
  onCommitted,
  onClose,
}: Props) {
  const panelRef = useRef<HTMLElement>(null)
  const startedRef = useRef(false)
  const [loadingPlan, setLoadingPlan] = useState(false)
  const [plan, setPlan] = useState<FixPlanResponse | null>(null)
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [activePath, setActivePath] = useState('')
  const [view, setView] = useState<'diff' | 'edit'>('diff')
  const [createBranch, setCreateBranch] = useState(true)
  const [rerun, setRerun] = useState(true)
  const [message, setMessage] = useState('fix: resolve test and static check errors via CodeSentra')
  const [committing, setCommitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<CommitResult | null>(null)

  const analyze = useCallback(async () => {
    setLoadingPlan(true)
    setError(null)
    setResult(null)
    try {
      const filesToInspect = [...selectedFiles]
      if (workflowFile) filesToInspect.push(`.github/workflows/${workflowFile}`)
      if (filesToInspect.length === 0) {
        setError('No ML-selected test files or workflow file found for this repository yet. Select tests in Test plan or install the workflow first.')
        setLoadingPlan(false)
        return
      }
      const res = await apiRequest<FixPlanResponse>(`${repoPath}/auto-fix/plan`, {
        method: 'POST',
        body: JSON.stringify({
          branch: branch || 'main',
          runId: runId ?? null,
          selectedFiles: filesToInspect,
        }),
      })
      setPlan(res)
      const nextEdits: Record<string, string> = {}
      for (const f of res.files) nextEdits[f.path] = f.proposed
      setEdits(nextEdits)
      setActivePath(res.files.find((f) => f.changed)?.path || res.files[0]?.path || '')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to inspect files for errors.')
    } finally {
      setLoadingPlan(false)
    }
  }, [branch, repoPath, runId, selectedFiles, workflowFile])

  // Auto-scroll and auto-scan as soon as the user clicks "Fix errors & push"
  useEffect(() => {
    panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    if (!startedRef.current) {
      startedRef.current = true
      void analyze()
    }
  }, [analyze])

  const modifiedFiles = useMemo(() => {
    if (!plan) return []
    return plan.files.filter((f) => (edits[f.path] ?? f.original) !== f.original)
  }, [plan, edits])

  const activeFile = plan?.files.find((f) => f.path === activePath) ?? plan?.files[0] ?? null
  const activeDraft = activeFile ? edits[activeFile.path] ?? activeFile.original : ''
  const diffRows = useMemo(
    () => (activeFile ? buildLineDiff(activeFile.original, activeDraft) : []),
    [activeFile, activeDraft]
  )

  const commit = async () => {
    if (!plan) return
    if (modifiedFiles.length === 0) {
      setError('No modified files to commit yet. Switch to the Edit tab above to make a change, or click Re-scan errors.')
      return
    }
    setCommitting(true)
    setError(null)
    setResult(null)
    try {
      const res = await apiRequest<CommitResult>(`${repoPath}/auto-fix/commit`, {
        method: 'POST',
        body: JSON.stringify({
          baseBranch: plan.branch,
          targetBranch: createBranch ? null : plan.branch,
          createBranch,
          message: message.trim() || 'fix: resolve errors via CodeSentra',
          files: modifiedFiles.map((f) => ({
            path: f.path,
            sha: f.sha,
            content: edits[f.path] ?? f.proposed,
          })),
          rerunWorkflow: rerun && workflowFile ? workflowFile : null,
          selectedFiles,
        }),
      })
      setResult(res)
      onCommitted(res)
      panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to commit and push fixes.')
    } finally {
      setCommitting(false)
    }
  }

  return (
    <section ref={panelRef} className="cs-panel cs-fade-in scroll-mt-16">
      {loadingPlan && (
        <div className="cs-loading-track" aria-hidden="true">
          <div className="cs-loading-bar" />
        </div>
      )}
      <div className="cs-panel-header flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Wrench size={15} />
          <strong>Fix errors, commit &amp; re-run tests</strong>
          {plan && (
            <span className="cs-micro uppercase">
              {plan.mode === 'ai' ? `AI · ${plan.provider}` : 'Static diagnostics'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="cs-button cs-primary"
            disabled={loadingPlan}
            onClick={() => void analyze()}
          >
            {loadingPlan ? <Loader2 size={13} className="animate-spin" /> : <Wrench size={13} />}
            {loadingPlan ? 'Analyzing…' : plan ? 'Re-scan errors' : 'Scan & propose fixes'}
          </button>
          <button type="button" className="cs-button" onClick={onClose} aria-label="Close fix panel">
            <X size={13} />
          </button>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {loadingPlan && !plan && (
          <div role="status" className="flex items-center gap-2 text-[13px] text-[var(--cs-ink-secondary)]">
            <Loader2 size={14} className="animate-spin" />
            <span>Scanning failed workflow steps and ML-selected files from GitHub…</span>
          </div>
        )}

        {!plan && !loadingPlan && !error && (
          <p className="text-[13px] text-[var(--cs-ink-muted)]">
            Fetches the real ML-selected test files ({selectedFiles.length}) and latest failed workflow steps from GitHub, runs syntax and static diagnostics (plus AI patch generation when an API key is configured on the server), lets you review the exact diff, commits safely to GitHub, and re-runs tests.
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-[6px] border border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] px-3 py-2 text-[12.5px] text-[var(--cs-danger)]"
          >
            <AlertCircle size={14} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div
            role="status"
            className="rounded-[6px] border border-[var(--cs-ok-border)] bg-[var(--cs-ok-bg)] p-3 text-[12.5px] text-[var(--cs-ok)] space-y-1.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <CheckCircle2 size={14} />
                Committed {result.committed.length} file(s) to <code>{result.branch}</code>
                {result.dispatched ? ' and dispatched test re-run.' : '.'}
              </span>
              <a
                href={result.compareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 underline font-medium"
              >
                {result.createdBranch ? 'Open PR / Compare' : 'View commits'} <ExternalLink size={12} />
              </a>
            </div>
            {result.dispatchError && (
              <div className="text-[var(--cs-warn)]">{result.dispatchError}</div>
            )}
          </div>
        )}

        {plan && (
          <>
            <div className="text-[12.5px] text-[var(--cs-ink-secondary)] rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] px-3 py-2">
              {plan.note}
              {plan.failedSteps.length > 0 && (
                <div className="mt-1.5 text-[12px] text-[var(--cs-danger)]">
                  Failed step(s): {plan.failedSteps.join(' · ')}
                </div>
              )}
            </div>

            {plan.diagnostics.length > 0 && (
              <div className="cs-table-wrap">
                <table className="cs-table">
                  <thead>
                    <tr>
                      <th>File</th>
                      <th>Line</th>
                      <th>Severity</th>
                      <th>Finding</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plan.diagnostics.map((d, idx) => (
                      <tr key={`${d.path}-${d.line}-${idx}`}>
                        <td className="font-mono text-[12px]">{d.path}</td>
                        <td className="font-mono text-[12px] tabular-nums">{d.line}</td>
                        <td>
                          <span
                            className="inline-flex rounded-[4px] border px-1.5 py-0.5 text-[11px] font-medium capitalize"
                            style={{
                              borderColor: d.severity === 'error' ? 'var(--cs-danger-border)' : d.severity === 'warning' ? 'var(--cs-warn-border)' : 'var(--cs-border)',
                              background: d.severity === 'error' ? 'var(--cs-danger-bg)' : d.severity === 'warning' ? 'var(--cs-warn-bg)' : 'var(--cs-surface-subtle)',
                              color: d.severity === 'error' ? 'var(--cs-danger)' : d.severity === 'warning' ? 'var(--cs-warn)' : 'var(--cs-ink-secondary)',
                            }}
                          >
                            {d.severity}
                          </span>
                        </td>
                        <td className="text-[12.5px] text-[var(--cs-ink-secondary)]">{d.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {plan.files.length > 0 && (
              <div className="rounded-[6px] border border-[var(--cs-border)] overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] px-3 py-2">
                  <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
                    {plan.files.map((f) => {
                      const dirty = (edits[f.path] ?? f.original) !== f.original
                      const selected = activeFile?.path === f.path
                      return (
                        <button
                          key={f.path}
                          type="button"
                          onClick={() => setActivePath(f.path)}
                          className={`rounded-[4px] px-2.5 py-1 font-mono text-[11.5px] whitespace-nowrap border cursor-pointer ${
                            selected
                              ? 'bg-[var(--cs-surface)] border-[var(--cs-border-strong)] text-[var(--cs-ink)] font-medium'
                              : 'border-transparent text-[var(--cs-ink-muted)] hover:text-[var(--cs-ink)]'
                          }`}
                        >
                          {f.path.split('/').pop()}
                          {dirty ? ' •' : ''}
                        </button>
                      )
                    })}
                  </div>
                  <div className="flex items-center gap-1 rounded-[4px] border border-[var(--cs-border)] bg-[var(--cs-surface)] p-0.5 text-[11.5px]">
                    <button
                      type="button"
                      onClick={() => setView('diff')}
                      className={`rounded-[3px] px-2 py-0.5 cursor-pointer ${view === 'diff' ? 'bg-[var(--cs-ink)] text-white' : 'text-[var(--cs-ink-muted)]'}`}
                    >
                      Diff
                    </button>
                    <button
                      type="button"
                      onClick={() => setView('edit')}
                      className={`rounded-[3px] px-2 py-0.5 cursor-pointer ${view === 'edit' ? 'bg-[var(--cs-ink)] text-white' : 'text-[var(--cs-ink-muted)]'}`}
                    >
                      Edit
                    </button>
                  </div>
                </div>

                {activeFile && view === 'edit' ? (
                  <textarea
                    value={activeDraft}
                    onChange={(e) => setEdits((prev) => ({ ...prev, [activeFile.path]: e.target.value }))}
                    spellCheck={false}
                    aria-label={`Edit ${activeFile.path}`}
                    className="w-full min-h-[260px] p-3 font-mono text-[12.5px] leading-[1.6] bg-[var(--cs-surface)] text-[var(--cs-ink)] focus:outline-none"
                    style={{ fontVariantLigatures: 'none' }}
                  />
                ) : activeFile ? (
                  <div className="max-h-[300px] overflow-auto bg-[var(--cs-surface)]">
                    <table className="cs-diff-table">
                      <tbody>
                        {diffRows.map((row, idx) => (
                          <tr
                            key={idx}
                            style={{
                              background:
                                row.kind === 'add'
                                  ? 'var(--cs-diff-add-bg)'
                                  : row.kind === 'del'
                                    ? 'var(--cs-diff-del-bg)'
                                    : undefined,
                            }}
                          >
                            <td className="cs-diff-gutter w-10 border-r border-[var(--cs-border)] text-[var(--cs-ink-muted)]">
                              {row.oldNo ?? ''}
                            </td>
                            <td className="cs-diff-gutter w-10 border-r border-[var(--cs-border)] text-[var(--cs-ink-muted)]">
                              {row.newNo ?? ''}
                            </td>
                            <td
                              className="w-5 text-center select-none"
                              style={{
                                color:
                                  row.kind === 'add'
                                    ? 'var(--cs-ok)'
                                    : row.kind === 'del'
                                      ? 'var(--cs-danger)'
                                      : 'var(--cs-ink-muted)',
                              }}
                            >
                              {row.kind === 'add' ? '+' : row.kind === 'del' ? '-' : ' '}
                            </td>
                            <td className="cs-diff-code text-[var(--cs-ink)]">{row.text}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            )}

            <div className="flex flex-col gap-3 border-t border-[var(--cs-border)] pt-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12.5px]">
                <label className="space-y-1">
                  <span className="text-[var(--cs-ink-muted)] font-medium">Commit message</span>
                  <input
                    type="text"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface)] px-3 py-1.5 text-[12.5px] text-[var(--cs-ink)] focus:outline-none focus:border-[var(--cs-ink)]"
                  />
                </label>
                <div className="flex flex-wrap items-end gap-4">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--cs-ink-secondary)]">
                    <input
                      type="checkbox"
                      checked={createBranch}
                      onChange={(e) => setCreateBranch(e.target.checked)}
                      className="accent-[var(--cs-ink)]"
                    />
                    <GitBranch size={13} />
                    <span>New fix branch (safer)</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--cs-ink-secondary)]">
                    <input
                      type="checkbox"
                      checked={rerun}
                      onChange={(e) => setRerun(e.target.checked)}
                      className="accent-[var(--cs-ink)]"
                    />
                    <Play size={13} />
                    <span>Re-run tests after push</span>
                  </label>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-[6px] border border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] px-3 py-2 text-[12px] text-[var(--cs-danger)]"
                >
                  <AlertCircle size={13} className="shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] text-[var(--cs-ink-muted)] tabular-nums">
                  {modifiedFiles.length > 0 ? (
                    <>
                      {modifiedFiles.length} modified file(s) ready to commit to{' '}
                      <code className="text-[var(--cs-ink)]">{createBranch ? 'codesentra/fix-…' : plan.branch}</code>
                    </>
                  ) : (
                    <>No file changes yet — click <strong>Edit</strong> above to modify a file, or Re-scan errors.</>
                  )}
                </span>
                <ShinyButton
                  size="sm"
                  disabled={committing}
                  onClick={() => void commit()}
                >
                  {committing ? <Loader2 size={13} className="animate-spin" /> : <GitCommitHorizontal size={13} />}
                  {committing ? 'Committing…' : rerun ? 'Commit, push & re-run tests' : 'Commit & push to GitHub'}
                </ShinyButton>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  )
}
