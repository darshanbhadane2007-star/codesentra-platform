import { ArrowRight, GitBranch, FolderGit2, Files, ListChecks, GitCommitHorizontal } from 'lucide-react'
import type { ChangesetAnalysis, PageId, RegressionTestCase } from '../../types/analysis'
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
export function DashboardPage({changeset:c, allChangesets, selectedTests, onSelectChangeset, onNavigate, query}: Props) {
  const files = c.diffFiles
  const lines = files.reduce((n,f)=>n+f.additions+f.deletions,0)
  const visible = files.filter(f=>f.path.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b)=>b.additions+b.deletions-a.additions-a.deletions)
  const max = Math.max(1,...files.map(f=>f.additions+f.deletions))
  const demo = c.id.startsWith('pr-')
  const empty = c.id==='empty-workspace'
  const counts = [
    {name:'Changed files',value:files.length, detail:lines.toLocaleString()+' lines edited',icon:Files, page:'code-comparison'},
    {name:'Test selection',value:selectedTests.length, detail:'of '+c.totalRepoTests.toLocaleString()+' tests',icon:ListChecks,page:'test-selection'},
    {name:'Change risk',value:files.length?c.overallRiskScore:'—',detail:files.length?c.overallRiskLevel+' · score out of 100':'No comparison',icon:GitBranch,page:'ai-risk'}
  ] as const
  return <div className="review">
    <div className="review-head"><div><small>{demo?'Sample workspace':'Workspace'} / Overview</small>
      <h1>{empty?'Your projects':c.repo}</h1>
      {!empty && <p><GitBranch size={15}/>{c.branch} → {c.baseBranch} <GitCommitHorizontal size={16}/>{c.commitSha}</p>}</div>
      <button className="action" onClick={()=>onNavigate(empty?'import-project':files.length?'test-selection':'projects')}>
        {empty?'Import project':files.length?'Review tests':'View projects'} <ArrowRight size={16}/></button>
    </div>
    {empty ? <section className="start"><FolderGit2 size={38}/><h2>Start with a repository</h2>
      <p>Paste a public GitHub URL or upload a ZIP file. Your saved projects will appear here.</p>
      <button onClick={()=>onNavigate('import-project')}>Choose a source →</button></section> :
    <>
    <div className="counts">{counts.map(({name,value,detail,icon:Icon,page})=>
      <button key={name} disabled={!files.length} onClick={()=>onNavigate(page)}><span><Icon size={16}/>{name}</span>
        <strong>{value}</strong><em>{detail}</em></button>)}</div>
    <div className="split">
      <section><header><h2>File changes</h2>{!!files.length && <button onClick={()=>onNavigate('code-comparison')}>View diff ↗</button>}</header>
        {!files.length ? <p className="notice">No file comparison is available for this import.</p> : !visible.length ?
        <p className="notice">No file paths match your search.</p> : visible.slice(0,7).map(f=>
        <button className="file" key={f.id} onClick={()=>onNavigate('code-comparison')}>
          <code title={f.path}>{f.path}</code><span>+{f.additions} <i>−{f.deletions}</i></span>
          <b><u style={{width:f.additions/max*100+'%'}}/><u style={{width:f.deletions/max*100+'%'}}/></b>
        </button>)}
        {!!files.length && <footer><span>● Added</span>　<span>● Removed</span></footer>}
      </section>
      <section><header><h2>{demo?'Pull requests':'Projects'}</h2><small>{allChangesets.length}</small></header>
        {allChangesets.map(item=><button className="change" aria-pressed={item.id===c.id} key={item.id}
          onClick={()=>onSelectChangeset(item.id)}><span>{item.prNumber}</span>
          <div>{demo?item.title.replace(/^[^:]+: /,''):item.repo}</div>
          <code>{item.branch}</code></button>)}
      </section>
    </div>
    </>}
  </div>
}
