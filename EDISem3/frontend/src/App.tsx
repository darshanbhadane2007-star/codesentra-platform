import React, { useEffect, useMemo, useRef, useState } from 'react'
import { AuthPage } from './components/auth/AuthPage'
import { LandingPage } from './components/landing/LandingPage'
import { AppShell } from './components/layout/AppShell'
import { OnboardingPage } from './components/onboarding/OnboardingPage'
import { ErrorBoundary } from './components/ui/ErrorBoundary'
import { CHANGESETS, MODULE_HOTSPOTS, REPORT_TREND_DATA } from './data/mockPlatformData'
import { ApiError, apiRequest } from './services/backend'
import { listProjectRecords } from './services/backendStore'
import { getGitHubOAuthStatus, type GitHubOAuthStatus } from './services/githubService'
import {
  applyThemeMode,
  fetchUserSettings,
  parseSettingsSectionFromPath,
  type SettingsSectionId,
  type ThemeMode,
} from './services/settingsService'
import type { ChangesetAnalysis, PageId } from './types/analysis'
import type { AuthMode, UserSession } from './types/auth'
import type { ProjectRecord } from './types/project'

const TriageInboxPage = React.lazy(() => import('./components/pages/TriageInboxPage').then(m => ({ default: m.TriageInboxPage })))
const RepositoryReview = React.lazy(() => import('./components/pages/RepositoryReview').then(m => ({ default: m.RepositoryReview })))
const RepoActivityPage = React.lazy(() => import('./components/pages/RepoActivityPage').then(m => ({ default: m.RepoActivityPage })))
const ImpactGraphPage = React.lazy(() => import('./components/pages/ImpactGraphPage').then(m => ({ default: m.ImpactGraphPage })))
const SettingsPage = React.lazy(() => import('./components/pages/SettingsPage').then(m => ({ default: m.SettingsPage })))
const AiRiskAssessmentPage = React.lazy(() => import('./components/pages/AiRiskAssessmentPage').then(m => ({ default: m.AiRiskAssessmentPage })))
const CodeComparisonPage = React.lazy(() => import('./components/pages/CodeComparisonPage').then(m => ({ default: m.CodeComparisonPage })))
const DependencyVisualizationPage = React.lazy(() => import('./components/pages/DependencyVisualizationPage').then(m => ({ default: m.DependencyVisualizationPage })))
const ImpactAnalysisPage = React.lazy(() => import('./components/pages/ImpactAnalysisPage').then(m => ({ default: m.ImpactAnalysisPage })))
const RegressionTestSelectionPage = React.lazy(() => import('./components/pages/RegressionTestSelectionPage').then(m => ({ default: m.RegressionTestSelectionPage })))
const ReportsPage = React.lazy(() => import('./components/pages/ReportsPage').then(m => ({ default: m.ReportsPage })))
const ProjectsPage = React.lazy(() => import('./components/projects/ProjectsPage').then(m => ({ default: m.ProjectsPage })))
const DashboardPage = React.lazy(() => import('./components/pages/DashboardPage').then(m => ({default: m.DashboardPage})))
const ImportProjectPage = React.lazy(() => import('./components/projects/ImportProjectPage').then(m => ({default: m.ImportProjectPage})))
const SESSION_KEY = 's7.pulse.session'

function readStoredSession(): UserSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY) ?? window.sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<UserSession>
    if (parsed.method !== 'passkey' && (typeof parsed.accessToken !== 'string' || !parsed.accessToken)) return null
    if (typeof parsed.name !== 'string' || typeof parsed.email !== 'string') return null
    return {
      name: parsed.name,
      email: parsed.email,
      organization: typeof parsed.organization === 'string' ? parsed.organization : '',
      method: parsed.method === 'sso' || parsed.method === 'passkey' ? parsed.method : 'password',
      accessToken: typeof parsed.accessToken === 'string' ? parsed.accessToken : undefined,
    }
  } catch {
    return null
  }
}

function makeEmptyChangesetBase(overrides: Partial<ChangesetAnalysis>): ChangesetAnalysis {
  return {
    id: 'empty-workspace',
    prNumber: 'No project',
    title: 'No repository imported yet',
    branch: 'main',
    baseBranch: 'main',
    commitSha: '—',
    author: 'Developer',
    authorRole: 'Workspace',
    timestamp: '',
    repo: 'No repository selected',
    aiSummary: 'Import a repository to begin code change impact analysis.',
    overallRiskScore: 0,
    overallRiskLevel: 'low',
    totalRepoTests: 0,
    fullSuiteMinutes: 0,
    recommendedThreshold: 0.25,
    predictedDefectCapturePct: 0,
    diffFiles: [],
    impactedEntities: [],
    graphNodes: [],
    graphEdges: [],
    riskFactors: [],
    riskHistory: [],
    mitigations: [],
    tests: [],
    ...overrides,
  }
}

function projectToChangeset(project: ProjectRecord): ChangesetAnalysis {
  const analysis = project.metadata?.analysis
  if (analysis) {
    const diffFiles = (analysis.changedFiles || []).map((f: any, idx: number) => ({
      id: `cf-${idx}`,
      path: f.path,
      module: f.path.split('/').slice(0, -1).join('/') || 'root',
      language: 'typescript' as const,
      status: f.status === 'A' ? ('added' as const) : f.status === 'D' ? ('deleted' as const) : ('modified' as const),
      additions: f.additions || 0,
      deletions: f.deletions || 0,
      riskLevel: analysis.defectRisk?.riskLevel || 'medium',
      riskScore: Math.round((analysis.defectRisk?.riskScore ?? 0.5) * 100),
      symbols: [],
      lines: [],
    }))

    const tests = (analysis.candidateTests || []).map((t: any, idx: number) => {
      const mlPct = typeof t.mlScore === 'number' ? Math.round(t.mlScore * 100) : null
      const conf = mlPct !== null ? Math.max(mlPct, t.confidence || 0) : (t.confidence || 0)
      return {
        id: `test-${idx}`,
        name: t.path.split('/').pop() || t.path,
        filePath: t.path,
        suite: t.language || project.language,
        confidence: Math.min(1, conf / 100),
        estimatedSec: 2, targetModule: t.path, historicalFailRate: 0, lastDurationSec: 0, linkedEntities: [],
        lastRunStatus: 'skipped' as const,
        reason: (t.reasons || []).join(' ') || `ML score ${mlPct ?? conf}%`,
        linkedFiles: [],
        priority: conf >= 75 ? ('P0' as const) : conf >= 45 ? ('P1' as const) : ('P2' as const),
      }
    })

    const riskScore = Math.round((analysis.defectRisk?.riskScore ?? 0.45) * 100)
    const riskLevel = analysis.defectRisk?.riskLevel ?? (riskScore >= 65 ? 'high' : riskScore >= 40 ? 'medium' : 'low')

    return makeEmptyChangesetBase({
      analysis,
      id: project.id,
      repositoryUrl: ['github_oauth','github_url'].includes(project.sourceType) ? project.repoUrl : undefined,
      prNumber: project.metadata?.prNumber ? `PR #${project.metadata.prNumber}` : `${project.baseRef}..${project.targetRef}`,
      title: `Impact analysis: ${project.name}`,
      branch: project.targetRef || 'HEAD',
      baseBranch: project.baseRef || 'main',
      commitSha: analysis.resolvedTarget?.slice(0, 7) || project.metadata?.commitSha || 'HEAD',
      author: project.userId.split('@')[0] || 'developer',
      authorRole: 'GitHub Repository',
      timestamp: new Date(project.createdAt).toLocaleDateString(),
      repo: analysis.repository || project.name,
      aiSummary: `Analyzed ${analysis.changedFilesCount} changed file(s) (+${analysis.linesAdded}/-${analysis.linesDeleted}) across ${analysis.totalTestsDiscovered} discovered tests. Defect risk: ${riskScore}% (${riskLevel}).`,
      overallRiskScore: riskScore,
      overallRiskLevel: riskLevel,
      totalRepoTests: analysis.totalTestsDiscovered || tests.length,
      diffFiles,
      tests,
    })
  }

  return makeEmptyChangesetBase({
    id: project.id,
    repositoryUrl: ['github_oauth','github_url'].includes(project.sourceType) ? project.repoUrl : undefined,
    prNumber: project.metadata?.prNumber ? `PR #${project.metadata.prNumber}` : project.name,
    title: `Diff comparison: ${project.baseRef} ... ${project.targetRef}`,
    branch: project.targetRef || 'main',
    baseBranch: project.baseRef || 'main',
    commitSha: project.metadata?.commitSha || '—',
    author: project.userId.split('@')[0] || 'developer',
    authorRole: 'Repository',
    timestamp: new Date(project.createdAt).toLocaleDateString(),
    repo: project.repoUrl ? project.repoUrl.replace(/^https?:\/\/github\.com\//, '') : project.name,
    aiSummary: `Differential analysis for ${project.name} comparing ${project.baseRef} to ${project.targetRef}. No comparison results have been saved.`,
  })
}

export default function App() {
  // Always open on the cinematic video landing page first on web launch
  const [session, setSession] = useState<UserSession | null>(() => {
    if (
      typeof window !== 'undefined' &&
      (window.location.pathname === '/workspace' ||
        window.location.pathname === '/settings' ||
        window.location.pathname.startsWith('/settings/') ||
        window.location.search.includes('dashboard=true') ||
        window.location.search.includes('github_connected=1'))
    ) {
      return readStoredSession()
    }
    return null
  })
  // Signed-out visitors start on the cinematic landing page, then pick Log in or Sign up.
  const [authView, setAuthView] = useState<'landing' | AuthMode>(() => {
    const p = window.location.pathname
    if (p === '/signup') return 'sign-up'
    if (['/login', '/workspace', '/settings'].includes(p) || p.startsWith('/settings/')) return 'sign-in'
    return 'landing'
  })
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId>(
    () => parseSettingsSectionFromPath(window.location.pathname) ?? 'profile'
  )
  const [activePage, setActivePage] = useState<PageId>(() => {
    if (typeof window === 'undefined') return 'triage'
    if (parseSettingsSectionFromPath(window.location.pathname)) return 'settings'
    if (window.location.search.includes('github_connected=1') && !window.location.hash.includes('github_auth=')) {
      return 'import-project'
    }
    return 'triage'
  })
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem('codesentra.settings.theme')
      return saved === 'dark' || saved === 'system' || saved === 'light' ? saved : 'light'
    } catch {
      return 'light'
    }
  })
  const [projectRecords, setProjectRecords] = useState<ProjectRecord[]>([])
  const [projectError, setProjectError] = useState('')
  const [attempt, retry] = useState(0)
  const [githubStatus, setGithubStatus] = useState<GitHubOAuthStatus | null>(null)
  const [githubStatusAttempt, setGithubStatusAttempt] = useState(0)
  const [projectsLoaded, setProjectsLoaded] = useState(false)
  const [githubLoaded, setGithubLoaded] = useState(false)
  const [importInitialTab, setImportInitialTab] = useState<'github_connect' | 'github_url'>('github_connect')
  const [allChangesets, setAllChangesets] = useState<ChangesetAnalysis[]>([])
  const [selectedChangesetId, setSelectedChangesetId] = useState<string>('')
  const [threshold, setThreshold] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('codesentra.settings.threshold'))
      return Number.isFinite(saved) && saved >= 0 && saved <= 1 ? saved : 0.25
    } catch {
      return 0.25
    }
  })
  const updateThreshold = (value: number) => {
    const clamped = Math.max(0, Math.min(1, value))
    setThreshold(clamped)
    try { localStorage.setItem('codesentra.settings.threshold', String(clamped)) } catch {}
  }
  const [manualOverrides, setManualOverrides] = useState<Record<string, boolean>>({})
  const [completedMitigations, setCompletedMitigations] = useState<Record<string, boolean>>({})
  const [globalQuery, setGlobalQuery] = useState('')

  const isRunningTests = false
  // Only accept a callback initiated in this tab. Validate before persisting.
  const restoring = useRef(false)
  const authGeneration = useRef(0)
  useEffect(() => {
    if (window.location.search.includes('github_connected=1')) {
      if (!window.location.hash.includes('github_auth=')) {
        setActivePage('import-project')
      }
      const url = new URL(window.location.href)
      url.searchParams.delete('github_connected')
      url.searchParams.delete('github_login')
      window.history.replaceState(null, '', url.pathname + url.search + url.hash)
    }
  }, [])

  useEffect(() => {
    const token = new URLSearchParams(location.hash.slice(1)).get('github_auth')
    if (!token) return
    history.replaceState(null, '', location.pathname + location.search)
    let remember: string | null = 'true'
    try {
      const stored = sessionStorage.getItem('codesentra.github.remember')
      sessionStorage.removeItem('codesentra.github.remember')
      if (stored !== null) remember = stored
    } catch { /* default to remembering session */ }
    const generation = ++authGeneration.current
    void (async () => {
      try {
        const response = await fetch('/api/auth/me', {
          headers: { Authorization: 'Bearer ' + token },
          cache: 'no-store', signal: AbortSignal.timeout(15000),
        })
        if (!response.ok) throw new Error()
        const me = await response.json()
        if (!me.email || !me.name) throw new Error()
        if (generation !== authGeneration.current) return
        handleAuthenticated({ name: me.name, email: me.email, organization: me.organization || '',
          method: 'sso', accessToken: token }, remember === 'true')
      } catch {
        if (generation === authGeneration.current) location.replace('/login?github_error=failed')
      }
    })()
  }, [])

  // Keep the video homepage available. Resume only on a sign-in request.
  const resumeLogin = async () => {
    if (restoring.current) return
    const saved = readStoredSession()
    if (!saved?.accessToken || saved.method === 'passkey') return
    const generation = ++authGeneration.current
    restoring.current = true
    try {
      const me = await apiRequest<Pick<UserSession, 'name' | 'email' | 'organization'>>('/auth/me')
      if (generation !== authGeneration.current || readStoredSession()?.accessToken !== saved.accessToken) return
      handleAuthenticated({ ...saved, name: me.name, email: me.email, organization: me.organization },
        localStorage.getItem(SESSION_KEY) !== null)
    } catch (error) {
      // The API client handles expired tokens. Keep stored credentials on network failures.
      if (error instanceof ApiError && error.status === 401) setAuthView('sign-in')
    } finally {
      restoring.current = false
    }
  }

  // Apply theme mode when signed in; keep landing/auth pages crisp light.
  useEffect(() => {
    if (!session) {
      document.documentElement.removeAttribute('data-theme')
      return
    }
    return applyThemeMode(themeMode)
  }, [session, themeMode])

  // Load persisted per-user settings when authenticated
  useEffect(() => {
    if (!session || session.method === 'passkey' || !session.accessToken) return
    let active = true
    fetchUserSettings()
      .then((data) => {
        if (!active) return
        setThemeMode(data.appearance.themeMode)
        try { window.localStorage.setItem('codesentra.settings.theme', data.appearance.themeMode) } catch {}
        if (Number.isFinite(data.analysis.riskThreshold)) {
          updateThreshold(data.analysis.riskThreshold)
        }
      })
      .catch(() => {
        // Keep local defaults if settings endpoint is temporarily unavailable
      })
    return () => { active = false }
  }, [session?.email, session?.accessToken])

  // Keep /settings/<section> URL synced with browser history
  useEffect(() => {
    const onPopState = () => {
      const parsed = parseSettingsSectionFromPath(window.location.pathname)
      if (parsed) {
        setSettingsSection(parsed)
        setActivePage('settings')
      } else if (window.location.pathname === '/workspace') {
        setActivePage((prev) => (prev === 'settings' ? 'triage' : prev))
      }
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const navigatePage = (page: PageId, nextSection?: SettingsSectionId) => {
    if (page === 'settings') {
      const sec = nextSection ?? settingsSection
      setSettingsSection(sec)
      const targetPath = `/settings/${sec}`
      if (window.location.pathname !== targetPath) {
        window.history.pushState(null, '', targetPath)
      }
    } else if (window.location.pathname.startsWith('/settings')) {
      window.history.pushState(null, '', '/workspace')
    }
    setActivePage(page)
  }

  const handleSettingsSectionChange = (section: SettingsSectionId) => {
    setSettingsSection(section)
    const targetPath = `/settings/${section}`
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath)
    }
  }

  const handleSessionUpdate = (patch: Partial<UserSession>) => {
    setSession((prev) => {
      if (!prev) return prev
      const next = { ...prev, ...patch }
      try {
        const useLocal = window.localStorage.getItem(SESSION_KEY) !== null
        const target = useLocal ? window.localStorage : window.sessionStorage
        target.setItem(SESSION_KEY, JSON.stringify(next))
      } catch {
        // ignore storage errors
      }
      return next
    })
  }

  const handleThemeChange = (mode: ThemeMode) => {
    setThemeMode(mode)
    try { window.localStorage.setItem('codesentra.settings.theme', mode) } catch {}
  }

  useEffect(() => {
    const isProtectedPath =
      window.location.pathname === '/workspace' ||
      window.location.pathname === '/settings' ||
      window.location.pathname.startsWith('/settings/')
    if (isProtectedPath && !session && !new URLSearchParams(location.search).has('github_error')) {
      void resumeLogin()
    }
    const sync = (event: StorageEvent) => {
      if (event.key !== SESSION_KEY && event.key !== null) return
      if (session?.accessToken && readStoredSession()?.accessToken !== session.accessToken) {
        location.replace('/workspace')
      }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [authView, session])

  // Load real GitHub connection status per authenticated user (never cached across accounts)
  const refreshGitHubStatus = async () => {
    if (!session || session.method === 'passkey' || !session.accessToken) {
      setGithubStatus(null)
      setGithubLoaded(true)
      return
    }
    try {
      const st = await getGitHubOAuthStatus()
      setGithubStatus(st)
    } catch {
      setGithubStatus({ connected: false, authorizationAvailable: true, reconnectRequired: false })
    } finally {
      setGithubLoaded(true)
    }
  }

  useEffect(() => {
    if (!session) {
      setGithubStatus(null)
      setGithubLoaded(false)
      return
    }
    if (session.method === 'passkey') {
      setGithubStatus(null)
      setGithubLoaded(true)
      return
    }
    setGithubLoaded(false)
    let active = true
    getGitHubOAuthStatus()
      .then((st) => { if (active) setGithubStatus(st) })
      .catch(() => { if (active) setGithubStatus({ connected: false, authorizationAvailable: true, reconnectRequired: false }) })
      .finally(() => { if (active) setGithubLoaded(true) })
    return () => { active = false }
  }, [session?.email, session?.accessToken, githubStatusAttempt])

  // Load real saved projects from backend whenever user signs in (no static mock data for real users)
  useEffect(() => {
    setProjectError('')
    if (!session) {
      setAllChangesets([])
      setProjectRecords([])
      setSelectedChangesetId('')
      setProjectsLoaded(false)
      return
    }
    if (session.method === 'passkey') {
      // Demo mode only
      setAllChangesets(CHANGESETS)
      setSelectedChangesetId(CHANGESETS[0].id)
      setProjectsLoaded(true)
      return
    }
    setProjectsLoaded(false)
    let active = true
    const lastKey = `codesentra.lastProject.${session.email.toLowerCase()}`
    listProjectRecords(session.email).then((res) => {
      if (!active) return
      if (!res.success) {
        setProjectError(res.error || 'Project list unavailable.')
        setProjectsLoaded(true)
        return
      }
      const mapped = res.data.map(projectToChangeset)
      setProjectRecords(res.data)
      setAllChangesets(mapped)
      if (mapped.length > 0) {
        let remembered = ''
        try { remembered = window.localStorage.getItem(lastKey) || '' } catch {}
        setSelectedChangesetId((prev) =>
          mapped.some((c) => c.id === prev)
            ? prev
            : mapped.some((c) => c.id === remembered)
              ? remembered
              : mapped[0].id
        )
      } else {
        setSelectedChangesetId('')
      }
      setProjectsLoaded(true)
    })
    return () => {
      active = false
    }
  }, [session?.email, session?.accessToken, attempt])

  const emptyChangeset: ChangesetAnalysis = useMemo(
    () =>
      makeEmptyChangesetBase({
        author: session?.name || 'Developer',
        title: 'No repository imported yet',
        repo: 'No repository selected',
        aiSummary:
          'Connect your GitHub account and import a repository to run diff inspection, risk scoring, and regression test selection.',
      }),
    [session?.name]
  )

  const selectedChangeset = useMemo(
    () => allChangesets.find((c) => c.id === selectedChangesetId) ?? allChangesets[0] ?? emptyChangeset,
    [allChangesets, selectedChangesetId, emptyChangeset]
  )

  const handleSelectChangeset = (id: string) => {
    const next = allChangesets.find((c) => c.id === id)
    if (!next) return
    setSelectedChangesetId(id)
    setThreshold(next.recommendedThreshold)
    setManualOverrides({})
    if (session && session.method !== 'passkey') {
      try { window.localStorage.setItem(`codesentra.lastProject.${session.email.toLowerCase()}`, id) } catch {}
    }
  }

  const handleProjectImported = (project: ProjectRecord) => {
    const cs = projectToChangeset(project)
    setProjectRecords((prev) => [project, ...prev.filter((p) => p.id !== project.id)])
    setAllChangesets((prev) => [cs, ...prev.filter((c) => c.id !== cs.id)])
    setManualOverrides({})
    setSelectedChangesetId(cs.id)
    if (session && session.method !== 'passkey') {
      try { window.localStorage.setItem(`codesentra.lastProject.${session.email.toLowerCase()}`, cs.id) } catch {}
    }
    if (project.sourceType !== 'local_git') setActivePage('dashboard')
  }

  const handleSelectProject = (project: ProjectRecord) => {
    const cs = projectToChangeset(project)
    setAllChangesets((prev) => [cs, ...prev.filter((c) => c.id !== cs.id)])
    setManualOverrides({})
    setSelectedChangesetId(cs.id)
    setActivePage(cs.diffFiles.length ? 'triage' : 'dashboard')
  }

  const selectedTests = useMemo(() => {
    const fallback = !!selectedChangeset.analysis && !selectedChangeset.tests.some(t => t.confidence >= threshold)
    return selectedChangeset.tests.filter((t) => {
      if (manualOverrides[t.id] !== undefined) return manualOverrides[t.id]
      return fallback || t.confidence >= threshold
    })
  }, [selectedChangeset, threshold, manualOverrides])

  const failedTestCount = useMemo(
    () => selectedTests.filter((t) => t.lastRunStatus === 'failed').length,
    [selectedTests]
  )

  const handleToggleManualOverride = (testId: string, nextSelected: boolean) => {
    setManualOverrides((prev) => ({ ...prev, [testId]: nextSelected }))
  }

  const handleToggleMitigation = (id: string) => {
    const defaultVal =
      selectedChangeset.mitigations.find((m) => m.id === id)?.completed ?? false
    setCompletedMitigations((prev) => ({
      ...prev,
      [id]: !(prev[id] ?? defaultVal),
    }))
  }

  const handleRunSelectedTests = () => setActivePage(session?.method === 'passkey' ? 'test-selection' : 'test-results')

  const handleAuthenticated = (next: UserSession, remember: boolean) => {
    authGeneration.current++
    try {
      const target = remember ? window.localStorage : window.sessionStorage
      const other = remember ? window.sessionStorage : window.localStorage
      target.setItem(SESSION_KEY, JSON.stringify(next))
      other.removeItem(SESSION_KEY)
    } catch {
      // Storage can be unavailable (private mode); the session still lives in memory.
    }
    const targetSection = parseSettingsSectionFromPath(window.location.pathname)
    setGlobalQuery('')
    if (targetSection) {
      setSettingsSection(targetSection)
      setActivePage('settings')
      window.history.replaceState(null, '', `/settings/${targetSection}`)
    } else if (window.location.search.includes('github_connected=1')) {
      setActivePage('import-project')
      window.history.replaceState(null, '', '/workspace')
    } else {
      setActivePage('triage')
      window.history.replaceState(null, '', '/workspace')
    }
    setSession(next)
  }

  const handleSignOut = (revoke = true) => {
    if (revoke && session?.accessToken) {
      void fetch('/api/auth/logout', {method:'POST', keepalive:true,
        headers:{Authorization:'Bearer '+session.accessToken}})
        .then(r=>{if(!r.ok && r.status!==401) throw Error()})
        .catch(()=>console.warn('Signed out on this device. Server revocation could not be confirmed.'))
    }
    setAllChangesets([])
    setProjectRecords([])
    setSelectedChangesetId('')
    authGeneration.current++
    try {
      window.localStorage.removeItem(SESSION_KEY)
      window.sessionStorage.removeItem(SESSION_KEY)
    } catch {
      // ignore
    }
    setGlobalQuery('')
    setManualOverrides({})
    setCompletedMitigations({})
    window.history.replaceState(null, '', '/')
    setAuthView('landing')
    setSession(null)
  }

  useEffect(() => {
    const expired = () => { handleSignOut(false); window.history.replaceState(null, '', '/login'); setAuthView('sign-in') }
    window.addEventListener('session-expired', expired)
    return () => window.removeEventListener('session-expired', expired)
  }, [])

  if (!session) {
    if (authView === 'landing') {
      return (
        <LandingPage
          onAuth={mode => {
            window.history.replaceState(null, '', mode === 'sign-up' ? '/signup' : '/login')
            setAuthView(mode)
          }}
          onExploreDemo={() => {
            const demoUser: UserSession = {
              name: 'Elena Vance',
              email: 'elena.vance@acme.dev',
              organization: 'Acme Platform Engineering',
              method: 'passkey',
            }
            handleAuthenticated(demoUser, true)
          }}
        />
      )
    }
    return (
      <AuthPage
        key={authView}
        initialMode={authView}
        onAuthenticated={handleAuthenticated}
        onBack={() => { authGeneration.current++; window.history.replaceState(null, '', '/'); setAuthView('landing') }}
      />
    )
  }

  // 3-state SaaS gating for real authenticated accounts:
  // A: GitHub not connected (or needs reconnect) & no imported projects -> OnboardingPage ("Let's connect your code.")
  // B: GitHub connected & no imported projects -> OnboardingPage ("Your workspace is ready.")
  // C: Repositories imported -> Full workspace backed by real user data only
  const isRealUser = session.method !== 'passkey'
  const workspaceReady = !isRealUser || (projectsLoaded && githubLoaded)

  if (!workspaceReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B1220] text-[#9FB2CC] text-[13px]">
        Loading your workspace…
      </div>
    )
  }

  const showFirstTimeOnboarding =
    isRealUser &&
    !projectError &&
    allChangesets.length === 0 &&
    !['import-project', 'settings'].includes(activePage)

  if (showFirstTimeOnboarding) {
    return (
      <ErrorBoundary>
        <OnboardingPage
          user={session}
          githubStatus={githubStatus ?? { connected: false, authorizationAvailable: true, reconnectRequired: false }}
          onRefreshStatus={refreshGitHubStatus}
          onOpenImport={() => {
            setImportInitialTab('github_connect')
            navigatePage('import-project')
          }}
          onOpenPublicImport={() => {
            setImportInitialTab('github_url')
            navigatePage('import-project')
          }}
          onNavigate={navigatePage}
          onSignOut={() => handleSignOut()}
        />
      </ErrorBoundary>
    )
  }

  if (activePage === 'triage') {
    return (
      <ErrorBoundary>
      <React.Suspense fallback={<div className="h-screen flex items-center justify-center bg-[var(--cs-canvas)] text-[var(--cs-ink-muted)] text-[13px]">Loading workspace…</div>}>
        <TriageInboxPage
          user={session}
          changesets={allChangesets}
          selectedChangesetId={selectedChangesetId || selectedChangeset.id}
          selectedTests={selectedTests}
          globalQuery={globalQuery}
          onGlobalQueryChange={setGlobalQuery}
          onSelectChangeset={handleSelectChangeset}
          onNavigate={navigatePage}
          onSignOut={() => handleSignOut()}
        />
      </React.Suspense>
      </ErrorBoundary>
    )
  }

  const needsData = !['dashboard','projects','import-project','reports','issues','pulls','actions','settings','impact-analysis','dependency-graph'].includes(activePage) &&
    (!selectedChangeset.diffFiles.length ||
     (session.method !== 'passkey' && ['impact-analysis','dependency-graph','test-results'].includes(activePage)))
  return (
    <AppShell
      user={session}
      onSignOut={()=>handleSignOut()}
      onViewLanding={() => { window.history.replaceState(null, '', '/'); setAuthView('landing'); setSession(null) }}
      activePage={activePage}
      onNavigate={navigatePage}
      changesets={allChangesets}
      selectedChangeset={selectedChangeset}
      onSelectChangeset={handleSelectChangeset}
      selectedTestCount={selectedTests.length}
      failedTestCount={failedTestCount}
      isRunningTests={isRunningTests}
      onRunSelectedTests={handleRunSelectedTests}
      globalQuery={globalQuery}
      onGlobalQueryChange={setGlobalQuery}
    >
      <ErrorBoundary>
      <React.Suspense fallback={<p role="status" className="p-4 text-muted">Loading workspace…</p>}>
      {isRealUser && githubStatus?.reconnectRequired && activePage !== 'settings' && (
        <div
          role="alert"
          className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[var(--cs-warn-border)] bg-[var(--cs-warn-bg)] px-4 py-2.5 text-[13px] text-[var(--cs-warn)]"
        >
          <span>GitHub authorization expired or was revoked. Reconnect GitHub to sync repositories and run analyses.</span>
          <button
            type="button"
            onClick={() => navigatePage('settings', 'integrations')}
            className="rounded-[5px] border border-[var(--cs-warn-border)] bg-[var(--cs-surface)] px-3 py-1 text-[12px] font-medium text-[var(--cs-ink)] cursor-pointer"
          >
            Reconnect GitHub
          </button>
        </div>
      )}
      {projectError && (
        <section role="alert" className="mb-5 border border-line p-4">
          <h2>Could not load your projects</h2>
          <p className="my-2 text-sm">{projectError}</p>
          <button className="underline" onClick={() => retry(value => value + 1)}>Try again</button>
        </section>
      )}
      {session.method !== 'passkey' && selectedChangeset.analysis && ['code-comparison','test-selection','ai-risk','reports','test-results'].includes(activePage) ?
        <RepositoryReview key={selectedChangeset.id} project={selectedChangeset} page={activePage} chosen={selectedTests}
          query={globalQuery} threshold={threshold} setThreshold={updateThreshold} toggle={handleToggleManualOverride}
          reset={()=>setManualOverrides({})} navigate={setActivePage}/> : needsData ? <section className="p-6 border border-line rounded-[6px] bg-paper">
        <h1 className="text-xl font-semibold">No results for this view</h1>
        <p className="my-4 text-muted">This project has no saved {activePage === 'test-results' ? 'test run' : 'analysis'} for this view. Choose another project or review your import.</p>
        <button onClick={()=>setActivePage('projects')} className="text-sage">View projects →</button>
      </section> : <>
      {activePage !== 'dashboard' && !['projects','import-project'].includes(activePage) && (
        <p className="text-sm text-muted mb-5">{session.method === 'passkey' ? 'Sample data · No tests executed.' : 'No recorded execution.'}</p>
      )}
      {activePage === 'projects' && (
        <ProjectsPage
          user={session}
          onNavigate={setActivePage}
          onSelectProject={handleSelectProject}
          onDeleted={id=>{ setAllChangesets(items=>items.filter(c=>c.id!==id)); setManualOverrides({}) }}
        />
      )}
      {activePage === 'import-project' && (
        <ImportProjectPage
          key={importInitialTab}
          user={session}
          initialTab={importInitialTab}
          onNavigate={navigatePage}
          onProjectImported={handleProjectImported}
          onGitHubStatusChange={() => setGithubStatusAttempt((n) => n + 1)}
        />
      )}
      {activePage === 'dashboard' && (
        <DashboardPage query={globalQuery}
          changeset={selectedChangeset}
          allChangesets={allChangesets}
          selectedTests={selectedTests}
          onSelectChangeset={handleSelectChangeset}
          onNavigate={setActivePage}
          onProjectImported={handleProjectImported}
          onRunSelectedTests={handleRunSelectedTests}
        />
      )}
      {(activePage === 'issues' || activePage === 'pulls' || activePage === 'actions') && (
        <RepoActivityPage
          changeset={selectedChangeset}
          kind={activePage}
          query={globalQuery}
          onNavigate={setActivePage}
        />
      )}
      {activePage === 'code-comparison' && (
        <CodeComparisonPage
          changeset={selectedChangeset}
          globalQuery={globalQuery}
          onNavigate={setActivePage}
        />
      )}
      {(activePage === 'impact-analysis' || activePage === 'dependency-graph') && session.method !== 'passkey' && (
        <ImpactGraphPage
          changeset={selectedChangeset}
          chosen={selectedTests}
          threshold={threshold}
          query={globalQuery}
          onNavigate={setActivePage}
        />
      )}
      {activePage === 'impact-analysis' && session.method === 'passkey' && (
        <ImpactAnalysisPage
          changeset={selectedChangeset}
          globalQuery={globalQuery}
          onNavigate={setActivePage}
        />
      )}
      {activePage === 'dependency-graph' && session.method === 'passkey' && (
        <DependencyVisualizationPage
          changeset={selectedChangeset}
          onNavigate={setActivePage}
        />
      )}
      {activePage === 'ai-risk' && (
        <AiRiskAssessmentPage
          changeset={selectedChangeset}
          completedMitigations={completedMitigations}
          onToggleMitigation={handleToggleMitigation}
          onNavigate={setActivePage}
          onRunSelectedTests={handleRunSelectedTests}
        />
      )}
      {activePage === 'test-selection' && (
        <RegressionTestSelectionPage
          changeset={selectedChangeset}
          threshold={threshold}
          onThresholdChange={setThreshold}
          manualOverrides={manualOverrides}
          onToggleManualOverride={handleToggleManualOverride}
          onResetOverrides={() => setManualOverrides({})}
          selectedTests={selectedTests}
          globalQuery={globalQuery}
          onRunSelectedTests={handleRunSelectedTests}
        />
      )}
      {activePage === 'test-results' && <p>Demo data has no execution history. Import a repository to prepare a test run.</p>}
      {activePage === 'reports' && (
        <ReportsPage
          changeset={selectedChangeset}
          allChangesets={allChangesets}
          trendData={session.method === 'passkey' ? REPORT_TREND_DATA : []}
          hotspots={session.method === 'passkey' ? MODULE_HOTSPOTS : []}
        />
      )}
      {activePage === 'settings' && (
        <SettingsPage
          user={session}
          section={settingsSection}
          onSectionChange={handleSettingsSectionChange}
          threshold={threshold}
          onThresholdChange={updateThreshold}
          themeMode={themeMode}
          onThemeChange={handleThemeChange}
          projects={projectRecords}
          onProjectsRefresh={() => retry((v) => v + 1)}
          onResetOverrides={() => setManualOverrides({})}
          onUserUpdate={handleSessionUpdate}
          onNavigate={navigatePage}
          onSignOut={() => handleSignOut()}
        />
      )}
    </>}
      </React.Suspense>
      </ErrorBoundary>
    </AppShell>
  )
}

