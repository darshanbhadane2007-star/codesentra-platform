"""Offline, static Python analysis. Reads tracked source without importing it."""
import ast
from collections import defaultdict, deque
import json
from pathlib import PurePosixPath
import re
import subprocess
import sys


def git(*args):
    return subprocess.check_output(["git", *args]).decode("utf8")


def scan(sha):
    modules, edges, definitions, skipped = {}, defaultdict(set), {}, []
    paths = git("ls-tree", "-rz", "--name-only", sha).split("\0")
    for path in paths:
        if path.endswith(".py"):
            name = path[:-3].replace("/", ".").removesuffix(".__init__")
            modules[name] = path
            if name.startswith("src."):
                modules.setdefault(name[4:], path)
    for path in sorted(set(modules.values())):
        try:
            tree = ast.parse(git("show", sha+":"+path))
        except (SyntaxError, UnicodeError, RecursionError):
            skipped.append(path)
            continue
        functions = {}
        for node in ast.walk(tree):
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                branches = sum(isinstance(n, (ast.If, ast.For, ast.AsyncFor, ast.While, ast.IfExp,
                    ast.ExceptHandler, ast.comprehension)) for n in ast.walk(node))
                functions.setdefault(node.name, []).append((ast.dump(node), 1+branches))
            if isinstance(node, ast.Import):
                names = [n.name for n in node.names]
            elif isinstance(node, ast.ImportFrom):
                parts = list(PurePosixPath(path).parts[:-1]) if node.level else []
                if node.level > 1:
                    parts = parts[:1-node.level]
                prefix = ".".join(parts + ([node.module] if node.module else []))
                names = [prefix] + [(prefix+"."+n.name).strip(".") for n in node.names]
            else:
                continue
            for name in names:
                if name in modules and modules[name] != path:
                    edges[modules[name]].add(path)
        definitions[path] = functions
    return definitions, edges, skipped


def analyze(plan):
    for value in [plan["base"], plan["target"]]:
        if not re.fullmatch("[a-f0-9]{40}",value):
            raise ValueError("Expected two full commit IDs")
    before, old_edges, old_skips = scan(plan["base"])
    after, edges, skips = scan(plan["target"])
    for source, dependents in old_edges.items():
        edges[source].update(dependents)
    changed = sorted(p for p in git("diff","--name-only","-z",plan["base"],plan["target"],"--").split("\0") if p.endswith(".py"))
    queue = deque(changed)
    depth = dict.fromkeys(changed,0)
    functions = []
    for path in changed:
        old,new = before.get(path,{}), after.get(path,{})
        for name in sorted(old.keys() | new.keys()):
            if old.get(name) != new.get(name):
                functions.append(dict(path=path, name=name, branchDelta=sum(v for _,v in new.get(name,[]))-sum(v for _,v in old.get(name,[]))))
    while queue:
        source=queue.popleft()
        for dependent in sorted(edges[source]):
            if dependent not in depth:
                depth[dependent]=depth[source]+1
                queue.append(dependent)
    return dict(base=plan["base"], target=plan["target"], depth=depth, functions=functions,
                imports={k:sorted(edges[k]) for k in depth if edges[k]}, skipped=sorted(set(old_skips+skips)))


if __name__=="__main__":
    with open(sys.argv[1]) as stream:
        print(json.dumps(analyze(json.load(stream)),indent=2))
