import type {ChangesetAnalysis, PageId, RegressionTestCase} from '../../types/analysis'

interface Props {
  project: ChangesetAnalysis
  page: PageId
  query: string
  chosen: RegressionTestCase[]
  threshold: number
  setThreshold: (value:number)=>void
  toggle: (id:string,checked:boolean)=>void
  reset: ()=>void
  navigate: (page:PageId)=>void
}

export function RepositoryReview({project:c,page,query,chosen,threshold,setThreshold,toggle,reset,navigate}:Props) {
  const a=c.analysis!
  const selected=new Set(chosen.map(t=>t.id))
  const match=(path:string)=>path.toLowerCase().includes(query.trim().toLowerCase())
  const files=c.diffFiles.filter(f=>match(f.path))
  const tests=c.tests.filter(t=>match(t.filePath)).sort((a,b)=>b.confidence-a.confidence)
  const diff=c.baseBranch===c.branch?'commit/'+a.resolvedTarget:'compare/'+a.resolvedBase+'...'+a.resolvedTarget
  const pages=[['code-comparison','File changes'],['ai-risk','Change risk'],['test-selection','Test plan'],['reports','Report']] as const
  function download(){
    const url=URL.createObjectURL(new Blob([JSON.stringify({analysis:a,threshold,selectedFiles:chosen.map(t=>t.filePath)},null,2)],{type:'application/json'}))
    const link=document.createElement('a')
    link.href=url
    link.download='codesentra-'+c.commitSha+'.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),10000)
  }
  return <div className="review comparison">
    <small>{c.repo} / {c.commitSha}</small>
    <h1>{pages.find(([id])=>id===page)?.[1]}</h1>
    <nav>{pages.map(([id,name])=><button key={id} aria-pressed={id===page} onClick={()=>navigate(id)}>{name}</button>)}</nav>
    {page==='code-comparison' && <>
      <p>{a.changedFilesCount} files · +{a.linesAdded} −{a.linesDeleted}</p>
      <a target="_blank" rel="noopener noreferrer" href={'https://github.com/'+c.repo+'/'+diff}>Open full diff on GitHub ↗</a>
      {files.map(f=><div className="entry" key={f.id}><code>{f.path}</code><span>{f.status} · +{f.additions} −{f.deletions}</span></div>)}
      {!files.length && <p>{query?'No matching paths.':'No file changes.'}</p>}
    </>}
    {(page==='ai-risk'||page==='reports') && <>
      <h2>{c.overallRiskScore}/100 · {c.overallRiskLevel} change risk</h2>
      <p>{a.changedFilesCount} files changed, with {a.linesAdded} lines added and {a.linesDeleted} removed.</p>
      <p>Risk estimate from {a.defectRisk?.modelUsed}. This score is a review aid. No tests were executed.</p>
      <p>{chosen.length} selected from {c.tests.length} scored test files. {a.totalTestsDiscovered} test files found.</p>
      {page==='reports' && <button className="action" onClick={download}>Download JSON report</button>}
    </>}
    {page==='test-selection' && <>
      <h2>{chosen.length} selected · {a.totalTestsDiscovered} found</h2>
      <p>Up to 100 files are ranked by the higher of the filename match and model score ({a.mlSummary?.model_used}). Manual selections override the threshold.</p>
      <label>Minimum score {Math.round(threshold*100)}% <input type="range" min={0} max={1} step={0.01} value={threshold} onChange={e=>setThreshold(Number(e.target.value))}/></label>
      <button onClick={reset}>Clear overrides</button>
      {tests.map(t=><label className="entry" key={t.id}><input type="checkbox" checked={selected.has(t.id)} onChange={e=>toggle(t.id,e.target.checked)}/><div><code>{t.filePath}</code><br/><small>{t.reason}</small></div><strong>{Math.round(100*t.confidence)}%</strong></label>)}
      {!tests.length && <p>{query?'No matching paths.':'No test files matched the naming conventions.'}</p>}
    </>}
  </div>
}
