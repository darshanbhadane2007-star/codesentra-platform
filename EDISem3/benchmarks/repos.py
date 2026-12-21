"""Full upstream tests on pinned release checkouts in an offline container."""
import ast, json, os, random, subprocess, sys, time
from pathlib import Path
from xml.etree import ElementTree as ET
sys.path.insert(0,'/bench/ml')
from codesentra_ml.forest import RandomForest
cases={
 'itsdangerous':('itsdangerous.serializer','Serializer','dumps'),
 'jinja':('jinja2.environment','Environment','get_template'),
 'markupsafe':('markupsafe','','escape'),
 'click':('click.core','Command','invoke'),
 'packaging':('packaging.version','Version','is_prerelease'),
}
def run(files):
    start=time.perf_counter()
    env=dict(os.environ,PYTHONPATH=str(Path('src').resolve()),PYTEST_DISABLE_PLUGIN_AUTOLOAD='1',PYTHONDONTWRITEBYTECODE='1')
    p=subprocess.run([sys.executable,'-m','pytest','-c','/dev/null','--rootdir=.','-q','--tb=short','--disable-warnings','--junitxml=/tmp/run.xml',*files],env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,timeout=240)
    if p.returncode not in (0,1):
        print(p.stdout[-1300:])
        raise RuntimeError(p.returncode)
    nodes=list(ET.parse('/tmp/run.xml').iter('testcase'))
    if any(x.find('error') is not None for x in nodes):raise RuntimeError(p.stdout[-900:])
    ids=[x.get('classname')+'::'+x.get('name') for x in nodes if x.find('skipped') is None]
    failures={x.get('classname')+'::'+x.get('name') for x in nodes if x.find('failure') is not None}
    if failures and files==['tests'] and not Path('/tmp/mutated').exists():print(p.stdout[-1000:])
    return ids,failures,round(time.perf_counter()-start,4)
def prepare(name):
    module,cls,fn=cases[name]
    os.chdir('/tmp/'+name)
    Path('/tmp/mutated').unlink(missing_ok=True)
    clean,errors,_=run(['tests'])
    assert not errors and clean
    path=Path('src',*module.split('.'))
    path=path/'__init__.py' if path.is_dir() else path.with_suffix('.py')
    lines=path.read_text().splitlines(True)
    node=ast.parse(''.join(lines))
    if cls:node=next(x for x in node.body if isinstance(x,ast.ClassDef) and x.name==cls)
    node=[x for x in node.body if isinstance(x,ast.FunctionDef) and x.name==fn][-1]
    first=node.body[1 if ast.get_docstring(node) else 0]
    lines.insert(first.lineno-1,' '*first.col_offset+"raise RuntimeError('controlled fault')\n")
    path.write_text(''.join(lines))
    Path('/tmp/mutated').touch()
    ids,fails,elapsed=run(['tests'])
    assert fails and sorted(clean)==sorted(ids),(len(clean),len(ids),len(fails))
    start=time.perf_counter()
    rows={}
    for f in sorted(Path('tests').rglob('test_*.py')):
        src=f.read_text()
        imports=[x.module for x in ast.walk(ast.parse(src)) if isinstance(x,ast.ImportFrom)]
        rows[str(f)]=[int(module in imports),int(fn in src),int(bool(cls and cls in src)),int(module.split('.')[-1] in str(f)),int(module.split('.')[0] in imports)]
    return dict(sha=Path('REVISION').read_text().strip(),module=module,function=fn,rows=rows,features_seconds=time.perf_counter()-start,full=dict(seconds=elapsed,tests=ids,failed=sorted(fails)))
records={}
for name in cases:
    try:
        records[name]=prepare(name)
        print('BASE',name,len(records[name]['full']['tests']),len(records[name]['full']['failed']),flush=True)
    except Exception as e:print('ERROR',name,repr(e),flush=True)
assert len(records)==5
for name,r in records.items():
    os.chdir('/tmp/'+name)
    start=time.perf_counter()
    train=[(row,int(any(Path(f).stem in x.split('::')[0].split('.') for x in other['full']['failed']))) for k,other in records.items() if k!=name for f,row in other['rows'].items()]
    model=RandomForest(n_estimators=32,random_seed=42).fit([x for x,y in train],[y for x,y in train])
    rows=r['rows']
    pick=[f for f,x in rows.items() if x[0] or model.predict_proba([x])[0]>=.5]
    r['model_seconds']=time.perf_counter()-start
    for method,files in [('hybrid',pick),('random',random.Random(42).sample(list(rows),len(pick))),('direct',[f for f,x in rows.items() if x[0]])]:
        ids,failed,secs=run(files or ['tests'])
        caught=len(failed.intersection(r['full']['failed']))
        r[method]=dict(tests=ids,failed=sorted(failed),seconds=secs,files=files,fallback=not files,caught=caught)
        print('RESULT',name,method,len(ids),caught,len(r['full']['tests']),len(r['full']['failed']),not files,r['sha'],flush=True)
Path('/tmp/results.json').write_text(json.dumps(records))
