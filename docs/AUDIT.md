# CodeSentra AI — Full Production Readiness Audit

**Branch:** `audit/production-readiness` (branched from `main` at `f0e013e`)  
**Phase:** 1 — AUDIT (no source code changes made)  
**Date:** 2026-12-23  
**Live URL:** https://codesentra-darshan.vercel.app

---

## Progress Tracker

| Phase | Description | Status |
|---|---|---|
| Phase 1 | AUDIT (read docs/code, write `AUDIT.md`, no code changes) | **COMPLETE** |
| Phase 2 | RUN (pinned deps, `requests` added, `.env.example`, `start-local.ps1`) | **COMPLETE (`1f49b2b`)** |
| Phase 3 | BACKEND (`POST /run-tests` workflow_dispatch, `disconnect_github` sync) | **COMPLETE (`d5223f0`)** |
| Phase 4 | ML (cloud `.json.gz` RF verified; local venv still lacks sklearn for retraining) | **Partial (retraining needs dataset/venv)** |
| Phase 5 | FRONTEND (1-click GitHub Actions execution in `Test runs`, removed dead demos) | **COMPLETE (`543a59b`)** |
| Phase 6 | TESTING (`tsc=0`, `check-auth=0`, `vite build=0`, `pytest 29 passed`, `py_compile=0`) | **Unit/API verified; Playwright blocked without Chrome remote debug** |
| Phase 7 | SECURITY (per-IP rate limiting on auth/device endpoints in `cloud/api/index.py`) | **COMPLETE (`d5223f0`)** |
| Phase 8 | SHIP (`Dockerfile`, `docker-compose.yml`, updated `README.md`) | **COMPLETE (local branch — awaiting push approval)** |
| Phase 9 | EXTRAS (propose only, build after approval) | Pending approval |

---

## 1. Stack, Architecture & How to Run

### Stack
| Layer | Technology | Location |
|---|---|---|
| Frontend | React 19, TypeScript 5.7, Vite 8, Tailwind CSS v4, Lucide icons, Mona Sans / Geist | `EDISem3/frontend/` |
| Local Backend API | FastAPI (`>=0.115,<0.120`), SQLite, PyJWT, uvicorn | `EDISem3/backend/` |
| Cloud Overlay (Vercel) | FastAPI serverless entrypoint (`api/index.py`), encrypted SQLite snapshots in Supabase PostgreSQL (`store.py`), Vercel Blob for <=3 MB archives | `EDISem3/cloud/` |
| ML Package | Custom pure-Python Random Forest loader (`model_io.py`) for cloud + sklearn training scripts (`train.py`, `defect_risk.py`) | `EDISem3/ml/`, `EDISem3/cloud/ml/` |
| Automation | n8n Cloud workflows + Supabase Edge Function `codesentra-events` + GitHub Actions | `EDISem3/automation/`, `.github/workflows/`, `tools/` |

### How It Runs Locally Today
1. **Backend:** `cd EDISem3/backend && python -m venv .venv && .\.venv\Scripts\python.exe -m pip install -r requirements.txt requests` + set `$env:JWT_SECRET` + `uvicorn app.main:app --host 127.0.0.1 --port 8000`
2. **Frontend:** `npm run setup && npm run dev` (proxies `/api` to `:8000`, serves `:8443`).
3. **Tests verified on current commit:**
   - Frontend: `npx tsc --noEmit` (0 errors), `node scripts/check-auth.mjs` (pass), `npm run build` (pass, 1.28s)
   - Backend: `pytest -q` in `EDISem3/backend` (`29 passed`, 1 Starlette deprecation warning)
   - Cloud: `tests/test_large_review.py` **FAILS** locally (`AttributeError: module 'app.services.github_oauth' has no attribute '_read_repo'`) because `backend` and `cloud` `github_oauth.py` have drifted.

---

## 2. README Claim-by-Claim Verification

| README Claim | File / Evidence | Status |
|---|---|---|
| Live site, `/login`, `/workspace`, `/api/health`, `/api/auth/github/available` | Verified HTTP 200 on `https://codesentra-darshan.vercel.app` | **Working** |
| Original hero video preserved (`/hero-cinematic-4k.mp4`) | Verified HTTP 200, `video/mp4`, 32.2 MB | **Working** |
| GitHub-style repo workspace, branch/file browse, inline diffs | `DashboardPage.tsx`, `RepositoryReview.tsx`, `github.py` | **Working** (requires connected GitHub token) |
| In-app Issues, Pull requests, Actions views | `RepoActivityPage.tsx`, `github.py` (`history/{kind}`) | **Working** (live routes verified `401` unauth) |
| Functional Settings tab (threshold, GitHub, session, automation) | `SettingsPage.tsx` (`localStorage` + live API calls) | **Working** |
| Cloud archive uploads (`.zip`/`.tar.gz`) | `cloud/api/index.py` (3 MB cap), `ImportProjectPage.tsx` (3 MB validation) | **Working** (<=3 MB only; larger repos blocked by Vercel 4.5 MB limit) |
| "The hosted GitHub identity flow requests `read:user` and `user:email`" | **MISMATCH:** `cloud/api/index.py` now requests `read:user user:email repo` (updated in `f0e013e` so repos are accessible on login) | **Broken (README out of date)** |
| `pip install -r requirements.txt requests` (backend setup) | `EDISem3/backend/requirements.txt` omits `requests` and uses loose ranges (`>=`) instead of pinned lock versions | **Broken / Unpinned** |
| Fresh clone runs with one command | No root `start`/`dev` orchestration script or `Dockerfile` / `docker-compose.yml` | **Missing** |
| `.env.example` for local/cloud configuration | No `.env.example` in repo root or `EDISem3/backend` | **Missing** |
| Cloud `pytest` suite (`test_large_review.py`, `test_cloud_compare.py`, `test_cloud_runtime.py`) | `test_large_review.py` fails locally due to `backend` vs `cloud` `github_oauth.py` drift; `test_cloud_compare.py` skips/errors without manual `PYTHONPATH` | **Broken** |
| n8n `CS-04` live CI artifact polling | External blocker: n8n `GitHub account` credential lacks `Actions: Read` + `Contents: Read` on repo; GitHub webhook not yet delivering to `codesentra-events` | **Blocked (external config)** |
| Five-package mutation pilot & benchmarks | `EDISem3/benchmarks/README.md`, `pilot.py`, `pilot-results.json`, `guarded-results.json`, `full-results.txt` | **Working (documented honestly as synthetic mutation study)** |
| Docker isolated test runner (`codesentra-run.py`) & AST impact (`codesentra-impact.py`) | `EDISem3/frontend/public/codesentra-run.py`, `codesentra-impact.py` | **Working (manual local download/run)** |
| No fake/mock data in demo mode | `EDISem3/frontend/src/data/mockPlatformData.ts` exists for `passkey`/demo fallback (labeled `"Demo"` / `"Sample data"`) | **Labeled demo (intentional)** |

---

## 3. API Endpoint Inventory

Base prefix: `/api` (mounted in `EDISem3/backend/app/api/router.py` and `EDISem3/cloud/app/api/router.py`).

| Method | Path | Auth | Input | Output | Status |
|---|---|---|---|---|---|
| `GET` | `/api/health` | Public | — | `{"status":"ok","service":"codesentra-api"}` | **Working** (200 live) |
| `GET` | `/api/ready` | Public | — | `{"status":"ready"}` (queries `users`) | **Working** |
| `POST` | `/api/auth/signup` | Public | `{name, email, password, organization?}` | `{accessToken, user}` (201) | **Working** (needs rate limit) |
| `POST` | `/api/auth/login` | Public | `{email, password}` | `{accessToken, user}` (200) | **Working** (needs rate limit) |
| `POST` | `/api/auth/google` | Public | `{credential, password?}` | `{accessToken, user}` (200) | **Working** |
| `GET` | `/api/auth/me` | Bearer | — | `UserProfile` | **Working** |
| `POST` | `/api/auth/logout` | Bearer | — | `204` | **Working** |
| `GET` | `/api/auth/github/available` | Public | — | `{"enabled":true,"mode":"device"}` (cloud) | **Working** (200 live) |
| `GET` | `/api/auth/github/signup` | Public | — | `authorizeUrl` (local OAuth) | **Working (local only)** |
| `GET` | `/api/auth/github/login` | Bearer | — | `authorizeUrl` (local OAuth) | **Working (local only)** |
| `GET` | `/api/auth/github/callback` | Public | `code`, `state` | Redirect | **Working (local only)** |
| `POST` | `/api/auth/github/device/start` | Public (cloud) | Origin header | `{code, nonce, interval, expires}` | **Working** (needs rate limit) |
| `POST` | `/api/auth/github/device/connect` | Bearer (cloud) | Origin header | `{code, nonce, interval, expires}` | **Working** (needs rate limit) |
| `POST` | `/api/auth/github/device/poll` | Cookie/Bearer (cloud) | `{nonce}` | `{pending}` or `{redirect}` | **Working** (needs rate limit) |
| `GET` | `/api/github/status` | Bearer | — | `{connected, login, avatarUrl, scope, updatedAt}` | **Working** |
| `DELETE` | `/api/github/disconnect` | Bearer | — | `204` (cloud now clears `github_accounts` too) | **Working (cloud)**; backend still leaves `github_accounts` |
| `GET` | `/api/github/repos` | Bearer | — | List of repos (up to 2 pages in cloud) | **Working** |
| `GET` | `/api/github/repos/{owner}/{repo}/branches` | Bearer | — | List of branches | **Working** |
| `POST` | `/api/github/analyze` | Bearer | `{owner, repo, baseRef, targetRef}` | Full analysis + ML scores + defect risk | **Working** (cloud uses exported `.json.gz` RF) |
| `GET` | `/api/github/repos/{owner}/{repo}/summary` | Bearer | — | Repo metadata summary | **Working** |
| `GET` | `/api/github/repos/{owner}/{repo}/browse` | Bearer | `ref`, `path?` | Tree/file content | **Working** |
| `GET` | `/api/github/repos/{owner}/{repo}/diff` | Bearer | `base` (40-hex), `target` (40-hex), `single?` | `[{path, patch}]` | **Working** |
| `GET` | `/api/github/repos/{owner}/{repo}/history/{kind}` | Bearer | `kind` in `{commits,pulls,issues,actions}`, `page?` | Normalized items list | **Working** (live `401` unauth verified) |
| `GET` | `/api/projects` | Bearer | — | `list[ProjectRead]` | **Working** |
| `POST` | `/api/projects` | Bearer | `ProjectCreate` | `ProjectRead` (201) | **Working** |
| `DELETE` | `/api/projects/{project_id}` | Bearer | — | `204` | **Working** |
| `GET` | `/api/projects/{project_id}/analysis` | Bearer | — | Saved analysis JSON | **Working** |
| `POST` | `/api/archives` | Bearer | `file` (multipart), `project_id`, `variant` | `{path, sizeBytes, filename}` (201) | **Working** (3 MB cap on cloud) |
| `POST` | `/api/projects/local-git` | Bearer (local only) | Local repo payload | `ProjectRead` (201) | **Disabled on cloud (422)** |
| `GET` | `/api/projects/{project_id}/local-git/status` | Bearer (local only) | — | Git status | **Disabled on cloud (422)** |
| `POST` | `/api/projects/{project_id}/local-git/analyze` | Bearer (local only) | — | Analysis JSON | **Disabled on cloud (422)** |
| `POST` | `/api/ml/predict` | Bearer | `PredictRequest` (`candidates`, `threshold`, `target`) | `PredictResponse` | **Working** (`GET` returns `405` live) |
| `POST` | `/api/ml/risk` | Bearer | `RiskRequest` (`commits`) | `RiskResponse` | **Working** |
| `GET` | `/api/automation/status` | Bearer | — | `{enabled, gatewayUrl, counts, recentDeliveries, recentCiResults}` | **Working** (live `401` unauth verified) |

---

## 4. Frontend Pages, Controls & API Wiring

| View / Route | Component | Backend Calls | Status |
|---|---|---|---|
| Landing (`/`) | `LandingPage.tsx`, `CinematicHero.tsx` | None (loads `/hero-cinematic-4k.mp4`) | **Working** |
| Auth (`/login`, `/signup`) | `AuthPage.tsx` | `/auth/login`, `/auth/signup`, `/auth/google`, `/auth/github/available`, `/auth/github/device/*` | **Working** (horizontal GitHub + Google) |
| Code (`dashboard`) | `DashboardPage.tsx` | `/github/repos`, `/github/repos/.../summary`, `/github/repos/.../browse` | **Working** |
| Issues / Pulls / Actions | `RepoActivityPage.tsx` | `/github/repos/.../history/{kind}`, `/github/repos/.../diff`, `/automation/status` | **Working** |
| Projects (`projects`) | `ProjectsPage.tsx` | `GET /projects`, `DELETE /projects/{id}` | **Working** |
| Import (`import-project`) | `ImportProjectPage.tsx` | `/github/status`, `/github/repos`, `/github/repos/.../branches`, `/github/analyze`, `/archives`, `/projects`, `/projects/local-git` | **Working** |
| Changes / Risk / Test plan / Test runs / Report | `RepositoryReview.tsx`, `ReportsPage.tsx`, `AutomationStatusCard.tsx` | `/github/repos/.../diff`, `/github/repos/.../history/*`, `/automation/status` | **Working** |
| Impact / Dependency graph | `ImpactAnalysisPage.tsx`, `DependencyVisualizationPage.tsx` | Uses saved analysis / demo data only (no live AST backend endpoint on cloud) | **Partial (demo/local-upload only)** |
| Settings (`settings`) | `SettingsPage.tsx` | `/auth/me`, `/github/status`, `/github/disconnect`, `/health`, `/automation/status` + `localStorage` threshold | **Working** |
| Unused UI demos | `src/components/ui/demo.tsx`, `border-beam/demo.tsx`, `ShinyButton.tsx` (case-dup of `shiny-button.tsx`) | Contains unused `alert()` | **Dead code (cleanup candidate)** |

---

## 5. ML Pipeline Audit

| Area | Current State | Issues / Gaps |
|---|---|---|
| Scripts | `EDISem3/ml/codesentra_ml/train.py`, `defect_risk.py`, `forest.py`, `split.py`, `metrics.py`, `predict.py`, `validate.py`, `model_io.py` | Local `EDISem3/backend/.venv` lacks `numpy`/`pandas`/`joblib`/`scikit-learn` (and has a leftover partial `scikit_learn-1.10.0.dist-info` directory showing version `None`). |
| Model artifacts (local) | `EDISem3/ml/models/`: `defect_risk_model.json` (21.8 MB), `rf_coverage_model.json` (602 KB), `rf_model.json` (602 KB), `rf_regression_model.json` (3.9 MB) | `rf_model.json` duplicates `rf_coverage_model.json` (same size). |
| Model artifacts (cloud) | `EDISem3/cloud/ml/models/`: `defect_risk_model.json.gz` (2.8 MB), `rf_coverage_model.json.gz` (50 KB), `rf_regression_model.json.gz` (341 KB) | Verified exported from `scikit-learn==1.9.1` with 100/100 matching predictions (`atol=1e-6`). |
| Training dataset | `EDISem3/ml/data/external/git_jit_defects/commits.parquet` referenced by `defect_risk.py` | **Confirm availability locally before Phase 4 retraining** — if external dataset is missing, we will ask before re-running training. |
| Missing-model behavior | `defect_risk.py` falls back silently to diff-size heuristic (`model_used: "heuristic"`); `ml.py` returns `503` if import fails | Phase 4 should make missing-model response explicit and consistent with clear status metadata. |
| Feature overlap | `cloud/app/services/github_oauth.py` computes `_overlap_pct()` (fixed in `96fd208`) | `backend/app/services/github_oauth.py` does NOT have the same fix yet (drift!). |

---

## 6. Security & Hygiene Findings (Preliminary)

- **No critical injection/execution sinks found** (`verify=False`, `shell=True`, `eval(`, `exec(`, `pickle.loads` → 0 hits in `backend/app` and `cloud/app`).
- **Live security headers strong:** HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `CSP: frame-ancestors 'none'; object-src 'none'; base-uri 'self'`, `Referrer-Policy`, `Permissions-Policy`.
- **Gaps found:**
  1. **No rate limiting** on auth endpoints (`/auth/login`, `/auth/signup`, `/auth/google`, `/auth/github/device/*`).
  2. **No `.env.example`** documenting required env vars (`JWT_SECRET`, `GITHUB_CLIENT_ID`, `CODESENTRA_DATA_KEY`, `CODESENTRA_SYNC_KEY`, etc.).
  3. **Unpinned dependencies** in `EDISem3/backend/requirements.txt` (missing `requests`) and `EDISem3/cloud/requirements.txt`.
  4. **Untracked 0-byte file** `Untitled-1797949027928.n8n` in repo root (left untouched).
  5. **Dead case-sensitive duplicate** `ShinyButton.tsx` vs `shiny-button.tsx` (risk on Linux CI).

---

## 7. Prioritized Fix Plan (P0 / P1 / P2)

### P0 — Correctness, Drift & Reproducibility
1. **Unify `backend` and `cloud` `github_oauth.py` drift** — bring `_read_repo`, `_overlap_pct`, `disconnect_github` (deleting `github_accounts`), and `/workspace` redirect into sync so `test_large_review.py` and `test_cloud_compare.py` pass without hacks.
2. **Pin Python dependencies & fix `EDISem3/backend/requirements.txt`** — add `requests`, pin exact versions, clean broken `scikit_learn-1.10.0.dist-info` in `.venv`.
3. **Add `.env.example`** (root + `EDISem3/backend`) and **one-command local dev script** (PowerShell + cross-platform npm script).
4. **Update `README.md`** to match reality (especially GitHub `repo` scope, 3 MB cloud upload cap, actual endpoints & commands).

### P1 — Backend Hardening, Security, ML & Testing
5. **Standardize API error format** across all routes (`{error, detail, request_id}`) and add structured request logging + timeout guards where missing.
6. **Add in-memory/per-IP rate limiting** on `/api/auth/login`, `/api/auth/signup`, `/api/auth/google`, `/api/auth/github/device/*`.
7. **ML pipeline verification (Phase 4):** Run/verify reproducible train script (seed 42, GroupKFold leakage-free split, baseline, precision/recall/F1/ROC-AUC/confusion matrix), remove duplicate `rf_model.json` only after confirming no references, and document exact missing-model behavior.
8. **Remove dead UI demo files** (`demo.tsx`, `border-beam/demo.tsx`, duplicate `ShinyButton.tsx`) and verify zero console errors + keyboard/aria accessibility across all pages.
9. **Add Playwright E2E smoke test** covering landing, login (horizontal buttons), workspace navigation (`Code`, `Issues`, `Pulls`, `Actions`, `Settings`), threshold persistence, and archive 3 MB rejection + log results in `BUGS.md`.

### P2 — Shipping & Extras (Phase 8–9)
10. **Add `Dockerfile` + `docker-compose.yml`** for local reproducible backend+frontend startup.
11. **Consolidate GitHub Actions CI** (lint, `tsc --noEmit`, `vite build`, backend + cloud + ML tests, Playwright E2E).
12. **Phase 9 Extras (proposal only — build after approval):**
    - Per-test natural-language explanation card using grouped SHAP contributions + changed-file overlap.
    - Automated GitHub PR comment with risk score + top-5 selected tests (once n8n GitHub credential has `Actions: Read` + `Pull requests: Write`).
    - Historical trend dashboard backed by Supabase `automation_ci_results`.
    - n8n failure alert routing (email/Discord/Slack) on high-risk PRs or `dead_letter` webhook deliveries.

---

**Stopped at Phase 1 as requested.** Reply **"approve Phase 2–8"** (or tell me which items to adjust/skip) to proceed.
