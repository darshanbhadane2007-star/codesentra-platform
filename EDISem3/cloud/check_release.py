"""Check a staged CodeSentra cloud build with no external storage or user credentials."""
import os
import secrets
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parent
if os.getenv("VERCEL"):
    raise SystemExit("Use an isolated local staging directory.")
for filename in ["app/main.py", "api/index.py", "public/index.html",
                 "ml/models/rf_regression_model.json.gz", "ml/models/rf_coverage_model.json.gz"]:
    if not (root / filename).is_file():
        raise SystemExit(f"Missing {filename}. Assemble the cloud overlay first.")

env = dict(os.environ, LOCAL_TEST="1", JWT_SECRET=secrets.token_urlsafe(40))
for name in ("BLOB_READ_WRITE_TOKEN", "GITHUB_CLIENT_SECRET", "GITHUB_CLIENT_ID"):
    env.pop(name, None)
subprocess.run([sys.executable, "-m", "pytest", "-q", "tests"], cwd=root, env=env, check=True)
