"""Synthetic history smoke checks. Run from any directory."""
import os
import json
import subprocess as sp
import sys
import tempfile
from pathlib import Path

script = Path(__file__).resolve().with_name("pr_advisor.py")
with tempfile.TemporaryDirectory() as work:
    def git(*args):
        sp.run(["git", *args], cwd=work, check=True, stdout=sp.DEVNULL)
    def commit(*names):
        for name in names:
            with (Path(work)/name).open("a") as out:
                out.write("change\n")
        git("add", ".")
        git("commit", "-qm", "fixture")
    def plan():
        sp.run([sys.executable, "-I", str(script), "HEAD^", "HEAD"],
               cwd=work, check=True, stdout=sp.DEVNULL, env={"RUNNER_TEMP": work, "PATH": os.environ['PATH']})
        path = Path(work)/"codesentra-plan.json"
        result = json.loads(path.read_text())
        path.unlink()
        return result
    git("init", "-q")
    git("config", "user.email", "fixture@example.invalid")
    git("config", "user.name", "Test")
    commit("store.py")
    commit("unknown.py")
    assert plan()["recommend_full_suite"]
    commit("store.py", "test_checkout.py")
    commit("store.py", "test_checkout.py")
    commit("store.py")
    result = plan()
    assert "2/2" in result["priority"][0]["reasons"][0]
    assert not result["recommend_full_suite"]
    commit("auth.ts", "auth.test.ts")
    assert plan()["recommend_full_suite"]
    commit("auth.ts")
    assert plan()["priority"][0]["path"] == "auth.test.ts"
    commit(*[f"test_{i}.py" for i in range(130)])
    assert len(plan()["priority"]) == 130
    commit("no_match.xyz")
    assert plan()["weak_or_unmapped"] == ["no_match.xyz"]
    print("Advisor smoke checks passed")
