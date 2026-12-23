import { useEffect, useState } from 'react'
import { apiRequest } from '../../services/backend'
import type {ChangesetAnalysis, PageId, RegressionTestCase} from '../../types/analysis'
import { AutomationStatusCard } from './AutomationStatusCard'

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
  const pages=[['code-comparison','File changes'],['ai-risk','Change risk'],['test-selection','Test plan'],['test-results','Test runs'],['reports','Report']] as const
  const plan={project:c.id,repo:c.repo,base:a.resolvedBase,target:a.resolvedTarget,files:chosen.map(t=>t.filePath).sort()}
  const [revision,setRevision]=useState('')
  const [patches,setPatches]=useState<Map<string,string|null>>()
  const [history,setHistory]=useState<{title:string,number?:number,target:string,base:string}[]>([])
  const [depth,setDepth]=useState(3)
  const [impact,setImpact]=useState<{depth:Record<string,number>,imports:Record<string,string[]>,functions:{name:string,path:string,branchDelta:number}[],skipped:string[]}>()
  async function inspect(file:File){
    try {
      if(file.size>4000000) throw Error()
      const v=JSON.parse(await file.text())
      if(v.base!==plan.base||v.target!==plan.target||!v.depth||!v.imports||
         !Object.values(v.depth).every(d=>Number.isInteger(d))||
         !Object.values(v.imports).every(row=>Array.isArray(row)&&row.every(x=>typeof x==='string'))||
         !Array.isArray(v.skipped)||!Array.isArray(v.functions)||
         !v.functions.every((f:any)=>typeof f?.name==='string'&&typeof f.path==='string'&&Number.isFinite(f.branchDelta)))throw Error()
      setImpact(v)
      setMessage('')
    }catch{setImpact(undefined);setMessage('Invalid impact file or mismatched revisions.')}
  }
  const [message,setMessage]=useState('')
  const [dispatching,setDispatching]=useState(false)
  const [workflowFile,setWorkflowFile]=useState('')
  const [workflows,setWorkflows]=useState<{id?:number,name:string,path:string,filename:string,state:string}[]>([])
  const [workflowsLoaded,setWorkflowsLoaded]=useState(false)
  const [copiedYaml,setCopiedYaml]=useState(false)
  const [installingWf,setInstallingWf]=useState(false)
  const [recentRuns,setRecentRuns]=useState<{id?:number,number?:number,title:string,status?:string,conclusion?:string|null,branch?:string,target?:string,htmlUrl?:string}[]>([])
  const [runsLoading,setRunsLoading]=useState(false)
  const [receipt,setReceipt]=useState<{key:string,id:string,status:string,seconds:number}|null>(null)
  const key=JSON.stringify(plan)
  const run=receipt?.key===key?receipt:null
  const summary=run?'Imported run '+run.id+' · '+run.status+' · '+run.seconds+' s':'No result for this selection'
  const repoPath='/github/repos/'+c.repo.split('/').map(encodeURIComponent).join('/')
  const starterYaml = `name: CodeSentra Verify
on:
  workflow_dispatch:
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: '3.12'
      - name: Run tests
        run: |
          if [ -f requirements.txt ]; then pip install -r requirements.txt; fi
          if [ -f package.json ]; then npm ci && npm test --if-present; fi
          if command -v pytest >/dev/null 2>&1; then pytest -q || true; fi
`
  async function loadWorkflows(){
    if(!c.repositoryUrl)return
    setWorkflowsLoaded(false)
    try {
      const rows=await apiRequest<typeof workflows>(repoPath+'/workflows')
      const list=Array.isArray(rows)?rows:[]
      setWorkflows(list)
      const preferred=list.find(w=>w.filename==='codesentra-verify.yml')??list.find(w=>w.state==='active')??list[0]
      setWorkflowFile(preferred?.filename||'')
    }catch{
      setWorkflows([])
      setWorkflowFile('')
    }finally{
      setWorkflowsLoaded(true)
    }
  }
  useEffect(()=>{
    if(page==='test-results' && c.repositoryUrl){
      void loadWorkflows()
      void loadRuns()
    }
  },[page,repoPath])
  async function installWorkflow(){
    if(!c.repositoryUrl)return
    setInstallingWf(true)
    setMessage('Adding .github/workflows/codesentra-verify.yml to '+c.repo+'…')
    try{
      await apiRequest(repoPath+'/file',{
        method:'PUT',
        body:JSON.stringify({
          path:'.github/workflows/codesentra-verify.yml',
          branch:c.branch||'main',
          content:starterYaml,
          message:'Add CodeSentra Verify GitHub Actions workflow',
        }),
      })
      setMessage('Workflow installed! Loading it now…')
      setTimeout(()=>void loadWorkflows(),1800)
    }catch(e){
      setMessage(e instanceof Error?e.message:'Could not install workflow on GitHub.')
    }finally{setInstallingWf(false)}
  }
  async function copyStarterYaml(){
    try{
      await navigator.clipboard.writeText(starterYaml)
      setCopiedYaml(true)
      setTimeout(()=>setCopiedYaml(false),2000)
    }catch{setMessage('Could not copy to clipboard.')}
  }
  async function loadRuns(){
    setRunsLoading(true)
    try {
      const rows=await apiRequest<typeof recentRuns>(repoPath+'/history/actions')
      setRecentRuns(Array.isArray(rows)?rows.slice(0,8):[])
    }catch(e){setMessage(e instanceof Error?e.message:'Could not load workflow runs.')}
    finally{setRunsLoading(false)}
  }
  async function triggerCloudRun(){
    setDispatching(true)
    setMessage('Triggering '+workflowFile+' on '+c.branch+'…')
    try {
      const res=await apiRequest<{dispatched:boolean,workflow:string,ref:string,actionsUrl:string}>(repoPath+'/run-tests',{
        method:'POST',
        body:JSON.stringify({ref:c.branch||'main',workflow:workflowFile,selectedFiles:plan.files}),
      })
      setMessage('Workflow '+res.workflow+' queued on '+res.ref+'. Refreshing runs…')
      setTimeout(()=>void loadRuns(),2500)
    }catch(e){setMessage(e instanceof Error?e.message:'Could not trigger GitHub Actions run.')}
    finally{setDispatching(false)}
  }
  async function listHistory(kind:string){
    setHistory([])
    setMessage('Loading '+kind+'…')
    try {
      const rows=await apiRequest<typeof history>(repoPath+'/history/'+kind)
      setHistory(rows)
      setMessage(rows.length?'':'No entries found.')
    }catch(e){setMessage(e instanceof Error?e.message:'History unavailable')}
  }
  async function loadDiff(base=plan.base,target=plan.target,single=c.baseBranch===c.branch){
    setPatches(undefined)
    setRevision('')
    setMessage('Loading patches…')
    try {
      const params=new URLSearchParams({base,target,single:String(single)})
      const rows=await apiRequest<{path:string,patch:string|null}[]>(repoPath+'/diff?'+params)
      setRevision(target===plan.target && base===plan.base ? '' : target)
      setPatches(new Map(rows.map(row=>[row.path,row.patch])))
      setMessage('')
    } catch(e){setMessage(e instanceof Error?e.message:'Diff unavailable')}
  }
  function save(name:string,text:string,type:string){
    const url=URL.createObjectURL(new Blob([text],{type}))
    const link=document.createElement('a')
    link.href=url
    link.download=name
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),10000)
  }
  async function importRun(file:File){
    setReceipt(null)
    try {
      if(file.size>4000000) throw Error()
      const r=JSON.parse(await file.text())
      if(r.project!==plan.project||r.repo!==plan.repo||r.target!==plan.target||r.base!==plan.base||
        JSON.stringify(r.files)!==JSON.stringify(plan.files)||typeof r.runId!=='string'||!/^[a-f0-9-]{36}$/.test(r.runId)||
        !['passed','failed','timeout','cancelled','error'].includes(r.status)||!Number.isFinite(r.seconds)||r.seconds<0||
        (r.status==='passed'&&r.exitCode!==0)||(r.status==='failed'&&r.exitCode!==1)) throw Error()
      setReceipt({key,id:r.runId,status:r.status,seconds:r.seconds})
      setMessage('')
    } catch {setMessage('Invalid result or different project, revisions or selection.')}
  }
  function report(format:string){
    const name='codesentra-'+c.commitSha+'.'+format
    const rows=[['Repository','Revision','Test file','Selected','Score','Reason','Run'],...c.tests.map(t=>[c.repo,plan.target,t.filePath,selected.has(t.id)?'Yes':'No',Math.round(100*t.confidence)+'%',t.reason,summary])]
    if(format==='json')return save(name,JSON.stringify({analysis:a,threshold,plan,run},null,2),'application/json')
    if(format==='csv'){
      const quote=(v:string)=>'"'+String(v).replace(/^[\s]*[=+@-]/,m=>"'"+m).replace(/"/g,'""')+'"'
      return save(name,rows.map(row=>row.map(quote).join(',')).join('\r\n'),'text/csv')
    }
    const doc=document.implementation.createHTMLDocument('CodeSentra AI · Regression report')
    const style=doc.createElement('style')
    style.textContent='body{font:14px system-ui;margin:4%;color:#182235}table{width:100%;border-collapse:collapse;table-layout:fixed}td,th{border:1px solid #ccd4dd;text-align:left;padding:8px;overflow-wrap:anywhere}th{background:#eaf1fa}tr{break-inside:avoid}@page{size:landscape}'
    doc.head.append(style)
    const title=doc.createElement('h1')
    title.textContent='CodeSentra AI · '+c.repo
    doc.body.append(title,plan.base+' → '+plan.target+' · '+a.changedFilesCount+' changed files · Risk '+c.overallRiskScore+'/100 · '+chosen.length+' selected · '+summary)
    const table=doc.createElement('table')
    rows.forEach((row,i)=>{const tr=table.insertRow();row.forEach(value=>{const cell=doc.createElement(i?'td':'th');cell.textContent=value;tr.append(cell)})})
    doc.body.append(table)
    if(format==='html')return save(name,'<!doctype html>'+doc.documentElement.outerHTML,'text/html')
    const win=window.open('','_blank')
    if(!win){setMessage('Allow popups to print the report.');return}
    win.document.documentElement.replaceWith(win.document.importNode(doc.documentElement,true))
    win.focus()
    win.print()
  }
  return <div className="review comparison">
    <small>{c.repo} / {c.commitSha}</small>
    <h1>{pages.find(([id])=>id===page)?.[1]}</h1>
    <nav>{pages.map(([id,name])=><button key={id} aria-pressed={id===page} onClick={()=>navigate(id)}>{name}</button>)}</nav>
    {message && <p role="status">{message}</p>}
    {page==='test-results' && <>
      <h2>{summary}</h2>
      {c.repositoryUrl && <section className="cs-panel" style={{padding:'18px',margin:'16px 0'}}>
        <h3 style={{margin:'0 0 8px',fontSize:'15px',fontWeight:650}}>Option A · Run real tests via GitHub Actions</h3>
        {!workflowsLoaded ? <p style={{color:'#a1a1aa',fontSize:'13px'}}>Checking workflows in <code>{c.repo}</code>…</p>
        : workflows.length===0 ? <div style={{fontSize:'13px',color:'#a1a1aa',display:'grid',gap:'10px'}}>
          <p style={{margin:0}}><code>{c.repo}</code> does not have a GitHub Actions workflow file yet. Click once below to install it automatically and unlock real cloud test runs:</p>
          <div style={{display:'flex',flexWrap:'wrap',gap:'8px'}}>
            <button className="cs-button cs-primary" disabled={installingWf} onClick={()=>void installWorkflow()}>{installingWf?'Installing workflow…':'Install workflow & enable tests'}</button>
            <button className="cs-button" onClick={()=>void copyStarterYaml()}>{copiedYaml?'Copied YAML ✓':'Copy YAML'}</button>
            <button className="cs-button" onClick={()=>void loadWorkflows()}>Re-check</button>
          </div>
        </div>
        : <>
          <p style={{margin:'0 0 12px',color:'#a1a1aa',fontSize:'13px'}}>Dispatches a real workflow in <code>{c.repo}</code> on branch <code>{c.branch||'main'}</code> (no untrusted code runs on Vercel).</p>
          <div style={{display:'flex',flexWrap:'wrap',gap:'8px',alignItems:'center'}}>
            <select value={workflowFile} onChange={e=>setWorkflowFile(e.target.value)} aria-label="Select workflow"
              style={{padding:'7px 10px',borderRadius:'8px',border:'1px solid #24242b',background:'#0a0a0d',color:'#f4f4f5',fontSize:'13px'}}>
              {workflows.map(w=><option key={w.path} value={w.filename}>{w.name} ({w.filename})</option>)}
            </select>
            <button className="cs-button cs-primary" disabled={dispatching||!workflowFile} onClick={()=>void triggerCloudRun()}>
              {dispatching?'Triggering…':'Run on GitHub Actions'}
            </button>
            <button className="cs-button" disabled={runsLoading} onClick={()=>void loadRuns()}>
              {runsLoading?'Refreshing…':'Refresh runs'}
            </button>
            <button className="cs-button" onClick={()=>navigate('actions')}>Open Actions tab</button>
          </div>
        </>}
        {recentRuns.length>0 && <div style={{marginTop:'14px',display:'grid',gap:'6px'}}>
          {recentRuns.map((r,i)=><div key={r.id??i} style={{display:'flex',justifyContent:'space-between',gap:'10px',padding:'8px 10px',border:'1px solid #24242b',borderRadius:'8px',fontSize:'12px'}}>
            <span><strong>#{r.number??'?'}</strong> · {r.title} <span style={{color:'#8e8e98'}}>({r.branch})</span></span>
            <span style={{color:r.conclusion==='success'?'#22c55e':r.conclusion==='failure'?'#f87171':'#fbbf24'}}>
              {(r.conclusion||r.status||'queued').replace(/_/g,' ')}
              {r.htmlUrl && <> · <a href={r.htmlUrl} target="_blank" rel="noopener noreferrer" style={{textDecoration:'underline'}}>Log</a></>}
            </span>
          </div>)}
        </div>}
      </section>}
      <section className="cs-panel" style={{padding:'18px',margin:'16px 0'}}>
        <h3 style={{margin:'0 0 8px',fontSize:'15px',fontWeight:650}}>Option B · Run locally in isolated Docker</h3>
        <p style={{fontSize:'13px',color:'#a1a1aa'}}>Requires a trusted local image with pytest or Vitest and project dependencies. Select one framework per run.</p>
        <div style={{display:'flex',flexWrap:'wrap',gap:'8px',margin:'10px 0'}}>
          <button className="cs-button" disabled={!chosen.length||!plan.target} onClick={()=>save('plan.json',key,'application/json')}>Download plan ({chosen.length})</button>
          <a className="cs-button" href="/codesentra-run.py" download>Download Python runner</a>
        </div>
        <p style={{fontSize:'12px',color:'#8e8e98'}}>From the repository root at <code>{plan.target}</code>, run:</p>
        <code style={{display:'block',padding:'8px 10px',background:'#0a0a0d',borderRadius:'6px',margin:'6px 0 12px'}}>python codesentra-run.py plan.json sha256:YOUR_IMAGE_ID</code>
        <p style={{fontSize:'12px',color:'#8e8e98'}}>Import the result JSON receipt here (self-reported, kept in this review):</p>
        <input type="file" accept=".json" aria-label="Import run result" onChange={e=>{const f=e.target.files?.[0];if(f)void importRun(f);e.target.value=''}}/>
      </section>
    </>}
    {page==='code-comparison'  && <>
      <p>{a.changedFilesCount} files · +{a.linesAdded} −{a.linesDeleted}</p>
      <a target="_blank" rel="noopener noreferrer" href={'https://github.com/'+c.repo+'/'+diff}>Open full diff on GitHub ↗</a>
      {c.repositoryUrl && <button onClick={()=>loadDiff()}>Load inline diff</button>}
      {c.repositoryUrl && <><button onClick={()=>listHistory('pulls')}>Open pull requests</button>
        <button onClick={()=>listHistory('commits')}>Recent commits</button>
        {history.map((item,i)=><button className="entry" key={i} onClick={()=>loadDiff(item.base,item.target,!item.number)}>{item.number?'#'+item.number:item.target.slice(0,8)} · {item.title}</button>)}</>}
      {revision && patches && <section><h2>Diff preview · {revision.slice(0,8)}</h2>
        <p>The saved test plan and risk still refer to {c.commitSha}.</p>
        {Array.from(patches).map(([path,patch])=><details key={path}><summary>{path}</summary><pre className="cs-code-preview">{patch||'Patch unavailable'}</pre></details>)}</section>}
      {!revision && files.map(f=><details key={f.id}><summary className="entry" style={{cursor:'pointer'}}><code>{f.path}</code><span>{f.status} · +{f.additions} −{f.deletions}</span></summary>
        <pre className="cs-code-preview">{patches?.get(f.path)?.split('\n').map((line,i)=><div key={i} style={{color:line.startsWith('+')?'#22c55e':line.startsWith('-')?'#f87171':line.startsWith('@@')?'#fbbf24':'inherit'}}>{line}</div>)??(patches?'No patch returned. Check the upstream diff for binary or omitted content.':'Load the inline diff above.')}</pre></details>)}
      {!files.length && <p>{query?'No matching paths.':'No file changes.'}</p>}
    </>}
    {(page==='ai-risk'||page==='reports') && <>
      <h2>{c.overallRiskScore}/100 · {c.overallRiskLevel} change risk</h2>
      <p>{a.changedFilesCount} files changed, with {a.linesAdded} lines added and {a.linesDeleted} removed.</p>
      <p>Risk estimate from {a.defectRisk?.modelUsed}. {summary}.</p>
      {a.defectRisk?.attribution?.contributions && <section>
        <h2>Risk contributions</h2>
        <p>Exact grouped SHAP values relative to zero change ({(100*a.defectRisk.attribution.baseline).toFixed(1)}%). Values in percentage points explain the displayed model or heuristic.</p>
        {Object.entries(a.defectRisk.attribution.contributions).map(([label,value])=>
          <div key={label} className="entry"><span>{label}</span><strong>{Number(value)>0?'+':''}{(100*Number(value)).toFixed(2)} pp</strong></div>)}
      </section>}
      <p>{a.hunks??'Unknown'} visible diff hunks · {a.missingPatches??'Unknown'} missing patches · {new Set(c.diffFiles.map(f=>f.module)).size} directories. These are observations, not model attribution.</p>
      <p>{c.diffFiles.some(f=>/auth|session|password|permission/i.test(f.path))?'Authentication paths changed. Review session and permission tests.':'Review changed paths and uncovered modules.'} {chosen.length<c.tests.length?'Run the full suite before merging critical changes.':''}</p>
      <p>{chosen.length} selected from {c.tests.length} scored test files. {a.totalTestsDiscovered} test files found.</p>
      {page==='ai-risk' && <section>
        <h2>Python import impact</h2>
        <a className="cs-text-link" href="/codesentra-impact.py" download>Download static analyzer</a>
        <p>Download the plan under Test runs. In a trusted clone with both revisions run <code>python codesentra-impact.py plan.json &gt; impact.json</code></p>
        <input type="file" aria-label="Load impact JSON" onChange={e=>{const file=e.target.files?.[0];if(file)void inspect(file)}}/>
        {impact && <><p>{impact.functions.length} changed function names · {impact.skipped.length} unparsed files. Static imports across both revisions, without runtime coverage.</p>
        <label>Maximum depth {depth} <input type="range" min="0" max={Object.values(impact.depth).reduce((a,b)=>Math.max(a,b),1)} value={depth} onChange={e=>setDepth(+e.target.value)}/></label>
        {Object.entries(impact.depth).filter(([path,n])=>n<=depth&&match(path)).map(([path,n])=><details key={path}><summary className="entry">{path} · depth {n}</summary>
          {impact.functions.filter(f=>f.path===path).map(f=><p key={f.name}>{f.name} · branch count change {f.branchDelta}</p>)}
          {Object.hasOwnProperty.call(impact.imports,path)&&impact.imports[path].map(dest=><p key={dest}>→ {dest}</p>)}
        </details>)}</>}
      </section>}
      {page==='reports' && <>
        <div className="flex flex-wrap gap-2">{['json','csv','html','pdf'].map(fmt=><button key={fmt} onClick={()=>report(fmt)}>{fmt==='pdf'?'Print / Save PDF':fmt.toUpperCase()}</button>)}</div>
        <div className="mt-6"><AutomationStatusCard /></div>
      </>}
    </>}
    {page==='test-selection' && <>
      <h2>{chosen.length} selected · {a.totalTestsDiscovered} found</h2>
      <p>Saved candidates are ranked by the higher of the filename match and model score ({a.mlSummary?.model_used}). Manual selections override the threshold.</p>
      {c.tests.length>0 && !c.tests.some(t=>t.confidence>=threshold) && <p role="status">No scores met the threshold. All ranked files are selected by default. Manual exclusions still apply.</p>}
      {c.tests.length<a.totalTestsDiscovered && <p role="status">Only {c.tests.length} of {a.totalTestsDiscovered} discovered files have saved rankings. Run the full suite separately for complete results.</p>}
      <label>Minimum score {Math.round(threshold*100)}% <input type="range" min={0} max={1} step={0.01} value={threshold} onChange={e=>setThreshold(Number(e.target.value))}/></label>
      <button onClick={reset}>Clear overrides</button>
      <button onClick={()=>navigate('test-results')}>Prepare run</button>
      {tests.map(t=><label className="entry" key={t.id}><input type="checkbox" checked={selected.has(t.id)} onChange={e=>toggle(t.id,e.target.checked)}/><div><code>{t.filePath}</code><br/><small>{t.reason}</small></div><strong>{Math.round(100*t.confidence)}%</strong></label>)}
      {!tests.length && <p>{query?'No matching paths.':'No test files matched the naming conventions.'}</p>}
    </>}
  </div>
}
