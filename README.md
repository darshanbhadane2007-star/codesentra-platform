<p align="center"><img src="EDISem3/frontend/public/favicon.svg" width="64" alt="CodeSentra AI"></p>

# CodeSentra AI

**Code change impact analysis, commit defect risk estimation, and regression test selection.**

CodeSentra compares Git revisions, scores changed commits and candidate tests using trained Random Forest models, visualizes blast radius in an interactive dependency graph, and dispatches real test runs through GitHub Actions or an isolated local Docker runner.

[Live App (Vercel)](https://codesentra-darshan.vercel.app) · [Edge Host (Cloudflare Workers)](https://codesentra-edge.darshanbhadane2007.workers.dev) · [Sign In](https://codesentra-darshan.vercel.app/login) · [Workspace](https://codesentra-darshan.vercel.app/workspace) · [Security](docs/security.md) · [Audit](docs/AUDIT.md) · [Benchmarks](EDISem3/benchmarks/README.md)

---

## Problem Statement

Running an entire test suite on every small commit is slow, while manually guessing which tests to run risks missing regressions. CodeSentra bridges that gap by:

1. Analyzing the diff between two Git revisions (branch, tag, or commit SHA).
2. Estimating commit-level defect risk (`defect_risk_model`) and ranking relevant tests (`rf_regression_model`).
3. Keeping **test selection** strictly separate from **real execution evidence** — never fabricating pass/fail results.

---

## Key Features

- **Landing & Engine Inspector:** Crisp 1080p animated blue-and-orange dependency graph hero video (`EDISem3/scripts/render_hero_video.py`), interactive `EngineInspector` (clickable impact graph, live ML threshold cutoff slider, `git-jit-defects` model summary), asymmetric bento capabilities grid with spotlight cards, comparison table, and official clickable partner logos.
- **Unified Authentication (`/login`, `/signup`):** Single 21st.dev-styled card over a radial mosaic backdrop with an animated glowing pixel border, wired to real Google Identity Services, GitHub OAuth / Device Flow (supported on both Vercel and Cloudflare Workers origins), email/password auth, and server-side token revocation.
- **GitHub Repository Workspace (`Code` tab):** Browse files/folders, inspect source code, check live branch merge/conflict status (`ahead`, `behind`, `diverged`), and commit edits directly to GitHub via `PUT /api/github/repos/{owner}/{repo}/file` (with SHA conflict detection).
- **In-App Repository Activity:** View live **Issues**, **Pull requests** (with inline diff and mergeability/conflict badges), and **Actions** workflow runs without leaving CodeSentra.
- **Interactive Impact & Dependency Graph:** Animated SVG blast-radius graph linking **Changed Files → Modules → Ranked Tests**, with hover/click path highlighting, `Auto-trace` mode, zoom, filters, and keyboard-accessible node controls.
- **Live Test Execution (`Test runs` tab):** Auto-detects repository workflows, offers a 1-click workflow installer (`codesentra-verify.yml`), dispatches real GitHub Actions runs, auto-selects the newest run, and polls live job/step results. Supports offline/local Docker execution via `codesentra-run.py`.
- **ML Risk & Test Selection:** Cached scikit-learn Random Forest pipelines locally (`(path, mtime_ns)` LRU + batched `predict_proba`) and pure-Python `.json.gz` exported tree ensembles on Vercel serverless (`lru_cache(maxsize=4)`) with zero native ML runtime dependencies.
- **Error Fixing & Patch Review:** Built-in static diagnostics for Python/JSON/YAML/JS/TS plus optional Gemini-assisted patch suggestions with syntax validation before committing to a new branch.
- **Functional Settings & Reports:** Persisted default score threshold, live GitHub connection management, API health checks, n8n webhook status, and JSON/CSV/HTML/Print report export.

---

## System Architecture

```mermaid
flowchart LR
  User["Browser (React 19 + Vite 8)"] -->|"Static Assets + /api/* Proxy"| CF["Cloudflare Workers (Edge + KV + Cron)"]
  CF -->|"HTTPS / Bearer JWT"| Vercel["Vercel Serverless API (FastAPI, Python 3.12)"]
  User -->|"Direct HTTPS"| Vercel
  Vercel -->|"Encrypted SQLite snapshot"| Supabase["Supabase PostgreSQL (codesentra_sync RPC)"]
  Vercel -->|"Private archives <= 3 MB"| Blob["Vercel Blob Storage"]
  Vercel -->|"OAuth / Device Flow (repo, workflow)"| GitHub["GitHub REST & Actions API"]
  Vercel -->|"RS256 ID token check"| Google["Google Identity Services"]
  GitHub -->|"Webhooks"| EdgeFn["Supabase Edge Function (codesentra-events)"]
  EdgeFn -->|"Orchestration"| N8N["n8n Cloud"]
  N8N -->|"Read CI artifacts"| GitHub
  N8N -->|"POST /evidence"| EdgeFn
```

### ML Pipeline & Verified Metrics

CodeSentra uses **three scikit-learn Random Forest models** exported to pure-Python gzipped JSON trees (`EDISem3/cloud/ml/models/`) so cloud inference runs without heavy native ML libraries.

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
| Frontend | React 19, TypeScript 5.7, Vite 8 (Rolldown vendor splitting), Tailwind CSS v4, Motion, Lucide Icons, self-hosted Google Sans Flex, JetBrains Mono & Roboto (`latin`) |
| Backend API | Python 3.12+ (FastAPI `0.119.1`, Uvicorn `0.58.0`, PyJWT `2.15.1`, Requests `2.34.2`, Cryptography `51.0.1`) |
| Edge & Cloud | Cloudflare Workers (`codesentra-edge`, Smart Placement, KV rate limiting, `*/15` health cron), Vercel Serverless Functions (`.python-version` `3.12`), Supabase PostgreSQL, Vercel Blob |
| ML & Perf | scikit-learn Random Forest, pure-Python `.json.gz` inference, `fast-anything` v4.0.1 (`fast.toml`, `fast-checks.json`) |
| Automation & CI | GitHub Actions, n8n Cloud, Supabase Edge Functions, Docker (`codesentra-run.py`) |

---

## Repository Structure

```text
.
├── EDISem3/
│   ├── frontend/          # React 19 + Vite 8 + Tailwind v4 SPA, fast.toml, fast-checks.json
│   ├── backend/           # FastAPI API, auth, SQLite, routes, fast.toml, tests (52 passed)
│   ├── cloud/             # Vercel overlay (.python-version), Cloudflare Worker, cloud tests (9 passed)
│   ├── ml/                # Training scripts, datasets, models, tests (31 passed)
│   ├── scripts/           # render_hero_video.py (1080p 30fps H.264 generator)
│   ├── automation/        # Exported n8n workflow JSONs and tests
│   └── benchmarks/        # Five-package mutation pilot results
├── security/              # threat-model.md, secrets.md, attack-surface.md, security-checklist.md
├── tools/                 # pr_advisor.py, verify_plan.py, check_advisor.py
├── .github/               # Workflows, Dependabot, PR & issue templates
├── Dockerfile             # Hardened non-root Python 3.12 API container
├── docker-compose.yml     # Local API container configuration (read-only, cap_drop ALL)
├── start-local.ps1        # One-command Windows local dev launcher
├── docs/
│   ├── AUDIT.md           # Engineering audit log
│   ├── FIXES.md           # Root-cause fixes & verification proof
│   └── security.md        # FastAPI & application security hardening report
└── vercel.json            # Disables direct Git auto-deploy on main (staged releases only)
```

---

## Prerequisites & Local Setup

- Python 3.12+ (tested on 3.12 & 3.14.2)
- Node.js 22+
- Git (with Git LFS for the landing-page video)
- Docker *(optional, for containerized API or isolated `codesentra-run.py`)*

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

### Regenerate the Hero Video

```powershell
python EDISem3\scripts\render_hero_video.py
```

Uses Pillow, NumPy, and `imageio-ffmpeg` to render `EDISem3/frontend/public/hero-cinematic-4k.mp4` (`1920×1080`, `30fps`, H.264 `yuv420p`, `+faststart`) and matching poster `EDISem3/frontend/src/assets/landing/ai-core-frame.webp`.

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
| `GEMINI_API_KEY` | Optional | Enables AI-assisted patch suggestions in `FixErrorsPanel` |
| `CODESENTRA_DATA_KEY` | Cloud only | Fernet key encrypting Supabase snapshots & GitHub tokens |
| `CODESENTRA_SYNC_KEY` | Cloud only | Shared header key for Supabase `codesentra_sync` RPC |
| `CODESENTRA_PUBLISHABLE` | Cloud only | Supabase gateway API key |
| `BLOB_READ_WRITE_TOKEN` | Cloud only | Private Vercel Blob token for archive uploads |

---

## Key API Endpoints

All endpoints are prefixed with `/api`. Protected endpoints require `Authorization: Bearer <token>`.

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/health`, `/ready` | Public | Stateless liveness check and store/database readiness check |
| `GET` | `/edge/info` | Public (CF Worker) | Edge colo, placement, KV binding, and sanitized probe status |
| `POST` | `/auth/signup`, `/auth/login`, `/auth/google` | Public | Account creation and login (rate-limited) |
| `GET` | `/auth/me` · `POST /auth/logout` | Bearer | Profile fetch and server-side token revocation |
| `POST` | `/auth/github/device/{start,connect,poll}` | Public / Bearer | GitHub Device Flow (`read:user user:email repo workflow`, multi-origin aware) |
| `GET` | `/github/status` · `DELETE /github/disconnect` | Bearer | Connection state and unlink (clears token + account link) |
| `GET` | `/github/repos`, `.../branches`, `.../summary`, `.../browse` | Bearer | Repository explorer |
| `GET` | `/github/repos/{owner}/{repo}/history/{commits,pulls,issues,actions}` | Bearer | Live repo history & activity |
| `GET` | `/github/repos/{owner}/{repo}/workflows` | Bearer | Lists real `.github/workflows/*.yml` files |
| `GET` | `/github/repos/{owner}/{repo}/runs/{run_id}/jobs` | Bearer | Live GitHub Actions jobs & steps |
| `GET` | `/github/repos/{owner}/{repo}/compare-status?base=&head=` | Bearer | Branch ahead/behind/diverged merge status |
| `GET` | `/github/repos/{owner}/{repo}/pulls/{number}` | Bearer | Live PR mergeability/conflict status |
| `POST` | `/github/repos/{owner}/{repo}/run-tests` | Bearer | Dispatches GitHub Actions `workflow_dispatch` |
| `PUT` | `/github/repos/{owner}/{repo}/file` | Bearer | Commits file edits directly to GitHub (SHA conflict protection) |
| `POST` | `/github/analyze` | Bearer | Full diff + ML test ranking + defect risk + attribution |
| `POST` | `/ml/predict`, `/ml/risk` | Bearer | Direct ML scoring endpoints |
| `GET/POST/DELETE` | `/projects`, `/{id}`, `/{id}/analysis` | Bearer | Tenant-scoped project records |
| `POST` | `/archives` | Bearer | Private `.zip`/`.tar.gz`/`.tgz` upload (`<= 3 MB` cloud, magic-byte validated) |
| `GET` | `/automation/status` | Bearer | Live Supabase outbox & CI evidence summary |

---

## Testing & Performance Checks

```powershell
# Frontend typecheck, auth config check, and production build (vendor-split, dist ~3.7 MiB)
cd EDISem3\frontend
npm run typecheck
npm run build

# fast-anything performance & size budget checks (2/2 passed)
fast-anything check --dry-run --json
fast-anything check --plan-hash <PLAN_HASH>

# Backend (52 tests; includes security tests)
cd ..\backend
..\..\.venv\Scripts\python.exe -m pytest -q tests

# ML (31 tests)
cd ..\ml
..\..\.venv\Scripts\python.exe -m pytest -q tests

# Cloud overlay (9 tests)
cd ..\cloud
$env:PYTHONPATH="."; $env:LOCAL_TEST="1"
..\..\.venv\Scripts\python.exe -m pytest -q tests
```

---

## Production Deployment

Both production hosts stay synced to identical frontend builds:

- **Vercel Production (`https://codesentra-darshan.vercel.app`):** Direct Git builds on `main` are disabled via root `vercel.json`. Stage `EDISem3/cloud/` (`vercel.json`, `requirements.txt`, `.python-version`, `store.py`, `api/index.py`) + `EDISem3/backend/app` + `EDISem3/cloud/app` overrides + `EDISem3/ml/codesentra_ml` + `EDISem3/cloud/ml` overrides + `EDISem3/frontend/dist` → `public/`, run an offline `import api.index` check, and run `npx vercel deploy --prod --yes`.
- **Cloudflare Workers (`https://codesentra-edge.darshanbhadane2007.workers.dev`):** Run `npx wrangler deploy --dry-run` followed by `npx wrangler deploy` from `EDISem3/cloud/cloudflare/`.

---

## Security & Known Limitations

- Security architecture, threat model, OAuth replay protection, SSRF/upload validation, rate limiting, Docker hardening, and headers (`nosniff`, `DENY`, `HSTS`, `Referrer-Policy`, `Permissions-Policy`, CSP) are documented in [`docs/security.md`](docs/security.md) and [`security/`](security/security-checklist.md).
- `/api/docs` and `/api/openapi.json` are disabled in production.
- **No arbitrary code execution on Vercel or Supabase.** Test runs execute inside GitHub Actions runners (or locally via `codesentra-run.py` in Docker).
- **Cloud archive uploads are capped at 3 MB** due to Vercel serverless payload limits (use GitHub Connect or Public URL for larger repos).
- **Cloud rate limiting is best-effort** (per-instance in-memory + eventually consistent Workers KV).
- **License:** See [`EDISem3/LICENSE`](EDISem3/LICENSE).

---

## Contributing & Security Reporting

- Contributions: See [CONTRIBUTING.md](CONTRIBUTING.md)
- Security reports: See [SECURITY.md](SECURITY.md)
- Release history: See [CHANGELOG.md](CHANGELOG.md)
