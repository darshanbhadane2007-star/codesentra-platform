import { BorderBeam } from '@/components/ui/border-beam'
import React, { useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  FolderGit2,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Globe,
  HardDriveUpload,
  Info,
  Layers,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  UploadCloud,
  X,
} from 'lucide-react'
import type { PageId } from '../../types/analysis'
import type { UserSession } from '../../types/auth'
import type {
  GitHubBranch,
  GitHubCommit,
  GitHubRepository,
  LocalProjectUploadState,
  LocalGitAnalysis,
  ProjectRecord,
} from '../../types/project'
import {
  analyzeGitHubRepository,
  disconnectGitHubOAuth,
  fetchBackendGitHubBranches,
  fetchBackendGitHubRepos,
  fetchPublicRepository,
  fetchRepositoryBranches,
  fetchRepositoryCommits,
  getGitHubOAuthStatus,
  parseGitHubUrl,
  startGitHubOAuth,
} from '../../services/githubService'
import { ApiError } from '../../services/backend'
import { saveProjectRecord, uploadProjectArchive } from '../../services/backendStore'
import { analyzeLocalRepository, registerLocalRepository } from '../../services/localGit'
import { Card, Chip, PrimaryButton, SecondaryButton, SectionHeader } from '../ui/Primitives'
import { GitHubLogo } from '../ui/BrandLogos'

function GithubIcon({ className = 'w-4 h-4' }: { className?: string }) {
  const px = className.includes('3.5') ? 14 : className.includes('5') ? 20 : className.includes('6') ? 24 : 16
  return <GitHubLogo size={px} variant="dark" className={className} />
}

interface ImportProjectPageProps {
  user: UserSession
  initialTab?: ImportTab
  onNavigate: (page: PageId) => void
  onProjectImported: (project: ProjectRecord) => void
  onGitHubStatusChange?: () => void
}

type ImportTab = 'github_connect' | 'github_url' | 'local_upload' | 'local_git'
type VisibilityFilter = 'all' | 'public' | 'private'
const IMPORT_STAGES = [
  { id: 'connecting', label: 'Connecting' },
  { id: 'fetching', label: 'Fetching repository' },
  { id: 'indexing', label: 'Indexing code' },
  { id: 'dependencies', label: 'Discovering dependencies' },
  { id: 'preparing', label: 'Preparing analysis' },
] as const

export function ImportProjectPage({
  user,
  initialTab = 'github_connect',
  onNavigate,
  onProjectImported,
  onGitHubStatusChange,
}: ImportProjectPageProps) {
  const [activeTab, setActiveTab] = useState<ImportTab>(initialTab)
  const [successProject, setSuccessProject] = useState<ProjectRecord | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [importStageIdx, setImportStageIdx] = useState<number | null>(null)
  const [generalError, setGeneralError] = useState<string | null>(null)

  // --------------------------------------------------------------------------
  // TAB 1: GitHub Connect State
  // --------------------------------------------------------------------------
  useEffect(() => { localStorage.removeItem('s7.github_token') }, [])
  const [oauthLogin, setOauthLogin] = useState<string | null>(null)
  const [isConnected, setIsConnected] = useState(false)
  const [reconnectRequired, setReconnectRequired] = useState(false)
  const [authorizationAvailable, setAuthorizationAvailable] = useState<boolean | null>(null)
  const [userRepos, setUserRepos] = useState<GitHubRepository[]>([])
  const [repoSearchQuery, setRepoSearchQuery] = useState('')
  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>('all')
  const [visibleRepoCount, setVisibleRepoCount] = useState(15)
  const [isLoadingRepos, setIsLoadingRepos] = useState(false)
  const [selectedRepo, setSelectedRepo] = useState<GitHubRepository | null>(null)
  const [connectBranches, setConnectBranches] = useState<GitHubBranch[]>([])
  const [connectBaseBranch, setConnectBaseBranch] = useState('main')
  const [connectTargetBranch, setConnectTargetBranch] = useState('')
  const [connectError, setConnectError] = useState<string | null>(null)

  // --------------------------------------------------------------------------
  // TAB 2: Public GitHub URL State
  // --------------------------------------------------------------------------
  const [publicUrlInput, setPublicUrlInput] = useState('')
  const [isFetchingUrlRepo, setIsFetchingUrlRepo] = useState(false)
  const [urlRepoData, setUrlRepoData] = useState<GitHubRepository | null>(null)
  const [urlBranches, setUrlBranches] = useState<GitHubBranch[]>([])
  const [urlCommits, setUrlCommits] = useState<GitHubCommit[]>([])
  const [urlBaseRef, setUrlBaseRef] = useState('main')
  const [urlTargetRef, setUrlTargetRef] = useState('')
  const [urlError, setUrlError] = useState<string | null>(null)

  // --------------------------------------------------------------------------
  // TAB 3: Local Upload State
  // --------------------------------------------------------------------------
  const [uploadState, setUploadState] = useState<LocalProjectUploadState>({
    baselineFile: null,
    targetFile: null,
    baselineProgress: 0,
    targetProgress: 0,
    status: 'idle',
  })
  const [localProjectName, setLocalProjectName] = useState('')
  const [localProjectLang, setLocalProjectLang] = useState('TypeScript')
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [localRepositoryPath, setLocalRepositoryPath] = useState('')
  const [localBaseRef, setLocalBaseRef] = useState('HEAD~1')
  const [localTargetRef, setLocalTargetRef] = useState('WORKTREE')
  const [localGitError, setLocalGitError] = useState<string | null>(null)
  const [localGitAnalysis, setLocalGitAnalysis] = useState<LocalGitAnalysis | null>(null)

  // A GitHub connection belongs to the account, not the browser session.
  useEffect(() => {
    let active = true
    const init = async () => {
      try {
        const status = await getGitHubOAuthStatus()
        if (!active) return
        setAuthorizationAvailable(status.authorizationAvailable)
        setReconnectRequired(Boolean(status.reconnectRequired))
        if (status.connected && !status.reconnectRequired) {
          setActiveTab(initialTab === 'github_url' ? 'github_url' : 'github_connect')
          setOauthLogin(status.login || 'GitHub User')
          setIsConnected(true)
          setIsLoadingRepos(true)
          try {
            const repos = await fetchBackendGitHubRepos()
            if (active) setUserRepos(repos)
          } catch (err: any) {
            if (active) handleConnectionError(err)
          } finally {
            if (active) setIsLoadingRepos(false)
          }
        } else {
          setOauthLogin(status.login || null)
          setIsConnected(false)
        }
      } catch (err: any) {
        if (active) setConnectError(err?.message || 'Could not check GitHub connection. Refresh to retry.')
      }
    }
    init()
    return () => { active = false }
  }, [user.email])

  function handleConnectionError(err: any) {
    if (err instanceof ApiError && err.status === 409) {
      setIsConnected(false)
      setOauthLogin(null)
      setUserRepos([])
      setSelectedRepo(null)
      setConnectBranches([])
    }
    setConnectError(err?.message || 'Failed to load GitHub repositories.')
  }

  const loadUserRepositories = async () => {
    setIsLoadingRepos(true)
    setConnectError(null)
    try {
      setUserRepos(await fetchBackendGitHubRepos())
    } catch (err: any) {
      handleConnectionError(err)
    } finally {
      setIsLoadingRepos(false)
    }
  }

  const handleStartOAuth = async () => {
    if (!authorizationAvailable) return
    setConnectError(null)
    try {
      await startGitHubOAuth()
    } catch (err: any) {
      handleConnectionError(err)
    }
  }

  const handleDisconnectGitHub = async () => {
    try {
      await disconnectGitHubOAuth()
      setOauthLogin(null)
      setIsConnected(false)
      setReconnectRequired(false)
      setUserRepos([])
      setSelectedRepo(null)
      setConnectBranches([])
      setConnectError(null)
      onGitHubStatusChange?.()
    } catch (err: any) {
      setConnectError(err?.message || 'Could not disconnect GitHub. Retry.')
    }
  }

  const handleSelectConnectRepo = async (repo: GitHubRepository) => {
    setSelectedRepo(repo)
    setConnectBaseBranch(repo.defaultBranch || 'main')
    setConnectTargetBranch('')
    setConnectBranches([])
    try {
      const branches = await fetchBackendGitHubBranches(repo.owner.login, repo.name)
      setConnectBranches(branches)
      const other = branches.find((b) => b.name !== repo.defaultBranch)
      if (other) setConnectTargetBranch(other.name)
    } catch (err: any) {
      handleConnectionError(err)
    }
  }

  // Fetch Public GitHub URL
  const handleInspectPublicUrl = async () => {
    setUrlError(null)
    const parsed = parseGitHubUrl(publicUrlInput)
    if (!parsed) {
      setUrlError('Please enter a valid GitHub repository URL (e.g. https://github.com/owner/repository).')
      return
    }

    setIsFetchingUrlRepo(true)
    const repoRes = await fetchPublicRepository(parsed.owner, parsed.repo)
    setIsFetchingUrlRepo(false)

    if (!repoRes.success || !repoRes.data) {
      setUrlError(repoRes.error || 'Unable to inspect repository. Ensure it is public.')
      setUrlRepoData(null)
      return
    }

    const repo = repoRes.data
    setUrlRepoData(repo)
    setUrlBaseRef(repo.defaultBranch || 'main')
    setUrlTargetRef(repo.defaultBranch || 'main')

    // Fetch branches and recent commits in parallel
    const [branchesRes, commitsRes] = await Promise.all([
      fetchRepositoryBranches(parsed.owner, parsed.repo),
      fetchRepositoryCommits(parsed.owner, parsed.repo, undefined),
    ])

    if (branchesRes.success && branchesRes.data) {
      setUrlBranches(branchesRes.data)

    }
    if (commitsRes.success && commitsRes.data) {
      setUrlCommits(commitsRes.data)
    }
  }

  // Handle Tab 1 Import Submission (runs real backend clone + git diff + ML predictions)
  const handleSubmitConnectImport = async () => {
    if (!selectedRepo) return
    setIsSubmitting(true)
    setImportStageIdx(0)
    setGeneralError(null)

    const targetBranch = connectTargetBranch || selectedRepo.defaultBranch
    let analysis: any = undefined
    try {
      setImportStageIdx(1)
      const analyzePromise = analyzeGitHubRepository(
        selectedRepo.owner.login,
        selectedRepo.name,
        connectBaseBranch,
        targetBranch
      )
      setImportStageIdx(2)
      analysis = await analyzePromise
      setImportStageIdx(3)
    } catch (err: any) {
      setIsSubmitting(false)
      setImportStageIdx(null)
      setGeneralError(err?.message || 'Failed to analyze GitHub repository.')
      return
    }

    setImportStageIdx(4)
    const result = await saveProjectRecord({
      userId: user.email || 'guest',
      name: selectedRepo.name,
      description: selectedRepo.description || `Imported from ${selectedRepo.fullName}`,
      sourceType: 'github_oauth',
      repoUrl: selectedRepo.htmlUrl,
      defaultBranch: selectedRepo.defaultBranch,
      baseRef: connectBaseBranch,
      targetRef: targetBranch,
      language: selectedRepo.language || 'TypeScript',
      status: 'ready',
      filesCount: analysis?.changedFilesCount ?? Math.max(12, Math.round(selectedRepo.sizeKb / 18)),
      metadata: {
        githubOwner: selectedRepo.owner.login,
        githubRepo: selectedRepo.name,
        stars: selectedRepo.stargazersCount,
        commitSha: analysis?.resolvedTarget?.slice(0, 7) || connectBranches.find((b) => b.name === targetBranch)?.commitSha,
        analysis,
      },
    })

    setIsSubmitting(false)
    if (result.success && result.data) {
      setImportStageIdx(IMPORT_STAGES.length)
      setSuccessProject(result.data)
      onProjectImported(result.data)
    } else {
      setImportStageIdx(null)
      setGeneralError(result.error || 'Failed to save project record.')
    }
  }

  // Handle Tab 2 Import Submission (runs real backend clone + git diff + ML predictions)
  const handleSubmitUrlImport = async () => {
    if (!urlRepoData) return
    setIsSubmitting(true)
    setGeneralError(null)

    const targetRef = urlTargetRef || urlBaseRef
    let analysis: any = undefined
    try {
      analysis = await analyzeGitHubRepository(
        urlRepoData.owner.login,
        urlRepoData.name,
        urlBaseRef,
        targetRef
      )
    } catch (err: any) {
      setIsSubmitting(false)
      setGeneralError(err?.message || 'Failed to analyze GitHub repository.')
      return
    }

    const result = await saveProjectRecord({
      userId: user.email || 'guest',
      name: urlRepoData.name,
      description: urlRepoData.description || `Public repository ${urlRepoData.fullName}`,
      sourceType: 'github_url',
      repoUrl: urlRepoData.htmlUrl,
      defaultBranch: urlRepoData.defaultBranch,
      baseRef: urlBaseRef,
      targetRef,
      language: urlRepoData.language || 'TypeScript',
      status: 'ready',
      filesCount: analysis?.changedFilesCount ?? Math.max(15, Math.round(urlRepoData.sizeKb / 22)),
      metadata: {
        githubOwner: urlRepoData.owner.login,
        githubRepo: urlRepoData.name,
        stars: urlRepoData.stargazersCount,
        commitSha: analysis?.resolvedTarget?.slice(0, 7) || urlBranches.find((b) => b.name === urlTargetRef)?.commitSha || urlCommits[0]?.sha,
        analysis,
      },
    })

    setIsSubmitting(false)
    if (result.success && result.data) {
      setSuccessProject(result.data)
      onProjectImported(result.data)
    } else {
      setGeneralError(result.error || 'Failed to import public GitHub repository.')
    }
  }

  // Handle Tab 3 File Selection & Validation
  const validateZipFile = (file: File): string | null => {
    const validExtensions = ['.zip', '.tar.gz', '.tgz']
    const hasValidExt = validExtensions.some((ext) => file.name.toLowerCase().endsWith(ext))
    if (!hasValidExt) {
      return `Invalid file format (${file.name}). Please provide a .zip or .tar.gz archive.`
    }
    const maxBytes = 3 * 1000 * 1000 // Matches cloud MAX_ARCHIVE_BYTES (Vercel 4.5 MB limit)
    if (file.size > maxBytes) {
      return `File too large (${(file.size / (1024 * 1024)).toFixed(2)} MB). Cloud archive uploads are limited to 3 MB due to Vercel serverless limits — use "GitHub Connect" or "Public GitHub URL" to analyze full repositories like this one.`
    }
    return null
  }

  const handleFileDrop = (e: React.DragEvent<HTMLDivElement>, variant: 'baseline' | 'target') => {
    e.preventDefault()
    setUploadError(null)
    const file = e.dataTransfer.files[0]
    if (!file) return

    const err = validateZipFile(file)
    if (err) {
      setUploadError(err)
      return
    }

    if (variant === 'baseline') {
      setUploadState((s) => ({ ...s, baselineFile: file, baselineProgress: 100 }))
      if (!localProjectName) {
        setLocalProjectName(file.name.replace(/\.(zip|tar\.gz|tgz)$/i, ''))
      }
    } else {
      setUploadState((s) => ({ ...s, targetFile: file, targetProgress: 100 }))
    }
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, variant: 'baseline' | 'target') => {
    setUploadError(null)
    const file = e.target.files?.[0]
    if (!file) return

    const err = validateZipFile(file)
    if (err) {
      setUploadError(err)
      return
    }

    if (variant === 'baseline') {
      setUploadState((s) => ({ ...s, baselineFile: file, baselineProgress: 100 }))
      if (!localProjectName) {
        setLocalProjectName(file.name.replace(/\.(zip|tar\.gz|tgz)$/i, ''))
      }
    } else {
      setUploadState((s) => ({ ...s, targetFile: file, targetProgress: 100 }))
    }
  }

  const handleLocalUploadSubmit = async () => {
    if (!uploadState.baselineFile) {
      setUploadError('Please select at least a baseline project ZIP archive.')
      return
    }
    if (!localProjectName.trim()) {
      setUploadError('Please specify a project name.')
      return
    }

    setIsSubmitting(true)
    setUploadError(null)
    setGeneralError(null)

    const tempProjId = `proj_${Date.now()}`

    // Upload baseline archive to the backend archive store.
    const uploadRes = await uploadProjectArchive(
      uploadState.baselineFile,
      user.email || 'guest',
      tempProjId,
      'baseline'
    )
    if (!uploadRes.success) {
      setIsSubmitting(false)
      setUploadError(uploadRes.error || 'Failed to upload the baseline archive.')
      return
    }

    let targetUploadPath = ''
    if (uploadState.targetFile) {
      const targetRes = await uploadProjectArchive(
        uploadState.targetFile,
        user.email || 'guest',
        tempProjId,
        'target'
      )
      if (!targetRes.success) {
        setIsSubmitting(false)
        setUploadError(targetRes.error || 'Failed to upload the target archive.')
        return
      }
      targetUploadPath = targetRes.path || ''
    }

    const result = await saveProjectRecord({
      userId: user.email || 'guest',
      name: localProjectName.trim(),
      description: `Uploaded archive: ${uploadState.baselineFile.name}${
        uploadState.targetFile ? ` compared against ${uploadState.targetFile.name}` : ''
      }`,
      sourceType: 'local_upload',
      baseRef: 'baseline (v1.0.0)',
      targetRef: uploadState.targetFile ? 'updated (v1.1.0)' : 'current working tree',
      language: localProjectLang,
      status: 'ready',
      filesCount: Math.round(uploadState.baselineFile.size / (1024 * 14)) || 24,
      storagePath: uploadRes.path,
      metadata: {
        baselineArchiveName: uploadState.baselineFile.name,
        targetArchiveName: uploadState.targetFile?.name,
        targetStoragePath: targetUploadPath || undefined,
        archiveSizeBytes: uploadState.baselineFile.size + (uploadState.targetFile?.size || 0),
      },
    })

    setIsSubmitting(false)
    if (result.success && result.data) {
      setSuccessProject(result.data)
      onProjectImported(result.data)
    } else {
      setUploadError(result.error || 'Failed to save uploaded project.')
    }
  }

  const handleLocalGitSubmit = async () => {
    if (!localRepositoryPath.trim()) {
      setLocalGitError('Enter the absolute path to a local Git repository.')
      return
    }
    setIsSubmitting(true)
    setLocalGitError(null)
    setLocalGitAnalysis(null)
    try {
      const project = await registerLocalRepository({
        repositoryPath: localRepositoryPath.trim(),
        baseRef: localBaseRef.trim() || undefined,
        targetRef: localTargetRef.trim() || 'WORKTREE',
      })
      setSuccessProject(project)
      onProjectImported(project)
      try {
        const analysis = await analyzeLocalRepository(project.id, {
          baseRef: localBaseRef.trim() || undefined,
          targetRef: localTargetRef.trim() || 'WORKTREE',
        })
        setLocalGitAnalysis(analysis)
      } catch (error) {
        setLocalGitError(error instanceof Error ? error.message : 'Repository registered, but analysis failed.')
      }
    } catch (error) {
      setLocalGitError(error instanceof Error ? error.message : 'Could not register this local Git repository.')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Filter accessible repos in Tab 1 (search + visibility filter + pagination)
  const filteredUserRepos = userRepos.filter((r) => {
    if (visibilityFilter === 'public' && r.private) return false
    if (visibilityFilter === 'private' && !r.private) return false
    const q = repoSearchQuery.trim().toLowerCase()
    if (!q) return true
    return (
      r.fullName.toLowerCase().includes(q) ||
      r.owner.login.toLowerCase().includes(q) ||
      (r.language && r.language.toLowerCase().includes(q))
    )
  })
  const visibleUserRepos = filteredUserRepos.slice(0, visibleRepoCount)

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <SectionHeader
        kicker="Repository sources"
        title="Import"
        highlight="Project"
        description="Choose a source to compare revisions and select regression tests."
        actions={
          <SecondaryButton size="sm" onClick={() => onNavigate('projects')}>
            <Layers className="h-4 w-4" />
            View All Projects
          </SecondaryButton>
        }
      />

      <div className="flex items-center gap-2 text-[13px] text-[var(--cs-ink-muted)]">
        <Lock size={14} className="shrink-0 text-[var(--cs-warn)]" aria-hidden />
        {user.accessToken ? 'Saved projects are private to your account.' : 'Sign in to save projects to your account.'}
      </div>

      {generalError && (
        <div className="rounded-[6px] border border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] p-4 text-[13px] text-[var(--cs-danger)] flex items-start gap-2.5">
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
          <span>{generalError}</span>
        </div>
      )}

      {/* SUCCESS CONFIRMATION MODAL / PANEL */}
      {successProject ? (
        <Card padded="lg" className="border-[var(--cs-ok-border)]! bg-[var(--cs-canvas)]! space-y-5">
          <div className="flex items-start gap-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[rgba(34,160,107,0.1)] text-[var(--cs-ok)] border border-[var(--cs-ok-border)]">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <h2 className="text-heading-20 font-semibold text-[var(--cs-ink)]">{successProject.name}</h2>
                <Chip variant="success">{successProject.sourceType === 'local_git' ? 'Local tracking ready' : 'Import Ready'}</Chip>
              </div>
              <p className="text-copy-14 text-[var(--cs-ink-muted)]">
                {successProject.description || 'Project successfully imported and indexed for AST regression analysis.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 rounded-[6px] border border-[var(--cs-border-subtle)] bg-[var(--cs-surface-subtle)] p-3 text-label-12-mono">
            <div>
              <div className="text-[var(--cs-ink-muted)]">SOURCE</div>
              <div className="mt-1 font-medium text-[var(--cs-ink)] uppercase">{successProject.sourceType.replace('_', ' ')}</div>
            </div>
            <div>
              <div className="text-[var(--cs-ink-muted)]">BASELINE REF</div>
              <div className="mt-1 font-medium text-[var(--cs-ink)] truncate">{successProject.baseRef}</div>
            </div>
            <div>
              <div className="text-[var(--cs-ink-muted)]">COMPARISON TARGET</div>
              <div className="mt-1 font-medium text-[var(--cs-ok)] truncate">{successProject.targetRef}</div>
            </div>
            <div>
              <div className="text-[var(--cs-ink-muted)]">ESTIMATED FILES</div>
              <div className="mt-1 font-medium text-[var(--cs-ink)]">{successProject.filesCount} modules</div>
            </div>
          </div>

          {successProject.sourceType === 'local_git' && (
            <div className="space-y-4 rounded-[6px] border border-[var(--cs-border-subtle)] bg-[var(--cs-canvas)] p-4">
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--cs-ink)]">Local change analysis</h3>
                <p className="mt-1 text-[12px] text-[var(--cs-ink-muted)]">
                  Read-only Git diff and static test-file matching. Repository tests are not executed.
                </p>
              </div>
              {localGitError && (
                <div className="rounded-[6px] border border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] p-3 text-[12px] text-[var(--cs-danger)]">
                  {localGitError}
                </div>
              )}
              {localGitAnalysis && (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                    {[
                      ['Changed files', localGitAnalysis.summary.changedFiles],
                      ['Source files', localGitAnalysis.summary.changedSourceFiles],
                      ['Lines added', localGitAnalysis.summary.linesAdded],
                      ['Lines removed', localGitAnalysis.summary.linesDeleted],
                      ['Test matches', localGitAnalysis.summary.impactedTestFiles],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-[5px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] p-3">
                        <div className="text-[10px] uppercase text-[var(--cs-ink-muted)]">{label}</div>
                        <div className="mt-1 font-mono text-[16px] text-[var(--cs-ink)]">{value}</div>
                      </div>
                    ))}
                  </div>
                  <div className="max-h-56 space-y-2 overflow-y-auto">
                    {localGitAnalysis.testCandidates.length ? localGitAnalysis.testCandidates.map((candidate) => (
                      <div key={candidate.testId} className="rounded-[5px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] p-3">
                        <div className="flex items-center justify-between gap-3">
                          <code className="truncate text-[12px] text-[var(--cs-ink)]">{candidate.testId}</code>
                          <span className="shrink-0 font-mono text-[11px] text-[var(--cs-info)]">
                            {candidate.impactType === 'direct_import' ? 'Direct import' : 'Path match'}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[var(--cs-ink-muted)]">{candidate.evidence.join(' ')}</p>
                      </div>
                    )) : (
                      <p className="text-[12px] text-[var(--cs-ink-muted)]">No direct import or test-path matches were found.</p>
                    )}
                  </div>
                  <div className="text-[11px] leading-relaxed text-[var(--cs-ink-muted)]">
                    {localGitAnalysis.limitations.join(' ')}
                  </div>
                </>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <SecondaryButton size="sm" onClick={() => { setSuccessProject(null); setLocalGitAnalysis(null); setLocalGitError(null) }}>
              Import Another Project
            </SecondaryButton>

            <div className="flex items-center gap-3">
              <SecondaryButton size="sm" onClick={() => onNavigate('projects')}>
                View In Project Management
              </SecondaryButton>
              <PrimaryButton size="sm" onClick={() => onNavigate('code-comparison')}>
                Proceed to Impact Analysis
                <ArrowRight className="h-4 w-4" />
              </PrimaryButton>
            </div>
          </div>
        </Card>
      ) : (
        /* IMPORT WIZARD TABS */
        <div className="space-y-6">
          {/* Navigation Tab Selector */}
          <div className="cs-source-grid grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4">
            {[
              {
                id: 'github_url',
                title: 'Import GitHub URL',
                desc: 'Paste a public repository URL.',
                icon: Globe,
              },
              {
                id: 'github_connect',
                title: 'Connect GitHub',
                desc: 'Choose from your GitHub repositories.',
                icon: GithubIcon,
              },
              {
                id: 'local_git',
                title: 'Track Local Git Repo',
                desc: 'Compare local branches and working-tree changes',
                icon: FolderGit2,
              },
              {
                id: 'local_upload',
                title: 'Upload Project ZIP',
                desc: 'Compare two project archives.',
                icon: HardDriveUpload,
              },
            ].filter(tab=>import.meta.env.DEV || tab.id !== 'local_git').map((tab) => {
              const Icon = tab.icon
              const active = activeTab === tab.id
              return (
                <BorderBeam key={tab.id} active={active} size="md" colorVariant="colorful" duration={5.5} glowSize={0.72} brightness={1.6} borderRadius={12} style={{width:'100%',height:'100%',minWidth:0}}>
                <button
                  aria-pressed={active}
                  type="button"
                  onClick={() => setActiveTab(tab.id as ImportTab)}
                  className={`cs-source flex w-full h-full flex-col text-left rounded-[6px] p-4 border transition-colors cursor-pointer select-none ${
                    active
                      ? 'border-[var(--cs-border-strong)] bg-[var(--cs-hover)]'
                      : 'border-[var(--cs-border)] bg-[var(--cs-canvas)] hover:border-[var(--cs-border-strong)] hover:bg-[var(--cs-surface-subtle)]'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-[6px] ${
                        active ? 'bg-[var(--cs-btn-primary-bg)] text-[var(--cs-btn-primary-fg)]' : 'bg-[var(--cs-surface)] text-[var(--cs-ink-muted)]'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    {active && <span className="h-1.5 w-1.5 rounded-full bg-[var(--cs-btn-primary-bg)]" />}
                  </div>
                  <div className="mt-3 text-label-14 font-semibold text-[var(--cs-ink)]">{tab.title}</div>
                  <div className="mt-1 text-copy-13 text-[var(--cs-ink-muted)] leading-relaxed">{tab.desc}</div>
                </button>
                </BorderBeam>
              )
            })}
          </div>

          {/* ===================================================================
              TAB 1: GITHUB URL IMPORT
          ==================================================================== */}
          {activeTab === 'github_url' && (
            <Card padded="lg" className="cs-import-panel space-y-6">
              <div className="space-y-1">
                <h3 className="text-[16px] font-semibold text-[var(--cs-ink)]">Import by public GitHub URL</h3>
                <p className="text-[13.5px] text-[var(--cs-ink-muted)]">
                  Paste a link to any public repository on GitHub. No separate GitHub authorization is required.
                </p>
              </div>

              {urlError && (
                <div className="rounded-[6px] border border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] p-3.5 text-[13px] text-[var(--cs-danger)] flex items-center gap-2.5">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{urlError}</span>
                </div>
              )}

              {/* URL Input Box */}
              <div className="space-y-2">
                <label className="block text-[13px] font-medium text-[var(--cs-ink-muted)]">
                  Repository URL or owner/repository
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="relative min-w-0 flex-1">
                    <Globe className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--cs-ink-muted)]" />
                    <input
                      type="text"
                      value={publicUrlInput}
                      onChange={(e) => setPublicUrlInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleInspectPublicUrl()}
                      aria-label="Repository URL or owner/repository" placeholder="https://github.com/owner/repository"
                      className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] py-2.5 pl-10 pr-3 text-[14px] font-mono text-[var(--cs-ink)] placeholder-[var(--cs-ink-muted)] focus:border-[var(--cs-accent-border)] focus:outline-none"
                    />
                  </div>
                  <PrimaryButton
                    size="md"
                    onClick={handleInspectPublicUrl}
                    disabled={isFetchingUrlRepo || !publicUrlInput.trim()}
                  >
                    {isFetchingUrlRepo ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Search className="h-4 w-4" />
                    )}
                    Inspect
                  </PrimaryButton>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--cs-ink-muted)]">
                  <span>Examples:</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPublicUrlInput('https://github.com/facebook/react')
                    }}
                    className="text-[var(--cs-ink)] hover:underline cursor-pointer"
                  >
                    facebook/react
                  </button>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPublicUrlInput('https://github.com/vercel/next.js')
                    }}
                    className="text-[var(--cs-ink)] hover:underline cursor-pointer"
                  >
                    vercel/next.js
                  </button>
                </div>
              </div>

              {/* Inspected Repository Card */}
              {urlRepoData && (
                <div className="rounded-[8px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] p-5 space-y-5 animate-in fade-in duration-200">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      {urlRepoData.owner.avatarUrl ? (
                        <img
                          src={urlRepoData.owner.avatarUrl}
                          alt={urlRepoData.owner.login}
                          className="h-10 w-10 rounded-full border border-[var(--cs-border)]"
                        />
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--cs-surface)] border border-[var(--cs-border)]">
                          <GithubIcon className="h-5 w-5 text-[var(--cs-ink-muted)]" />
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-[15px] font-semibold text-[var(--cs-ink)]">{urlRepoData.fullName}</h4>
                          <span className="rounded-full border border-[var(--cs-border)] bg-[var(--cs-surface)] px-2 py-0.5 text-[10px] font-mono text-[var(--cs-ink-muted)]">
                            {urlRepoData.private ? 'Private' : 'Public'}
                          </span>
                        </div>
                        <p className="text-[13px] text-[var(--cs-ink-muted)] line-clamp-1 mt-0.5">
                          {urlRepoData.description || 'No description provided.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-[12px] font-mono text-[var(--cs-ink-muted)]">
                      {urlRepoData.language && (
                        <span className="flex items-center gap-1.5 text-[var(--cs-info)]">
                          <span className="h-2 w-2 rounded-full bg-[var(--cs-btn-primary-bg)]" />
                          {urlRepoData.language}
                        </span>
                      )}
                      <span>★ {urlRepoData.stargazersCount.toLocaleString()}</span>
                      <span>⑂ {urlRepoData.forksCount.toLocaleString()}</span>
                    </div>
                  </div>

                  {/* Branch and Comparison Selection */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-[var(--cs-border)] pt-4">
                    <div className="space-y-1.5">
                      <label className="block text-[12.5px] font-medium text-[var(--cs-ink-muted)]">
                        Baseline Reference (Base Branch)
                      </label>
                      <div className="relative">
                        <GitBranch className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--cs-ink-muted)]" />
                        <select
                          value={urlBaseRef}
                          onChange={(e) => setUrlBaseRef(e.target.value)}
                          className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] py-2 pl-9 pr-3 text-[13px] font-mono text-[var(--cs-ink)] focus:border-[var(--cs-accent-border)] focus:outline-none"
                        >
                          {urlBranches.length > 0 ? (
                            urlBranches.map((b) => (
                              <option key={b.name} value={b.name}>
                                {b.name} {b.name === urlRepoData.defaultBranch ? '(default)' : ''}
                              </option>
                            ))
                          ) : (
                            <option value={urlRepoData.defaultBranch}>{urlRepoData.defaultBranch}</option>
                          )}
                        </select>
                      </div>
                      <span className="text-[11px] text-[var(--cs-ink-muted)]">
                        The production or main baseline branch to compare changes against.
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-[12.5px] font-medium text-[var(--cs-ink-muted)]">
                        Comparison Target (Branch or Commit SHA)
                      </label>
                      <div className="relative">
                        <GitCommitHorizontal className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--cs-ink-muted)]" />
                        <input
                          type="text"
                          value={urlTargetRef}
                          onChange={(e) => setUrlTargetRef(e.target.value)}
                          placeholder="e.g. feature-branch, PR head, or commit SHA"
                          list="branch-suggestions"
                          className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] py-2 pl-9 pr-3 text-[13px] font-mono text-[var(--cs-ink)] focus:border-[var(--cs-accent-border)] focus:outline-none"
                        />
                        <datalist id="branch-suggestions">
                          {urlBranches.map((b) => (
                            <option key={b.name} value={b.name} />
                          ))}
                        </datalist>
                      </div>
                      <span className="text-[11px] text-[var(--cs-ink-muted)]">
                        The branch or commit containing your modified code changes.
                      </span>
                    </div>
                  </div>

                  <div className="flex justify-end pt-2">
                    <PrimaryButton
                      size="md"
                      onClick={handleSubmitUrlImport}
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Importing &amp; Indexing...
                        </>
                      ) : (
                        <>
                          Import Repository
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </PrimaryButton>
                  </div>
                </div>
              )}
            </Card>
          )}

          {/* ===================================================================
              TAB 2: GITHUB CONNECT (AUTHORIZED REPOSITORIES)
          ==================================================================== */}
          {activeTab === 'github_connect' && (
            <Card padded="lg" className="cs-import-panel space-y-6">
              <div className="space-y-1">
                <h3 className="text-[16px] font-semibold text-[var(--cs-ink)]">Connect GitHub account</h3>
                <p className="text-[13.5px] text-[var(--cs-ink-muted)]">
                  Connect once to browse repositories allowed by your GitHub permissions. Your connection is saved to your CodeSentra account.
                </p>
              </div>

              {connectError && (
                <div className="rounded-[6px] border border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] p-3.5 text-[13px] text-[var(--cs-danger)] flex items-center gap-2.5">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{connectError}</span>
                </div>
              )}

              {/* Connection Status & Token Authentication Box */}
              {!isConnected ? (
                <div className="rounded-[8px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] p-6 space-y-5">
                  <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] bg-[var(--cs-surface)] border border-[var(--cs-border)] text-[var(--cs-ink)]">
                      <GithubIcon className="h-6 w-6" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-[14px] font-semibold text-[var(--cs-ink)]">Authorize GitHub integration</h4>
                      <p className="text-[13px] text-[var(--cs-ink-muted)] leading-[20px]">
                        Sign in with GitHub once. When authorization is available, your saved connection will be restored after each CodeSentra login.
                      </p>
                    </div>
                  </div>

                  {authorizationAvailable === false ? (
                    <div className="space-y-3">
                      <p className="text-[13px] text-[var(--cs-ink-muted)]">GitHub account linking is not configured on this host. You can still import any public repository without authorizing GitHub.</p>
                      <SecondaryButton size="md" onClick={() => setActiveTab('github_url')}>Import public repository</SecondaryButton>
                    </div>
                  ) : (
                      <PrimaryButton size="md" onClick={handleStartOAuth} disabled={authorizationAvailable !== true}>
                        <GithubIcon className="h-4 w-4" />
                        {authorizationAvailable === null
                          ? 'Checking GitHub availability…'
                          : reconnectRequired
                            ? 'Reconnect GitHub'
                            : 'Connect GitHub'}
                      </PrimaryButton>
                  )}
                </div>
              ) : (
                /* Authenticated State & Repository Browser */
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[var(--cs-ok-border)] bg-[var(--cs-ok-bg)] p-3.5 text-[13px]">
                    <div className="flex items-center gap-2 text-[var(--cs-ok)]">
                      <Check className="h-4 w-4" />
                      <span className="font-semibold">GitHub Connected{oauthLogin ? ` · ${oauthLogin}` : ''}</span>
                      <span className="text-[var(--cs-ink-muted)]">({userRepos.length} repositories accessible)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={loadUserRepositories}
                        disabled={isLoadingRepos}
                        className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] px-2.5 py-1 text-[11.5px] text-[var(--cs-ink-muted)] hover:text-[var(--cs-ink)] cursor-pointer"
                      >
                        <RefreshCw className={`h-3 w-3 ${isLoadingRepos ? 'animate-spin' : ''}`} />
                        Refresh
                      </button>
                      <button
                        type="button"
                        onClick={handleDisconnectGitHub}
                        className="rounded-[6px] border border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] px-2.5 py-1 text-[11.5px] text-[var(--cs-danger)] hover:bg-[#DC5555]/20 cursor-pointer"
                      >
                        Disconnect
                      </button>
                    </div>
                  </div>

                  {/* Repository Search & Visibility Filters */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative flex-1 min-w-[220px]">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--cs-ink-muted)]" />
                      <input
                        type="text"
                        value={repoSearchQuery}
                        onChange={(e) => {
                          setRepoSearchQuery(e.target.value)
                          setVisibleRepoCount(15)
                        }}
                        placeholder="Search by repository, owner, or language..."
                        className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] py-2 pl-9 pr-3 text-[13px] text-[var(--cs-ink)] placeholder-[var(--cs-ink-muted)] focus:border-[var(--cs-accent-border)] focus:outline-none"
                      />
                    </div>
                    <div role="group" aria-label="Filter by repository visibility" className="inline-flex rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface)] p-0.5 text-[12px]">
                      {(['all', 'public', 'private'] as const).map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => {
                            setVisibilityFilter(v)
                            setVisibleRepoCount(15)
                          }}
                          className={`rounded-[4px] px-2.5 py-1 capitalize font-medium cursor-pointer ${
                            visibilityFilter === v
                              ? 'bg-[var(--cs-active)] text-[var(--cs-accent)]'
                              : 'text-[var(--cs-ink-muted)] hover:text-[var(--cs-ink)]'
                          }`}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Repository List */}
                  <div className="max-h-[360px] overflow-y-auto space-y-2 rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] p-2">
                    {isLoadingRepos ? (
                      <div className="py-12 text-center text-[var(--cs-ink-muted)] text-[13px] flex items-center justify-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin text-[var(--cs-ink)]" />
                        <span>Loading repositories from GitHub...</span>
                      </div>
                    ) : filteredUserRepos.length === 0 ? (
                      <div className="py-10 text-center text-[var(--cs-ink-muted)] text-[13px]">
                        No repositories found matching your filter.
                      </div>
                    ) : (
                      <>
                      {visibleUserRepos.map((repo) => {
                        const isSelected = selectedRepo?.id === repo.id
                        return (
                          <div
                            key={repo.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => handleSelectConnectRepo(repo)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                void handleSelectConnectRepo(repo)
                              }
                            }}
                            className={`flex items-center justify-between p-3 rounded-[6px] border transition-all cursor-pointer ${
                              isSelected
                                ? 'border-[var(--cs-accent-border)] bg-[var(--cs-active)]'
                                : 'border-transparent bg-[var(--cs-surface-subtle)] hover:border-[var(--cs-border-strong)]'
                            }`}
                          >
                            <div className="min-w-0 pr-4">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-[13.5px] text-[var(--cs-ink)] truncate">
                                  {repo.fullName}
                                </span>
                                {repo.private ? (
                                  <span className="flex items-center gap-1 rounded border border-[var(--cs-border)] bg-[var(--cs-surface)] px-1.5 py-0.5 text-[10px] text-[var(--cs-ink-muted)]">
                                    <Lock className="h-2.5 w-2.5" /> Private
                                  </span>
                                ) : (
                                  <span className="rounded bg-[var(--cs-surface)] border border-[var(--cs-border)] px-1.5 py-0.5 text-[10px] text-[var(--cs-ink-muted)]">
                                    Public
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-[var(--cs-ink-muted)] mt-0.5">
                                <span className="truncate">{repo.description || `Owner: ${repo.owner.login}`}</span>
                                <span className="font-mono text-[10.5px]">branch: {repo.defaultBranch}</span>
                                {repo.updatedAt && (
                                  <span className="tabular-nums">Updated {new Date(repo.updatedAt).toLocaleDateString()}</span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-3 shrink-0 font-mono text-[11px] text-[var(--cs-ink-muted)]">
                              {repo.language && (
                                <span className="text-[var(--cs-info)]">{repo.language}</span>
                              )}
                              <span>★ {repo.stargazersCount}</span>
                              <div
                                className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                                  isSelected
                                    ? 'border-[var(--cs-accent-border)] bg-[var(--cs-btn-primary-bg)] text-[var(--cs-ink)]'
                                    : 'border-[#3F3F46]'
                                }`}
                              >
                                {isSelected && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                              </div>
                            </div>
                          </div>
                        )
                      })}
                      {visibleUserRepos.length < filteredUserRepos.length && (
                        <div className="pt-2 pb-1 text-center">
                          <button
                            type="button"
                            onClick={() => setVisibleRepoCount((c) => c + 20)}
                            className="rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface)] px-3.5 py-1.5 text-[12px] font-medium text-[var(--cs-ink-secondary)] hover:border-[var(--cs-border-strong)] hover:text-[var(--cs-ink)] cursor-pointer"
                          >
                            Show more ({filteredUserRepos.length - visibleUserRepos.length} remaining)
                          </button>
                        </div>
                      )}
                      </>
                    )}
                  </div>

                  {/* Selected Repository Configuration & Submission */}
                  {selectedRepo && (
                    <div className="rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] p-4 space-y-4">
                      <div className="flex items-center justify-between border-b border-[var(--cs-border)] pb-3">
                        <span className="font-semibold text-[13.5px] text-[var(--cs-ink)]">
                          Configure {selectedRepo.fullName}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--cs-ink-muted)]">
                          Default: {selectedRepo.defaultBranch}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="block text-[12px] font-medium text-[var(--cs-ink-muted)]">
                            Base Reference (Production/Baseline)
                          </label>
                          <select
                            value={connectBaseBranch}
                            onChange={(e) => setConnectBaseBranch(e.target.value)}
                            className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] py-2 px-3 text-[13px] font-mono text-[var(--cs-ink)] focus:border-[var(--cs-accent-border)] focus:outline-none"
                          >
                            {connectBranches.map((b) => (
                              <option key={b.name} value={b.name}>
                                {b.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="block text-[12px] font-medium text-[var(--cs-ink-muted)]">
                            Comparison Target (Branch to Test)
                          </label>
                          <input
                            type="text"
                            value={connectTargetBranch}
                            onChange={(e) => setConnectTargetBranch(e.target.value)}
                            placeholder="e.g. feature-auth or commit SHA"
                            list="connect-branch-suggestions"
                            className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] py-2 px-3 text-[13px] font-mono text-[var(--cs-ink)] focus:border-[var(--cs-accent-border)] focus:outline-none"
                          />
                          <datalist id="connect-branch-suggestions">
                            {connectBranches.map((b) => (
                              <option key={b.name} value={b.name} />
                            ))}
                          </datalist>
                        </div>
                      </div>

                      {importStageIdx !== null && isSubmitting && (
                        <div role="status" className="rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] p-3.5 space-y-2">
                          <div className="text-[12px] font-medium text-[var(--cs-ink)]">Importing {selectedRepo.fullName}</div>
                          <ol className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-[11.5px]">
                            {IMPORT_STAGES.map((st, idx) => {
                              const done = idx < importStageIdx
                              const current = idx === importStageIdx
                              return (
                                <li
                                  key={st.id}
                                  className={`flex items-center gap-1.5 ${
                                    done
                                      ? 'text-[var(--cs-ok)]'
                                      : current
                                        ? 'text-[var(--cs-accent)] font-medium'
                                        : 'text-[var(--cs-ink-muted)]'
                                  }`}
                                >
                                  {done ? (
                                    <CheckCircle2 size={13} className="shrink-0" />
                                  ) : current ? (
                                    <Loader2 size={13} className="shrink-0 animate-spin" />
                                  ) : (
                                    <span className="h-2 w-2 rounded-full border border-current shrink-0" />
                                  )}
                                  <span>{st.label}</span>
                                </li>
                              )
                            })}
                          </ol>
                        </div>
                      )}

                      <div className="flex justify-end pt-2">
                        <PrimaryButton
                          size="md"
                          onClick={handleSubmitConnectImport}
                          disabled={isSubmitting}
                        >
                          {isSubmitting ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Importing…
                            </>
                          ) : (
                            <>
                              Import Repository
                              <ArrowRight className="h-4 w-4" />
                            </>
                          )}
                        </PrimaryButton>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </Card>
          )}

          {activeTab === 'local_git' && (
            <Card padded="lg" className="cs-import-panel space-y-6">
              <div className="space-y-1">
                <h3 className="text-[16px] font-semibold text-[var(--cs-ink)]">Track a local Git repository</h3>
                <p className="text-[13.5px] text-[var(--cs-ink-muted)]">
                  Compare local commits or your current working tree. Analysis stays on this machine and does not contact GitHub.
                </p>
              </div>

              {localGitError && (
                <div className="rounded-[6px] border border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] p-3.5 text-[13px] text-[var(--cs-danger)] flex items-center gap-2.5">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{localGitError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-[12.5px] font-medium text-[var(--cs-ink-muted)]">Repository folder path</label>
                <input
                  type="text"
                  value={localRepositoryPath}
                  onChange={(event) => setLocalRepositoryPath(event.target.value)}
                  placeholder="/home/you/projects/my-repository"
                  className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] py-2.5 px-3 text-[13px] font-mono text-[var(--cs-ink)] placeholder-[var(--cs-ink-muted)] focus:border-[var(--cs-accent-border)] focus:outline-none"
                />
                <p className="text-[11px] text-[var(--cs-ink-muted)]">
                  The folder must be inside a path listed in <code>LOCAL_REPOSITORY_ROOTS</code> in backend/.env.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="block text-[12.5px] font-medium text-[var(--cs-ink-muted)]">Base reference</label>
                  <input
                    type="text"
                    value={localBaseRef}
                    onChange={(event) => setLocalBaseRef(event.target.value)}
                    placeholder="main, HEAD~1, or commit SHA"
                    className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] py-2 px-3 text-[13px] font-mono text-[var(--cs-ink)] placeholder-[var(--cs-ink-muted)] focus:border-[var(--cs-accent-border)] focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[12.5px] font-medium text-[var(--cs-ink-muted)]">Comparison target</label>
                  <input
                    type="text"
                    value={localTargetRef}
                    onChange={(event) => setLocalTargetRef(event.target.value)}
                    placeholder="WORKTREE, branch, or commit SHA"
                    className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] py-2 px-3 text-[13px] font-mono text-[var(--cs-ink)] placeholder-[var(--cs-ink-muted)] focus:border-[var(--cs-accent-border)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--cs-border)] pt-4">
                <p className="max-w-2xl text-[11.5px] leading-relaxed text-[var(--cs-ink-muted)]">
                  CodeSentra reads Git diffs and test-file imports only. It does not run tests, switch branches, modify files, or push changes.
                </p>
                <PrimaryButton size="md" onClick={handleLocalGitSubmit} disabled={isSubmitting || !localRepositoryPath.trim()}>
                  {isSubmitting ? (
                    <><Loader2 className="h-4 w-4 animate-spin" /> Tracking &amp; Analyzing...</>
                  ) : (
                    <>Track &amp; Analyze<ArrowRight className="h-4 w-4" /></>
                  )}
                </PrimaryButton>
              </div>
            </Card>
          )}

          {/* ===================================================================
              TAB 3: LOCAL PROJECT ZIP UPLOAD
          ==================================================================== */}
          {activeTab === 'local_upload' && (
            <Card padded="lg" className="cs-import-panel space-y-6">
              <div className="space-y-1">
                <h3 className="text-[16px] font-semibold text-[var(--cs-ink)]">Upload local project archive</h3>
                <p className="text-[13.5px] text-[var(--cs-ink-muted)]">
                  Upload a ZIP or TAR archive of your repository. For direct code comparison, you can
                  provide both a baseline version and an updated version.
                </p>
              </div>

              {uploadError && (
                <div className="rounded-[6px] border border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] p-3.5 text-[13px] text-[var(--cs-danger)] flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{uploadError}</span>
                  </div>
                  {uploadError.includes('3 MB') && (
                    <button
                      type="button"
                      onClick={() => { setUploadError(null); setActiveTab('github_url') }}
                      className="rounded-md border border-[var(--cs-warn-border)] bg-[var(--cs-warn-bg)] px-3 py-1 text-xs font-semibold text-[var(--cs-warn)] hover:bg-[var(--cs-hover)] shrink-0 cursor-pointer"
                    >
                      Use GitHub URL →
                    </button>
                  )}
                </div>
              )}

              {/* Project Meta Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-[12.5px] font-medium text-[var(--cs-ink-muted)]">
                    Project Name
                  </label>
                  <input
                    type="text"
                    value={localProjectName}
                    onChange={(e) => setLocalProjectName(e.target.value)}
                    placeholder="e.g. payments-microservice"
                    className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] py-2 px-3 text-[13.5px] text-[var(--cs-ink)] placeholder-[var(--cs-ink-muted)] focus:border-[var(--cs-accent-border)] focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[12.5px] font-medium text-[var(--cs-ink-muted)]">
                    Primary Language / Runtime
                  </label>
                  <select
                    value={localProjectLang}
                    onChange={(e) => setLocalProjectLang(e.target.value)}
                    className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] py-2 px-3 text-[13.5px] text-[var(--cs-ink)] focus:border-[var(--cs-accent-border)] focus:outline-none"
                  >
                    <option value="TypeScript">TypeScript / JavaScript</option>
                    <option value="Python">Python (pytest)</option>
                    <option value="Go">Go (testing)</option>
                    <option value="Java">Java / Kotlin (JUnit)</option>
                    <option value="Rust">Rust (cargo test)</option>
                  </select>
                </div>
              </div>

              {/* Dual Drag-and-Drop Zones */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Zone 1: Baseline Project Archive */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="font-semibold text-[var(--cs-ink)]">1. Baseline Project Version (Required)</span>
                    <span className="text-[var(--cs-ink-muted)] text-[11px]">e.g. v1.0.0 or main.zip</span>
                  </div>

                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => handleFileDrop(e, 'baseline')}
                    className={`relative rounded-[8px] border-2 border-dashed p-6 text-center transition-all ${
                      uploadState.baselineFile
                        ? 'border-[var(--cs-ok-border)]/50 bg-[#22A06B]/5'
                        : 'border-[var(--cs-border)] bg-[var(--cs-canvas)] hover:border-[var(--cs-accent-border)]/50'
                    }`}
                  >
                    <input
                      type="file"
                      accept=".zip,.tar.gz,.tgz"
                      onChange={(e) => handleFileSelect(e, 'baseline')}
                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    />
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--cs-surface)] border border-[var(--cs-border)] text-[var(--cs-ink-muted)]">
                        <UploadCloud className="h-5 w-5" />
                      </div>
                      {uploadState.baselineFile ? (
                        <div className="space-y-1">
                          <span className="font-mono text-[13px] font-semibold text-[var(--cs-ok)]">
                            {uploadState.baselineFile.name}
                          </span>
                          <div className="text-[11px] text-[var(--cs-ink-muted)]">
                            {(uploadState.baselineFile.size / (1024 * 1024)).toFixed(2)} MB · Ready
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <span className="text-[13px] font-medium text-[var(--cs-ink-muted)]">
                            Drag &amp; drop baseline ZIP archive
                          </span>
                          <div className="text-[11px] text-[var(--cs-ink-muted)]">or click to browse (.zip, .tar.gz)</div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Zone 2: Comparison Target Project Archive */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="font-semibold text-[var(--cs-ink)]">2. Updated Version (Optional for Diff)</span>
                    <span className="text-[var(--cs-ink-muted)] text-[11px]">e.g. feature-v2.zip</span>
                  </div>

                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => handleFileDrop(e, 'target')}
                    className={`relative rounded-[8px] border-2 border-dashed p-6 text-center transition-all ${
                      uploadState.targetFile
                        ? 'border-[var(--cs-accent-border)]/50 bg-[var(--cs-btn-primary-bg)]/5'
                        : 'border-[var(--cs-border)] bg-[var(--cs-canvas)] hover:border-[var(--cs-accent-border)]/50'
                    }`}
                  >
                    <input
                      type="file"
                      accept=".zip,.tar.gz,.tgz"
                      onChange={(e) => handleFileSelect(e, 'target')}
                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    />
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--cs-surface)] border border-[var(--cs-border)] text-[var(--cs-ink-muted)]">
                        <UploadCloud className="h-5 w-5" />
                      </div>
                      {uploadState.targetFile ? (
                        <div className="space-y-1">
                          <span className="font-mono text-[13px] font-semibold text-[var(--cs-info)]">
                            {uploadState.targetFile.name}
                          </span>
                          <div className="text-[11px] text-[var(--cs-ink-muted)]">
                            {(uploadState.targetFile.size / (1024 * 1024)).toFixed(2)} MB · Ready
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <span className="text-[13px] font-medium text-[var(--cs-ink-muted)]">
                            Drag &amp; drop updated ZIP archive
                          </span>
                          <div className="text-[11px] text-[var(--cs-ink-muted)]">or leave empty to use current commit</div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Upload Actions */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--cs-border)] pt-4">
                <div className="flex items-center gap-2 text-[12px] text-[var(--cs-ink-muted)]">
                  <Info className="h-4 w-4" />
                  <span>Archives are stored privately under your account and are not extracted (3 MB max on cloud).</span>
                </div>

                <div className="flex items-center gap-3">
                  {(uploadState.baselineFile || uploadState.targetFile) && (
                    <SecondaryButton
                      size="md"
                      onClick={() =>
                        setUploadState({
                          baselineFile: null,
                          targetFile: null,
                          baselineProgress: 0,
                          targetProgress: 0,
                          status: 'idle',
                        })
                      }
                    >
                      Clear Archives
                    </SecondaryButton>
                  )}
                  <PrimaryButton
                    size="md"
                    onClick={handleLocalUploadSubmit}
                    disabled={isSubmitting || !uploadState.baselineFile}
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Uploading &amp; Extracting...
                      </>
                    ) : (
                      <>
                        Upload &amp; Analyze Project
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </PrimaryButton>
                </div>
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  )
}

