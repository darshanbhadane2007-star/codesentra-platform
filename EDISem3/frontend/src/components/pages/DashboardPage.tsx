import { BorderBeam } from '@/components/ui/border-beam'
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownToLine, ArrowLeft, ArrowRight, BookOpen, CheckCircle2, ChevronRight, Code2,
  ExternalLink, File, Folder, FolderGit2, GitBranch, GitCommitHorizontal, GitFork,
  GitPullRequest, ListChecks, RefreshCw, ShieldAlert, Star, Workflow,
} from 'lucide-react'
import type { ChangesetAnalysis, PageId, RegressionTestCase } from '../../types/analysis'
import {
  browseRepository, loadRepositorySummary, repositoryCoordinates,
  type RepositoryContent, type RepositoryEntry, type RepositorySummary,
} from '../../services/repositoryBrowser'
import './workspace.css'

interface Props {
  changeset: ChangesetAnalysis
  allChangesets: ChangesetAnalysis[]
  selectedTests: RegressionTestCase[]
  onSelectChangeset: (id: string) => void
  onNavigate: (page: PageId) => void
  onRunSelectedTests: () => void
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

function RepositoryWorkspace({ changeset:c, allChangesets, selectedTests, onSelectChangeset, onNavigate, query }:Props) {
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
  const owner=repo?.owner || (demo?'Sample repository':'Workspace')
  const pathParts=path?path.split('/'):[]
  const parent=pathParts.slice(0,-1).join('/')
  const fileHref=repoUrl?`${repoUrl}/${content.kind==='file'?'blob':'tree'}/${encodeURIComponent(ref)}${path?'/'+path.split('/').map(encodeURIComponent).join('/') : ''}`:null
  const selectedCount=selectedTests.length

  function changePath(next:string) {
    if (next === path) return
    setPath(next);setRemote(null);if(repo)setLoading(true)
  }

  if(empty) return <div className="cs-repository">
    <section className="cs-repo-title">
      <div className="cs-repo-heading"><FolderGit2 size={27}/><div><span>Workspace</span><h1>Repositories</h1></div></div>
      <button className="cs-button cs-primary" onClick={()=>onNavigate('import-project')}>Import project <ArrowRight size={16}/></button>
    </section>
    <section className="cs-empty">
      <div className="cs-empty-icon"><FolderGit2 size={31}/></div>
      <h2>Start with a repository</h2>
      <p>Import a GitHub repository or upload project archives to compare changes and select regression tests.</p>
      <button className="cs-button cs-primary" onClick={()=>onNavigate('import-project')}><Code2 size={18}/> Choose a source <ArrowRight size={16}/></button>
    </section>
  </div>

  return <div className="cs-repository">
    <section className="cs-repo-title">
      <div className="cs-repo-heading">
        <div className="cs-repo-symbol"><FolderGit2 size={24}/></div>
        <div><span>{owner} / repository workspace</span><h1>{repoTitle}</h1>
          {demo&&<span className="cs-tag">Sample data</span>}{summary?.private&&<span className="cs-tag">Private</span>}
        </div>
      </div>
      <div className="cs-title-actions">
        {repoUrl&&<a className="cs-button" href={repoUrl} target="_blank" rel="noopener noreferrer">View on GitHub <ExternalLink size={15}/></a>}
        <button className="cs-button cs-primary" onClick={()=>onNavigate('code-comparison')}>Review changes <ArrowRight size={16}/></button>
      </div>
    </section>

    <div className="cs-metrics" aria-label="Comparison summary">
      <button onClick={()=>onNavigate('code-comparison')}><File size={17}/><span>Changed files</span><strong>{changed.length}</strong></button>
      <button onClick={()=>onNavigate('test-selection')}><ListChecks size={17}/><span>Selected tests</span><strong>{selectedCount}<small> / {c.totalRepoTests}</small></strong></button>
      <button onClick={()=>onNavigate('ai-risk')}><ShieldAlert size={17}/><span>Change risk</span><strong>{changed.length?`${c.overallRiskScore}/100`:'—'}</strong></button>
    </div>

    <div className="cs-repo-grid">
      <div className="cs-repo-main">
        <div className="cs-repo-toolbar">
          <div className="cs-revision"><GitBranch size={16}/><span>{c.branch}</span><code>{c.commitSha}</code></div>
          {allChangesets.length>0&&<label className="cs-project-select"><span>Project</span><select aria-label="Choose saved project" value={c.id} onChange={e=>onSelectChangeset(e.target.value)}>
            {allChangesets.map(item=><option key={item.id} value={item.id}>{item.repo} · {item.branch}</option>)}
          </select></label>}
          <span className="cs-header-spacer"/>
          {repo&&<button className="cs-button" onClick={()=>setRetry(n=>n+1)} disabled={loading}><RefreshCw size={15} className={loading?'cs-spin':''}/> Refresh</button>}
        </div>

        {contentError&&<div role="status" className="cs-alert"><strong>Showing saved changed files.</strong> {contentError} <button onClick={()=>setRetry(n=>n+1)}>Retry</button></div>}
        <section className="cs-panel cs-files">
          <header className="cs-panel-header">
            <div><GitCommitHorizontal size={18}/><strong>{snapshot?'Changed-file snapshot':'Repository files'}</strong></div>
            {commitLink?<a href={commitLink} target="_blank" rel="noopener noreferrer"><code>{c.commitSha}</code><ExternalLink size={13}/></a>:<code>{c.commitSha}</code>}
          </header>
          <div className="cs-file-path">
            <button onClick={()=>changePath('')} className="cs-root-link"><Folder size={15}/> Root</button>
            {pathParts.map((part,i)=><span key={i}><ChevronRight size={13}/><button onClick={()=>changePath(pathParts.slice(0,i+1).join('/'))}>{part}</button></span>)}
            {path&&<button className="cs-parent-link" onClick={()=>changePath(parent)}><ArrowLeft size={14}/> Up</button>}
          </div>
          {loading ? <div className="cs-list-empty" role="status">Loading repository files…</div> :
           content.kind==='directory' ? <>
             <div className="cs-file-table-head"><span>Name</span><span>{snapshot?'Change summary':'Type'}</span><span>{snapshot?'Changed lines':'Size'}</span></div>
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
               <strong>{content.name}</strong><div>{fileHref&&<a href={fileHref} target="_blank" rel="noopener noreferrer" className="cs-button">Open source <ExternalLink size={14}/></a>}
               {content.text!==null&&<button className="cs-button" onClick={()=>saveText(content.name,content.text!)}><ArrowDownToLine size={14}/> Download</button>}</div>
             </div>
             {content.text===null?<div className="cs-list-empty">{content.message}<button className="cs-button" onClick={()=>onNavigate('code-comparison')}>Review changes</button></div>:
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
          <h2>About this repository</h2>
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
        <BorderBeam className="cs-comparison-beam" size="md" colorVariant="colorful" duration={6} brightness={1.6} glowSize={0.78} borderRadius={12}>
        <section className="cs-panel cs-about cs-review-card">
          <h2>Current comparison</h2>
          <div className="cs-branch-compare"><code>{c.baseBranch}</code><ArrowRight size={14}/><code>{c.branch}</code></div>
          <p><CheckCircle2 size={16}/> {selectedCount} selected test {selectedCount===1?'file':'files'}</p>
          <button className="cs-button" onClick={()=>onNavigate('test-selection')}>Open test plan <ArrowRight size={14}/></button>
          <button className="cs-button" onClick={()=>onNavigate('reports')}>View report <ArrowRight size={14}/></button>
        </section>
        </BorderBeam>
        {repoUrl&&<section className="cs-panel cs-about cs-repo-links">
          <h2>Repository activity</h2>
          <a href={repoUrl+'/issues'} target="_blank" rel="noopener noreferrer"><File size={15}/> Issues <ExternalLink size={13}/></a>
          <a href={repoUrl+'/pulls'} target="_blank" rel="noopener noreferrer"><GitPullRequest size={15}/> Pull requests <ExternalLink size={13}/></a>
          <a href={repoUrl+'/actions'} target="_blank" rel="noopener noreferrer"><Workflow size={15}/> Actions <ExternalLink size={13}/></a>
          <a href={repoUrl+'/releases'} target="_blank" rel="noopener noreferrer"><GitCommitHorizontal size={15}/> Releases <ExternalLink size={13}/></a>
        </section>}
      </aside>
    </div>
  </div>
}
