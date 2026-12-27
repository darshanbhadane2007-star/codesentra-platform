import React, { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Archive,
  ArrowRight,
  Database,
  ExternalLink,
  FolderGit2,
  GitBranch,
  GitCommitHorizontal,
  HardDriveUpload,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react'
import type { PageId } from '../../types/analysis'
import type { UserSession } from '../../types/auth'
import type { LocalGitAnalysis, ProjectRecord, ProjectSourceType } from '../../types/project'
import { deleteProjectRecord, listProjectRecords } from '../../services/backendStore'
import { analyzeLocalRepository } from '../../services/localGit'
import { Card, Chip, PrimaryButton, SecondaryButton, SectionHeader } from '../ui/Primitives'

function GithubIcon({ className = 'w-3.5 h-3.5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
      <path d="M9 18c-4.51 2-5-2-7-2" />
    </svg>
  )
}

interface ProjectsPageProps {
  user: UserSession
  onNavigate: (page: PageId) => void
  onDeleted: (id:string)=>void
  onSelectProject: (project: ProjectRecord) => void
}

type FilterSource = 'all' | ProjectSourceType

export function ProjectsPage({ user, onNavigate, onSelectProject, onDeleted }: ProjectsPageProps) {
  const [projects, setProjects] = useState<ProjectRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [isLocalMode, setIsLocalMode] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [sourceFilter, setSourceFilter] = useState<FilterSource>('all')
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [localAnalysis, setLocalAnalysis] = useState<Record<string, LocalGitAnalysis>>({})
  const [localAnalysisError, setLocalAnalysisError] = useState<Record<string, string>>({})
  const [analyzingProjectId, setAnalyzingProjectId] = useState<string | null>(null)

  const loadProjects = async (showLoadingState = true) => {
    if (showLoadingState) setIsLoading(true)
    else setIsRefreshing(true)
    setErrorMessage(null)

    try {
      const res = await listProjectRecords(user.email)
      if (res.success) {
        setProjects(res.data)
        setIsLocalMode(res.isLocalFallback)
      } else {
        setErrorMessage(res.error || 'Failed to load projects.')
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'An unexpected error occurred while fetching projects.')
    } finally {
      setIsLoading(false)
      setIsRefreshing(false)
    }
  }

  useEffect(() => {
    loadProjects(true)
  }, [user.email])

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    if (!window.confirm('Are you sure you want to delete this imported project?')) return

    setDeletingId(id)
    try {
      const result = await deleteProjectRecord(id)
      if (!result.success) throw new Error(result.error || 'Could not delete project.')
      onDeleted(id)
      setProjects((prev) => prev.filter((p) => p.id !== id))
    } catch (err: any) {
      setErrorMessage(`Failed to delete project: ${err.message}`)
    } finally {
      setDeletingId(null)
    }
  }

  const handleAnalyzeLocal = async (event: React.MouseEvent, projectId: string) => {
    event.stopPropagation()
    setAnalyzingProjectId(projectId)
    setLocalAnalysisError((previous) => ({ ...previous, [projectId]: '' }))
    try {
      const result = await analyzeLocalRepository(projectId)
      setLocalAnalysis((previous) => ({ ...previous, [projectId]: result }))
    } catch (error) {
      setLocalAnalysisError((previous) => ({
        ...previous,
        [projectId]: error instanceof Error ? error.message : 'Local analysis failed.',
      }))
    } finally {
      setAnalyzingProjectId(null)
    }
  }

  const filteredProjects = useMemo(() => {
    return projects.filter((project) => {
      const matchesSource =
        sourceFilter === 'all' ? true : project.sourceType === sourceFilter

      const q = searchQuery.toLowerCase().trim()
      const matchesQuery =
        !q ||
        project.name.toLowerCase().includes(q) ||
        (project.description && project.description.toLowerCase().includes(q)) ||
        (project.repoUrl && project.repoUrl.toLowerCase().includes(q)) ||
        project.baseRef.toLowerCase().includes(q) ||
        project.targetRef.toLowerCase().includes(q) ||
        project.language.toLowerCase().includes(q)

      return matchesSource && matchesQuery
    })
  }, [projects, sourceFilter, searchQuery])

  const formatSourceBadge = (source: ProjectSourceType) => {
    switch (source) {
      case 'github_oauth':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] px-2 py-0.5 text-label-12-mono font-medium text-[var(--cs-ink)]">
            <GithubIcon className="h-3 w-3" />
            GitHub App
          </span>
        )
      case 'github_url':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--cs-border)] bg-[var(--cs-surface)] px-2 py-0.5 text-label-12-mono font-medium text-[var(--cs-ink)]">
            <GithubIcon className="h-3 w-3" />
            Public URL
          </span>
        )
      case 'local_upload':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[rgba(217,119,6,0.3)] bg-[var(--cs-warn-bg)] px-2 py-0.5 text-label-12-mono font-medium text-[var(--cs-warn)]">
            <Archive className="h-3 w-3" />
            ZIP Archive
          </span>
        )
      case 'local_git':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[rgba(34,160,107,0.3)] bg-[rgba(34,160,107,0.1)] px-2 py-0.5 text-label-12-mono font-medium text-[var(--cs-ok)]">
            <FolderGit2 className="h-3 w-3" />
            Local Git
          </span>
        )
    }
  }

  const formatStatusBadge = (status: ProjectRecord['status']) => {
    switch (status) {
      case 'ready':
      case 'analyzed':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[rgba(34,160,107,0.3)] bg-[rgba(34,160,107,0.1)] px-2 py-0.5 text-label-12-mono font-medium text-[var(--cs-ok)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--cs-ok-dot)]" />
            Ready
          </span>
        )
      case 'uploading':
      case 'parsing':
      case 'pending':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] px-2 py-0.5 text-label-12-mono font-medium text-[var(--cs-ink)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--cs-btn-primary-bg)]" />
            Processing
          </span>
        )
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[rgba(229,72,77,0.3)] bg-[rgba(229,72,77,0.1)] px-2 py-0.5 text-label-12-mono font-medium text-[var(--cs-danger)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--cs-danger-dot)]" />
            Failed
          </span>
        )
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col gap-3 border-b border-[var(--cs-border)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[var(--cs-ink)]">Repositories</h1>
          <p className="mt-0.5 text-[14px] text-[var(--cs-ink-muted)]">
            Connected GitHub repositories and local archives ({projects.length} total).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SecondaryButton size="sm" onClick={() => loadProjects(false)} disabled={isRefreshing || isLoading}>
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            Refresh
          </SecondaryButton>
          <PrimaryButton size="sm" onClick={() => onNavigate('import-project')}>
            <Plus className="h-3.5 w-3.5" />
            Import repository
          </PrimaryButton>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center">
        {/* Source Filter Tabs */}
        <div className="inline-flex max-w-full overflow-x-auto rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] p-0.5 text-button-12 font-medium">
          {(
            [
              { id: 'all', label: 'All projects' },
              { id: 'github_url', label: 'Public URL' },
              { id: 'github_oauth', label: 'GitHub' },
              { id: 'local_upload', label: 'ZIP archive' },
              { id: 'local_git', label: 'Local Git' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSourceFilter(tab.id)}
              className={`rounded-[4px] px-3 py-1 transition-colors cursor-pointer ${
                sourceFilter === tab.id
                  ? 'bg-[var(--cs-hover)] text-[var(--cs-ink)]'
                  : 'text-[var(--cs-ink-muted)] hover:text-[var(--cs-ink)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative min-w-[240px] sm:w-64">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--cs-ink-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search repositories or branches..."
            className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] pl-8 pr-2.5 py-1 text-copy-13 text-[var(--cs-ink)] placeholder:text-[var(--cs-ink-muted)] focus:border-[var(--cs-accent-border)] focus:outline-none transition-colors"
          />
        </div>
      </div>

      {/* Error state */}
      {errorMessage && (
        <div className="flex items-center gap-2.5 rounded-[6px] border border-[var(--cs-danger-border)]/30 bg-[rgba(229,72,77,0.1)] p-3 text-copy-13 text-[var(--cs-danger)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Loading state */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 space-y-3">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--cs-ink)]" />
          <div className="text-copy-14 text-[var(--cs-ink-muted)]">Loading imported projects...</div>
        </div>
      ) : filteredProjects.length === 0 ? (
        /* Empty State */
        <Card padded="lg" className="border-dashed border-[var(--cs-border)] text-center space-y-5 py-14">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--cs-surface)] text-[var(--cs-ink-muted)] border border-[var(--cs-border)]">
            <FolderGit2 className="h-6 w-6 text-[var(--cs-ink)]" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="text-heading-16 text-[var(--cs-ink)]">
              {searchQuery || sourceFilter !== 'all' ? 'No matching projects found' : 'No projects imported yet'}
            </h3>
            <p className="text-copy-14 text-[var(--cs-ink-muted)]">
              {searchQuery || sourceFilter !== 'all'
                ? 'Try adjusting your search query or switching the source filter.'
                : 'Import a GitHub repository via public URL, connect your GitHub account, or upload local ZIP archives to begin regression testing.'}
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            {searchQuery || sourceFilter !== 'all' ? (
              <SecondaryButton
                size="sm"
                onClick={() => {
                  setSearchQuery('')
                  setSourceFilter('all')
                }}
              >
                Clear Filters
              </SecondaryButton>
            ) : (
              <PrimaryButton size="sm" onClick={() => onNavigate('import-project')}>
                <Plus className="h-3.5 w-3.5" />
                Import repository
              </PrimaryButton>
            )}
          </div>
        </Card>
      ) : (
        /* 21st.dev Obsidian Dark Repository List */
        <div className="rounded-[8px] border border-[var(--cs-border)] bg-[var(--cs-surface)] divide-y divide-[var(--cs-border-subtle)] overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
          {filteredProjects.map((project) => (
            <div
              key={project.id}
              onClick={(event) => project.sourceType === 'local_git' ? handleAnalyzeLocal(event, project.id) : onSelectProject(project)}
              className="group flex flex-col gap-3 px-4 py-4 hover:bg-[var(--cs-hover)] transition-colors cursor-pointer sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[15px] font-semibold text-[var(--cs-ink)] group-hover:text-[var(--cs-ink)] group-hover:underline truncate max-w-full">
                    {project.name}
                  </span>
                  {formatSourceBadge(project.sourceType)}
                  {formatStatusBadge(project.status)}
                </div>

                {project.description ? (
                  <p className="text-[13px] text-[var(--cs-ink-muted)] line-clamp-1 max-w-2xl">
                    {project.description}
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] font-mono text-[var(--cs-ink-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[var(--cs-ink-muted)]" />
                    {project.language || 'Codebase'}
                    {project.filesCount > 0 ? ` · ${project.filesCount} files` : ''}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <GitBranch className="h-3 w-3" />
                    <span className="text-[var(--cs-ink)]">{project.baseRef || 'main'}</span>
                    <span>→</span>
                    <span className="text-[var(--cs-ok)]">{project.targetRef || 'HEAD'}</span>
                  </span>
                  {project.repoUrl && (
                    <a
                      href={project.repoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 text-[var(--cs-ink-muted)] hover:text-[var(--cs-ink)] hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" />
                      {project.repoUrl.replace(/^https?:\/\/github\.com\//, '')}
                    </a>
                  )}
                </div>

                {project.sourceType === 'local_git' && (
                  <div className="pt-1 space-y-2" onClick={(event) => event.stopPropagation()}>
                    <button
                      type="button"
                      onClick={(event) => handleAnalyzeLocal(event, project.id)}
                      disabled={analyzingProjectId === project.id}
                      className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] px-2.5 py-1 text-[12px] text-[var(--cs-ink)] hover:border-[var(--cs-border-strong)] disabled:opacity-60"
                    >
                      {analyzingProjectId === project.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                      Refresh local analysis
                    </button>
                    {localAnalysisError[project.id] && (
                      <p className="text-[12px] text-[var(--cs-danger)]">{localAnalysisError[project.id]}</p>
                    )}
                    {localAnalysis[project.id] && (
                      <div className="rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] p-2.5 text-[12px] text-[var(--cs-ink-muted)]">
                        <div className="font-mono text-[var(--cs-ink)]">
                          {localAnalysis[project.id].summary.changedFiles} changed files · {localAnalysis[project.id].summary.impactedTestFiles} test-file matches
                        </div>
                        <div className="mt-1 max-h-24 space-y-1 overflow-y-auto">
                          {localAnalysis[project.id].testCandidates.slice(0, 4).map((candidate) => (
                            <div key={candidate.testId} className="truncate">
                              <code>{candidate.testId}</code>
                              <span className="ml-2 text-[var(--cs-ink-muted)]">{candidate.impactType === 'direct_import' ? 'direct import' : 'path match'}</span>
                            </div>
                          ))}
                          {localAnalysis[project.id].testCandidates.length === 0 && <div>No static test matches found.</div>}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] px-3 py-1.5 text-[12px] font-medium text-[var(--cs-ink)] group-hover:border-[var(--cs-border-strong)]">
                  <span>{project.sourceType === 'local_git' ? 'Analyze' : 'Open'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
                <button
                  type="button"
                  onClick={(e) => handleDelete(e, project.id)}
                  disabled={deletingId === project.id}
                  aria-label={`Delete ${project.name}`}
                  className="p-1.5 rounded-[6px] border border-transparent text-[var(--cs-ink-muted)] hover:text-[var(--cs-danger)] hover:border-[var(--cs-danger-border)]/30 hover:bg-[rgba(229,72,77,0.08)] transition-colors cursor-pointer"
                  title="Delete project"
                >
                  {deletingId === project.id ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[var(--cs-danger)]" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

