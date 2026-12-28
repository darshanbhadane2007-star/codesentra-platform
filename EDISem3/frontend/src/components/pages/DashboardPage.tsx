import { BorderBeam } from '@/components/ui/border-beam'
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownToLine, ArrowLeft, ArrowRight, BookOpen, CheckCircle2, ChevronRight, Code2,
  ExternalLink, File, Folder, FolderGit2, GitBranch, GitCommitHorizontal, GitFork,
  GitPullRequest, RefreshCw, ShieldAlert, Star, Workflow,
} from 'lucide-react'
import type { ChangesetAnalysis, PageId, RegressionTestCase } from '../../types/analysis'
import type { GitHubRepository, ProjectRecord } from '../../types/project'
import {
  analyzeGitHubRepository,
  fetchBackendGitHubRepos,
  getGitHubOAuthStatus,
  startGitHubOAuth,
} from '../../services/githubService'
import { saveProjectRecord } from '../../services/backendStore'
import {
  browseRepository, commitRepositoryFile, loadCompareStatus, loadRepositorySummary, repositoryCoordinates,
  type CompareStatus, type RepositoryContent, type RepositoryEntry, type RepositorySummary,
} from '../../services/repositoryBrowser'
import './workspace.css'

interface Props {
  changeset: ChangesetAnalysis
  allChangesets: ChangesetAnalysis[]
  selectedTests: RegressionTestCase[]
  onSelectChangeset: (id: string) => void
  onNavigate: (page: PageId) => void
  onRunSelectedTests: () => void
  onProjectImported?: (project: ProjectRecord) => void
  query: string
}

function snapshotDirectory(project: ChangesetAnalysis, path: string): RepositoryContent {
  const exact = project.diffFiles.find(file => file.path === path)
  if (exact) return {kind:'file', path, name:path.split('/').pop() || path, size:0, text:null,
    message: 'Only change metadata is stored for this file. Open the saved comparison to review it.'}
  const prefix = path ? path + '/' : ''
  const entries = new Map<string,RepositoryEntry>()
  for (const file of project.diffFiles) {
    if (!file.path.startsWith(prefix)) continue
    const rest = file.path.slice(prefix.length)
    if (!rest) continue
    const [name, ...nested] = rest.split('/')
    entries.set(name, {name, path:prefix+name, type:nested.length?'dir':'file', size:0})
  }
  return {kind:'directory',path,entries:[...entries.values()].sort((a,b)=>Number(b.type==='dir')-Number(a.type==='dir')||a.name.localeCompare(b.name))}
}

const readmeName = (name: string) => /^readme(?:\.[a-z0-9]+)?$/i.test(name)
function Readme({text}: {text:string}) {
  // Render a subset of Markdown as React text. Never execute or inject source HTML.
  return <div className="cs-readme-content">{text.slice(0, 16000).split('\n').map((line,i) => {
    const h = /^(#{1,6})\s+(.+)$/.exec(line)
    if (h) return h[1].length === 1 ? <h2 key={i}>{h[2]}</h2> : <h3 key={i}>{h[2]}</h3>
    if (/^\s*[-*]\s+/.test(line)) return <p key={i} className="cs-readme-bullet">· {line.trim().slice(2)}</p>
    return line.trim() ? <p key={i}>{line}</p> : <div key={i} className="cs-readme-gap"/>
  })}</div>
}

function saveText(name:string, text:string) {
  const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}))
  const link=document.createElement('a')
  link.href=url; link.download=name; link.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}

export function DashboardPage(props:Props) {
  // Reset repository-local navigation when the user changes projects.
  return <RepositoryWorkspace key={props.changeset.id} {...props}/>
}

function RepositoryWorkspace({ changeset:c, allChangesets, selectedTests, onSelectChangeset, onNavigate, onProjectImported, query }:Props) {
  const repo = useMemo(()=>repositoryCoordinates(c.repositoryUrl),[c.repositoryUrl])
  const ref = String(c.analysis?.resolvedTarget || c.branch || 'HEAD')
  const [path,setPath] = useState('')
  const [summary,setSummary] = useState<RepositorySummary|null>(null)
  const [remote,setRemote] = useState<RepositoryContent|null>(null)
  const [readme,setReadme] = useState<string|null>(null)
  const [contentError,setContentError] = useState('')
  const [summaryError,setSummaryError] = useState('')
  const [loading,setLoading] = useState(Boolean(repo))
  const [retry,setRetry] = useState(0)
  const demo = c.id.startsWith('pr-')
  const empty = c.id==='empty-workspace'

  const [ghConnected, setGhConnected] = useState(false)
  const [ghLogin, setGhLogin] = useState<string | null>(null)
  const [ghRepos, setGhRepos] = useState<GitHubRepository[]>([])
  const [ghLoading, setGhLoading] = useState(empty)
  const [ghError, setGhError] = useState('')
  const [ghFilter, setGhFilter] = useState('')
  const [openingRepoId, setOpeningRepoId] = useState<number | null>(null)

  useEffect(() => {
    if (!empty) return
    let alive = true
    setGhLoading(true)
    setGhError('')
    getGitHubOAuthStatus()
      .then(async (st) => {
        if (!alive) return
        setGhConnected(st.connected)
        setGhLogin(st.login ?? null)
        if (st.connected) {
          const list = await fetchBackendGitHubRepos()
          if (alive) setGhRepos(list)
        }
      })
      .catch((err) => {
        if (alive) setGhError(err instanceof Error ? err.message : 'Could not load GitHub repositories.')
      })
      .finally(() => {
        if (alive) setGhLoading(false)
      })
    return () => { alive = false }
  }, [empty, retry])

  async function openGitHubRepo(item: GitHubRepository) {
    setOpeningRepoId(item.id)
    setGhError('')
    try {
      const branch = item.defaultBranch || 'main'
      const analysis = await analyzeGitHubRepository(item.owner.login, item.name, branch, branch)
      const saved = await saveProjectRecord({
        userId: c.author || 'github-user',
        name: item.name,
        description: item.description || `GitHub repository ${item.fullName}`,
        sourceType: 'github_oauth',
        repoUrl: item.htmlUrl,
        defaultBranch: branch,
        baseRef: branch,
        targetRef: branch,
        language: item.language || 'Unknown',
        status: 'ready',
        filesCount: analysis.changedFilesCount,
        metadata: { analysis },
      })
      if (saved.success && saved.data && onProjectImported) {
        onProjectImported(saved.data)
      } else if (!saved.success) {
        setGhError(saved.error || 'Could not save repository.')
      }
    } catch (err) {
      setGhError(err instanceof Error ? err.message : 'Failed to open repository.')
    } finally {
      setOpeningRepoId(null)
    }
  }

  useEffect(()=>{
    if(!repo) return
    let alive=true
    setSummary(null);setSummaryError('')
    loadRepositorySummary(repo.owner,repo.repo).then(data=>{if(alive)setSummary(data)}).catch(error=>{
      if(alive)setSummaryError(error.message || 'Repository details unavailable.')
    })
    return ()=>{alive=false}
  },[repo,retry])

  useEffect(()=>{
    if(!repo) return
    let alive=true
    setLoading(true);setContentError('');setRemote(null)
    if(!path)setReadme(null)
    browseRepository(repo.owner,repo.repo,ref,path).then(async result=>{
      if(!alive)return
      setRemote(result);setLoading(false)
      if(!path && result.kind==='directory'){
        const readmeFile=result.entries.find(file=>file.type==='file'&&readmeName(file.name))
        if(readmeFile){
          try{
            const detail=await browseRepository(repo.owner,repo.repo,ref,readmeFile.path)
            if(alive&&detail.kind==='file')setReadme(detail.text)
          }catch{/* README is optional; directory remains useful. */}
        }
      }
    }).catch(error=>{
      if(alive){setContentError(error.message||'Repository files unavailable.');setLoading(false)}
    })
    return ()=>{alive=false}
  },[repo,ref,path,retry])

  const snapshot = !repo || Boolean(contentError)
  const content = (!snapshot&&remote) || snapshotDirectory(c,path)
  const entries = content.kind==='directory'?content.entries:[]
  const filteredEntries = entries.filter(e=>e.path.toLowerCase().includes(query.trim().toLowerCase()))
  const changed = c.diffFiles
  const repoUrl=repo?`https://github.com/${repo.owner}/${repo.repo}`:null
  const commitLink=repoUrl&&c.analysis?.resolvedTarget?`${repoUrl}/commit/${encodeURIComponent(c.analysis.resolvedTarget)}`:null
  const repoTitle=empty?'Repositories':summary?.name || (repo?.repo??c.repo)

  const pathParts=path?path.split('/'):[]
  const parent=pathParts.slice(0,-1).join('/')
  const fileHref=repoUrl?`${repoUrl}/${content.kind==='file'?'blob':'tree'}/${encodeURIComponent(ref)}${path?'/'+path.split('/').map(encodeURIComponent).join('/') : ''}`:null
  const selectedCount=selectedTests.length

  const [compareStatus,setCompareStatus]=useState<CompareStatus|null>(null)
  const [editing,setEditing]=useState(false)
  const [draft,setDraft]=useState('')
  const [commitMsg,setCommitMsg]=useState('')
  const [pushing,setPushing]=useState(false)
  const [pushResult,setPushResult]=useState<{ok:boolean,text:string,url?:string}|null>(null)

  useEffect(()=>{
    if(!repo || !c.baseBranch || !c.branch || c.baseBranch===c.branch){setCompareStatus(null);return}
    let alive=true
    loadCompareStatus(repo.owner,repo.repo,c.baseBranch,c.branch)
      .then(st=>{if(alive)setCompareStatus(st)})
      .catch(()=>{if(alive)setCompareStatus(null)})
    return ()=>{alive=false}
  },[repo,c.baseBranch,c.branch,retry])

  async function pushFile(){
    if(!repo || content.kind!=='file' || !commitMsg.trim()) return
    setPushing(true);setPushResult(null)
    try{
      const res=await commitRepositoryFile(repo.owner,repo.repo,{
        path:content.path,
        branch:c.branch||'main',
        content:draft,
        message:commitMsg.trim(),
        sha:content.sha,
      })
      setPushResult({ok:true,text:`Pushed commit ${res.commitSha} to ${res.branch}.`,url:res.htmlUrl})
      setEditing(false);setCommitMsg('')
      setRemote(prev=>prev&&prev.kind==='file'?{...prev,text:draft,sha:res.contentSha}:prev)
    }catch(e){
      setPushResult({ok:false,text:e instanceof Error?e.message:'Failed to push changes to GitHub.'})
    }finally{setPushing(false)}
  }

  function changePath(next:string) {
    if (next === path) return
    setPath(next);setRemote(null);setEditing(false);setPushResult(null);if(repo)setLoading(true)
  }

  if (empty) {
    const term = (ghFilter || query).trim().toLowerCase()
    const visibleRepos = ghRepos.filter(
      (r) =>
        r.fullName.toLowerCase().includes(term) ||
        (r.language || '').toLowerCase().includes(term) ||
        (r.description || '').toLowerCase().includes(term)
    )
    return (
      <div className="cs-repository">
        <section className="cs-repo-title">
          <div className="cs-repo-heading">
            <div className="cs-repo-symbol"><FolderGit2 size={24} /></div>
            <div>
              <h1>{ghLogin ? `${ghLogin} · Repositories` : 'Repositories'}</h1>
              {ghConnected && <span className="cs-tag">GitHub Connected</span>}
            </div>
          </div>
          <div className="cs-title-actions">
            {ghConnected && (
              <button className="cs-button" onClick={() => setRetry((n) => n + 1)} disabled={ghLoading}>
                <RefreshCw size={15} className={ghLoading ? 'cs-spin' : ''} /> Refresh
              </button>
            )}
            <button className="cs-button cs-primary" onClick={() => onNavigate('import-project')}>
              Import project <ArrowRight size={16} />
            </button>
          </div>
        </section>

        <div className="cs-repo-grid">
          <div className="cs-repo-main">
            <div className="cs-repo-toolbar">
              <div className="cs-revision">
                <FolderGit2 size={16} />
                <span>{ghConnected ? `${visibleRepos.length} repositories` : 'No repository selected'}</span>
              </div>
              <input
                type="search"
                value={ghFilter}
                onChange={(e) => setGhFilter(e.target.value)}
                placeholder="Find a repository..."
                aria-label="Find a repository"
                className="cs-global-search"
                style={{ flex: 1, maxWidth: '340px' }}
              />
              <span className="cs-header-spacer" />
              {!ghConnected && (
                <button className="cs-button cs-primary" onClick={() => void startGitHubOAuth().catch((e) => setGhError(e instanceof Error ? e.message : 'GitHub connect failed.'))}>
                  Connect GitHub
                </button>
              )}
            </div>

            {ghError && (
              <div role="alert" className="cs-alert">
                <strong>Repository load notice.</strong> {ghError}
              </div>
            )}

            <section className="cs-panel cs-files">
              <header className="cs-panel-header">
                <div><Code2 size={18} /><strong>{ghConnected ? 'Your GitHub Repositories' : 'Get started with a repository'}</strong></div>
                {ghLogin && <code>@{ghLogin}</code>}
              </header>
              {ghLoading ? (
                <div className="cs-list-empty" role="status">Loading your GitHub repositories…</div>
              ) : !ghConnected ? (
                <div className="cs-empty" style={{ margin: '16px' }}>
                  <div className="cs-empty-icon"><FolderGit2 size={31} /></div>
                  <h2>Connect GitHub or import a repository</h2>
                  <p>Authorize your GitHub account to browse your repositories directly here, or import a public URL or ZIP archive.</p>
                  <button className="cs-button cs-primary" onClick={() => onNavigate('import-project')}>
                    <Code2 size={18} /> Choose a source <ArrowRight size={16} />
                  </button>
                </div>
              ) : visibleRepos.length === 0 ? (
                <div className="cs-list-empty">
                  {term ? `No repositories match "${term}".` : 'No accessible repositories returned for this GitHub account.'}
                </div>
              ) : (
                visibleRepos.map((item) => (
                  <div key={item.id} className="cs-file-row" style={{ cursor: 'default' }}>
                    <span>
                      <FolderGit2 size={16} className="cs-folder-icon" />
                      <span title={item.fullName}>{item.fullName}</span>
                      <span className="cs-tag" style={{ marginLeft: '6px' }}>{item.private ? 'Private' : 'Public'}</span>
                    </span>
                    <span>{item.language || '—'} · ★ {item.stargazersCount}</span>
                    <span>
                      <button
                        className="cs-button cs-primary"
                        disabled={openingRepoId !== null}
                        onClick={() => void openGitHubRepo(item)}
                      >
                        {openingRepoId === item.id ? 'Opening…' : 'Open'}
                      </button>
                    </span>
                  </div>
                ))
              )}
              <footer className="cs-panel-footer">
                {ghConnected ? `${visibleRepos.length} of ${ghRepos.length} repositories` : 'Ready to import'}
                <span>CodeSentra Workspace</span>
              </footer>
            </section>
          </div>

          <aside className="cs-repo-aside">
            <BorderBeam className="cs-comparison-beam" size="md" colorVariant="sunset" duration={12} brightness={0.35} glowSize={0.75} borderRadius={14}>
            <section className="cs-panel cs-about">
              <h2>GitHub Account</h2>
              <p>
                {ghConnected
                  ? `Signed in and connected as @${ghLogin}. Select any repository to open its workspace and run ML regression test selection.`
                  : 'Connect your GitHub account or paste any public repository URL to start analyzing changes.'}
              </p>
              <button className="cs-button" onClick={() => onNavigate('import-project')}>
                Open Import Wizard <ArrowRight size={14} />
              </button>
            </section>
            </BorderBeam>
            <section className="cs-panel cs-about">
              <h2>CI &amp; Automation</h2>
              <p>Track live n8n webhook deliveries and GitHub Actions test execution evidence.</p>
              <button className="cs-button" onClick={() => onNavigate('reports')}>
                View Reports &amp; CI <ArrowRight size={14} />
              </button>
            </section>
          </aside>
        </div>
      </div>
    )
  }

  return <div className="cs-repository">
    <section className="cs-repo-title">
      <div className="cs-repo-heading">
        <div className="cs-repo-symbol"><FolderGit2 size={24}/></div>
        <div><h1>{repoTitle}</h1>
          {demo&&<span className="cs-tag">Sample data</span>}{summary?.private&&<span className="cs-tag">Private</span>}
        </div>
      </div>
      <div className="cs-title-actions">
        {repoUrl&&<a className="cs-button" href={repoUrl} target="_blank" rel="noopener noreferrer">View on GitHub <ExternalLink size={15}/></a>}
        {summary&&<a className="cs-button" href={repoUrl+'/stargazers'} target="_blank" rel="noopener noreferrer"><Star size={15}/>Stars {summary.stars.toLocaleString()}</a>}
      </div>
    </section>

    <div className="cs-repo-grid">
      <div className="cs-repo-main">
        <div className="cs-repo-toolbar">
          <div className="cs-revision"><GitBranch size={16}/><span>{c.branch}</span><code>{c.commitSha}</code></div>
          {allChangesets.length>0&&<label className="cs-project-select"><span>Project</span><select aria-label="Choose saved project" value={c.id} onChange={e=>onSelectChangeset(e.target.value)}>
            {allChangesets.map(item=><option key={item.id} value={item.id}>{item.repo} · {item.branch}</option>)}
          </select></label>}
          <span className="cs-header-spacer"/>
          <button className="cs-button cs-find" onClick={()=>document.querySelector<HTMLInputElement>('.cs-global-search input')?.focus()}>Go to file</button>
          {repo&&<button className="cs-button" onClick={()=>setRetry(n=>n+1)} disabled={loading}><RefreshCw size={15} className={loading?'cs-spin':''}/> Refresh</button>}
          <button className="cs-button cs-review" onClick={()=>onNavigate('code-comparison')}><Code2 size={16}/>Review changes</button>
        </div>

        {contentError&&<div role="status" className="cs-alert"><strong>Showing saved changed files.</strong> {contentError} <button onClick={()=>setRetry(n=>n+1)}>Retry</button></div>}
        <section className="cs-panel cs-files">
          <header className="cs-panel-header">
            <div><GitCommitHorizontal size={18}/><strong>{snapshot?'Changed-file snapshot':'Repository files'}</strong></div>
            {commitLink?<a href={commitLink} target="_blank" rel="noopener noreferrer"><code>{c.commitSha}</code><ExternalLink size={13}/></a>:<code>{c.commitSha}</code>}
          </header>
          {path && <div className="cs-file-path">
            <button onClick={()=>changePath('')} className="cs-root-link"><Folder size={15}/> Root</button>
            {pathParts.map((part,i)=><span key={i}><ChevronRight size={13}/><button onClick={()=>changePath(pathParts.slice(0,i+1).join('/'))}>{part}</button></span>)}
            {path&&<button className="cs-parent-link" onClick={()=>changePath(parent)}><ArrowLeft size={14}/> Up</button>}
          </div>}
          {loading ? <div className="cs-list-empty" role="status">Loading repository files…</div> :
           content.kind==='directory' ? <>

             {filteredEntries.map(entry=>{
               const item=changed.find(f=>f.path===entry.path)
               const detail=item?`${item.status} · +${item.additions} / −${item.deletions}`:entry.type==='dir'?'Directory':entry.type==='file'?'File':entry.type
               return <button key={entry.path} onClick={()=>changePath(entry.path)} className="cs-file-row">
                 <span>{entry.type==='dir'?<Folder size={17} className="cs-folder-icon"/>:<File size={16}/>}<span title={entry.name}>{entry.name}</span></span>
                 <span>{detail}</span>
                 <span>{item?item.additions+item.deletions:entry.type==='dir'?'—':entry.size>1024?`${(entry.size/1024).toFixed(1)} KB`:`${entry.size} B`}</span>
               </button>
             })}
             {!filteredEntries.length&&<div className="cs-list-empty">{query?'No entries match your filter.':'No files are available in this view.'}</div>}
             <footer className="cs-panel-footer">{filteredEntries.length} {filteredEntries.length===1?'entry':'entries'} {query?'· filtered':''}<span>{snapshot?'Saved comparison':'At selected revision'}</span></footer>
           </>:<>
             <div className="cs-preview-toolbar">
               <strong>{content.name}</strong>
               <div>
                 {repo&&content.text!==null&&!editing&&<button className="cs-button cs-primary" onClick={()=>{setDraft(content.text!);setCommitMsg(`Update ${content.name}`);setPushResult(null);setEditing(true)}}>Edit &amp; Push</button>}
                 {editing&&<button className="cs-button" onClick={()=>{setEditing(false);setPushResult(null)}}>Cancel edit</button>}
                 {fileHref&&<a href={fileHref} target="_blank" rel="noopener noreferrer" className="cs-button">Open source <ExternalLink size={14}/></a>}
                 {content.text!==null&&<button className="cs-button" onClick={()=>saveText(content.name,content.text!)}><ArrowDownToLine size={14}/> Download</button>}
               </div>
             </div>
             {pushResult&&<div role="status" className="cs-alert" style={{margin:'10px 14px',borderColor:pushResult.ok?'var(--cs-ok-border)':'var(--cs-danger-border)',background:pushResult.ok?'var(--cs-ok-bg)':'var(--cs-danger-bg)',color:pushResult.ok?'var(--cs-ok)':'var(--cs-danger)'}}>
               <span>{pushResult.text}</span>
               {pushResult.url&&<a href={pushResult.url} target="_blank" rel="noopener noreferrer" style={{marginLeft:'8px',textDecoration:'underline',color:'var(--cs-accent-deep)'}}>View commit ↗</a>}
             </div>}
             {content.text===null?<div className="cs-list-empty">{content.message}<button className="cs-button" onClick={()=>onNavigate('code-comparison')}>Review changes</button></div>:
               editing ? <div style={{padding:'14px',display:'grid',gap:'10px'}}>
                 <textarea value={draft} onChange={e=>setDraft(e.target.value)} rows={18} aria-label="Edit file content"
                   style={{width:'100%',padding:'12px',borderRadius:'8px',border:'1px solid var(--cs-border)',background:'var(--cs-canvas)',color:'var(--cs-ink)',font:'12px/1.6 ui-monospace,monospace',resize:'vertical'}}/>
                 <div style={{display:'flex',flexWrap:'wrap',gap:'8px',alignItems:'center'}}>
                   <input value={commitMsg} onChange={e=>setCommitMsg(e.target.value)} placeholder="Commit message" aria-label="Commit message"
                     style={{flex:'1 1 220px',padding:'8px 10px',borderRadius:'8px',border:'1px solid var(--cs-border)',background:'var(--cs-canvas)',color:'var(--cs-ink)',fontSize:'13px'}}/>
                   <button className="cs-button cs-primary" disabled={pushing||!commitMsg.trim()} onClick={()=>void pushFile()}>
                     {pushing?'Pushing…':`Commit & Push to ${c.branch||'main'}`}
                   </button>
                 </div>
               </div> :
               <pre className="cs-code-preview">{content.text}</pre>}
           </>}
        </section>

        {!path&&!loading&&<section className="cs-panel cs-readme">
          <header className="cs-panel-header"><div><BookOpen size={18}/><strong>{readme!==null?'README':'Comparison notes'}</strong></div></header>
          {readme!==null?<Readme text={readme}/>:<div className="cs-readme-content"><h2>{demo?'Sample comparison':repoTitle}</h2><p>{c.aiSummary}</p>
            <button className="cs-text-link" onClick={()=>onNavigate('test-selection')}>Review recommended tests <ArrowRight size={15}/></button></div>}
        </section>}
      </div>

      <aside className="cs-repo-aside">
        <section className="cs-panel cs-about">
          <h2>About</h2>
          <p>{summary?.description || (demo?'Illustrative code changes and test selection. No live repository data.':c.aiSummary)}</p>
          {summaryError&&<p className="cs-subtle">Repository metadata unavailable.</p>}
          {!!summary?.topics.length&&<div className="cs-topics">{summary.topics.map(topic=><span key={topic}>{topic}</span>)}</div>}
          {summary&&<dl className="cs-repo-details">
            <div><dt><Star size={15}/> Stars</dt><dd>{summary.stars.toLocaleString()}</dd></div>
            <div><dt><GitFork size={15}/> Forks</dt><dd>{summary.forks.toLocaleString()}</dd></div>
            <div><dt><Code2 size={15}/> Primary language</dt><dd>{summary.language||'—'}</dd></div>
            <div><dt><GitBranch size={15}/> Default branch</dt><dd>{summary.defaultBranch||'—'}</dd></div>
          </dl>}
        </section>
        <BorderBeam className="cs-comparison-beam" size="md" colorVariant="colorful" duration={12} brightness={0.35} glowSize={0.78} borderRadius={12}>
        <section className="cs-panel cs-about cs-review-card">
          <h2>Current comparison</h2>
          <p><File size={15}/>{changed.length} changed files</p>
          {c.analysis&&<p><ShieldAlert size={15}/>Change risk {c.overallRiskScore}/100</p>}
          <div className="cs-branch-compare"><code>{c.baseBranch}</code><ArrowRight size={14}/><code>{c.branch}</code></div>
          {compareStatus&&<div style={{margin:'10px 0',padding:'8px 10px',borderRadius:'8px',fontSize:'12px',border:`1px solid ${compareStatus.conflictHint?'var(--cs-danger-border)':'var(--cs-ok-border)'}`,background:compareStatus.conflictHint?'var(--cs-danger-bg)':'var(--cs-ok-bg)',color:compareStatus.conflictHint?'var(--cs-danger)':'var(--cs-ok)'}}>
            <strong>{compareStatus.conflictHint?'Diverged · Check merge conflicts':compareStatus.status==='identical'?'Up to date':`Status: ${compareStatus.status}`}</strong>
            <div style={{color:'var(--cs-ink-muted)',marginTop:'2px'}}>{compareStatus.aheadBy} ahead · {compareStatus.behindBy} behind · {compareStatus.totalCommits} commits</div>
          </div>}
          <p><CheckCircle2 size={16}/> {selectedCount} selected test {selectedCount===1?'file':'files'}</p>
          <button className="cs-button" onClick={()=>onNavigate('test-selection')}>Open test plan <ArrowRight size={14}/></button>
          <button className="cs-button" onClick={()=>onNavigate('reports')}>View report <ArrowRight size={14}/></button>
        </section>
        </BorderBeam>
        {repoUrl&&<section className="cs-panel cs-about cs-repo-links">
          <h2>Repository activity</h2>
          <button onClick={()=>onNavigate('issues')}><File size={15}/> Issues <ArrowRight size={13}/></button>
          <button onClick={()=>onNavigate('pulls')}><GitPullRequest size={15}/> Pull requests <ArrowRight size={13}/></button>
          <button onClick={()=>onNavigate('actions')}><Workflow size={15}/> Actions <ArrowRight size={13}/></button>
          <a href={repoUrl+'/releases'} target="_blank" rel="noopener noreferrer"><GitCommitHorizontal size={15}/> Releases <ExternalLink size={13}/></a>
        </section>}
      </aside>
    </div>
  </div>
}
