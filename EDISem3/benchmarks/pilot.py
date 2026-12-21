"""Controlled mutation pilot. All suites here are explicit subsets of upstream tests."""
import ast, json, os, random, shutil, subprocess, sys, tempfile, time
from importlib.util import find_spec
from importlib.metadata import version
from pathlib import Path
from xml.etree import ElementTree
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"ml"))
from codesentra_ml.forest import RandomForest

cases={
 "jsonschema":("_utils","equal","types format utils exceptions"),
 "referencing":("retrieval","to_cached_resource","exceptions jsonschema retrieval"),
 "mpmath":("calculus/differentiation","diff","diff pickle str compatibility"),
 "sklearn":("kernel_ridge","fit","kernel_ridge config check_build init"),
 "matplotlib":("bezier","inside_circle","container bezier textpath backend_tools"),
}
def execute(root, files):
    start=time.perf_counter()
    if not files: return 0, set(),0
    env=dict(os.environ,PYTHONPATH=str(root)+os.pathsep+os.getenv("PYTHONPATH",""),
        PYTEST_DISABLE_PLUGIN_AUTOLOAD="1",MPLBACKEND="Agg",OPENBLAS_NUM_THREADS="1",OMP_NUM_THREADS="1")
    proc=subprocess.run([sys.executable,"-B","-m","pytest","-q","--noconftest","--tb=short","--junitxml=run.xml",*files],
        cwd=root,env=env,capture_output=True,text=True,timeout=120)
    runtime=time.perf_counter()-start
    if proc.returncode not in (0,1): raise RuntimeError(proc.stdout[-1300:]+proc.stderr[-300:])
    tree=ElementTree.parse(root/"run.xml")
    if tree.findall(".//error"): raise RuntimeError(proc.stdout[-1000:])
    failed={(t.get("classname"),t.get("name")) for t in tree.iter("testcase") if t.find("failure") is not None}
    return runtime,failed,len(list(tree.iter("testcase")))

def features(root,name,files):
    mod,fn,_=cases[name]
    target=name+"."+mod.replace("/",".")
    result=[]
    for f in files:
        source=(root/f).read_text()
        imports=[a.module or "" for a in ast.walk(ast.parse(source)) if isinstance(a,ast.ImportFrom)]
        result.append([int(target in imports),int(fn in source),int(mod.split("/")[-1].strip("_") in f)])
    return result

def main():
    with tempfile.TemporaryDirectory() as tmp:
        records={}
        for name,(module,fn,names) in cases.items():
            root=Path(tmp)/name
            src=Path(find_spec(name).origin).parent
            shutil.copytree(src,root/name,ignore=shutil.ignore_patterns("__pycache__"))
            if name=="sklearn": shutil.copytree(src.parent/"scikit_learn.libs",root/"scikit_learn.libs")
            files=["test_"+f+".py" for f in names.split()]
            for f in files:
                shutil.copyfile(src/"tests"/f,root/f)
            try:
                _,bad,total=execute(root,files)
                if bad: raise RuntimeError(str(bad)[:400])
                path=root/name/(module+".py")
                lines=path.read_text().splitlines(True)
                node=next(n for n in ast.walk(ast.parse("".join(lines))) if isinstance(n,ast.FunctionDef) and n.name==fn)
                first=node.body[1 if ast.get_docstring(node) else 0]
                lines.insert(first.lineno-1," "*first.col_offset+"raise RuntimeError('seeded pilot fault')\n")
                path.write_text("".join(lines))
                wall,fails,count=execute(root,files)
                assert total==count and fails,(total,count,fails)
                records[name]=(root,files,features(root,name,files),wall,fails,total)
                print('baseline',name,total,len(fails),flush=True)
            except Exception as e:
                print('ERROR',name,str(e)[:1200],flush=True)
        if len(records)!=5: raise RuntimeError("Incomplete pilot")
        output={}
        for name,(root,files,feat,wall,fails,total) in records.items():
            train=[(x,int(any(cl.split('.')[0]==f[:-3] for cl,_ in failed))) for other,(_,fs,xs,_,failed,_) in records.items() if other!=name for f,x in zip(fs,xs)]
            model=RandomForest(n_estimators=32,random_seed=42).fit([x for x,y in train],[y for x,y in train])
            methods={"full":dict(seconds=wall,tests=total,failures=len(fails),files=files)}
            for method in ("hybrid","dependency","random"):
                start=time.perf_counter()
                if method=="random": chosen=random.Random(42).sample(files,len(methods["hybrid"]["files"]))
                else:
                    rows=features(root,name,files)
                    chosen=[f for f,x in zip(files,rows) if x[0] or (method=="hybrid" and model.predict_proba([x])[0]>=.5)]
                overhead=time.perf_counter()-start
                elapsed,miss,n=execute(root,chosen)
                methods[method]=dict(seconds=elapsed+overhead,analysis=overhead,tests=n,files=chosen,
                    recall=len(miss&fails)/len(fails),reduction=1-n/total,saving=1-(elapsed+overhead)/wall)
            if not methods["hybrid"]["files"]:
                elapsed,seen,n=execute(root,files)
                assert seen==fails and n==total
                methods["fallback"]=dict(seconds=elapsed,tests=n,files=files,failures=len(seen),recall=1.0)
            output[name]=dict(version=version("scikit-learn" if name=="sklearn" else name),mutation=cases[name][:2],methods=methods)
            print(name,methods,flush=True)
        Path(__file__).with_name("guarded-results.json").write_text(json.dumps(output,indent=2)+"\n")
if __name__=='__main__': main()
