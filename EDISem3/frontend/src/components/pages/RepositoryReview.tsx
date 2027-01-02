import { useEffect, useState } from 'react'
import { apiRequest } from '../../services/backend'
import type {ChangesetAnalysis, PageId, RegressionTestCase} from '../../types/analysis'
import { AutomationStatusCard } from './AutomationStatusCard'
import { TestRunsPage } from './TestRunsPage'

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
  const [diffLoading,setDiffLoading]=useState(false)
  const [openPatch,setOpenPatch]=useState<string>('')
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
    if((page==='test-results' || page==='test-selection') && c.repositoryUrl){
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
    setDiffLoading(true)
    setMessage('')
    try {
      const params=new URLSearchParams({base,target,single:String(single)})
      const rows=await apiRequest<{path:string,patch:string|null}[]>(repoPath+'/diff?'+params,{signal:AbortSignal.timeout(20000)})
      setRevision(target===plan.target && base===plan.base ? '' : target)
      setPatches(new Map((Array.isArray(rows)?rows:[]).map(row=>[row.path,row.patch])))
      setMessage(Array.isArray(rows)&&rows.length?'':'No patches returned for this comparison.')
    } catch(e){
      setMessage(e instanceof Error && e.name==='TimeoutError'?'Diff request timed out after 20s. Try a smaller comparison.':e instanceof Error?e.message:'Diff unavailable')
    } finally {
      setDiffLoading(false)
    }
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
    if(format==='copy'){
      const cell=(v:string)=>String(v??'').replace(/[\t\r\n]+/g,' ').replace(/^\s*[=+@-]/,m=>"'"+m)
      const tsv=rows.map(row=>row.map(cell).join('\t')).join('\r\n')
      const failed=()=>setMessage('Clipboard unavailable. Download the CSV instead.')
      if(!navigator.clipboard?.writeText){failed();return}
      void navigator.clipboard.writeText(tsv).then(()=>setMessage('Copied all seven columns for '+c.tests.length+' tests.'),failed)
      return
    }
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
    {page==='test-results' && (
      <TestRunsPage
        changeset={c}
        chosen={chosen}
        planJson={key}
        planTarget={plan.target}
        receipt={run}
        onImportReceipt={importRun}
        onDownloadPlan={()=>save('plan.json',key,'application/json')}
        onNavigate={navigate}
      />
    )}
    {page==='code-comparison'  && <div className="cs-fade-in">
      <div className="cs-panel" style={{padding:'14px 16px',marginBottom:'14px',display:'flex',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:'10px'}}>
        <span style={{fontSize:'13px',color:'var(--cs-ink-secondary)',fontFamily:'var(--cs-font-mono)'}} className="tabular-nums">{a.changedFilesCount} files · +{a.linesAdded} −{a.linesDeleted}</span>
        <div style={{display:'flex',flexWrap:'wrap',gap:'8px',alignItems:'center'}}>
          <a className="cs-button" target="_blank" rel="noopener noreferrer" href={'https://github.com/'+c.repo+'/'+diff}>Open diff on GitHub ↗</a>
          {c.repositoryUrl && <button className="cs-button cs-primary" disabled={diffLoading} onClick={()=>loadDiff()}>{diffLoading?'Loading diff…':'Load inline diff'}</button>}
          {c.repositoryUrl && <button className="cs-button" onClick={()=>listHistory('pulls')}>Pull requests</button>}
          {c.repositoryUrl && <button className="cs-button" onClick={()=>listHistory('commits')}>Recent commits</button>}
        </div>
      </div>
      {diffLoading && (
        <div className="cs-panel mb-4 overflow-hidden" role="status" aria-live="polite">
          <div className="cs-loading-track"><div className="cs-loading-bar" /></div>
          <div className="px-4 py-3 font-mono text-[12px] text-[var(--cs-ink-muted)]">Fetching patches from GitHub…</div>
        </div>
      )}
      {c.repositoryUrl && history.map((item,i)=><button className="entry" key={i} onClick={()=>loadDiff(item.base,item.target,!item.number)}>{item.number?'#'+item.number:item.target.slice(0,8)} · {item.title}</button>)}
      {revision && patches && <section className="space-y-2 cs-fade-in"><h2>Diff preview · {revision.slice(0,8)}</h2>
        <p>The saved test plan and risk still refer to {c.commitSha}.</p>
        {Array.from(patches).map(([path,patch])=><details key={path} className="cs-panel"><summary className="px-4 py-2.5 cursor-pointer font-mono text-[12.5px]">{path}</summary><pre className="cs-code-preview">{patch||'Patch unavailable'}</pre></details>)}</section>}
      {!revision && files.length>0 && (() => {
        const maxChurn = Math.max(1, ...files.map(f=>f.additions+f.deletions))
        return <div className="cs-table-wrap">
          <table className="cs-table">
            <thead>
              <tr>
                <th>File path</th>
                <th>Status</th>
                <th style={{textAlign:'right'}}>Added</th>
                <th style={{textAlign:'right'}}>Deleted</th>
                <th style={{width:'150px'}}>Churn</th>
              </tr>
            </thead>
            <tbody>
              {files.map(f=>{
                const total=f.additions+f.deletions
                const pct=Math.max(4,Math.round((total/maxChurn)*100))
                const isOpen=openPatch===f.id
                const patchText=patches?.get(f.path)
                return <tr key={f.id} style={{cursor:'pointer'}} onClick={()=>setOpenPatch(isOpen?'':f.id)}>
                  <td>
                    <code className="font-mono text-[12.5px] text-[var(--cs-ink)] break-all">{f.path}</code>
                    {isOpen && (
                      <pre className="cs-code-preview mt-3 border border-[var(--cs-border)] cs-fade-in" style={{maxHeight:'340px'}}>
                        {patchText?patchText.split('\n').map((line,i)=><div key={i} style={{color:line.startsWith('+')?'var(--cs-ok)':line.startsWith('-')?'var(--cs-danger)':line.startsWith('@@')?'var(--cs-warn)':'inherit'}}>{line}</div>):(patches?'No patch returned (binary, generated, or omitted upstream).':'Click "Load inline diff" above to fetch patches.')}
                      </pre>
                    )}
                  </td>
                  <td><span className="inline-flex rounded-full border border-[var(--cs-border)] bg-[var(--cs-surface-subtle)] px-2 py-0.5 text-[11px] font-mono capitalize">{f.status}</span></td>
                  <td style={{textAlign:'right',color:'var(--cs-ok)'}} className="font-mono tabular-nums">+{f.additions}</td>
                  <td style={{textAlign:'right',color:'var(--cs-danger)'}} className="font-mono tabular-nums">−{f.deletions}</td>
                  <td>
                    <div className="h-2 w-full bg-[var(--cs-surface-subtle)] border border-[var(--cs-border-subtle)] overflow-hidden">
                      <div className="h-full cs-bar-fill" style={{width:pct+'%',background:total>100?'var(--cs-danger-dot)':total>30?'var(--cs-warn-dot)':'var(--cs-accent)'}} />
                    </div>
                  </td>
                </tr>
              })}
            </tbody>
          </table>
        </div>
      })()}
      {!files.length && <div className="cs-panel p-6 text-[13px] text-[var(--cs-ink-muted)]">{query?'No matching paths.':'No file changes in this comparison.'}</div>}
    </div>}
    {(page==='ai-risk'||page==='reports') && <>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <div className="cs-panel p-4">
          <div className="text-[12px] font-medium text-[var(--cs-ink-muted)]">Change risk</div>
          <div className="mt-1 text-[18px] font-semibold text-[var(--cs-ink)]">{c.overallRiskScore}/100 <span className="text-[12px] font-normal text-[var(--cs-ink-muted)]">· {c.overallRiskLevel}</span></div>
        </div>
        <div className="cs-panel p-4">
          <div className="text-[12px] font-medium text-[var(--cs-ink-muted)]">Changed files</div>
          <div className="mt-1 text-[18px] font-semibold text-[var(--cs-ink)]">{a.changedFilesCount}</div>
        </div>
        <div className="cs-panel p-4">
          <div className="text-[12px] font-medium text-[var(--cs-ink-muted)]">Line diff</div>
          <div className="mt-1 text-[18px] font-semibold text-[var(--cs-ink)]">+{a.linesAdded} <span className="text-[var(--cs-ink-muted)]">/ −{a.linesDeleted}</span></div>
        </div>
        <div className="cs-panel p-4">
          <div className="text-[12px] font-medium text-[var(--cs-ink-muted)]">Tests selected</div>
          <div className="mt-1 text-[18px] font-semibold text-[var(--cs-ink)]">{chosen.length} <span className="text-[12px] font-normal text-[var(--cs-ink-muted)]">/ {a.totalTestsDiscovered} found</span></div>
        </div>
      </div>
      <div className="cs-panel p-4 mb-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--cs-ink-secondary)]">
        <span>Model: <strong>{a.defectRisk?.modelUsed || 'heuristic'}</strong> · {a.hunks??'Unknown'} diff hunks · {new Set(c.diffFiles.map(f=>f.module)).size} modules</span>
        <span className="text-[var(--cs-ink-muted)]">{summary}</span>
      </div>
      {a.changedFilesCount === 0 && (
        <div role="status" className="cs-panel p-4 mb-5 flex flex-wrap items-center justify-between gap-3" style={{borderColor:'var(--cs-warn-border)',background:'var(--cs-warn-bg)'}}>
          <div className="text-[13px] text-[var(--cs-ink)] space-y-0.5">
            <strong>Empty diff selected (0 files, +0 / −0).</strong>
            <div className="text-[12.5px] text-[var(--cs-ink-secondary)]">
              Commit <code>{c.commitSha}</code> has no line changes, so <code>{a.defectRisk?.modelUsed || 'random_forest_jit'}</code> returns the baseline ({c.overallRiskScore}/100, 0.00 pp SHAP). Compare two revisions with code changes (e.g. a feature branch against <code>main</code> or an earlier commit SHA) to get a non-zero ML risk breakdown.
            </div>
          </div>
          <button className="cs-button cs-primary" onClick={()=>navigate('import-project')}>Change comparison</button>
        </div>
      )}
      {a.defectRisk?.attribution?.contributions && (() => {
        const entries = Object.entries(a.defectRisk.attribution.contributions)
        const maxAbs = Math.max(0.01, ...entries.map(([,v])=>Math.abs(Number(v))))
        return <section className="mb-5 cs-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
            <h2 style={{margin:0}}>Risk contributions</h2>
            <span className="text-xs text-[var(--cs-ink-muted)] font-mono tabular-nums">Grouped SHAP vs baseline ({(100*a.defectRisk.attribution.baseline).toFixed(1)}%)</span>
          </div>
          <div className="cs-table-wrap">
            <table className="cs-table">
              <thead>
                <tr>
                  <th>Feature group</th>
                  <th style={{width:'220px'}}>Relative impact</th>
                  <th style={{textAlign:'right',width:'110px'}}>Contribution</th>
                </tr>
              </thead>
              <tbody>
                {entries.map(([label,value])=>{
                  const num=Number(value)
                  const pp=100*num
                  const pct=Math.min(100,Math.round((Math.abs(num)/maxAbs)*100))
                  return <tr key={label}>
                    <td className="font-medium text-[var(--cs-ink)]">{label}</td>
                    <td>
                      <div className="h-2 w-full bg-[var(--cs-surface-subtle)] border border-[var(--cs-border-subtle)] overflow-hidden">
                        <div className="h-full cs-bar-fill" style={{width:(num===0?0:Math.max(4,pct))+'%',background:num>0?'var(--cs-danger-dot)':num<0?'var(--cs-ok-dot)':'var(--cs-border-strong)'}} />
                      </div>
                    </td>
                    <td style={{textAlign:'right',color:num>0?'var(--cs-danger)':num<0?'var(--cs-ok)':'var(--cs-ink-muted)'}} className="font-mono tabular-nums font-medium">
                      {num>0?'+':''}{pp.toFixed(2)} pp
                    </td>
                  </tr>
                })}
              </tbody>
            </table>
          </div>
        </section>
      })()}
      <div className="cs-panel p-4 mb-5 text-xs text-[var(--cs-ink-secondary)]">
        {c.diffFiles.some(f=>/auth|session|password|permission/i.test(f.path))?'Authentication paths changed. Review session and permission tests.':'Review changed paths and uncovered modules.'} {chosen.length<c.tests.length?'Run the full suite before merging critical changes.':''}
      </div>
      {page==='ai-risk' && <section className="cs-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--cs-border)]">
          <div>
            <h2 style={{margin:0}}>Python import impact</h2>
            <p style={{margin:'4px 0 0'}}>Run <code>python codesentra-impact.py plan.json &gt; impact.json</code> locally, then upload <code>impact.json</code>.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a className="cs-button" href="/codesentra-impact.py" download>Download analyzer</a>
            <label className="cs-button cs-primary" style={{cursor:'pointer',margin:0}}>
              Import impact.json
              <input type="file" accept=".json,application/json" aria-label="Load impact JSON" style={{display:'none'}} onChange={e=>{const file=e.target.files?.[0];if(file)void inspect(file);e.target.value=''}}/>
            </label>
          </div>
        </div>
        {impact && <div className="mt-4 space-y-2"><p>{impact.functions.length} changed function names · {impact.skipped.length} unparsed files. Static imports across both revisions.</p>
        <label className="block text-xs text-[var(--cs-ink-secondary)]">Maximum depth {depth} <input type="range" min="0" max={Object.values(impact.depth).reduce((a,b)=>Math.max(a,b),1)} value={depth} onChange={e=>setDepth(+e.target.value)}/></label>
        {Object.entries(impact.depth).filter(([path,n])=>n<=depth&&match(path)).map(([path,n])=><details key={path}><summary className="entry">{path} · depth {n}</summary>
          {impact.functions.filter(f=>f.path===path).map(f=><p key={f.name}>{f.name} · branch count change {f.branchDelta}</p>)}
          {Object.hasOwnProperty.call(impact.imports,path)&&impact.imports[path].map(dest=><p key={dest}>→ {dest}</p>)}
        </details>)}</div>}
      </section>}
      {page==='reports' && <>
        <div className="cs-panel p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[14px] font-semibold text-[var(--cs-ink)]">Export regression report</div>
            <div className="text-[13px] text-[var(--cs-ink-muted)]">Download selected tests, risk scores, and run results.</div>
          </div>
          <div className="flex flex-wrap gap-2"><button type="button" className="cs-button" onClick={()=>report('copy')}>Copy all columns</button>{['json','csv','html','pdf'].map(fmt=><button key={fmt} className={fmt==='pdf'?'cs-button cs-primary':'cs-button'} onClick={()=>report(fmt)}>{fmt==='pdf'?'Print or save PDF':fmt.toUpperCase()}</button>)}</div>
        </div>
        <div className="mt-6"><AutomationStatusCard /></div>
      </>}
    </>}
    {page==='test-selection' && (() => {
      const latestRun = recentRuns[0]
      const runLabel = latestRun ? (latestRun.conclusion || latestRun.status || 'queued').replace(/_/g, ' ') : null
      const runColor = latestRun?.conclusion === 'success' ? 'var(--cs-ok)' : latestRun?.conclusion === 'failure' ? 'var(--cs-danger)' : 'var(--cs-warn)'
      return <>
        <div className="cs-panel" style={{padding:'16px 18px',marginBottom:'14px',display:'flex',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:'12px'}}>
          <div>
            <h2 style={{margin:0,fontSize:'18px'}}>{chosen.length} selected · {a.totalTestsDiscovered} found</h2>
            <p style={{margin:'4px 0 0',fontSize:'12.5px',color:'var(--cs-ink-muted)'}}>
              {latestRun
                ? <>Latest CI run <strong>#{latestRun.number ?? '?'}</strong> on <code>{latestRun.branch}</code>: <strong style={{color:runColor,textTransform:'capitalize'}}>{runLabel}</strong></>
                : <>No live test result recorded yet for this repository. Run tests to verify real outcomes.</>}
            </p>
          </div>
          <div style={{display:'flex',flexWrap:'wrap',gap:'8px',alignItems:'center'}}>
            <button className="cs-button cs-primary" onClick={()=>navigate('test-results')}>Run tests →</button>
            <button className="cs-button" onClick={()=>void loadRuns()} disabled={runsLoading}>{runsLoading?'Checking…':'Refresh status'}</button>
          </div>
        </div>
        {c.tests.length>0 && !c.tests.some(t=>t.confidence>=threshold) && <p role="status">No scores met the threshold. All ranked files are selected automatically.</p>}
        {c.tests.length<a.totalTestsDiscovered && <p role="status">Only {c.tests.length} of {a.totalTestsDiscovered} discovered files have saved rankings.</p>}
        <details style={{marginBottom:'12px'}}>
          <summary style={{cursor:'pointer',fontSize:'12px',color:'var(--cs-ink-muted)'}}>Advanced threshold ({Math.round(threshold*100)}%) · {a.mlSummary?.model_used}</summary>
          <div style={{display:'flex',flexWrap:'wrap',gap:'12px',alignItems:'center',padding:'10px 0'}}>
            <label style={{fontSize:'13px'}}>Minimum score {Math.round(threshold*100)}% <input type="range" min={0} max={1} step={0.01} value={threshold} onChange={e=>setThreshold(Number(e.target.value))}/></label>
            <button className="cs-button" onClick={reset}>Clear overrides</button>
          </div>
        </details>
        {tests.length>0 ? <div className="cs-table-wrap cs-fade-in">
          <table className="cs-table">
            <thead>
              <tr>
                <th style={{width:'42px'}}>Run</th>
                <th>Test file</th>
                <th>Selection evidence</th>
                <th style={{width:'150px'}}>ML score</th>
                <th style={{textAlign:'right',width:'96px'}}>Confidence</th>
              </tr>
            </thead>
            <tbody>
              {tests.map(t=>{
                const pct=Math.round(100*t.confidence)
                return <tr key={t.id}>
                  <td><input type="checkbox" aria-label={'Select '+t.filePath} checked={selected.has(t.id)} onChange={e=>toggle(t.id,e.target.checked)} style={{accentColor:'var(--cs-accent)'}}/></td>
                  <td><code className="font-mono text-[12.5px] text-[var(--cs-ink)] break-all">{t.filePath}</code></td>
                  <td className="text-[12.5px] text-[var(--cs-ink-muted)]">{t.reason}</td>
                  <td>
                    <div className="h-2 w-full bg-[var(--cs-surface-subtle)] border border-[var(--cs-border-subtle)] overflow-hidden">
                      <div className="h-full cs-bar-fill" style={{width:Math.max(4,pct)+'%',background:pct>=70?'var(--cs-accent)':pct>=40?'var(--cs-warn-dot)':'var(--cs-border-strong)'}} />
                    </div>
                  </td>
                  <td style={{textAlign:'right'}}>
                    <strong className="font-mono tabular-nums">{pct}%</strong>
                    {runLabel && <div style={{color:runColor,textTransform:'capitalize',fontSize:'11px'}}>{runLabel}</div>}
                  </td>
                </tr>
              })}
            </tbody>
          </table>
        </div> : <div className="cs-panel p-6 text-[13px] text-[var(--cs-ink-muted)]">{query?'No matching paths.':'No test files matched the naming conventions.'}</div>}
      </>
    })()}
  </div>
}
