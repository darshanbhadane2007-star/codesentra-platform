import React, { useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FolderGit2,
  Loader2,
  LogOut,
  RefreshCw,
  Settings,
  ShieldCheck,
  Unplug,
} from 'lucide-react'
import {
  disconnectGitHubOAuth,
  startGitHubOAuth,
  type GitHubOAuthStatus,
} from '../../services/githubService'
import type { PageId } from '../../types/analysis'
import type { UserSession } from '../../types/auth'
import { GitHubLogo } from '../ui/BrandLogos'

interface OnboardingPageProps {
  user: UserSession
  githubStatus: GitHubOAuthStatus
  initialError?: string | null
  onRefreshStatus: () => Promise<void>
  onOpenImport: () => void
  onOpenPublicImport: () => void
  onNavigate: (page: PageId) => void
  onSignOut: () => void
}

const PERMISSIONS = [
  {
    scope: 'read:user · user:email',
    detail: 'Confirm your GitHub identity and link it to your CodeSentra account.',
  },
  {
    scope: 'repo',
    detail: 'List repositories you can access and compare branches, commits, and changed files.',
  },
  {
    scope: 'workflow',
    detail: 'Dispatch verification workflows only when you explicitly run checks.',
  },
] as const

export function OnboardingPage({
  user,
  githubStatus,
  initialError,
  onRefreshStatus,
  onOpenImport,
  onOpenPublicImport,
  onNavigate,
  onSignOut,
}: OnboardingPageProps) {
  const [connecting, setConnecting] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const [error, setError] = useState<string | null>(initialError ?? null)

  const isConnectedHealthy = githubStatus.connected && !githubStatus.reconnectRequired
  const needsReconnect = githubStatus.connected && Boolean(githubStatus.reconnectRequired)
  const authAvailable = githubStatus.authorizationAvailable !== false

  const handleConnect = async () => {
    if (!authAvailable) return
    setConnecting(true)
    setError(null)
    try {
      await startGitHubOAuth()
      await onRefreshStatus()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'GitHub authorization failed. Please try again.')
    } finally {
      setConnecting(false)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    setError(null)
    try {
      await onRefreshStatus()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check GitHub status.')
    } finally {
      setRefreshing(false)
    }
  }

  const handleDisconnect = async () => {
    setDisconnecting(true)
    setError(null)
    try {
      await disconnectGitHubOAuth()
      setConfirmDisconnect(false)
      await onRefreshStatus()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not disconnect GitHub. Please try again.')
    } finally {
      setDisconnecting(false)
    }
  }

  return (
    <div className="min-h-screen w-full bg-[#0B1220] text-[#E6EDF7] flex flex-col">
      {/* Minimal top bar */}
      <header className="h-[58px] border-b border-[#1E2C47] bg-[#0B1220]/95 px-5 sm:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <img src="/mark.svg" alt="CodeSentra" width={26} height={26} className="h-[26px] w-[26px] shrink-0" />
          <span className="text-[14px] font-semibold tracking-tight text-white">CodeSentra</span>
          <span className="hidden sm:inline-block h-4 w-px bg-[#25344E] mx-1" />
          <span className="hidden sm:inline text-[12px] text-[#8FA3BF] truncate">{user.email}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#25344E] bg-[#111A2B] px-3 py-1.5 text-[12px] font-medium text-[#C1CEE2] hover:border-[#374B6E] hover:text-white transition-colors cursor-pointer"
          >
            <Settings size={13} />
            <span className="hidden sm:inline">Settings</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#25344E] bg-[#111A2B] px-3 py-1.5 text-[12px] font-medium text-[#C1CEE2] hover:border-[#374B6E] hover:text-white transition-colors cursor-pointer"
          >
            <LogOut size={13} />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      {/* Main centered onboarding surface */}
      <main className="flex-1 flex items-center justify-center px-5 py-12 sm:px-8">
        <div className="w-full max-w-[560px]">
          {/* Step indicator */}
          <div className="mb-6 flex items-center justify-center gap-2 text-[12px] font-medium">
            <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-[#25344E] bg-[#111A2B] px-2.5 py-1 text-[#4ADE80]">
              <CheckCircle2 size={13} />
              Account
            </span>
            <span className="h-px w-5 bg-[#25344E]" />
            <span
              className={`inline-flex items-center gap-1.5 rounded-[5px] border px-2.5 py-1 ${
                isConnectedHealthy
                  ? 'border-[#25344E] bg-[#111A2B] text-[#4ADE80]'
                  : 'border-[#3B82F6]/50 bg-[#1B3056] text-white'
              }`}
            >
              {isConnectedHealthy ? <CheckCircle2 size={13} /> : <span className="h-1.5 w-1.5 rounded-full bg-[#3B82F6]" />}
              Connect GitHub
            </span>
            <span className="h-px w-5 bg-[#25344E]" />
            <span
              className={`inline-flex items-center gap-1.5 rounded-[5px] border px-2.5 py-1 ${
                isConnectedHealthy
                  ? 'border-[#3B82F6]/50 bg-[#1B3056] text-white'
                  : 'border-[#1E2C47] bg-[#0F172A] text-[#64748B]'
              }`}
            >
              {isConnectedHealthy && <span className="h-1.5 w-1.5 rounded-full bg-[#3B82F6]" />}
              Import Repository
            </span>
          </div>

          <section className="rounded-[8px] border border-[#24324E] bg-[#111A2B] overflow-hidden">
            {/* Simple integration header strip */}
            <div className="border-b border-[#1E2C47] bg-[#0E1626] px-6 py-5 flex items-center justify-center gap-5">
              <div className="flex h-11 w-11 items-center justify-center rounded-[8px] border border-[#25344E] bg-[#111A2B]">
                <img src="/mark.svg" alt="CodeSentra" width={24} height={24} className="h-6 w-6" />
              </div>
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="h-px w-6 bg-[#374B6E]" />
                <span className={`h-2 w-2 rounded-full ${isConnectedHealthy ? 'bg-[#22C55E]' : needsReconnect ? 'bg-[#F59E0B]' : 'bg-[#3B82F6]'}`} />
                <span className="h-px w-6 bg-[#374B6E]" />
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-[8px] border border-[#25344E] bg-[#111A2B]">
                <GitHubLogo size={24} variant="light" />
              </div>
            </div>

            <div className="p-6 sm:p-8 space-y-6">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-[6px] border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-[13px] text-red-200"
                >
                  <AlertTriangle size={15} className="mt-0.5 shrink-0 text-red-400" />
                  <span>{error}</span>
                </div>
              )}

              {!isConnectedHealthy ? (
                /* STATE A: GitHub not connected (or expired / needs reconnect) */
                <>
                  <div className="space-y-2 text-center">
                    <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-white">
                      {needsReconnect ? 'Reconnect your GitHub account.' : "Let's connect your code."}
                    </h1>
                    <p className="text-[14px] leading-[1.55] text-[#9FB2CC] max-w-[46ch] mx-auto">
                      {needsReconnect
                        ? `Your GitHub authorization${githubStatus.login ? ` for @${githubStatus.login}` : ''} expired or was revoked. Reconnect to restore repository access.`
                        : 'Connect your GitHub account to start analyzing code changes, identifying regression risks, and selecting the right tests.'}
                    </p>
                  </div>

                  {authAvailable ? (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => void handleConnect()}
                        disabled={connecting}
                        className="inline-flex h-[42px] items-center justify-center gap-2.5 rounded-[6px] bg-[#2563EB] hover:bg-[#3B82F6] disabled:opacity-60 px-5 text-[14px] font-medium text-white transition-colors cursor-pointer"
                      >
                        {connecting ? <Loader2 size={16} className="animate-spin" /> : <GitHubLogo size={16} variant="light" />}
                        <span>{connecting ? 'Waiting for GitHub…' : needsReconnect ? 'Reconnect GitHub' : 'Connect GitHub'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRefresh()}
                        disabled={refreshing || connecting}
                        className="inline-flex h-[42px] items-center justify-center gap-2 rounded-[6px] border border-[#25344E] bg-[#0E1626] hover:border-[#374B6E] px-4 text-[13px] font-medium text-[#C1CEE2] transition-colors cursor-pointer"
                      >
                        <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
                        <span>Check status</span>
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-[6px] border border-[#374B6E] bg-[#0E1626] p-4 text-[13px] text-[#C1CEE2] text-center">
                      GitHub authorization is not configured on this server. You can import a public repository URL or project archive below.
                    </div>
                  )}

                  {/* Required permissions breakdown */}
                  <div className="border-t border-[#1E2C47] pt-5 space-y-3">
                    <div className="text-[12px] font-medium text-[#8FA3BF]">Requested GitHub permissions</div>
                    <ul className="space-y-2.5">
                      {PERMISSIONS.map((perm) => (
                        <li key={perm.scope} className="flex items-start gap-2.5 text-[13px]">
                          <ShieldCheck size={15} className="mt-0.5 shrink-0 text-[#3B82F6]" />
                          <div>
                            <code className="font-mono text-[11.5px] text-[#E6EDF7]">{perm.scope}</code>
                            <p className="mt-0.5 text-[12px] text-[#8FA3BF]">{perm.detail}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Privacy note */}
                  <p className="rounded-[6px] border border-[#1E2C47] bg-[#0E1626] px-3.5 py-2.5 text-[12px] leading-[1.5] text-[#8FA3BF]">
                    Repository access is used solely to provide CodeSentra's analysis features. OAuth tokens are encrypted server-side and never stored in browser storage.
                  </p>

                  <div className="text-center pt-1">
                    <button
                      type="button"
                      onClick={onOpenPublicImport}
                      className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#60A5FA] hover:text-[#93C5FD] cursor-pointer"
                    >
                      <span>Import a public GitHub URL or ZIP archive instead</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </>
              ) : (
                /* STATE B: GitHub connected, no repository imported yet */
                <>
                  <div className="space-y-2 text-center">
                    <div className="inline-flex items-center gap-2 rounded-[5px] border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[12px] font-medium text-emerald-300 mb-1">
                      <CheckCircle2 size={13} />
                      <span>Connected as @{githubStatus.login}</span>
                    </div>
                    <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-white">
                      Your workspace is ready.
                    </h1>
                    <p className="text-[14px] leading-[1.55] text-[#9FB2CC] max-w-[46ch] mx-auto">
                      Your GitHub account is connected. Import a repository to begin your first code impact analysis.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={onOpenImport}
                      className="inline-flex h-[42px] items-center justify-center gap-2 rounded-[6px] bg-[#2563EB] hover:bg-[#3B82F6] px-5 text-[14px] font-medium text-white transition-colors cursor-pointer"
                    >
                      <FolderGit2 size={16} />
                      <span>Import Repository</span>
                      <ArrowRight size={15} />
                    </button>
                  </div>

                  <div className="border-t border-[#1E2C47] pt-5 flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#8FA3BF]">
                    <span>
                      Only repositories you explicitly select will be imported.
                    </span>
                    {!confirmDisconnect ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDisconnect(true)}
                        className="inline-flex items-center gap-1.5 text-[#FCA5A5] hover:text-red-300 cursor-pointer"
                      >
                        <Unplug size={13} />
                        <span>Disconnect GitHub</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDisconnect(false)}
                          className="rounded-[5px] border border-[#25344E] bg-[#0E1626] px-2.5 py-1 text-[12px] text-[#C1CEE2] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={disconnecting}
                          onClick={() => void handleDisconnect()}
                          className="rounded-[5px] bg-red-600 hover:bg-red-500 px-2.5 py-1 text-[12px] font-medium text-white disabled:opacity-50 cursor-pointer"
                        >
                          {disconnecting ? 'Disconnecting…' : 'Confirm disconnect'}
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
