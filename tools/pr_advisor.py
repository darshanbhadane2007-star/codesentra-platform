"""Offline, advisory test ranking. Reads Git objects only, never imports target code."""
import argparse
import collections
import json
import math
import os
import re
import subprocess
from pathlib import PurePosixPath, Path


def git(*args):
    result = subprocess.check_output(["git", *args])
    return result.decode("utf-8", "surrogateescape").rstrip("\0")


def paths(output):
    return [p for p in output.split("\0") if p]


def is_test(path):
    name = PurePosixPath(path).name.lower()
    return bool(re.search(r"^(test_.+|.+_test)\.py$|\.(test|spec)\.[cm]?[jt]sx?$|_test\.go$|tests?\.java$|^test.+\.java$|^(test_.+|.+_test)\.(cpp|c|cc)$", name))


def words(path):
    parts = re.sub(r"([a-z])([A-Z])", r"\1 \2", path.rsplit(".", 1)[0])
    return set(re.findall("[a-z0-9]+", parts.lower())) - {
        "test", "tests", "src", "spec", "app", "edisem3", "backend", "frontend",
        "lib", "index", "main", "cloud", "services", "api", "unit", "integration"}


def analyze(base, head):
    base, head = [git("rev-parse", "--verify", "--end-of-options", x+"^{commit}").strip()
                  for x in (base, head)]
    common = git("merge-base", base, head).strip()
    changed = set(paths(git("diff", "--name-only", "-z", "--no-renames", common, head)))
    tests = sorted(p for p in paths(git("ls-tree", "-rz", "--name-only", head))
                   if is_test(p) and not {"node_modules", ".venv", "vendor", "dist"}.intersection(p.split("/")))
    sources = sorted(changed - set(tests))
    # Learn co-change support only from pre-PR history. Skip bulk imports.
    history = git("rev-list", "--no-merges", "--max-count=150", common).splitlines()
    counts = collections.Counter()
    pairs = collections.Counter()
    for rev in history:
        touched = set(paths(git("diff-tree", "-r", "--no-commit-id", "--no-renames",
                                "--name-only", "-z", rev)))
        if len(touched) > 60:
            continue
        for src in touched.intersection(sources):
            counts[src] += 1
            for test in touched.intersection(tests):
                pairs[src, test] += 1
    tokens = {p: words(p) for p in tests + sources}
    df = collections.Counter(w for bag in tokens.values() for w in bag)
    def vector(path):
        raw = {w: 1+math.log((1+len(tokens))/(1+df[w])) for w in tokens[path]}
        norm = math.sqrt(sum(v*v for v in raw.values()))
        return {w: v/norm for w, v in raw.items()}
    vectors = {p: vector(p) for p in tokens}
    matches = collections.defaultdict(list)
    for src in sources:
        for w in tokens[src]:
            matches[w].append(src)
    evidence = collections.defaultdict(list)
    covered = set()
    for test in tests:
        if test in changed:
            evidence[test].append((1.0, "Test changed in this PR"))
        possible = {src for w in tokens[test] for src in matches[w]}
        possible.update(src for src, t in pairs if t == test)
        for src in sorted(possible):
            overlap = sorted(tokens[src] & tokens[test])
            sim = sum(vectors[src][w]*vectors[test][w] for w in overlap)
            n = pairs[src, test]
            score = 0.55*sim + 0.45*n/(counts[src]+2)
            if n or sim >= 0.30:
                reason = []
                if n:
                    reason.append(f"changed together in {n}/{counts[src]} prior commits")
                if overlap:
                    reason.append("shared terms " + ", ".join(overlap))
                evidence[test].append((score, src+" — "+", ".join(reason)))
                if n >= 2 or sim >= 0.6:
                    covered.add(src)
    ranked = []
    for test, details in evidence.items():
        details.sort(reverse=True)
        ranked.append(dict(path=test, rank_score=round(details[0][0], 4),
                           reasons=[r for _, r in details]))
    ranked.sort(key=lambda item: (-item["rank_score"], item["path"]))
    warnings = []
    if not tests:
        warnings.append("No recognized tests. Check discovery and run project CI.")
    if sources and not history:
        warnings.append("No usable commit history.")
    if set(sources)-covered:
        warnings.append("Some files lack strong test links.")
    if any(re.search(r"auth|session|migration|permission|\.sql$|lock|requirements|package\.json|\.github/|config|secret|billing", p, re.I) for p in changed):
        warnings.append("Sensitive or shared configuration change.")
    if len(changed) > 30:
        warnings.append("Large change set.")
    if not ranked:
        warnings.append("No priority matches.")
    return dict(base=base, merge_base=common, head=head, commits_examined=len(history),
                changed=sorted(changed), discovered=len(tests), priority=ranked,
                weak_or_unmapped=sorted(set(sources)-covered), warnings=warnings,
                recommend_full_suite=bool(warnings), execution="not run")


def safe(value):
    return re.sub(r"[^a-zA-Z0-9 ./_()—,:+-]", "?", value)[:200]


def summary(report):
    lines = ["## CodeSentra · Regression plan", "",
             "**Run the full suite**" if report["warnings"] else "**Run prioritized tests first, then normal CI**",
             "", "Advisory only. No tests executed. Scores rank relevance, not pass probability.",
             "", f"Head `{report['head'][:12]}` · {len(report['changed'])} changes · {len(report['priority'])} priorities · {report['discovered']} test files found",
             "", *["- "+w for w in report["warnings"]], "", "### Review first"]
    for item in report["priority"][:15]:
        lines.append(f"- `{safe(item['path'])}` — {safe(item['reasons'][0])}")
    if not report["priority"]:
        lines.append("No matching tests.")
    lines.extend(["", "### Weak or missing links", *["- `"+safe(p)+"`" for p in report["weak_or_unmapped"][:12]]])
    if not report["weak_or_unmapped"]:
        lines.append("None identified by the ranking rules.")
    return "\n".join(lines)+"\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("base")
    parser.add_argument("head")
    args = parser.parse_args()
    result = analyze(args.base, args.head)
    dest = Path(os.environ.get("RUNNER_TEMP", ".")) / "codesentra-plan.json"
    dest.write_text(json.dumps(result, indent=2))
    print(summary(result))
