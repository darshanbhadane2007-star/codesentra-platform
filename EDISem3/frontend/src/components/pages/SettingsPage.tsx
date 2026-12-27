import React, { useCallback, useEffect, useState } from 'react'
import {
  Check,
  CheckCircle2,
  Copy,
  GitBranch,
  LogOut,
  RefreshCw,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  User,
  Workflow,
  XCircle,
} from 'lucide-react'
import { apiRequest } from '../../services/backend'
import { fetchAutomationStatus, type AutomationStatusResponse } from '../../services/automation'
import { disconnectGitHubOAuth, getGitHubOAuthStatus } from '../../services/githubService'
import type { PageId } from '../../types/analysis'
import type { UserSession } from '../../types/auth'

interface SettingsPageProps {
  user: UserSession
  threshold: number
  onThresholdChange: (value: number) => void
  onResetOverrides: () => void
  onNavigate: (page: PageId) => void
  onSignOut: () => void
}

export function SettingsPage({
  user,
  threshold,
  onThresholdChange,
  onResetOverrides,
  onNavigate,
  onSignOut,
}: SettingsPageProps) {
  const [ghStatus, setGhStatus] = useState<{
    connected: boolean
    login: string | null
    authorizationAvailable: boolean | null
    loading: boolean
    error: string | null
  }>({ connected: false, login: null, authorizationAvailable: null, loading: true, error: null })

  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)

  const [health, setHealth] = useState<{ ok: boolean | null; ms: number | null; detail: string }>({
    ok: null,
    ms: null,
    detail: 'Checking…',
  })
  const [automation, setAutomation] = useState<AutomationStatusResponse | null>(null)
  const [automationError, setAutomationError] = useState<string | null>(null)
  const [copiedWebhook, setCopiedWebhook] = useState(false)
  const [savedToast, setSavedToast] = useState<string | null>(null)

  const webhookUrl = 'https://lljfbdodedqjpnyqdxic.supabase.co/functions/v1/codesentra-events'

  const showSaved = (msg: string) => {
    setSavedToast(msg)
    window.setTimeout(() => setSavedToast((prev) => (prev === msg ? null : prev)), 2500)
  }

  const refreshGitHub = useCallback(async () => {
    if (user.method === 'passkey') {
      setGhStatus({ connected: false, login: null, authorizationAvailable: null, loading: false, error: null })
      return
    }
    setGhStatus((s) => ({ ...s, loading: true, error: null }))
    try {
      const res = await getGitHubOAuthStatus()
      setGhStatus({
        connected: Boolean(res.connected),
        login: res.login ?? null,
        authorizationAvailable: res.authorizationAvailable ?? null,
        loading: false,
        error: null,
      })
    } catch (e) {
      setGhStatus({
        connected: false,
        login: null,
        authorizationAvailable: null,
        loading: false,
        error: e instanceof Error ? e.message : 'Unable to check GitHub status.',
      })
    }
  }, [user.method])

  const refreshHealth = useCallback(async () => {
    const start = performance.now()
    try {
      const res = await fetch('/api/health', { cache: 'no-store' })
      const ms = Math.round(performance.now() - start)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setHealth({ ok: true, ms, detail: 'Operational' })
    } catch (e) {
      setHealth({
        ok: false,
        ms: null,
        detail: e instanceof Error ? e.message : 'Unreachable',
      })
    }
  }, [])

  const refreshAutomation = useCallback(async () => {
    if (user.method === 'passkey') {
      setAutomationError(null)
      return
    }
    setAutomationError(null)
    try {
      const data = await fetchAutomationStatus()
      setAutomation(data)
    } catch (e) {
      setAutomationError(e instanceof Error ? e.message : 'Unable to load automation status.')
    }
  }, [user.method])

  useEffect(() => {
    void refreshGitHub()
    void refreshHealth()
    void refreshAutomation()
  }, [refreshGitHub, refreshHealth, refreshAutomation])

  const handleDisconnect = async () => {
    setDisconnecting(true)
    try {
      await disconnectGitHubOAuth()
      setConfirmDisconnect(false)
      setGhStatus({ connected: false, login: null, authorizationAvailable: true, loading: false, error: null })
      showSaved('GitHub account disconnected.')
    } catch (e) {
      setGhStatus((s) => ({
        ...s,
        error: e instanceof Error ? e.message : 'Failed to disconnect GitHub account.',
      }))
    } finally {
      setDisconnecting(false)
    }
  }

  const handleVerifySession = async () => {
    if (user.method === 'passkey') {
      showSaved('Demo session active (local sample workspace).')
      return
    }
    try {
      const me = await apiRequest<{ email: string }>('/auth/me')
      showSaved(`Session valid for ${me.email}.`)
    } catch (e) {
      showSaved(e instanceof Error ? e.message : 'Session check failed.')
    }
  }

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl)
      setCopiedWebhook(true)
      window.setTimeout(() => setCopiedWebhook(false), 2000)
    } catch {
      showSaved('Copy blocked by browser permissions.')
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--cs-border)] pb-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[var(--cs-ink)]">Settings</h1>
          <p className="mt-1 text-sm text-[var(--cs-ink-muted)]">
            Manage your account, GitHub integration, regression test threshold, and CI automation.
          </p>
        </div>
        {savedToast && (
          <div
            role="status"
            className="inline-flex items-center gap-2 rounded-full border border-[var(--cs-warn-border)] bg-[var(--cs-warn-bg)] px-3.5 py-1.5 text-xs font-medium text-[var(--cs-warn)]"
          >
            <CheckCircle2 size={14} />
            {savedToast}
          </div>
        )}
      </div>

      {/* 1. Account & Session */}
      <section className="cs-panel">
        <div className="cs-panel-header">
          <div>
            <User size={16} />
            <strong>Account and session</strong>
          </div>
          <span className="cs-tag capitalize">{user.method}</span>
        </div>
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div>
              <div className="text-xs text-[var(--cs-ink-muted)]">Display name</div>
              <div className="mt-1 font-medium text-[var(--cs-ink)]">{user.name}</div>
            </div>
            <div>
              <div className="text-xs text-[var(--cs-ink-muted)]">Email</div>
              <div className="mt-1 font-medium text-[var(--cs-ink)] break-all">{user.email}</div>
            </div>
            <div>
              <div className="text-xs text-[var(--cs-ink-muted)]">Organization</div>
              <div className="mt-1 font-medium text-[var(--cs-ink)]">{user.organization || 'Personal'}</div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 border-t border-[var(--cs-border)] pt-4">
            <button className="cs-button" onClick={() => void handleVerifySession()}>
              <Shield size={14} />
              Verify session
            </button>
            <button
              className="cs-button"
              onClick={onSignOut}
            >
              <LogOut size={14} />
              Sign out
            </button>
          </div>
        </div>
      </section>

      {/* 2. GitHub Integration */}
      <section className="cs-panel">
        <div className="cs-panel-header">
          <div>
            <GitBranch size={16} />
            <strong>GitHub connection</strong>
          </div>
          <button className="cs-button" onClick={() => void refreshGitHub()} disabled={ghStatus.loading}>
            <RefreshCw size={13} className={ghStatus.loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
        <div className="p-5 space-y-4">
          {ghStatus.error && (
            <div className="rounded-lg border border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--cs-danger)]">
              {ghStatus.error}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--cs-ink)]">
                {ghStatus.connected ? (
                  <>
                    <CheckCircle2 size={16} className="text-emerald-400" />
                    Connected as <span className="font-mono text-[var(--cs-ink)]">@{ghStatus.login || 'github-user'}</span>
                  </>
                ) : (
                  <>
                    <XCircle size={16} className="text-[var(--cs-ink-muted)]" />
                    {ghStatus.loading
                      ? 'Checking connection…'
                      : user.method === 'passkey'
                        ? 'Sign in to connect GitHub'
                        : 'Not connected'}
                  </>
                )}
              </div>
              <p className="mt-1 text-xs text-[var(--cs-ink-muted)]">
                Used to browse private/public repositories, pull requests, issues, and workflow runs inside CodeSentra.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button className="cs-button cs-primary" onClick={() => onNavigate('import-project')}>
                {ghStatus.connected ? 'Manage repositories' : 'Connect GitHub'}
              </button>
              {ghStatus.connected && !confirmDisconnect && (
                <button
                  className="cs-button hover:text-red-400"
                  onClick={() => setConfirmDisconnect(true)}
                >
                  Disconnect
                </button>
              )}
            </div>
          </div>
          {confirmDisconnect && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--cs-danger-border)] bg-[var(--cs-danger-bg)] px-4 py-3 text-xs text-[var(--cs-danger)]">
              <span>Remove your saved GitHub token from CodeSentra?</span>
              <div className="flex items-center gap-2">
                <button
                  className="cs-button"
                  disabled={disconnecting}
                  style={{ borderColor: 'var(--cs-danger-border)', color: 'var(--cs-danger)' }}
                  onClick={() => void handleDisconnect()}
                >
                  {disconnecting ? 'Disconnecting…' : 'Confirm disconnect'}
                </button>
                <button className="cs-button" onClick={() => setConfirmDisconnect(false)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 3. Regression Test Selection Preferences */}
      <section className="cs-panel">
        <div className="cs-panel-header">
          <div>
            <SlidersHorizontal size={16} />
            <strong>Regression test preferences</strong>
          </div>
          <span className="cs-micro">Auto-saved</span>
        </div>
        <div className="p-5 space-y-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="cs-threshold-slider" className="font-medium text-[var(--cs-ink)]">
                Default minimum score threshold
              </label>
              <span className="font-mono text-sm font-semibold text-[var(--cs-ink)]">
                {Math.round(threshold * 100)}%
              </span>
            </div>
            <input
              id="cs-threshold-slider"
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(threshold * 100)}
              onChange={(e) => {
                onThresholdChange(Number(e.target.value) / 100)
                showSaved(`Default threshold set to ${e.target.value}%.`)
              }}
              className="w-full accent-[var(--cs-accent)] cursor-pointer"
            />
            <p className="text-xs text-[var(--cs-ink-muted)]">
              Tests scored at or above this Random Forest threshold are selected automatically in your Test Plan.
              Stored locally in your browser so it persists across reloads.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 border-t border-[var(--cs-border)] pt-4">
            <button
              className="cs-button"
              onClick={() => {
                onResetOverrides()
                showSaved('Manual test selection overrides cleared.')
              }}
            >
              <RotateCcw size={14} />
              Clear manual overrides
            </button>
            <button
              className="cs-button"
              onClick={() => {
                onThresholdChange(0.25)
                onResetOverrides()
                showSaved('Preferences reset to defaults (25%).')
              }}
            >
              Reset defaults (25%)
            </button>
          </div>
        </div>
      </section>

      {/* 4. System Health & n8n Automation */}
      <section className="cs-panel">
        <div className="cs-panel-header">
          <div>
            <Workflow size={16} />
            <strong>API Health &amp; n8n Automation</strong>
          </div>
          <button
            className="cs-button"
            onClick={() => {
              void refreshHealth()
              void refreshAutomation()
            }}
          >
            <RefreshCw size={13} />
            Recheck
          </button>
        </div>
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div className="rounded-lg border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] p-3.5">
              <div className="text-xs text-[var(--cs-ink-muted)]">Backend API</div>
              <div className="mt-1 flex items-center gap-2 font-medium text-[var(--cs-ink)]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    health.ok === true ? 'bg-[var(--cs-ok-dot)]' : health.ok === false ? 'bg-[var(--cs-danger-dot)]' : 'bg-[var(--cs-warn-dot)]'
                  }`}
                />
                {health.detail}
                {health.ms != null && <span className="text-xs text-[var(--cs-ink-muted)]">{health.ms}ms</span>}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] p-3.5">
              <div className="text-xs text-[var(--cs-ink-muted)]">Webhook Outbox</div>
              <div className="mt-1 font-medium text-[var(--cs-ink)]">
                {automationError ? 'Unavailable' : automation ? (automation.enabled ? 'Enabled' : 'Paused') : 'Checking…'}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] p-3.5">
              <div className="text-xs text-[var(--cs-ink-muted)]">CI Deliveries / Results</div>
              <div className="mt-1 font-mono font-medium text-[var(--cs-ink)]">
                {automation ? `${automation.recentDeliveries.length} / ${automation.recentCiResults.length}` : '—'}
              </div>
            </div>
          </div>

          <div className="space-y-1.5 border-t border-[var(--cs-border)] pt-4">
            <div className="text-xs font-medium text-[var(--cs-ink-muted)]">GitHub Webhook Endpoint</div>
            <div className="flex flex-wrap items-center gap-2">
              <code className="flex-1 min-w-[200px] truncate rounded-lg border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] px-3 py-2 text-xs text-[var(--cs-ink)]">
                {webhookUrl}
              </code>
              <button className="cs-button" onClick={() => void handleCopyWebhook()}>
                {copiedWebhook ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                {copiedWebhook ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
