import { repositoryCoordinates } from '../../services/repositoryBrowser'
import React, { useEffect, useRef, useState } from 'react'
import {
  CircleDot, GitPullRequest, PlayCircle, Activity, BarChart3, CheckSquare, ChevronDown, Code2, FileDiff, FolderGit2,
  GitBranch, Globe2, HardDriveUpload, LogOut, Menu, Network, Play, Search,
  Settings, ShieldAlert, Terminal, X,
} from 'lucide-react'
import type { ChangesetAnalysis, PageId } from '../../types/analysis'
import type { UserSession } from '../../types/auth'
import { ThemeToggle, useWorkspaceTheme } from '../ui/ThemeToggle'
import '../pages/workspace.css'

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

const primary = [
  { id: 'triage', label: 'Triage', icon: FileDiff },
  { id: 'dashboard', label: 'Code', icon: Code2 },
  { id: 'projects', label: 'Projects', icon: FolderGit2 },
  { id: 'impact-analysis', label: 'Impact', icon: Activity },
  { id: 'test-selection', label: 'Test plan', icon: CheckSquare },
  { id: 'ai-risk', label: 'Risk', icon: ShieldAlert },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
] as const
const secondary = [
  { id: 'code-comparison', label: 'File changes', icon: FileDiff },
  { id: 'dependency-graph', label: 'Dependency graph', icon: Network },
  { id: 'test-results', label: 'Test results', icon: Terminal },
  { id: 'import-project', label: 'Import project', icon: HardDriveUpload },
] as const

function initialsOf(name: string) {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase() || '?'
}

export function AppShell({
  user, onSignOut, onViewLanding, activePage, onNavigate, changesets, selectedChangeset,
  onSelectChangeset, selectedTestCount, failedTestCount, isRunningTests, onRunSelectedTests,
  globalQuery, onGlobalQueryChange, children,
}: AppShellProps) {
  const [menu, setMenu] = useState<'views' | 'account' | null>(null)
  const [theme, toggleTheme] = useWorkspaceTheme()
  const search = useRef<HTMLInputElement>(null)
  const header = useRef<HTMLElement>(null)
  const coords = repositoryCoordinates(selectedChangeset.repositoryUrl)
  const url = coords ? 'https://github.com/'+coords.owner+'/'+coords.repo : null
  const demo = user.method === 'passkey'
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenu(null)
      if (event.key === '/' && !(event.target instanceof HTMLInputElement) &&
          !(event.target instanceof HTMLTextAreaElement) && !(event.target instanceof HTMLElement && event.target.isContentEditable)) {
        event.preventDefault()
        search.current?.focus()
      }
    }
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !header.current?.contains(event.target)) setMenu(null)
    }
    window.addEventListener('keydown', key)
    window.addEventListener('pointerdown', outside)
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('pointerdown', outside) }
  }, [])
  const navigate = (page: PageId) => { setMenu(null); onNavigate(page) }

  return (
    <div className="workspace cs-workspace" data-cs-theme={theme}>
      <header ref={header} className="cs-header">
        <div className="cs-header-main">
          <button aria-label="Browse projects" className="cs-button cs-menu-icon" onClick={()=>navigate('projects')}><Menu size={16}/></button>
          <button className="cs-brand" onClick={() => navigate('dashboard')} aria-label="CodeSentra AI home">
            <img src="/mark.svg" alt="" width="36" height="36" className="cs-logo-img" />
            <span className="cs-owner">{user.name} / </span><span>CodeSentra <b>AI</b></span>
          </button>
          {demo && <span className='cs-micro'>Demo</span>}
          <div className="cs-header-spacer" />
          <label className="cs-global-search">
            <Search size={16} />
            <input ref={search} value={globalQuery} onChange={e => onGlobalQueryChange(e.target.value)}
              placeholder="Find files or tests" aria-label="Filter files and tests" />
            {globalQuery ? <button aria-label="Clear search" onClick={() => onGlobalQueryChange('')}><X size={14}/></button> : <kbd>/</kbd>}
          </label>
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
          <button className="cs-button cs-import" aria-label="Import project" onClick={() => navigate('import-project')}><HardDriveUpload size={16} aria-hidden/><span>Import project</span></button>
          <div className="cs-menu-anchor">
            <button className="cs-account" aria-label={`Account menu for ${user.name}`} aria-expanded={menu === 'account'}
              onClick={() => setMenu(menu === 'account' ? null : 'account')}>{initialsOf(user.name)}</button>
            {menu === 'account' && <div className="cs-popover cs-account-menu">
              <strong>{user.name}</strong><small>{user.email}</small>
              <div className="cs-menu-divider" />
              {onViewLanding && <button onClick={() => { setMenu(null); onViewLanding() }}><Globe2 size={16}/> Public website</button>}
              <button onClick={() => navigate('settings')}><Settings size={16}/> Settings</button>
              <button onClick={() => { setMenu(null); onSignOut() }}><LogOut size={16}/> Sign out</button>
            </div>}
          </div>
        </div>
        <div className="cs-navigation">
          <nav aria-label="Workspace views" className="cs-tabs">
            {primary.map(({ id, label, icon: Icon }) => <React.Fragment key={id}><button key={id} aria-current={activePage === id ? 'page' : undefined}
              onClick={() => navigate(id)}><Icon size={16}/><span>{label}</span>{id==='triage' && !!selectedChangeset.diffFiles.length && <small aria-hidden>{selectedChangeset.diffFiles.length}</small>}</button>
              {id==='dashboard' && url && <>
                <button aria-current={activePage === 'issues' ? 'page' : undefined} onClick={() => navigate('issues')}><CircleDot size={16}/>Issues</button>
                <button aria-current={activePage === 'pulls' ? 'page' : undefined} onClick={() => navigate('pulls')}><GitPullRequest size={16}/>Pull requests</button>
                <button aria-current={activePage === 'actions' ? 'page' : undefined} onClick={() => navigate('actions')}><PlayCircle size={16}/>Actions</button>
              </>}
            </React.Fragment>)}
          </nav>
          <div className="cs-menu-anchor cs-more">
            <button className="cs-button" aria-label="More navigation views" aria-expanded={menu === 'views'} onClick={() => setMenu(menu === 'views' ? null : 'views')}>
              <Menu size={16}/><span>More</span><ChevronDown size={13}/>
            </button>
            {menu === 'views' && <div className="cs-popover">
              {secondary.map(({id,label,icon:Icon}) => <button key={id} aria-current={activePage === id ? 'page' : undefined} onClick={() => navigate(id)}><Icon size={16}/>{label}{id === 'test-results' && failedTestCount > 0 ? ` (${failedTestCount} failed)` : ''}</button>)}
            </div>}
          </div>
          {demo && <button className="cs-button cs-primary cs-demo-run" disabled={isRunningTests || selectedTestCount === 0} onClick={onRunSelectedTests}><Play size={14}/>{isRunningTests ? 'Running…' : 'View test plan'}</button>}
        </div>
      </header>
      <main className="cs-main">
        {activePage !== 'dashboard' && changesets.length > 0 && <div className="cs-context">
          <GitBranch size={15}/>
          <label><span>Selected comparison</span><select aria-label="Selected comparison" value={selectedChangeset.id}
            onChange={e => onSelectChangeset(e.target.value)}>{changesets.map(cs => <option value={cs.id} key={cs.id}>{cs.repo} · {cs.branch}</option>)}</select></label>
        </div>}
        <div className="cs-content">{children}</div>
      </main>
    </div>
  )
}
