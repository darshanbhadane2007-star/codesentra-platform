# CodeSentra AI — Root Cause Fixes & Verification Report

**Branch:** `fix/tests-ml-docker` (branched from `main` at `77e78d6`, not pushed)  
**Date:** 2026-12-23

---

## Environment

- **OS:** `Microsoft Windows NT 10.0.26300.0`
- **System Python:** `Python 3.14.2`, `pip 26.2.1`
- **Backend venv (`EDISem3/backend/.venv`):** `Python 3.14.2`, `pip 25.3`
- **PyTorch (`torch`):**
  - System Python: `2.14.0+cpu` (`cuda: False`)
  - Backend venv: Not installed (`ModuleNotFoundError`)
  - Repo usage: **0 references to `torch` or PyTorch** in `EDISem3/` — models are **scikit-learn Random Forests** exported to pure-Python `.json.gz` trees (`model_io.py`).

---

## Problems Found & Fixed

### 1. Cloud ML standalone import crash (`ModuleNotFoundError: codesentra_ml.forest`)
- **Problem:** Running `predict_defect_risk(...)` with `PYTHONPATH=EDISem3\cloud\ml` crashed at `EDISem3/cloud/ml/codesentra_ml/model_io.py:18`.
- **Root cause:** `cloud/ml/codesentra_ml/model_io.py` imported `from .forest import RandomForest` and `from .validate import FEATURE_COLUMNS`, which only live in `EDISem3/ml/codesentra_ml/`.
- **Fix:** Added a `try/except ImportError` fallback in `EDISem3/cloud/ml/codesentra_ml/model_io.py` that extends `codesentra_ml.__path__` with `EDISem3/ml/codesentra_ml` when running standalone.
- **Proof:**
  ```text
  PYTHONPATH=EDISem3\cloud\ml
  MODEL_USED: random_forest_jit
  PREDICTIONS: [{'commit_id': 't1', 'risk_score': 0.5949, 'risk_level': 'medium'}]
  ```

### 2. Cloud pytest suite collection & overlay failures (`KeyError`, `AttributeError`, `AssertionError`)
- **Problem:** Running `pytest -v` in `EDISem3/cloud` failed during collection (`KeyError: 'JWT_SECRET'`), failed `test_large_review.py` (`AttributeError: module 'app.services.github_oauth' has no attribute '_read_repo'`), and failed `test_device_flow_token_available_without_client_secret` (`assert None == 'gho_test123'`).
- **Root cause:**
  1. `EDISem3/cloud/api/index.py:4` asserts `len(os.environ['JWT_SECRET']) >= 32` at import time.
  2. `app.services.github_oauth` resolved to `EDISem3/backend` instead of the `EDISem3/cloud` overlay.
  3. `app.core.config.settings` cached an empty `GITHUB_CLIENT_ID` before `api.index` updated `os.environ`.
- **Fix:** Added `EDISem3/cloud/tests/conftest.py` (no tests deleted, skipped, or weakened) that sets default `LOCAL_TEST=1`, ephemeral `JWT_SECRET`, public `GITHUB_CLIENT_ID`, and mirrors the Vercel overlay for `app` and `codesentra_ml`.
- **Proof:**
  - `EDISem3/cloud`: `pytest -v --tb=short` → **`9 passed, 1 warning in 1.65s`** (`CLOUD_EXIT=0`)
  - `EDISem3/backend`: `pytest -q` → **`29 passed, 1 warning in 8.02s`** (`BACKEND_EXIT=0`)
  - `EDISem3/ml`: `pytest -q` → **`31 passed in 0.21s`** (`ML_EXIT=0`)
  - **Total: 69 passed, 0 failed, 0 skipped.**

### 3. Missing `.dockerignore`
- **Problem:** No `.dockerignore` existed at repository root, so Docker builds would copy `.git`, `.venv`, `node_modules`, and 32+ MB `.mp4` videos into the build context.
- **Fix:** Added `.dockerignore` excluding `.git`, `.github`, `.vscode`, `.pytest_cache`, `.vercel`, `.env*` (keeping `.env.example`), `__pycache__`, `.venv`, `node_modules`, `dist`, `*.mp4`, `*.n8n`, and `EDISem3/ml/data/external`.

### 4. Broken partial `scikit_learn-1.10.0.dist-info` in `.venv`
- **Problem:** `EDISem3/backend/.venv/Lib/site-packages/scikit_learn-1.10.0.dist-info` was an empty/partial leftover reporting version `None`.
- **Fix:** Removed the broken `.dist-info` folder.

### 5. Model Files & Dataset Check
- Verified **none** of the 7 model files in `EDISem3/ml/models/` and `EDISem3/cloud/ml/models/` are Git LFS pointers (`LFS_POINTER=False`).
- Verified `EDISem3/ml/data/external/git_jit_defects/commits.parquet` exists on disk.

---

## Still Blocked / External
- **Docker build & in-container tests:** Blocked locally because `docker` is **not installed** on this Windows machine (`CommandNotFoundException: The term 'docker' is not recognized`). Install Docker Desktop to run `docker build --no-cache -t codesentra-api .` and `docker compose up --build`.
- **Python version difference:** Local Windows runs `Python 3.14.2`, while `Dockerfile` uses `python:3.12-slim` (recommended for matching Vercel production).
- **Full sklearn retraining:** Local `.venv` does not have `scikit-learn==1.9.1` / `numpy` / `pandas` / `joblib`; exported `.json.gz` models are verified and serving in cloud.
