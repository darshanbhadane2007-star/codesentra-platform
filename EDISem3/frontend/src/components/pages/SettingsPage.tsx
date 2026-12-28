import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  FolderGit2,
  GitBranch,
  KeyRound,
  Link2,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Shield,
  SlidersHorizontal,
  Sun,
  Trash2,
  User,
  XCircle,
} from 'lucide-react'
import {
  disconnectGitHubOAuth,
  getGitHubOAuthStatus,
  startGitHubOAuth,
  type GitHubOAuthStatus,
} from '../../services/githubService'
import {
  changeAccountPassword,
  clearSmtpConfig,
  deleteAllUserData,
  deleteUserAccount,
  fetchAccountOverview,
  fetchUserSettings,
  revokeAllSessions,
  saveSmtpConfig,
  saveUserSettings,
  sendNotificationTest,
  updateProjectBranches,
  updateUserProfile,
  type AccountOverview,
  type SettingsSectionId,
  type ThemeMode,
  type UserSettingsData,
} from '../../services/settingsService'
import type { PageId } from '../../types/analysis'
import type { UserSession } from '../../types/auth'
import type { ProjectRecord } from '../../types/project'

interface SettingsPageProps {
  user: UserSession
  section: SettingsSectionId
  onSectionChange: (section: SettingsSectionId) => void
  threshold: number
  onThresholdChange: (value: number) => void
  themeMode: ThemeMode
  onThemeChange: (mode: ThemeMode) => void
  projects: ProjectRecord[]
  onProjectsRefresh: () => void
  onResetOverrides: () => void
  onUserUpdate: (patch: Partial<UserSession>) => void
  onNavigate: (page: PageId) => void
  onSignOut: () => void
}

const SECTIONS: { id: SettingsSectionId; label: string; description: string; icon: React.FC<{ size?: number }> }[] = [
  { id: 'profile', label: 'Profile', description: 'Identity and display details', icon: User },
  { id: 'account', label: 'Account', description: 'Password, sign-in methods, sessions', icon: Shield },
  { id: 'integrations', label: 'Integrations', description: 'GitHub OAuth connection', icon: Link2 },
  { id: 'repositories', label: 'Repositories', description: 'Connected repos and branches', icon: FolderGit2 },
  { id: 'analysis', label: 'Analysis', description: 'Risk threshold and test selection', icon: SlidersHorizontal },
  { id: 'notifications', label: 'Notifications', description: 'Email and n8n webhook alerts', icon: Bell },
  { id: 'appearance', label: 'Appearance', description: 'Light, dark, or system theme', icon: Palette },
  { id: 'danger', label: 'Danger zone', description: 'Delete data or account', icon: AlertTriangle },
]

function initialsOf(name: string) {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]).join('').toUpperCase() || '?'
}

function emptySettings(threshold: number, themeMode: ThemeMode): UserSettingsData {
  return {
    analysis: {
      riskThreshold: threshold,
      autoSelectModified: true,
      includeDownstreamTests: true,
    },
    notifications: {
      emailEnabled: false,
      emailAddress: '',
      n8nWebhookEnabled: false,
      n8nWebhookUrl: '',
    },
    appearance: { themeMode },
  }
}

export function SettingsPage({
  user,
  section,
  onSectionChange,
  threshold,
  onThresholdChange,
  themeMode,
  onThemeChange,
  projects,
  onProjectsRefresh,
  onResetOverrides,
  onUserUpdate,
  onNavigate,
  onSignOut,
}: SettingsPageProps) {
  const isDemo = user.method === 'passkey'

  // Shared banner messages
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const showSuccess = useCallback((msg: string) => {
    setErrorMsg(null)
    setSuccessMsg(msg)
  }, [])

  const showError = useCallback((msg: string) => {
    setSuccessMsg(null)
    setErrorMsg(msg)
  }, [])

  // Persisted workspace settings (Analysis, Notifications, Appearance)
  const [savedSettings, setSavedSettings] = useState<UserSettingsData>(() => emptySettings(threshold, themeMode))
  const [draftSettings, setDraftSettings] = useState<UserSettingsData>(() => emptySettings(threshold, themeMode))
  const [settingsLoading, setSettingsLoading] = useState(!isDemo)
  const [settingsLoadError, setSettingsLoadError] = useState<string | null>(null)
  const [settingsSaving, setSettingsSaving] = useState(false)

  // Profile form state
  const [profileName, setProfileName] = useState(user.name)
  const [profileOrg, setProfileOrg] = useState(user.organization)
  const [profileAvatar, setProfileAvatar] = useState(user.avatarUrl || '')
  const [profileSaving, setProfileSaving] = useState(false)

  // Account state
  const [account, setAccount] = useState<AccountOverview | null>(null)
  const [accountLoading, setAccountLoading] = useState(false)
  const [accountError, setAccountError] = useState<string | null>(null)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordSaving, setPasswordSaving] = useState(false)
  const [revokingSessions, setRevokingSessions] = useState(false)

  // Integrations (GitHub) state
  const [ghStatus, setGhStatus] = useState<GitHubOAuthStatus | null>(null)
  const [ghLoading, setGhLoading] = useState(false)
  const [ghError, setGhError] = useState<string | null>(null)
  const [ghConnecting, setGhConnecting] = useState(false)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)

  // Repositories branch drafts
  const [repoDrafts, setRepoDrafts] = useState<Record<string, { defaultBranch: string; baseRef: string }>>({})
  const [repoSavingId, setRepoSavingId] = useState<string | null>(null)

  // Notification test states
  const [testingChannel, setTestingChannel] = useState<'email' | 'n8n' | null>(null)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)

  // Connect Gmail / custom SMTP state (password is write-only, never returned from backend)
  const [smtpPreset, setSmtpPreset] = useState<'gmail' | 'custom'>('gmail')
  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com')
  const [smtpPort, setSmtpPort] = useState(587)
  const [smtpUsername, setSmtpUsername] = useState('')
  const [smtpPassword, setSmtpPassword] = useState('')
  const [smtpFromEmail, setSmtpFromEmail] = useState('')
  const [smtpUseTls, setSmtpUseTls] = useState(true)
  const [smtpSaving, setSmtpSaving] = useState(false)
  const [smtpClearing, setSmtpClearing] = useState(false)

  // Danger zone typed confirmations
  const [deleteDataText, setDeleteDataText] = useState('')
  const [deletingData, setDeletingData] = useState(false)
  const [deleteAccountText, setDeleteAccountText] = useState('')
  const [deletingAccount, setDeletingAccount] = useState(false)

  // Unsaved-changes guard when switching sections
  const [pendingSection, setPendingSection] = useState<SettingsSectionId | null>(null)

  useEffect(() => {
    setProfileName(user.name)
    setProfileOrg(user.organization)
    setProfileAvatar(user.avatarUrl || '')
  }, [user.name, user.organization, user.avatarUrl])

  const profileDirty =
    profileName.trim() !== user.name.trim() ||
    profileOrg.trim() !== user.organization.trim() ||
    profileAvatar.trim() !== (user.avatarUrl || '').trim()

  const preferencesDirty = useMemo(
    () =>
      JSON.stringify({
        analysis: draftSettings.analysis,
        notifications: draftSettings.notifications,
        appearance: draftSettings.appearance,
      }) !==
      JSON.stringify({
        analysis: savedSettings.analysis,
        notifications: savedSettings.notifications,
        appearance: savedSettings.appearance,
      }),
    [draftSettings, savedSettings]
  )

  const hasUnsavedChanges =
    (section === 'profile' && profileDirty) ||
    (['analysis', 'notifications', 'appearance'].includes(section) && preferencesDirty)

  // Browser unload warning when unsaved changes exist
  useEffect(() => {
    if (!hasUnsavedChanges) return
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasUnsavedChanges])

  const onThemeChangeRef = useRef(onThemeChange)
  const onThresholdChangeRef = useRef(onThresholdChange)
  onThemeChangeRef.current = onThemeChange
  onThresholdChangeRef.current = onThresholdChange

  // Load settings from backend
  const loadSettings = useCallback(async () => {
    if (isDemo) {
      setSettingsLoading(false)
      return
    }
    setSettingsLoading(true)
    setSettingsLoadError(null)
    try {
      const data = await fetchUserSettings()
      setSavedSettings(data)
      setDraftSettings(data)
      if (data.smtp) {
        const isGmail = !data.smtp.host || data.smtp.host.toLowerCase() === 'smtp.gmail.com'
        setSmtpPreset(isGmail ? 'gmail' : 'custom')
        setSmtpHost(data.smtp.host || 'smtp.gmail.com')
        setSmtpPort(data.smtp.port || 587)
        setSmtpUsername(data.smtp.username || '')
        setSmtpFromEmail(data.smtp.fromEmail || '')
        setSmtpUseTls(data.smtp.useTls ?? true)
        setSmtpPassword('')
      }
      onThemeChangeRef.current(data.appearance.themeMode)
      onThresholdChangeRef.current(data.analysis.riskThreshold)
    } catch (e) {
      setSettingsLoadError(e instanceof Error ? e.message : 'Unable to load settings.')
    } finally {
      setSettingsLoading(false)
    }
  }, [isDemo])

  const loadAccount = useCallback(async () => {
    if (isDemo) return
    setAccountLoading(true)
    setAccountError(null)
    try {
      setAccount(await fetchAccountOverview())
    } catch (e) {
      setAccountError(e instanceof Error ? e.message : 'Unable to load account details.')
    } finally {
      setAccountLoading(false)
    }
  }, [isDemo])

  const loadGitHub = useCallback(async () => {
    if (isDemo) return
    setGhLoading(true)
    setGhError(null)
    try {
      setGhStatus(await getGitHubOAuthStatus())
    } catch (e) {
      setGhError(e instanceof Error ? e.message : 'Unable to check GitHub integration status.')
    } finally {
      setGhLoading(false)
    }
  }, [isDemo])

  useEffect(() => {
    void loadSettings()
    void loadAccount()
    void loadGitHub()
  }, [loadSettings, loadAccount, loadGitHub])

  // Initialize repository branch drafts
  useEffect(() => {
    const next: Record<string, { defaultBranch: string; baseRef: string }> = {}
    for (const p of projects) {
      next[p.id] = {
        defaultBranch: p.defaultBranch || p.baseRef || 'main',
        baseRef: p.baseRef || p.defaultBranch || 'main',
      }
    }
    setRepoDrafts(next)
  }, [projects])

  const requestSectionChange = (next: SettingsSectionId) => {
    if (next === section) return
    if (hasUnsavedChanges) {
      setPendingSection(next)
      return
    }
    setSuccessMsg(null)
    setErrorMsg(null)
    setTestResult(null)
    onSectionChange(next)
  }

  const discardUnsaved = () => {
    setProfileName(user.name)
    setProfileOrg(user.organization)
    setProfileAvatar(user.avatarUrl || '')
    setDraftSettings(savedSettings)
    onThemeChange(savedSettings.appearance.themeMode)
    setErrorMsg(null)
  }

  const handleSaveProfile = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (isDemo) {
      showError('Sign in with a CodeSentra account to update your profile.')
      return
    }
    const name = profileName.trim()
    if (!name) {
      showError('Display name is required.')
      return
    }
    const avatarUrl = profileAvatar.trim()
    if (avatarUrl && !avatarUrl.startsWith('https://')) {
      showError('Avatar URL must start with https://.')
      return
    }
    setProfileSaving(true)
    try {
      const updated = await updateUserProfile({ name, organization: profileOrg.trim(), avatarUrl })
      onUserUpdate({ name: updated.name, organization: updated.organization, avatarUrl: updated.avatarUrl || '' })
      showSuccess('Profile saved.')
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to save profile.')
    } finally {
      setProfileSaving(false)
    }
  }

  const handleSavePreferences = async () => {
    if (isDemo) {
      // Demo only applies threshold & theme locally
      onThresholdChange(draftSettings.analysis.riskThreshold)
      onThemeChange(draftSettings.appearance.themeMode)
      setSavedSettings(draftSettings)
      showSuccess('Preferences applied locally for this demo session.')
      return
    }
    setSettingsSaving(true)
    try {
      const updated = await saveUserSettings({
        analysis: draftSettings.analysis,
        notifications: draftSettings.notifications,
        appearance: draftSettings.appearance,
      })
      setSavedSettings(updated)
      setDraftSettings(updated)
      onThresholdChange(updated.analysis.riskThreshold)
      onThemeChange(updated.appearance.themeMode)
      showSuccess('Changes saved.')
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Could not save settings.')
    } finally {
      setSettingsSaving(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isDemo) {
      showError('Password management is disabled in demo mode.')
      return
    }
    if (newPassword.length < 8) {
      showError('New password must be at least 8 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      showError('New password and confirmation do not match.')
      return
    }
    setPasswordSaving(true)
    try {
      const res = await changeAccountPassword({ currentPassword, newPassword })
      onUserUpdate({ accessToken: res.accessToken })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      await loadAccount()
      showSuccess('Password updated. Other sessions have been signed out.')
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Could not update password.')
    } finally {
      setPasswordSaving(false)
    }
  }

  const handleRevokeAll = async () => {
    if (isDemo) {
      showError('Session revocation is disabled in demo mode.')
      return
    }
    setRevokingSessions(true)
    try {
      const res = await revokeAllSessions()
      onUserUpdate({ accessToken: res.accessToken })
      await loadAccount()
      showSuccess('All other sessions have been signed out.')
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Could not revoke sessions.')
    } finally {
      setRevokingSessions(false)
    }
  }

  const handleConnectGitHub = async () => {
    if (isDemo) {
      showError('Sign in with a CodeSentra account to connect GitHub.')
      return
    }
    setGhConnecting(true)
    setGhError(null)
    try {
      await startGitHubOAuth()
    } catch (err) {
      setGhError(err instanceof Error ? err.message : 'Could not start GitHub authorization.')
      setGhConnecting(false)
    }
  }

  const handleDisconnectGitHub = async () => {
    setDisconnecting(true)
    setGhError(null)
    try {
      await disconnectGitHubOAuth()
      setConfirmDisconnect(false)
      await Promise.all([loadGitHub(), loadAccount()])
      showSuccess('GitHub disconnected.')
    } catch (err) {
      setGhError(err instanceof Error ? err.message : 'Could not disconnect GitHub.')
    } finally {
      setDisconnecting(false)
    }
  }

  const handleSaveProjectBranch = async (project: ProjectRecord) => {
    const draft = repoDrafts[project.id]
    if (!draft) return
    if (isDemo) {
      showError('Sign in with a CodeSentra account to edit repository branches.')
      return
    }
    setRepoSavingId(project.id)
    try {
      await updateProjectBranches(project.id, {
        defaultBranch: draft.defaultBranch.trim(),
        baseRef: draft.baseRef.trim(),
      })
      onProjectsRefresh()
      showSuccess(`Updated branch settings for ${project.name}.`)
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Could not update branch settings.')
    } finally {
      setRepoSavingId(null)
    }
  }

  const handleSendTestNotification = async (channel: 'email' | 'n8n') => {
    if (isDemo) {
      setTestResult({ ok: false, message: 'Sign in with a CodeSentra account to send test notifications.' })
      return
    }
    setTestingChannel(channel)
    setTestResult(null)
    try {
      const res = await sendNotificationTest({
        channel,
        emailAddress: channel === 'email' ? draftSettings.notifications.emailAddress.trim() : undefined,
        webhookUrl: channel === 'n8n' ? draftSettings.notifications.n8nWebhookUrl.trim() : undefined,
      })
      const providerLabel =
        res.provider === 'resend' ? 'Resend' : res.provider === 'gmail' ? 'Gmail' : 'SMTP'
      setTestResult({
        ok: true,
        message:
          channel === 'email'
            ? `Test email sent to ${res.recipient ?? draftSettings.notifications.emailAddress.trim()} via ${providerLabel}.`
            : `Test webhook delivered (HTTP ${res.statusCode ?? 200}).`,
      })
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Test notification failed.',
      })
    } finally {
      setTestingChannel(null)
    }
  }

  const handleSaveSmtp = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isDemo) {
      showError('Sign in with a CodeSentra account to connect Gmail or SMTP.')
      return
    }
    const host = smtpPreset === 'gmail' ? 'smtp.gmail.com' : smtpHost.trim()
    const port = smtpPreset === 'gmail' ? 587 : Number(smtpPort) || 587
    const useTls = smtpPreset === 'gmail' ? true : smtpUseTls
    if (!host || !smtpUsername.trim()) {
      showError('Enter your Gmail address (or SMTP username).')
      return
    }
    if (!smtpPassword && !savedSettings.smtp?.hasPassword) {
      showError('Enter your 16-character Google App Password (or SMTP password).')
      return
    }
    setSmtpSaving(true)
    try {
      const status = await saveSmtpConfig({
        host,
        port,
        username: smtpUsername.trim(),
        password: smtpPassword,
        fromEmail: smtpFromEmail.trim(),
        useTls,
      })
      setSmtpPassword('')
      const provider = status.configured ? (status.isGmail ? 'gmail' : 'smtp') : 'none'
      setSavedSettings((prev) => ({
        ...prev,
        smtp: status,
        emailDeliveryConfigured: status.configured || prev.emailDeliveryConfigured,
        emailDeliveryProvider: status.configured ? provider : prev.emailDeliveryProvider,
      }))
      showSuccess(status.isGmail ? 'Gmail connected (App Password encrypted).' : 'SMTP settings saved (password encrypted).')
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Could not save Gmail / SMTP settings.')
    } finally {
      setSmtpSaving(false)
    }
  }

  const handleClearSmtp = async () => {
    if (isDemo) return
    setSmtpClearing(true)
    try {
      const status = await clearSmtpConfig()
      setSmtpPassword('')
      setSmtpUsername('')
      setSmtpFromEmail('')
      const refreshed = await fetchUserSettings()
      setSavedSettings({ ...refreshed, smtp: status })
      showSuccess('Saved Gmail / SMTP credentials removed.')
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Could not disconnect Gmail / SMTP.')
    } finally {
      setSmtpClearing(false)
    }
  }

  const handleDeleteData = async () => {
    if (isDemo) {
      showError('Data deletion is disabled in demo mode.')
      return
    }
    setDeletingData(true)
    try {
      const res = await deleteAllUserData(deleteDataText.trim())
      setDeleteDataText('')
      onProjectsRefresh()
      showSuccess(`Deleted ${res.deletedProjects} project record${res.deletedProjects === 1 ? '' : 's'}.`)
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Could not delete data.')
    } finally {
      setDeletingData(false)
    }
  }

  const handleDeleteAccount = async () => {
    if (isDemo) {
      showError('Account deletion is disabled in demo mode.')
      return
    }
    setDeletingAccount(true)
    try {
      await deleteUserAccount(deleteAccountText.trim())
      onSignOut()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Could not delete account.')
      setDeletingAccount(false)
    }
  }

  const activeMeta = SECTIONS.find((s) => s.id === section) ?? SECTIONS[0]
  const showPrefsSaveBar = ['analysis', 'notifications', 'appearance'].includes(section)

  return (
    <div className="space-y-5 max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--cs-border)] pb-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[var(--cs-ink)]">Settings</h1>
          <p className="mt-1 text-[13px] text-[var(--cs-ink-muted)]">
            Manage your account, GitHub authorization, repository branches, analysis defaults, notifications, and theme.
          </p>
        </div>
        {isDemo && (
          <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--cs-warn-border)] bg-[var(--cs-warn-bg)] px-2.5 py-1 text-[12px] font-medium text-[var(--cs-warn)]">
            Demo session · changes are not persisted to a database
          </span>
        )}
      </div>

      {/* Feedback banners */}
      {successMsg && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-[6px] border border-[var(--cs-ok-border)] bg-[var(--cs-ok-bg)] px-3.5 py-2.5 text-[13px] text-[var(--cs-ok)]"
        >
          <CheckCircle2 size={15} className="shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-[6px] border border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] px-3.5 py-2.5 text-[13px] text-[var(--cs-danger)]"
        >
          <XCircle size={15} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Unsaved-changes section switch confirmation */}
      {pendingSection && (
        <div
          role="alertdialog"
          aria-labelledby="unsaved-title"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[var(--cs-warn-border)] bg-[var(--cs-warn-bg)] px-4 py-3 text-[13px] text-[var(--cs-warn)]"
        >
          <div id="unsaved-title" className="font-medium">
            You have unsaved changes in {activeMeta.label}. Discard them and switch sections?
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPendingSection(null)}
              className="rounded-[5px] border border-[var(--cs-border-strong)] bg-[var(--cs-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--cs-ink)]"
            >
              Stay here
            </button>
            <button
              type="button"
              onClick={() => {
                const next = pendingSection
                discardUnsaved()
                setPendingSection(null)
                onSectionChange(next)
              }}
              className="rounded-[5px] border border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] px-3 py-1.5 text-[12px] font-medium text-[var(--cs-danger)]"
            >
              Discard changes
            </button>
          </div>
        </div>
      )}

      {/* Mobile section selector */}
      <div className="md:hidden">
        <label htmlFor="settings-mobile-nav" className="block text-[12px] font-medium text-[var(--cs-ink-muted)] mb-1.5">
          Section
        </label>
        <select
          id="settings-mobile-nav"
          value={section}
          onChange={(e) => requestSectionChange(e.target.value as SettingsSectionId)}
          className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface)] px-3 py-2 text-[13px] text-[var(--cs-ink)]"
        >
          {SECTIONS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label} — {item.description}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[232px_minmax(0,1fr)] gap-6 items-start">
        {/* Desktop left sidebar */}
        <nav
          aria-label="Settings sections"
          className="hidden md:flex flex-col gap-0.5 rounded-[8px] border border-[var(--cs-border)] bg-[var(--cs-surface)] p-2 sticky top-[120px]"
        >
          {SECTIONS.map(({ id, label, icon: Icon }) => {
            const active = section === id
            const isDanger = id === 'danger'
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => requestSectionChange(id)}
                className={`flex items-center gap-2.5 rounded-[6px] px-3 py-2 text-left text-[13px] font-medium transition-colors ${
                  active
                    ? isDanger
                      ? 'bg-[var(--cs-danger-bg)] text-[var(--cs-danger)]'
                      : 'bg-[var(--cs-active)] text-[var(--cs-accent)]'
                    : isDanger
                      ? 'text-[var(--cs-danger)] hover:bg-[var(--cs-danger-bg)]'
                      : 'text-[var(--cs-ink-secondary)] hover:bg-[var(--cs-hover)] hover:text-[var(--cs-ink)]'
                }`}
              >
                <Icon size={15} />
                <span>{label}</span>
              </button>
            )
          })}
        </nav>

        {/* Main section content */}
        <div className="min-w-0 space-y-5">
          {settingsLoadError && showPrefsSaveBar && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] px-4 py-3 text-[13px] text-[var(--cs-danger)]">
              <span>{settingsLoadError}</span>
              <button
                type="button"
                onClick={() => void loadSettings()}
                className="rounded-[5px] border border-[var(--cs-border)] bg-[var(--cs-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--cs-ink)]"
              >
                Retry
              </button>
            </div>
          )}

          {/* 1. PROFILE */}
          {section === 'profile' && (
            <form
              onSubmit={handleSaveProfile}
              className="rounded-[8px] border border-[var(--cs-border)] bg-[var(--cs-surface)] overflow-hidden"
            >
              <div className="border-b border-[var(--cs-border)] px-5 py-4">
                <h2 className="text-[16px] font-semibold text-[var(--cs-ink)]">Profile</h2>
                <p className="mt-0.5 text-[12px] text-[var(--cs-ink-muted)]">
                  Update the name, organization, and avatar shown across your workspace.
                </p>
              </div>
              <div className="p-5 space-y-5">
                <div className="flex items-center gap-4">
                  {profileAvatar.startsWith('https://') ? (
                    <img
                      src={profileAvatar}
                      alt={profileName || user.name}
                      className="h-14 w-14 rounded-full object-cover border border-[var(--cs-border)]"
                    />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[var(--cs-border)] bg-[var(--cs-active)] text-[16px] font-semibold text-[var(--cs-accent)]">
                      {initialsOf(profileName || user.name)}
                    </div>
                  )}
                  <div className="text-[12px] text-[var(--cs-ink-muted)]">
                    <div className="font-medium text-[var(--cs-ink)]">{user.email}</div>
                    <div>Email is used as your sign-in identifier and cannot be edited here.</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="profile-name" className="block text-[12px] font-medium text-[var(--cs-ink-secondary)] mb-1.5">
                      Display name
                    </label>
                    <input
                      id="profile-name"
                      type="text"
                      required
                      maxLength={120}
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] px-3 py-2 text-[13px] text-[var(--cs-ink)]"
                    />
                  </div>
                  <div>
                    <label htmlFor="profile-org" className="block text-[12px] font-medium text-[var(--cs-ink-secondary)] mb-1.5">
                      Organization
                    </label>
                    <input
                      id="profile-org"
                      type="text"
                      maxLength={160}
                      value={profileOrg}
                      onChange={(e) => setProfileOrg(e.target.value)}
                      placeholder="Optional team or company"
                      className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] px-3 py-2 text-[13px] text-[var(--cs-ink)]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="profile-avatar" className="block text-[12px] font-medium text-[var(--cs-ink-secondary)] mb-1.5">
                    Avatar URL (HTTPS)
                  </label>
                  <input
                    id="profile-avatar"
                    type="url"
                    maxLength={1000}
                    value={profileAvatar}
                    onChange={(e) => setProfileAvatar(e.target.value)}
                    placeholder="https://example.com/avatar.png"
                    className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] px-3 py-2 text-[13px] font-mono text-[var(--cs-ink)]"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] px-5 py-3">
                <span className="text-[12px] text-[var(--cs-ink-muted)]">
                  {profileDirty ? 'Unsaved changes' : 'All changes saved'}
                </span>
                <div className="flex items-center gap-2">
                  {profileDirty && (
                    <button
                      type="button"
                      onClick={discardUnsaved}
                      className="rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--cs-ink)]"
                    >
                      Discard
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={profileSaving || (!profileDirty && !isDemo)}
                    className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--cs-btn-primary-bg)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--cs-btn-primary-fg)] hover:bg-[var(--cs-btn-primary-hover)] disabled:opacity-50"
                  >
                    {profileSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    Save changes
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* 2. ACCOUNT */}
          {section === 'account' && (
            <div className="space-y-5">
              <section className="rounded-[8px] border border-[var(--cs-border)] bg-[var(--cs-surface)] overflow-hidden">
                <div className="border-b border-[var(--cs-border)] px-5 py-4 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[16px] font-semibold text-[var(--cs-ink)]">Sign-in methods</h2>
                    <p className="mt-0.5 text-[12px] text-[var(--cs-ink-muted)]">
                      Authentication providers linked to {user.email}.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadAccount()}
                    disabled={accountLoading || isDemo}
                    className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] px-2.5 py-1 text-[12px] font-medium text-[var(--cs-ink)]"
                  >
                    <RefreshCw size={13} className={accountLoading ? 'animate-spin' : ''} />
                    Refresh
                  </button>
                </div>
                <div className="p-5">
                  {accountError && (
                    <p className="mb-3 text-[13px] text-[var(--cs-danger)]">{accountError}</p>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[13px]">
                    <div className="rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] p-3.5">
                      <div className="text-[12px] text-[var(--cs-ink-muted)]">Password</div>
                      <div className="mt-1 font-medium text-[var(--cs-ink)]">
                        {accountLoading ? 'Checking…' : account?.hasPassword ? 'Configured' : 'Not set'}
                      </div>
                    </div>
                    <div className="rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] p-3.5">
                      <div className="text-[12px] text-[var(--cs-ink-muted)]">Google</div>
                      <div className="mt-1 font-medium text-[var(--cs-ink)]">
                        {accountLoading ? 'Checking…' : account?.googleLinked ? 'Linked' : 'Not linked'}
                      </div>
                    </div>
                    <div className="rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] p-3.5">
                      <div className="text-[12px] text-[var(--cs-ink-muted)]">GitHub</div>
                      <div className="mt-1 font-medium text-[var(--cs-ink)]">
                        {accountLoading
                          ? 'Checking…'
                          : account?.githubLinked
                            ? account.githubReconnectRequired
                              ? `Reconnect (@${account.githubLogin})`
                              : `Linked (@${account.githubLogin})`
                            : 'Not linked'}
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <form
                onSubmit={handleChangePassword}
                className="rounded-[8px] border border-[var(--cs-border)] bg-[var(--cs-surface)] overflow-hidden"
              >
                <div className="border-b border-[var(--cs-border)] px-5 py-4">
                  <h2 className="text-[16px] font-semibold text-[var(--cs-ink)]">
                    {account?.hasPassword ? 'Change password' : 'Set a password'}
                  </h2>
                  <p className="mt-0.5 text-[12px] text-[var(--cs-ink-muted)]">
                    Updating your password signs out all other active sessions immediately.
                  </p>
                </div>
                <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {account?.hasPassword !== false && (
                    <div className="sm:col-span-2">
                      <label htmlFor="pw-current" className="block text-[12px] font-medium text-[var(--cs-ink-secondary)] mb-1.5">
                        Current password
                      </label>
                      <input
                        id="pw-current"
                        type="password"
                        autoComplete="current-password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        required={Boolean(account?.hasPassword)}
                        className="w-full max-w-md rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] px-3 py-2 text-[13px] text-[var(--cs-ink)]"
                      />
                    </div>
                  )}
                  <div>
                    <label htmlFor="pw-new" className="block text-[12px] font-medium text-[var(--cs-ink-secondary)] mb-1.5">
                      New password
                    </label>
                    <input
                      id="pw-new"
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] px-3 py-2 text-[13px] text-[var(--cs-ink)]"
                    />
                  </div>
                  <div>
                    <label htmlFor="pw-confirm" className="block text-[12px] font-medium text-[var(--cs-ink-secondary)] mb-1.5">
                      Confirm new password
                    </label>
                    <input
                      id="pw-confirm"
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] px-3 py-2 text-[13px] text-[var(--cs-ink)]"
                    />
                  </div>
                </div>
                <div className="flex justify-end border-t border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] px-5 py-3">
                  <button
                    type="submit"
                    disabled={passwordSaving}
                    className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--cs-btn-primary-bg)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--cs-btn-primary-fg)] hover:bg-[var(--cs-btn-primary-hover)] disabled:opacity-50"
                  >
                    {passwordSaving ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />}
                    Update password
                  </button>
                </div>
              </form>

              <section className="rounded-[8px] border border-[var(--cs-border)] bg-[var(--cs-surface)] p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-[14px] font-semibold text-[var(--cs-ink)]">Active sessions</h3>
                  <p className="mt-0.5 text-[12px] text-[var(--cs-ink-muted)] tabular-nums">
                    Session generation #{account?.tokenVersion ?? 1}. Revoking rotates your signing version so other devices must sign in again.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRevokeAll}
                    disabled={revokingSessions}
                    className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] px-3 py-1.5 text-[13px] font-medium text-[var(--cs-ink)] hover:bg-[var(--cs-hover)] disabled:opacity-50"
                  >
                    {revokingSessions && <Loader2 size={14} className="animate-spin" />}
                    Log out other sessions
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] px-3 py-1.5 text-[13px] font-medium text-[var(--cs-danger)]"
                  >
                    <LogOut size={14} />
                    Sign out
                  </button>
                </div>
              </section>
            </div>
          )}

          {/* 3. INTEGRATIONS */}
          {section === 'integrations' && (
            <section className="rounded-[8px] border border-[var(--cs-border)] bg-[var(--cs-surface)] overflow-hidden">
              <div className="border-b border-[var(--cs-border)] px-5 py-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[16px] font-semibold text-[var(--cs-ink)]">GitHub integration</h2>
                  <p className="mt-0.5 text-[12px] text-[var(--cs-ink-muted)]">
                    Tokens are stored encrypted server-side and refreshed automatically. Raw tokens are never sent to the browser.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadGitHub()}
                  disabled={ghLoading || isDemo}
                  className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] px-2.5 py-1 text-[12px] font-medium text-[var(--cs-ink)]"
                >
                  <RefreshCw size={13} className={ghLoading ? 'animate-spin' : ''} />
                  Refresh status
                </button>
              </div>
              <div className="p-5 space-y-4">
                {ghError && (
                  <div role="alert" className="rounded-[6px] border border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] px-3.5 py-2.5 text-[13px] text-[var(--cs-danger)]">
                    {ghError}
                  </div>
                )}

                {isDemo ? (
                  <p className="text-[13px] text-[var(--cs-ink-muted)]">
                    Sign in with a CodeSentra account to connect a GitHub repository account.
                  </p>
                ) : ghLoading ? (
                  <div className="flex items-center gap-2 text-[13px] text-[var(--cs-ink-muted)]">
                    <Loader2 size={14} className="animate-spin" /> Checking GitHub connection…
                  </div>
                ) : !ghStatus?.connected ? (
                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] p-4">
                    <div>
                      <div className="text-[14px] font-medium text-[var(--cs-ink)]">Not connected</div>
                      <p className="mt-0.5 text-[12px] text-[var(--cs-ink-muted)]">
                        {ghStatus?.authorizationAvailable === false
                          ? 'GitHub OAuth is not configured on this server.'
                          : 'Connect GitHub to import private repositories, inspect diffs, and run regression plans.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={ghConnecting || ghStatus?.authorizationAvailable === false}
                      onClick={() => void handleConnectGitHub()}
                      className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--cs-btn-primary-bg)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--cs-btn-primary-fg)] hover:bg-[var(--cs-btn-primary-hover)] disabled:opacity-50"
                    >
                      {ghConnecting && <Loader2 size={14} className="animate-spin" />}
                      Connect GitHub
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {ghStatus.reconnectRequired && (
                      <div
                        role="alert"
                        className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[var(--cs-warn-border)] bg-[var(--cs-warn-bg)] px-4 py-3 text-[13px] text-[var(--cs-warn)]"
                      >
                        <div>
                          <strong>Reconnect required.</strong> GitHub token refresh failed or authorization was revoked.
                        </div>
                        <button
                          type="button"
                          disabled={ghConnecting}
                          onClick={() => void handleConnectGitHub()}
                          className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--cs-btn-primary-bg)] px-3 py-1.5 text-[12px] font-medium text-[var(--cs-btn-primary-fg)] hover:bg-[var(--cs-btn-primary-hover)]"
                        >
                          {ghConnecting && <Loader2 size={13} className="animate-spin" />}
                          Reconnect GitHub
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] p-4">
                      <div className="flex items-center gap-3">
                        {ghStatus.avatarUrl && (
                          <img
                            src={ghStatus.avatarUrl}
                            alt={ghStatus.login || 'GitHub'}
                            className="h-10 w-10 rounded-full border border-[var(--cs-border)]"
                          />
                        )}
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[14px] font-semibold text-[var(--cs-ink)]">@{ghStatus.login}</span>
                            <span
                              className={`inline-flex items-center rounded-[4px] border px-1.5 py-0.5 text-[11px] font-medium ${
                                ghStatus.reconnectRequired
                                  ? 'border-[var(--cs-warn-border)] bg-[var(--cs-warn-bg)] text-[var(--cs-warn)]'
                                  : 'border-[var(--cs-ok-border)] bg-[var(--cs-ok-bg)] text-[var(--cs-ok)]'
                              }`}
                            >
                              {ghStatus.reconnectRequired ? 'Needs reconnect' : 'Connected'}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-[var(--cs-ink-muted)]">
                            <span>Mode: {ghStatus.tokenMode === 'expiring' ? 'Expiring (auto-refresh)' : 'Non-expiring'}</span>
                            <span>Refresh token: {ghStatus.hasRefreshToken ? 'Stored encrypted' : 'None'}</span>
                            {ghStatus.expiresAt && (
                              <span className="tabular-nums">
                                Expires: {new Date(ghStatus.expiresAt).toLocaleString()}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div>
                        {!confirmDisconnect ? (
                          <button
                            type="button"
                            onClick={() => setConfirmDisconnect(true)}
                            className="rounded-[6px] border border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] px-3 py-1.5 text-[12px] font-medium text-[var(--cs-danger)]"
                          >
                            Disconnect
                          </button>
                        ) : (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmDisconnect(false)}
                              className="rounded-[5px] border border-[var(--cs-border)] bg-[var(--cs-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--cs-ink)]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={disconnecting}
                              onClick={() => void handleDisconnectGitHub()}
                              className="rounded-[5px] bg-[var(--cs-danger-dot)] px-2.5 py-1 text-[12px] font-medium text-white disabled:opacity-50"
                            >
                              {disconnecting ? 'Disconnecting…' : 'Confirm disconnect'}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* 4. REPOSITORIES */}
          {section === 'repositories' && (
            <section className="rounded-[8px] border border-[var(--cs-border)] bg-[var(--cs-surface)] overflow-hidden">
              <div className="border-b border-[var(--cs-border)] px-5 py-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[16px] font-semibold text-[var(--cs-ink)]">Repositories</h2>
                  <p className="mt-0.5 text-[12px] text-[var(--cs-ink-muted)]">
                    Configure the default and baseline branches for your imported projects.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onProjectsRefresh}
                    className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] px-2.5 py-1 text-[12px] font-medium text-[var(--cs-ink)]"
                  >
                    <RefreshCw size={13} /> Refresh
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('import-project')}
                    className="inline-flex items-center gap-1.5 rounded-[5px] bg-[var(--cs-btn-primary-bg)] px-3 py-1 text-[12px] font-medium text-[var(--cs-btn-primary-fg)] hover:bg-[var(--cs-btn-primary-hover)]"
                  >
                    Import project
                  </button>
                </div>
              </div>
              <div className="p-5">
                {projects.length === 0 ? (
                  <div className="rounded-[6px] border border-dashed border-[var(--cs-border-strong)] bg-[var(--cs-canvas)] p-8 text-center">
                    <GitBranch size={20} className="mx-auto text-[var(--cs-ink-muted)]" />
                    <p className="mt-2 text-[13px] font-medium text-[var(--cs-ink)]">No connected repositories yet</p>
                    <p className="mt-1 text-[12px] text-[var(--cs-ink-muted)]">
                      Import a GitHub repository or upload a project archive to manage its branches here.
                    </p>
                  </div>
                ) : (
                  <div className="cs-table-wrap">
                    <table className="cs-table">
                      <thead>
                        <tr>
                          <th>Repository</th>
                          <th>Default branch</th>
                          <th>Baseline ref</th>
                          <th className="text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {projects.map((project) => {
                          const draft = repoDrafts[project.id] ?? {
                            defaultBranch: project.defaultBranch || project.baseRef || 'main',
                            baseRef: project.baseRef || 'main',
                          }
                          const dirty =
                            draft.defaultBranch.trim() !== (project.defaultBranch || project.baseRef || 'main') ||
                            draft.baseRef.trim() !== (project.baseRef || 'main')
                          return (
                            <tr key={project.id}>
                              <td>
                                <div className="font-medium text-[var(--cs-ink)]">{project.name}</div>
                                <div className="text-[11px] text-[var(--cs-ink-muted)] font-mono">
                                  {project.sourceType}
                                </div>
                              </td>
                              <td>
                                <input
                                  aria-label={`Default branch for ${project.name}`}
                                  type="text"
                                  value={draft.defaultBranch}
                                  onChange={(e) =>
                                    setRepoDrafts((prev) => ({
                                      ...prev,
                                      [project.id]: { ...draft, defaultBranch: e.target.value },
                                    }))
                                  }
                                  className="w-36 rounded-[5px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] px-2.5 py-1 font-mono text-[12px] text-[var(--cs-ink)]"
                                />
                              </td>
                              <td>
                                <input
                                  aria-label={`Baseline ref for ${project.name}`}
                                  type="text"
                                  value={draft.baseRef}
                                  onChange={(e) =>
                                    setRepoDrafts((prev) => ({
                                      ...prev,
                                      [project.id]: { ...draft, baseRef: e.target.value },
                                    }))
                                  }
                                  className="w-36 rounded-[5px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] px-2.5 py-1 font-mono text-[12px] text-[var(--cs-ink)]"
                                />
                              </td>
                              <td className="text-right">
                                <button
                                  type="button"
                                  disabled={!dirty || repoSavingId === project.id}
                                  onClick={() => void handleSaveProjectBranch(project)}
                                  className="inline-flex items-center gap-1 rounded-[5px] bg-[var(--cs-btn-primary-bg)] px-2.5 py-1 text-[12px] font-medium text-[var(--cs-btn-primary-fg)] hover:bg-[var(--cs-btn-primary-hover)] disabled:opacity-45"
                                >
                                  {repoSavingId === project.id && <Loader2 size={12} className="animate-spin" />}
                                  Save
                                </button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* 5. ANALYSIS */}
          {section === 'analysis' && (
            <section className="rounded-[8px] border border-[var(--cs-border)] bg-[var(--cs-surface)] overflow-hidden">
              <div className="border-b border-[var(--cs-border)] px-5 py-4">
                <h2 className="text-[16px] font-semibold text-[var(--cs-ink)]">Analysis preferences</h2>
                <p className="mt-0.5 text-[12px] text-[var(--cs-ink-muted)]">
                  Control your default ML risk threshold and test-plan inclusion rules.
                </p>
              </div>
              <div className="p-5 space-y-5">
                {settingsLoading ? (
                  <div className="flex items-center gap-2 text-[13px] text-[var(--cs-ink-muted)]">
                    <Loader2 size={14} className="animate-spin" /> Loading preferences…
                  </div>
                ) : (
                  <>
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <label htmlFor="analysis-threshold" className="text-[13px] font-medium text-[var(--cs-ink)]">
                          Minimum test selection probability threshold
                        </label>
                        <span className="font-mono text-[13px] font-semibold text-[var(--cs-accent)] tabular-nums">
                          {Math.round(draftSettings.analysis.riskThreshold * 100)}%
                        </span>
                      </div>
                      <input
                        id="analysis-threshold"
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={draftSettings.analysis.riskThreshold}
                        onChange={(e) => {
                          const val = Number(e.target.value)
                          setDraftSettings((prev) => ({
                            ...prev,
                            analysis: { ...prev.analysis, riskThreshold: val },
                          }))
                        }}
                        className="w-full accent-[var(--cs-accent)]"
                      />
                      <div className="mt-1 flex justify-between text-[11px] text-[var(--cs-ink-muted)] tabular-nums">
                        <span>0% (broadest recall)</span>
                        <span>50% (balanced)</span>
                        <span>100% (strictest)</span>
                      </div>
                    </div>

                    <div className="space-y-3 border-t border-[var(--cs-border-subtle)] pt-4">
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftSettings.analysis.autoSelectModified}
                          onChange={(e) =>
                            setDraftSettings((prev) => ({
                              ...prev,
                              analysis: { ...prev.analysis, autoSelectModified: e.target.checked },
                            }))
                          }
                          className="mt-0.5 h-4 w-4 accent-[var(--cs-accent)]"
                        />
                        <span>
                          <span className="block text-[13px] font-medium text-[var(--cs-ink)]">
                            Auto-select directly modified test files
                          </span>
                          <span className="block text-[12px] text-[var(--cs-ink-muted)]">
                            Always include test files edited inside the current commit or pull request.
                          </span>
                        </span>
                      </label>

                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftSettings.analysis.includeDownstreamTests}
                          onChange={(e) =>
                            setDraftSettings((prev) => ({
                              ...prev,
                              analysis: { ...prev.analysis, includeDownstreamTests: e.target.checked },
                            }))
                          }
                          className="mt-0.5 h-4 w-4 accent-[var(--cs-accent)]"
                        />
                        <span>
                          <span className="block text-[13px] font-medium text-[var(--cs-ink)]">
                            Include downstream dependency tests
                          </span>
                          <span className="block text-[12px] text-[var(--cs-ink-muted)]">
                            Expand test selection to modules connected through import and filename matching.
                          </span>
                        </span>
                      </label>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-[var(--cs-border-subtle)] pt-4">
                      <div className="text-[12px] text-[var(--cs-ink-muted)]">
                        Clear temporary manual test overrides in the active workspace view.
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onResetOverrides()
                          showSuccess('Manual test overrides cleared.')
                        }}
                        className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] px-3 py-1.5 text-[12px] font-medium text-[var(--cs-ink)]"
                      >
                        <RotateCcw size={13} /> Reset overrides
                      </button>
                    </div>
                  </>
                )}
              </div>
            </section>
          )}

          {/* 6. NOTIFICATIONS */}
          {section === 'notifications' && (
            <section className="rounded-[8px] border border-[var(--cs-border)] bg-[var(--cs-surface)] overflow-hidden">
              <div className="border-b border-[var(--cs-border)] px-5 py-4">
                <h2 className="text-[16px] font-semibold text-[var(--cs-ink)]">Notifications</h2>
                <p className="mt-0.5 text-[12px] text-[var(--cs-ink-muted)]">
                  Configure email preference metadata and HTTPS n8n webhook delivery.
                </p>
              </div>
              <div className="p-5 space-y-6">
                {testResult && (
                  <div
                    role="status"
                    className={`rounded-[6px] border px-3.5 py-2.5 text-[13px] ${
                      testResult.ok
                        ? 'border-[var(--cs-ok-border)] bg-[var(--cs-ok-bg)] text-[var(--cs-ok)]'
                        : 'border-[var(--cs-warn-border)] bg-[var(--cs-warn-bg)] text-[var(--cs-warn)]'
                    }`}
                  >
                    {testResult.message}
                  </div>
                )}

                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draftSettings.notifications.emailEnabled}
                        onChange={(e) =>
                          setDraftSettings((prev) => ({
                            ...prev,
                            notifications: { ...prev.notifications, emailEnabled: e.target.checked },
                          }))
                        }
                        className="h-4 w-4 accent-[var(--cs-accent)]"
                      />
                      <span className="text-[13px] font-medium text-[var(--cs-ink)]">Email alerts</span>
                    </label>
                    <span
                      className={`inline-flex items-center rounded-[4px] border px-2 py-0.5 text-[11px] font-medium ${
                        savedSettings.emailDeliveryConfigured
                          ? 'border-[var(--cs-ok-border)] bg-[var(--cs-ok-bg)] text-[var(--cs-ok)]'
                          : 'border-[var(--cs-warn-border)] bg-[var(--cs-warn-bg)] text-[var(--cs-warn)]'
                      }`}
                    >
                      {savedSettings.emailDeliveryConfigured
                        ? `Connected · ${
                            savedSettings.emailDeliveryProvider === 'resend'
                              ? 'Resend'
                              : savedSettings.emailDeliveryProvider === 'gmail'
                                ? 'Gmail'
                                : 'SMTP'
                          }`
                        : 'Not connected'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      aria-label="Notification email address"
                      type="email"
                      value={draftSettings.notifications.emailAddress}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          notifications: { ...prev.notifications, emailAddress: e.target.value },
                        }))
                      }
                      placeholder="alerts@company.com"
                      className="flex-1 min-w-[220px] rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] px-3 py-2 text-[13px] text-[var(--cs-ink)]"
                    />
                    <button
                      type="button"
                      disabled={testingChannel !== null || !draftSettings.notifications.emailAddress.trim()}
                      onClick={() => void handleSendTestNotification('email')}
                      className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] px-3 py-2 text-[13px] font-medium text-[var(--cs-ink)] disabled:opacity-50"
                    >
                      {testingChannel === 'email' ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                      Send test
                    </button>
                  </div>

                  {/* Permanent in-app Gmail / SMTP connection */}
                  <form
                    onSubmit={handleSaveSmtp}
                    className="rounded-[8px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[13px] font-semibold text-[var(--cs-ink)]">Connect Gmail or SMTP</div>
                        <p className="text-[11px] text-[var(--cs-ink-muted)]">
                          Stored encrypted per user and never returned to the browser. Works permanently without editing server env files.
                        </p>
                      </div>
                      <div className="inline-flex rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface)] p-0.5 text-[12px]">
                        <button
                          type="button"
                          onClick={() => {
                            setSmtpPreset('gmail')
                            setSmtpHost('smtp.gmail.com')
                            setSmtpPort(587)
                            setSmtpUseTls(true)
                          }}
                          className={`rounded-[4px] px-2.5 py-1 font-medium ${
                            smtpPreset === 'gmail'
                              ? 'bg-[var(--cs-active)] text-[var(--cs-accent)]'
                              : 'text-[var(--cs-ink-muted)]'
                          }`}
                        >
                          Gmail
                        </button>
                        <button
                          type="button"
                          onClick={() => setSmtpPreset('custom')}
                          className={`rounded-[4px] px-2.5 py-1 font-medium ${
                            smtpPreset === 'custom'
                              ? 'bg-[var(--cs-active)] text-[var(--cs-accent)]'
                              : 'text-[var(--cs-ink-muted)]'
                          }`}
                        >
                          Custom SMTP
                        </button>
                      </div>
                    </div>

                    {smtpPreset === 'gmail' && (
                      <p className="text-[11px] text-[var(--cs-ink-secondary)]">
                        Turn on 2-Step Verification on your Google account, then generate a 16-character App Password at{' '}
                        <a
                          href="https://myaccount.google.com/apppasswords"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--cs-accent)] underline"
                        >
                          myaccount.google.com/apppasswords
                        </a>
                        . Paste it below (spaces are removed automatically).
                      </p>
                    )}

                    {smtpPreset === 'custom' && (
                      <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px] gap-3">
                        <div>
                          <label htmlFor="smtp-host" className="block text-[11px] font-medium text-[var(--cs-ink-secondary)] mb-1">
                            SMTP host
                          </label>
                          <input
                            id="smtp-host"
                            type="text"
                            required
                            value={smtpHost}
                            onChange={(e) => setSmtpHost(e.target.value)}
                            placeholder="smtp.brevo.com"
                            className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface)] px-3 py-1.5 font-mono text-[12px] text-[var(--cs-ink)]"
                          />
                        </div>
                        <div>
                          <label htmlFor="smtp-port" className="block text-[11px] font-medium text-[var(--cs-ink-secondary)] mb-1">
                            Port
                          </label>
                          <input
                            id="smtp-port"
                            type="number"
                            value={smtpPort}
                            onChange={(e) => setSmtpPort(Number(e.target.value))}
                            className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface)] px-3 py-1.5 font-mono text-[12px] text-[var(--cs-ink)] tabular-nums"
                          />
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="smtp-user" className="block text-[11px] font-medium text-[var(--cs-ink-secondary)] mb-1">
                          {smtpPreset === 'gmail' ? 'Gmail address' : 'SMTP username'}
                        </label>
                        <input
                          id="smtp-user"
                          type={smtpPreset === 'gmail' ? 'email' : 'text'}
                          required
                          autoComplete="off"
                          value={smtpUsername}
                          onChange={(e) => setSmtpUsername(e.target.value)}
                          placeholder={smtpPreset === 'gmail' ? 'you@gmail.com' : 'smtp-user'}
                          className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface)] px-3 py-1.5 text-[13px] text-[var(--cs-ink)]"
                        />
                      </div>
                      <div>
                        <label htmlFor="smtp-pass" className="block text-[11px] font-medium text-[var(--cs-ink-secondary)] mb-1">
                          {smtpPreset === 'gmail' ? 'Google App Password' : 'SMTP password'}
                        </label>
                        <input
                          id="smtp-pass"
                          type="password"
                          autoComplete="new-password"
                          value={smtpPassword}
                          onChange={(e) => setSmtpPassword(e.target.value)}
                          placeholder={
                            savedSettings.smtp?.hasPassword
                              ? 'Saved — leave blank to keep'
                              : smtpPreset === 'gmail'
                                ? 'abcd efgh ijkl mnop'
                                : 'Enter SMTP password'
                          }
                          className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface)] px-3 py-1.5 font-mono text-[12px] text-[var(--cs-ink)]"
                        />
                      </div>
                    </div>

                    {smtpPreset === 'custom' && (
                      <div className="flex flex-wrap items-center gap-4">
                        <div className="flex-1 min-w-[200px]">
                          <label htmlFor="smtp-from" className="block text-[11px] font-medium text-[var(--cs-ink-secondary)] mb-1">
                            From email (optional)
                          </label>
                          <input
                            id="smtp-from"
                            type="email"
                            value={smtpFromEmail}
                            onChange={(e) => setSmtpFromEmail(e.target.value)}
                            placeholder="alerts@yourdomain.com"
                            className="w-full rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface)] px-3 py-1.5 text-[13px] text-[var(--cs-ink)]"
                          />
                        </div>
                        <label className="flex items-center gap-2 text-[12px] text-[var(--cs-ink-secondary)] mt-4 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={smtpUseTls}
                            onChange={(e) => setSmtpUseTls(e.target.checked)}
                            className="accent-[var(--cs-accent)]"
                          />
                          Use STARTTLS
                        </label>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-[var(--cs-ink-muted)]">
                        {savedSettings.smtp?.configured
                          ? `Active sender: ${savedSettings.smtp.fromEmail || savedSettings.smtp.username}`
                          : 'No personal sender connected yet.'}
                      </span>
                      <div className="flex items-center gap-2">
                        {savedSettings.smtp?.configured && (
                          <button
                            type="button"
                            disabled={smtpClearing}
                            onClick={() => void handleClearSmtp()}
                            className="rounded-[6px] border border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--cs-danger)] disabled:opacity-50"
                          >
                            {smtpClearing ? 'Removing…' : 'Disconnect'}
                          </button>
                        )}
                        <button
                          type="submit"
                          disabled={smtpSaving}
                          className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--cs-btn-primary-bg)] px-3 py-1.5 text-[12px] font-medium text-[var(--cs-btn-primary-fg)] hover:bg-[var(--cs-btn-primary-hover)] disabled:opacity-50"
                        >
                          {smtpSaving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                          {smtpPreset === 'gmail' ? 'Save Gmail' : 'Save SMTP'}
                        </button>
                      </div>
                    </div>
                  </form>
                </div>

                <div className="space-y-3 border-t border-[var(--cs-border-subtle)] pt-5">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftSettings.notifications.n8nWebhookEnabled}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          notifications: { ...prev.notifications, n8nWebhookEnabled: e.target.checked },
                        }))
                      }
                      className="h-4 w-4 accent-[var(--cs-accent)]"
                    />
                    <span className="text-[13px] font-medium text-[var(--cs-ink)]">n8n webhook alerts</span>
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      aria-label="n8n HTTPS webhook URL"
                      type="url"
                      value={draftSettings.notifications.n8nWebhookUrl}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          notifications: { ...prev.notifications, n8nWebhookUrl: e.target.value },
                        }))
                      }
                      placeholder="https://your-n8n-host/webhook/codesentra"
                      className="flex-1 min-w-[240px] rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] px-3 py-2 font-mono text-[12px] text-[var(--cs-ink)]"
                    />
                    <button
                      type="button"
                      disabled={testingChannel !== null || !draftSettings.notifications.n8nWebhookUrl.trim()}
                      onClick={() => void handleSendTestNotification('n8n')}
                      className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] px-3 py-2 text-[13px] font-medium text-[var(--cs-ink)] disabled:opacity-50"
                    >
                      {testingChannel === 'n8n' ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                      Send test
                    </button>
                  </div>
                  <p className="text-[11px] text-[var(--cs-ink-muted)]">
                    Must be a public HTTPS URL without credentials. Private/loopback IP ranges are blocked server-side.
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* 7. APPEARANCE */}
          {section === 'appearance' && (
            <section className="rounded-[8px] border border-[var(--cs-border)] bg-[var(--cs-surface)] overflow-hidden">
              <div className="border-b border-[var(--cs-border)] px-5 py-4">
                <h2 className="text-[16px] font-semibold text-[var(--cs-ink)]">Appearance</h2>
                <p className="mt-0.5 text-[12px] text-[var(--cs-ink-muted)]">
                  Choose how CodeSentra looks inside the authenticated workspace. Selecting an option previews it immediately.
                </p>
              </div>
              <fieldset className="p-5">
                <legend className="sr-only">Workspace theme mode</legend>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      { id: 'light', label: 'Light', desc: 'Cool-slate light surfaces', icon: Sun },
                      { id: 'dark', label: 'Dark', desc: 'Low-glare slate navy surfaces', icon: Moon },
                      { id: 'system', label: 'System', desc: 'Follow OS preference', icon: Monitor },
                    ] as const
                  ).map(({ id, label, desc, icon: Icon }) => {
                    const selected = draftSettings.appearance.themeMode === id
                    return (
                      <label
                        key={id}
                        className={`flex flex-col gap-2 rounded-[8px] border p-4 cursor-pointer transition-colors ${
                          selected
                            ? 'border-[var(--cs-accent)] bg-[var(--cs-active)]'
                            : 'border-[var(--cs-border)] bg-[var(--cs-canvas)] hover:border-[var(--cs-border-strong)]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <Icon size={17} className={selected ? 'text-[var(--cs-accent)]' : 'text-[var(--cs-ink-muted)]'} />
                          <input
                            type="radio"
                            name="themeMode"
                            value={id}
                            checked={selected}
                            onChange={() => {
                              setDraftSettings((prev) => ({
                                ...prev,
                                appearance: { themeMode: id },
                              }))
                              onThemeChange(id)
                            }}
                            className="accent-[var(--cs-accent)]"
                          />
                        </div>
                        <div>
                          <div className="text-[13px] font-semibold text-[var(--cs-ink)]">{label}</div>
                          <div className="text-[12px] text-[var(--cs-ink-muted)]">{desc}</div>
                        </div>
                      </label>
                    )
                  })}
                </div>
              </fieldset>
            </section>
          )}

          {/* Shared Save Changes bar for Analysis / Notifications / Appearance */}
          {showPrefsSaveBar && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--cs-border)] bg-[var(--cs-surface)] px-5 py-3">
              <span className="text-[12px] text-[var(--cs-ink-muted)]">
                {preferencesDirty
                  ? 'You have unsaved changes.'
                  : savedSettings.updatedAt
                    ? `Saved · last updated ${new Date(savedSettings.updatedAt).toLocaleString()}`
                    : 'All changes saved.'}
              </span>
              <div className="flex items-center gap-2">
                {preferencesDirty && (
                  <button
                    type="button"
                    onClick={discardUnsaved}
                    className="rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] px-3 py-1.5 text-[13px] font-medium text-[var(--cs-ink)]"
                  >
                    Discard
                  </button>
                )}
                <button
                  type="button"
                  disabled={settingsSaving || settingsLoading || (!preferencesDirty && !isDemo)}
                  onClick={() => void handleSavePreferences()}
                  className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--cs-btn-primary-bg)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--cs-btn-primary-fg)] hover:bg-[var(--cs-btn-primary-hover)] disabled:opacity-50"
                >
                  {settingsSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  Save changes
                </button>
              </div>
            </div>
          )}

          {/* 8. DANGER ZONE */}
          {section === 'danger' && (
            <div className="space-y-5">
              <section className="rounded-[8px] border border-[var(--cs-danger-border)] bg-[var(--cs-surface)] overflow-hidden">
                <div className="border-b border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] px-5 py-3.5">
                  <h2 className="text-[15px] font-semibold text-[var(--cs-danger)]">Delete all project data</h2>
                  <p className="mt-0.5 text-[12px] text-[var(--cs-ink-secondary)]">
                    Permanently deletes all imported repositories, uploaded archives, and saved analysis results. Your account remains active.
                  </p>
                </div>
                <div className="p-5 space-y-3">
                  <label htmlFor="confirm-delete-data" className="block text-[12px] font-medium text-[var(--cs-ink-secondary)]">
                    Type <code className="font-mono font-semibold text-[var(--cs-danger)]">DELETE DATA</code> to confirm
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      id="confirm-delete-data"
                      type="text"
                      value={deleteDataText}
                      onChange={(e) => setDeleteDataText(e.target.value)}
                      placeholder="DELETE DATA"
                      className="w-60 rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] px-3 py-1.5 font-mono text-[13px] text-[var(--cs-ink)]"
                    />
                    <button
                      type="button"
                      disabled={deletingData || deleteDataText.trim() !== 'DELETE DATA'}
                      onClick={() => void handleDeleteData()}
                      className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--cs-danger-dot)] px-3.5 py-1.5 text-[13px] font-medium text-white disabled:opacity-45"
                    >
                      {deletingData ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                      Delete data
                    </button>
                  </div>
                </div>
              </section>

              <section className="rounded-[8px] border border-[var(--cs-danger-border)] bg-[var(--cs-surface)] overflow-hidden">
                <div className="border-b border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] px-5 py-3.5">
                  <h2 className="text-[15px] font-semibold text-[var(--cs-danger)]">Delete account</h2>
                  <p className="mt-0.5 text-[12px] text-[var(--cs-ink-secondary)]">
                    Permanently deletes your CodeSentra user profile, linked OAuth records, saved settings, and all project data.
                  </p>
                </div>
                <div className="p-5 space-y-3">
                  <label htmlFor="confirm-delete-account" className="block text-[12px] font-medium text-[var(--cs-ink-secondary)]">
                    Type <code className="font-mono font-semibold text-[var(--cs-danger)]">DELETE ACCOUNT</code> to confirm
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      id="confirm-delete-account"
                      type="text"
                      value={deleteAccountText}
                      onChange={(e) => setDeleteAccountText(e.target.value)}
                      placeholder="DELETE ACCOUNT"
                      className="w-60 rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-canvas)] px-3 py-1.5 font-mono text-[13px] text-[var(--cs-ink)]"
                    />
                    <button
                      type="button"
                      disabled={deletingAccount || deleteAccountText.trim() !== 'DELETE ACCOUNT'}
                      onClick={() => void handleDeleteAccount()}
                      className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--cs-danger-dot)] px-3.5 py-1.5 text-[13px] font-medium text-white disabled:opacity-45"
                    >
                      {deletingAccount ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                      Delete account
                    </button>
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
