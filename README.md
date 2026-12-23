<p align="center"><img src="EDISem3/frontend/public/favicon.svg" width="64" alt="CodeSentra AI"></p>

# CodeSentra AI

**Code change impact analysis, commit defect risk estimation, and regression test selection.**

CodeSentra compares Git revisions, scores changed commits and candidate tests using trained Random Forest models, visualizes blast radius in an interactive dependency graph, and dispatches real test runs through GitHub Actions or an isolated local Docker runner.

[Live App](https://codesentra-darshan.vercel.app) · [Sign In](https://codesentra-darshan.vercel.app/login) · [Workspace](https://codesentra-darshan.vercel.app/workspace) · [Security Assessment](security/security-checklist.md) · [Audit Report](docs/AUDIT.md) · [Benchmarks](EDISem3/benchmarks/README.md)

---

## Problem Statement

Running an entire test suite on every small commit is slow, while manually guessing which tests to run risks missing regressions. CodeSentra bridges that gap by:

1. Analyzing the diff between two Git revisions (branch, tag, or commit SHA).
2. Estimating commit-level defect risk (`defect_risk_model`) and ranking relevant tests (`rf_regression_model`).
3. Keeping **test selection** strictly separate from **real execution evidence** — never fabricating pass/fail results.

---

## Key Features

- **GitHub Repository Workspace (`Code` tab):** Browse files/folders, inspect source code, check live branch merge/conflict status (`ahead`, `behind`, `diverged`), and commit edits directly to GitHub via `PUT /api/github/repos/{owner}/{repo}/file` (with SHA conflict detection).
- **In-App Repository Activity:** View live **Issues**, **Pull requests** (with inline diff and mergeability/conflict badges), and **Actions** workflow runs without leaving CodeSentra.
- **Interactive Impact & Dependency Graph:** Animated 3-column SVG blast-radius graph linking **Changed Files → Modules → Ranked Tests**, with hover/click path highlighting, `Auto-trace` mode, zoom, and filters.
- **Live Test Execution (`Test runs` tab):** Auto-detects repository workflows, offers a 1-click workflow installer (`codesentra-verify.yml`), dispatches real GitHub Actions runs, auto-selects the newest run, and polls live job/step results every 5 seconds. Also supports offline/local Docker execution via `codesentra-run.py`.
- **ML Risk & Test Selection:** Pure-Python `.json.gz` exported Random Forest models run in Vercel serverless with zero `scikit-learn`/`numpy` runtime dependencies.
- **Functional Settings Tab:** Persisted default score threshold, live GitHub connection management, session verification, API health check, and n8n webhook status.
- **Report Export:** Export review reports as JSON, CSV, HTML, or Print/PDF.

---

## System Architecture

```mermaid
flowchart LR
  User["Browser (React 19 + Vite)"] -->|"HTTPS / Bearer JWT"| Vercel["Vercel Serverless API (FastAPI)"]
  Vercel -->|"Encrypted SQLite snapshot"| Supabase["Supabase PostgreSQL (codesentra_sync RPC)"]
  Vercel -->|"Private archives <= 3 MB"| Blob["Vercel Blob Storage"]
  Vercel -->|"OAuth / Device Flow (repo, workflow)"| GitHub["GitHub REST & Actions API"]
  Vercel -->|"RS256 ID token check"| Google["Google Identity Services"]
  GitHub -->|"Webhooks"| EdgeFn["Supabase Edge Function (codesentra-events)"]
  EdgeFn -->|"Orchestration"| N8N["n8n Cloud (CS-01..CS-04, CS-12)"]
  N8N -->|"Read CI artifacts"| GitHub
  N8N -->|"POST /evidence"| EdgeFn
```

### ML Pipeline & Verified Metrics

CodeSentra uses **three scikit-learn Random Forest models** exported to pure-Python gzipped JSON trees (`EDISem3/cloud/ml/models/`) so cloud inference runs without heavy native ML libraries. It does **not** use PyTorch or an LLM for code generation.

| Model | Dataset / Rows | CV Strategy | Verified Metrics |
|---|---|---|---|
| `defect_risk_model` | `git-jit-defects` (`360,463` commits, 48 repos) | 5-fold `GroupKFold` by repo | `ROC-AUC 0.8336` (vs `0.7784` baseline), `PR-AUC 0.4183`, `Recall 0.7399`, `F1 0.4239` |
| `rf_regression_v2` *(live)* | 5 datasets (`94,240` rows, `1,450` changes: `defects4j`, `westermo`, `dotenv`, `itsdangerous_pilot`, `pluggy`) | 5-fold `GroupKFold` by `change_id` (seed `42`) | `ROC-AUC 0.8162` (vs `0.6353` baseline), `PR-AUC 0.2753` (vs `0.0359`), `Recall 0.7097`, `F1 0.1511` |
| `rf_coverage_model` | Synthetic/pilot coverage records | 5-fold `GroupKFold` by `change_id` | `F1 0.2725` (below heuristic `0.3240`; not used as primary ranker) |

Cloud export verification for `rf_regression_v2`: `100 / 100` matching predictions against sklearn (`max_diff = 3.33e-16`, `400,618` bytes).

---

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript 5.7, Vite 8, Tailwind CSS v4, Lucide Icons, Mona Sans / Geist |
| Backend API | Python 3.12+ (FastAPI `0.119.1`, Uvicorn `0.58.0`, PyJWT `2.15.1`, Requests `2.34.2`) |
| Cloud Overlay | Vercel Serverless Functions, Supabase PostgreSQL (encrypted SQLite snapshots), Vercel Blob |
| ML & Tooling | scikit-learn Random Forest, pure-Python `.json.gz` tree inference, `convert_rtptorrent.py`, `retrain_regression.py` |
| Automation & CI | GitHub Actions, n8n Cloud, Supabase Edge Functions, Docker (`codesentra-run.py`) |

---

## Repository Structure

```text
.
├── EDISem3/
│   ├── frontend/          # React + Vite + Tailwind web workspace
│   ├── backend/           # FastAPI API, auth, SQLite, routes, tests (29 passed)
│   ├── cloud/             # Vercel serverless overlay, store.py, pure-Python ML, tests (9 passed)
│   ├── ml/                # Training scripts, datasets, models, tests (31 passed)
│   ├── automation/        # Exported n8n workflow JSONs and tests
│   └── benchmarks/        # Five-package mutation pilot results
├── security/              # threat-model.md, secrets.md, attack-surface.md, security-checklist.md
├── tools/                 # pr_advisor.py, verify_plan.py, check_advisor.py
├── .github/               # Workflows, Dependabot, PR & issue templates
├── Dockerfile             # Non-root Python 3.12 API container with /api/health check
├── docker-compose.yml     # Local API container configuration
├── start-local.ps1        # One-command Windows local dev launcher
├── docs/
│   ├── AUDIT.md           # Phase 1–8 engineering audit log
│   └── FIXES.md           # Root-cause fixes & verification proof
├── scripts/
│   └── render_clean_video.py # Hero video generator utility
├── pyproject.toml         # Ruff lint/format configuration
```

---

## Prerequisites & Local Setup

- Python 3.12+ (local verified on 3.14.2)
- Node.js 22+
- Git (with Git LFS for the landing-page video)
- Docker *(optional, for local containerized API or isolated `codesentra-run.py`)*

### Quick Start (Windows PowerShell)

```powershell
git lfs pull
copy EDISem3\backend\.env.example EDISem3\backend\.env
npm run setup
.\start-local.ps1
```

Open `http://localhost:8443` (Vite proxies `/api` to `http://127.0.0.1:8000`).

### Containerized API (Docker Compose)

```sh
docker compose up --build
```

Verify health: `http://127.0.0.1:8000/api/health`.

---

## Environment Variables

Copy `EDISem3/backend/.env.example` to `EDISem3/backend/.env` (never commit `.env`):

| Variable | Required | Description |
|---|---|---|
| `JWT_SECRET` | Yes (32+ chars in prod) | HMAC-SHA256 signing key for CodeSentra access tokens |
| `DATABASE_PATH` | No | Local SQLite file path |
| `ARCHIVE_DIR` | No | Local archive upload directory |
| `MAX_ARCHIVE_BYTES` | No | Upload limit (`3000000` on cloud; default `100 MB` locally) |
| `CORS_ORIGINS` | No | Comma-separated allowed browser origins |
| `FRONTEND_URL` | No | Base origin for OAuth redirects |
| `GITHUB_CLIENT_ID` | For GitHub auth | GitHub OAuth / Device Flow App ID |
| `GITHUB_CLIENT_SECRET` | Local OAuth only | Unused in cloud Device Flow |
| `CODESENTRA_DATA_KEY` | Cloud only | Fernet key encrypting Supabase snapshots & GitHub tokens |
| `CODESENTRA_SYNC_KEY` | Cloud only | Shared header key for Supabase `codesentra_sync` RPC |
| `CODESENTRA_PUBLISHABLE` | Cloud only | Supabase gateway API key |
| `BLOB_READ_WRITE_TOKEN` | Cloud only | Private Vercel Blob token for archive uploads |

---

## Key API Endpoints

All endpoints are prefixed with `/api`. Protected endpoints require `Authorization: Bearer <token>`.

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/health`, `/ready` | Public | Liveness and database readiness checks |
| `POST` | `/auth/signup`, `/auth/login`, `/auth/google` | Public | Account creation and login (rate-limited on cloud) |
| `GET` | `/auth/me` · `POST /auth/logout` | Bearer | Profile fetch and server-side token revocation |
| `POST` | `/auth/github/device/{start,connect,poll}` | Public / Bearer | GitHub Device Flow (`read:user user:email repo workflow`) |
| `GET` | `/github/status` · `DELETE /github/disconnect` | Bearer | Connection state and unlink (clears token + account link) |
| `GET` | `/github/repos`, `.../branches`, `.../summary`, `.../browse` | Bearer | Repository explorer |
| `GET` | `/github/repos/{owner}/{repo}/history/{commits,pulls,issues,actions}` | Bearer | Live repo history & activity |
| `GET` | `/github/repos/{owner}/{repo}/workflows` | Bearer | Lists real `.github/workflows/*.yml` files |
| `GET` | `/github/repos/{owner}/{repo}/runs/{run_id}/jobs` | Bearer | Live GitHub Actions jobs & steps |
| `GET` | `/github/repos/{owner}/{repo}/compare-status?base=&head=` | Bearer | Branch ahead/behind/diverged merge status |
| `GET` | `/github/repos/{owner}/{repo}/pulls/{number}` | Bearer | Live PR mergeability/conflict status |
| `POST` | `/github/repos/{owner}/{repo}/run-tests` | Bearer | Dispatches GitHub Actions `workflow_dispatch` (falls back to default branch) |
| `PUT` | `/github/repos/{owner}/{repo}/file` | Bearer | Commits file edits directly to GitHub (SHA conflict protection) |
| `POST` | `/github/analyze` | Bearer | Full diff + ML test ranking + defect risk + attribution |
| `POST` | `/ml/predict`, `/ml/risk` | Bearer | Direct ML scoring endpoints |
| `GET/POST/DELETE` | `/projects`, `/{id}`, `/{id}/analysis` | Bearer | Tenant-scoped project records |
| `POST` | `/archives` | Bearer | Private `.zip`/`.tar.gz`/`.tgz` upload (`<= 3 MB` cloud) |
| `GET` | `/automation/status` | Bearer | Live Supabase outbox & CI evidence summary |

---

## Testing & Verification

```powershell
# Frontend typecheck, auth config check, production build
npm run typecheck
npm run build

# Backend (29 tests)
EDISem3\backend\.venv\Scripts\python.exe -m pytest -q EDISem3/backend/tests

# ML (31 tests)
EDISem3\backend\.venv\Scripts\python.exe -m pytest -q EDISem3/ml/tests

# Cloud overlay (9 tests)
EDISem3\backend\.venv\Scripts\python.exe -m pytest -q EDISem3/cloud/tests
```

### Retrain the Regression Model

```powershell
# Optional: convert an RTP-Torrent CSV with zero future leakage
python EDISem3/ml/scripts/convert_rtptorrent.py --input path\to\rtptorrent.csv --repo-id owner/repo --output EDISem3/ml/data/external/rtptorrent_converted.csv

# Train & benchmark with 5-fold GroupKFold CV
python EDISem3/ml/scripts/retrain_regression.py --csv EDISem3/ml/data/defects4j_records.csv EDISem3/ml/data/westermo_records.csv --output EDISem3/ml/models/rf_regression_v2.json --seed 42
```

---

## Security & Known Limitations

- Detailed findings are documented in [`security/threat-model.md`](security/threat-model.md), [`security/secrets.md`](security/secrets.md), [`security/attack-surface.md`](security/attack-surface.md), and [`security/security-checklist.md`](security/security-checklist.md).
- **No arbitrary code execution on Vercel or Supabase.** Cloud test runs execute inside GitHub Actions runners (or locally via `codesentra-run.py` in Docker).
- **Cloud archive uploads are limited to 3 MB** due to Vercel serverless payload caps (use GitHub Connect / Public URL for larger repositories).
- **Rate limiting on cloud is currently per-instance in-memory**; distributed rate limiting (Upstash/Supabase) is recommended for high traffic.
- **Session tokens are stored in Web Storage**; migrating to `HttpOnly` cookies is tracked in `security/threat-model.md`.
- **Docker Desktop is not installed** on the current Windows dev host; `Dockerfile` and `docker-compose.yml` are ready to build wherever Docker is available.
- **License:** See [`EDISem3/LICENSE`](EDISem3/LICENSE). No additional license has been assigned without owner authorization.

---

## Contributing & Security Reporting

- Contributions: See [CONTRIBUTING.md](CONTRIBUTING.md)
- Security reports: See [SECURITY.md](SECURITY.md)
- Release history: See [CHANGELOG.md](CHANGELOG.md)
