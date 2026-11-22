import React, { useState } from 'react'
import {
  Activity,
  BarChart3,
  CheckSquare,
  ChevronDown,
  FileDiff,
  GitBranch,
  GitCommitHorizontal,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  Play,
  Search,
  ShieldAlert,
  Terminal,
  X,
} from 'lucide-react'
import type { ChangesetAnalysis, PageId } from '../../types/analysis'
import type { UserSession } from '../../types/auth'
import { PrimaryButton, RiskBadge } from '../ui/Primitives'
import { ShinyButton } from '../ui/ShinyButton'

interface AppShellProps {
  user: UserSession
  onSignOut: () => void
  onViewLanding?: () => void
  activePage: PageId
  onNavigate: (page: PageId) => void
  changesets: ChangesetAnalysis[]
  selectedChangeset: ChangesetAnalysis
  onSelectChangeset: (id: string) => void
  selectedTestCount: number
  failedTestCount: number
  isRunningTests: boolean
  onRunSelectedTests: () => void
  globalQuery: string
  onGlobalQueryChange: (q: string) => void
  children: React.ReactNode
}

interface NavItem {
  id: PageId
  label: string
  icon: React.ComponentType<{ className?: string }>
  badge?: string | number
  badgeTone?: 'sage' | 'error' | 'neutral'
}

const METHOD_LABEL: Record<UserSession['method'], string> = {
  password: 'Email & password',
  sso: 'SAML single sign-on',
  passkey: 'Passkey',
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? '?').slice(0, 2)
  return letters.toUpperCase()
}

export function AppShell({
  user,
  onSignOut,
  onViewLanding,
  activePage,
  onNavigate,
  changesets,
  selectedChangeset,
  onSelectChangeset,
  selectedTestCount,
  failedTestCount,
  isRunningTests,
  onRunSelectedTests,
  globalQuery,
  onGlobalQueryChange,
  children,
}: AppShellProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [prMenuOpen, setPrMenuOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)

  const navGroups: { heading: string; items: NavItem[] }[] = [
    {
      heading: 'Overview',
      items: [
        {
          id: 'dashboard',
          label: 'Dashboard',
          icon: LayoutDashboard,
        },
      ],
    },
    {
      heading: 'Change Intelligence',
      items: [
        {
          id: 'code-comparison',
          label: 'Code Comparison',
          icon: FileDiff,
          badge: selectedChangeset.diffFiles.length,
          badgeTone: 'neutral',
        },
        {
          id: 'impact-analysis',
          label: 'Impact Analysis',
          icon: Activity,
          badge: selectedChangeset.impactedEntities.length,
          badgeTone: 'neutral',
        },
        {
          id: 'dependency-graph',
          label: 'Dependency Visualization',
          icon: Network,
          badge: selectedChangeset.graphNodes.length,
          badgeTone: 'neutral',
        },
        {
          id: 'ai-risk',
          label: 'AI Risk Assessment',
          icon: ShieldAlert,
          badge: selectedChangeset.overallRiskScore,
          badgeTone: selectedChangeset.overallRiskScore >= 70 ? 'error' : 'sage',
        },
      ],
    },
    {
      heading: 'Regression & Delivery',
      items: [
        {
          id: 'test-selection',
          label: 'Regression Test Selection',
          icon: CheckSquare,
          badge: selectedTestCount,
          badgeTone: 'sage',
        },
        {
          id: 'test-results',
          label: 'Test Execution Results',
          icon: Terminal,
          badge: isRunningTests ? 'RUN' : failedTestCount > 0 ? `${failedTestCount} FAIL` : 'PASS',
          badgeTone: isRunningTests ? 'sage' : failedTestCount > 0 ? 'error' : 'neutral',
        },
        {
          id: 'reports',
          label: 'Reports',
          icon: BarChart3,
        },
      ],
    },
  ]

  const handleNavClick = (page: PageId) => {
    onNavigate(page)
    setMobileNavOpen(false)
  }

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between px-4 py-6">
      <div className="space-y-7">
        {navGroups.map((group) => (
          <div key={group.heading} className="space-y-2">
            <div className="px-3 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
              {group.heading}
            </div>
            <nav className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon
                const isActive = activePage === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`group flex w-full items-center justify-between rounded-[12px] px-3 py-2.5 text-left text-[14px] font-medium tracking-[-0.01em] transition-all duration-150 cursor-pointer ${isActive
                      ? 'bg-paper text-ink border border-line shadow-[inset_3px_0_0_var(--s7-sage),0_1px_2px_rgba(36,51,42,0.06)]'
                      : 'text-ink-soft hover:text-ink hover:bg-paper/70 border border-transparent'
                      }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${isActive ? 'text-sage' : 'text-muted group-hover:text-ink'
                          }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span
                        className={`ml-2 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium tracking-[0.04em] ${item.badgeTone === 'error'
                          ? 'bg-danger/10 text-danger-ink border border-danger/35'
                          : item.badgeTone === 'sage'
                            ? 'bg-sage text-white border border-sage'
                            : 'bg-paper text-muted border border-line'
                          }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                )
              })}
            </nav>
          </div>
        ))}
      </div>

      <div className="mt-8 rounded-[16px] bg-sage-deep p-4 space-y-2.5 text-[#f1f4ee]">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-sage-pale">
            Analyzer Engine
          </span>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#d6dfd2]">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sage-pale opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-sage-pale" />
            </span>
            Online
          </span>
        </div>
        <div className="text-[13px] font-medium text-[#f6f5ef]">AST + GraphGNN v4.2</div>
        <div className="text-[12px] leading-relaxed text-[#dbe5d9]">
          Repo: <span className="font-mono text-[12px] text-[#e8ede3]">{selectedChangeset.repo}</span>
        </div>
        <div className="flex items-center justify-between border-t border-white/10 pt-2.5 text-[11px] text-[#dbe5d9]">
          <span>Index Freshness</span>
          <span className="font-mono text-[12px] text-[#e8ede3]">1.4s · HEAD</span>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-line bg-canvas/90 backdrop-blur-md">
        <div className="flex h-[72px] items-center justify-between gap-4 px-4 lg:px-8">
          {/* Brand + Mobile Trigger */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(!mobileNavOpen)}
              aria-label="Toggle navigation"
              className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-line bg-paper text-ink-soft hover:text-ink cursor-pointer"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('dashboard')}
              className="flex items-center gap-3 text-left cursor-pointer"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-sage shadow-[0_1px_0_rgba(255,255,255,0.25)_inset,0_6px_14px_-6px_rgba(47,69,53,0.55)]">
                <svg viewBox="0 0 24 24" className="h-5 w-5 text-white" fill="none">
                  <path
                    d="M4 12h4l2.5-6 3.5 12 2.5-6H20"
                    stroke="currentColor"
                    strokeWidth="2.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[18px] font-bold tracking-tight text-ink">Subject7</span>
                  <span className="hidden sm:inline-block rounded-full bg-sage/10 border border-sage/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-sage-deep">
                    Pulse AI
                  </span>
                </div>
                <div className="hidden sm:block text-[11px] text-muted">
                  Change Impact &amp; Regression Selection
                </div>
              </div>
            </button>

            {/* Divider + PR Switcher */}
            <div className="hidden md:block h-7 w-px bg-line mx-2" />

            <div className="relative hidden md:block">
              <button
                type="button"
                onClick={() => setPrMenuOpen(!prMenuOpen)}
                className="flex items-center gap-3 rounded-[12px] border border-line bg-paper hover:border-faint px-3.5 py-2 text-left transition-colors cursor-pointer"
              >
                <GitBranch className="h-4 w-4 text-sage-deep shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-bold text-ink">
                      {selectedChangeset.prNumber}
                    </span>
                    <span className="font-mono-code text-[12px] text-muted truncate max-w-[200px]">
                      {selectedChangeset.branch}
                    </span>
                  </div>
                </div>
                <RiskBadge level={selectedChangeset.overallRiskLevel} />
                <ChevronDown className="h-4 w-4 text-muted" />
              </button>

              {prMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setPrMenuOpen(false)}
                  />
                  <div className="absolute left-0 mt-2 z-50 w-[430px] rounded-[16px] border border-line bg-paper p-2 shadow-[0_24px_48px_-20px_rgba(36,51,42,0.35)]">
                    <div className="px-3 py-2 text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                      Active Pull Request Changesets
                    </div>
                    <div className="space-y-1">
                      {changesets.map((cs) => {
                        const active = cs.id === selectedChangeset.id
                        return (
                          <button
                            key={cs.id}
                            type="button"
                            onClick={() => {
                              onSelectChangeset(cs.id)
                              setPrMenuOpen(false)
                            }}
                            className={`w-full rounded-[12px] p-3 text-left transition-colors cursor-pointer ${active
                              ? 'bg-sage/10 border border-sage/40'
                              : 'hover:bg-mist border border-transparent'
                              }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[13px] font-bold text-ink">
                                {cs.prNumber}{' '}
                                <span className="font-mono-code font-normal text-muted">
                                  · {cs.commitSha}
                                </span>
                              </span>
                              <RiskBadge level={cs.overallRiskLevel} score={cs.overallRiskScore} />
                            </div>
                            <div className="mt-1 text-[13px] text-ink-soft line-clamp-1">
                              {cs.title}
                            </div>
                            <div className="mt-1 flex items-center gap-3 text-[11px] text-muted">
                              <span className="inline-flex items-center gap-1">
                                <GitCommitHorizontal className="h-3 w-3" />
                                {cs.author}
                              </span>
                              <span>{cs.timestamp}</span>
                              <span>{cs.diffFiles.length} files</span>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Search + Run CTA */}
          <div className="flex items-center gap-3">
            <div className="relative hidden xl:block w-[270px]">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={globalQuery}
                onChange={(e) => onGlobalQueryChange(e.target.value)}
                placeholder="Filter symbols, files, tests..."
                className="w-full rounded-[12px] border border-line bg-paper py-2 pl-10 pr-3 text-[13px] text-ink placeholder-muted focus:border-sage focus:outline-none focus:ring-4 focus:ring-sage/10"
              />
            </div>

            {onViewLanding && (
              <button
                type="button"
                onClick={onViewLanding}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-[12px] border border-sage/40 bg-sage/10 px-3 py-2 text-[12px] font-semibold text-sage-deep hover:bg-sage/20 transition-colors cursor-pointer"
                title="View the opening video landing page"
              >
                <span>🎬</span>
                <span>Opening Video</span>
              </button>
            )}

            <PrimaryButton
              size="sm"
              onClick={onRunSelectedTests}
              disabled={isRunningTests || selectedTestCount === 0}
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span className="hidden sm:inline">
                {isRunningTests ? 'Running Suite...' : `Run Selected (${selectedTestCount})`}
              </span>
              <span className="sm:hidden">{isRunningTests ? 'Running' : selectedTestCount}</span>
            </PrimaryButton>

            {/* Account menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                aria-label={`Account menu for ${user.name}`}
                className="flex items-center gap-2 rounded-full border border-line bg-paper p-1 pr-2.5 transition-colors hover:border-faint cursor-pointer"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sage text-[12px] font-bold tracking-[0.04em] text-white">
                  {initialsOf(user.name)}
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-muted transition-transform ${userMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {userMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setUserMenuOpen(false)} />
                  <div
                    role="menu"
                    className="absolute right-0 z-50 mt-2 w-[280px] rounded-[16px] border border-line bg-paper p-4 shadow-[0_24px_48px_-20px_rgba(36,51,42,0.35)]"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sage text-[14px] font-bold text-white">
                        {initialsOf(user.name)}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-[14px] font-bold text-ink">{user.name}</div>
                        <div className="truncate text-[12px] text-muted">{user.email}</div>
                      </div>
                    </div>
                    <dl className="mt-4 space-y-2 border-y border-line py-3 text-[12px]">
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted">Workspace</dt>
                        <dd className="truncate font-semibold text-ink-soft">
                          {user.organization || 'Personal'}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted">Signed in with</dt>
                        <dd className="font-semibold text-ink-soft">{METHOD_LABEL[user.method]}</dd>
                      </div>
                    </dl>
                    <ShinyButton
                      variant="secondary"
                      size="sm"
                      className="mt-4 w-full"
                      onClick={() => {
                        setUserMenuOpen(false)
                        onSignOut()
                      }}
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign out
                    </ShinyButton>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Changeset Strip */}
        <div className="flex md:hidden items-center justify-between gap-2 border-t border-line bg-mist px-4 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <GitBranch className="h-3.5 w-3.5 text-sage-deep shrink-0" />
            <select
              aria-label="Select Pull Request"
              value={selectedChangeset.id}
              onChange={(e) => onSelectChangeset(e.target.value)}
              className="bg-transparent text-[13px] font-semibold text-ink focus:outline-none truncate"
            >
              {changesets.map((cs) => (
                <option key={cs.id} value={cs.id} className="bg-paper text-ink">
                  {cs.prNumber} — {cs.branch}
                </option>
              ))}
            </select>
          </div>
          <RiskBadge level={selectedChangeset.overallRiskLevel} score={selectedChangeset.overallRiskScore} />
        </div>
      </header>

      {/* Workspace Layout */}
      <div className="flex flex-1 min-h-0">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-[272px] shrink-0 border-r border-line bg-sidebar">
          <div className="sticky top-[72px] h-[calc(100vh-72px)] overflow-y-auto">
            {renderSidebarContent()}
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-ink/25 backdrop-blur-xs"
              onClick={() => setMobileNavOpen(false)}
            />
            <aside className="relative z-10 w-[280px] max-w-[85vw] bg-sidebar border-r border-line overflow-y-auto">
              <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <span className="text-[16px] font-bold text-ink">Subject7 Navigation</span>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  className="text-muted hover:text-ink cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {renderSidebarContent()}
            </aside>
          </div>
        )}

        {/* Main Page Canvas */}
        <main className="flex-1 min-w-0 overflow-x-clip px-5 py-8 sm:px-8 lg:px-12 lg:py-10">
          <div className="mx-auto max-w-[1380px]">{children}</div>
        </main>
      </div>
    </div>
  )
}
