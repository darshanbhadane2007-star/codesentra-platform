<p align="center"><img src="EDISem3/frontend/public/favicon.svg" width="64" alt="CodeSentra AI"></p>

# CodeSentra AI

**Code change impact analysis, commit defect risk estimation, and regression test selection.**

CodeSentra compares Git revisions, scores changed commits and candidate tests using trained Random Forest models, visualizes blast radius in an interactive dependency graph, and dispatches real test runs through GitHub Actions or an isolated local Docker runner.

[Live App (Vercel)](https://codesentra-darshan.vercel.app) · [Edge Host (Cloudflare Workers)](https://codesentra-edge.darshanbhadane2007.workers.dev) · [Sign In](https://codesentra-darshan.vercel.app/login) · [Workspace](https://codesentra-darshan.vercel.app/workspace) · [Settings](https://codesentra-darshan.vercel.app/settings/profile) · [Security](docs/security.md) · [Benchmarks](EDISem3/benchmarks/README.md)

---

## Live Deployments

| Host | URL | Role |
|---|---|---|
| **Vercel Production** | https://codesentra-darshan.vercel.app | FastAPI serverless API (`Python 3.12`) + SPA + immutable 4K video/assets |
| **Cloudflare Workers** | https://codesentra-edge.darshanbhadane2007.workers.dev | Edge static assets + `/api/*` proxy + Workers KV rate limiting + `*/15` health cron |

---

## Key Features

- **Always-Running 6s 4K Hero Landing Page:** Seamless 6-second `3840×2160` H.264 `yuv420p` `+faststart` dependency graph loop (`EDISem3/frontend/public/hero-cinematic-4k.mp4?v=6`, cached immutably on both Vercel and Cloudflare), interactive `EngineInspector`, asymmetric bento capabilities grid, and clickable official stack logos.
- **3-State Multi-User SaaS Onboarding (`Login → Connect GitHub → Select Repository → Import → Analyze → Dashboard`):**
  - **No GitHub connection / expired token:** Dedicated `"Let's connect your code."` onboarding screen with required scope breakdown (`read:user`, `user:email`, `repo`, `workflow`), privacy note, and official GitHub logo — zero fake repos or preloaded metrics.
  - **GitHub connected, 0 repos imported:** Clean `"Your workspace is ready."` empty state with **Import Repository** CTA and **Disconnect GitHub** confirmation.
  - **Repository imported:** Full isolated workspace backed strictly by the signed-in user's own projects, diffs, ML scores, and scoped automation events.
- **GitHub Repository Selection & Import:** Search, `All / Public / Private` visibility filter, branch/language/updated metadata, pagination (`Show more`), and real stage-by-stage progress (`Connecting → Fetching repository → Indexing code → Discovering dependencies → Preparing analysis`).
- **8-Section Settings Workspace (`/settings/<section>`):** Profile, Account (password rotation, Google/GitHub status, revoke all sessions), Integrations (GitHub token mode, expiry, **Reconnect** only when refresh fails), Repositories (editable default/baseline branches), Analysis (risk threshold & selection rules), Notifications (**in-app encrypted Gmail / Custom SMTP**, Resend HTTPS API, and SSRF-safe n8n webhook test delivery), Appearance (`light` / `dark` / `system`), and Danger zone (typed `DELETE DATA` / `DELETE ACCOUNT` confirmations).
- **Strict Multi-User Isolation:** Server-enforced ownership on every `/projects`, `/settings`, and `/github` route; `409 Conflict` when attempting to bind a GitHub account already linked to another CodeSentra user; `/api/automation/status` scoped strictly to the authenticated user's commit SHAs; zero mock data leaked into real workspaces.
- **GitHub Auth & Expiring Token Refresh:** Device Flow supports `enc:v2:` (and legacy `enc:v1:`) quoted/unquoted cookies on Vercel & Cloudflare; access and refresh tokens are Fernet-encrypted at rest with per-user single-flight refresh locks and single-retry-on-401 handling.
- **ML Risk & Test Selection:** Local scikit-learn Random Forest pipelines (`(path, mtime_ns)` LRU + batched `predict_proba`) and pure-Python `.json.gz` tree inference on Vercel serverless (`lru_cache(maxsize=4)`).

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
```

### ML Pipeline & Verified Metrics

| Model | Dataset / Rows | CV Strategy | Verified Metrics |
|---|---|---|---|
| `defect_risk_model` | `git-jit-defects` (`360,463` commits, 48 repos) | 5-fold `GroupKFold` by repo | `ROC-AUC 0.8336` (vs `0.7784` baseline), `PR-AUC 0.4183`, `Recall 0.7399`, `F1 0.4239` |
| `rf_regression_v2` *(live)* | 5 datasets (`94,240` rows, `1,450` changes) | 5-fold `GroupKFold` by `change_id` (seed `42`) | `ROC-AUC 0.8162` (vs `0.6353` baseline), `PR-AUC 0.2753` (vs `0.0359`), `Recall 0.7097`, `F1 0.1511` |
| `rf_coverage_model` | Pilot coverage records | 5-fold `GroupKFold` by `change_id` | `F1 0.2725` (below heuristic `0.3240`; not primary ranker) |

---

## Repository Structure

```text
.
├── EDISem3/
│   ├── frontend/          # React 19 + Vite 8 + Tailwind v4 SPA, public/_headers, fast-checks.json
│   ├── backend/           # FastAPI API, auth, SQLite, routes, email delivery, tests (65 passed)
│   ├── cloud/             # Vercel overlay (.python-version), Cloudflare Worker, tests (11 passed)
│   ├── ml/                # Training scripts, datasets, models, tests (31 passed)
│   ├── automation/        # Exported n8n workflow definitions
│   └── benchmarks/        # Five-package mutation pilot results
├── security/              # Threat model, secrets guide, security checklist
├── tools/                 # pr_advisor.py, verify_plan.py, check_advisor.py
├── Dockerfile             # Hardened non-root Python 3.12 API container
├── docker-compose.yml     # Local API container (read-only, cap_drop ALL)
├── start-local.ps1        # Windows one-command local launcher
├── docs/                  # AUDIT.md, FIXES.md, security.md
└── vercel.json            # Disables direct Git auto-deploy on main (staged releases only)
```

---

## Installation & Local Setup Guide

### Prerequisites

- **Python 3.12+** (tested on Python 3.12 & 3.14)
- **Node.js 22+** and **npm**
- **Git** (with Git LFS for video assets if cloned fresh)
- **Docker** *(optional, for containerized backend or isolated local test execution)*

### 1. Clone the Repository

```bash
git clone https://github.com/darshanbhadane2007-star/AI_CODE_CHANGE_REGRESSION.git
cd AI_CODE_CHANGE_REGRESSION
```

### 2. Backend Setup (FastAPI + Python `.venv`)

**Windows (PowerShell):**

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r EDISem3\backend\requirements.txt -r EDISem3\backend\requirements-dev.txt
copy EDISem3\backend\.env.example EDISem3\backend\.env
```

**macOS / Linux:**

```bash
python3 -m venv .venv
.venv/bin/pip install --upgrade pip
.venv/bin/pip install -r EDISem3/backend/requirements.txt -r EDISem3/backend/requirements-dev.txt
cp EDISem3/backend/.env.example EDISem3/backend/.env
```

Generate secrets and add them to `EDISem3/backend/.env` (**never commit `.env`**):

```bash
python -c "import secrets; print('JWT_SECRET=' + secrets.token_urlsafe(48))"
python -c "from cryptography.fernet import Fernet; print('TOKEN_ENCRYPTION_KEY=' + Fernet.generate_key().decode())"
```

Start the backend API server:

```powershell
cd EDISem3\backend
..\..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Verify health: `http://127.0.0.1:8000/api/health` → `{"status":"ok","service":"codesentra-api"}`.

### 3. Frontend Setup (React 19 + Vite 8 + Tailwind CSS v4)

```powershell
cd EDISem3\frontend
npm install
npx vite --port 8443 --strictPort
```

Open **`http://localhost:8443/`** (Vite proxies `/api` to `http://127.0.0.1:8000`).

> **Important for local GitHub OAuth:** Always open `http://localhost:8443` (not `127.0.0.1:8443`) so the `github_state` cookie matches on callback.

### 4. One-Command Windows Launcher

```powershell
.\start-local.ps1
```

### 5. Docker Setup (Optional Backend Container)

```bash
docker compose up --build
```

---

## Environment Variables

Copy `EDISem3/backend/.env.example` to `EDISem3/backend/.env`:

| Variable | Required | Description |
|---|---|---|
| `JWT_SECRET` | Yes (32+ chars in prod) | HMAC-SHA256 signing key for session JWTs |
| `TOKEN_ENCRYPTION_KEY` | Recommended | Fernet key encrypting GitHub tokens & saved SMTP passwords (`enc:v2:`) |
| `DATABASE_PATH` | No | Local SQLite path (default `EDISem3/backend/data/codesentra.sqlite3`) |
| `ARCHIVE_DIR` | No | Local archive upload folder |
| `MAX_ARCHIVE_BYTES` | No | Upload cap (`3000000` on cloud; `100 MB` locally) |
| `CORS_ORIGINS` | No | Allowed browser origins (default `http://localhost:8443,http://127.0.0.1:8443`) |
| `FRONTEND_URL` | No | Frontend base origin for OAuth redirects |
| `GITHUB_CLIENT_ID` | For GitHub auth | GitHub OAuth / Device Flow App ID |
| `GITHUB_CLIENT_SECRET` | Local OAuth only | Server-side secret for local OAuth callback |
| `GITHUB_REDIRECT_URI` | Local OAuth only | `http://localhost:8443/api/auth/github/callback` |
| `GITHUB_SCOPES` | No | `read:user user:email repo workflow` |
| `RESEND_API_KEY` | Optional | Resend HTTPS API key for server-level direct email delivery |
| `EMAIL_FROM` | Optional | Sender address for Resend or server SMTP |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` | Optional | Server-level SMTP fallback (users can also connect Gmail directly inside `/settings/notifications` with an encrypted 16-char Google App Password) |
| `SMTP_USE_TLS`, `SMTP_USE_SSL`, `SMTP_TIMEOUT_SECONDS` | No | SMTP transport defaults (`true`, `false`, `10`) |
| `GEMINI_API_KEY` | Optional | Enables AI-assisted patch suggestions |
| `CODESENTRA_DATA_KEY` | Cloud only | Fernet key for Supabase snapshots & fallback token encryption |
| `CODESENTRA_SYNC_KEY` | Cloud only | Shared header key for Supabase `codesentra_sync` RPC |
| `CODESENTRA_PUBLISHABLE` | Cloud only | Supabase publishable gateway key |
| `BLOB_READ_WRITE_TOKEN` | Cloud only | Private Vercel Blob token |

---

## Testing & Build Verification

```powershell
# Backend (65 tests: API, security, multi-user isolation, settings, SMTP/Resend, GitHub refresh)
cd EDISem3\backend
..\..\.venv\Scripts\python.exe -m pytest -q tests

# ML (31 tests)
cd ..\ml
..\..\.venv\Scripts\python.exe -m pytest -q tests

# Cloud overlay (11 tests: enc:v2 device poll, cross-account takeover block, readiness, models)
cd ..\cloud
$env:PYTHONPATH="."; $env:LOCAL_TEST="1"
..\..\.venv\Scripts\python.exe -m pytest -q tests

# Frontend typecheck, auth audit, and production build (dist ~3.77 MiB)
cd ..\frontend
npm run typecheck
npm run build
```

> Backend tests override `_PBKDF2_ITERATIONS` to `1,000` only inside `tests/conftest.py` (cutting runtime by >2.5×). Production password hashing stays at `310,000` PBKDF2-SHA256 iterations.

---

## Production Deployment

### Vercel (`https://codesentra-darshan.vercel.app`)

Root `vercel.json` disables direct Git auto-deploys on `main` so staged builds always include backend, cloud overlays, ML models, and compiled frontend assets:

1. Build frontend: `cd EDISem3\frontend && npm run build`
2. Stage `EDISem3/cloud/{vercel.json,requirements.txt,.python-version,store.py,api/index.py}`, copy `EDISem3/backend/app`, overlay `EDISem3/cloud/app`, copy `EDISem3/ml/codesentra_ml` + `EDISem3/cloud/ml` overrides/models, and copy `EDISem3/frontend/dist` into `public/`.
3. Verify offline import (`import api.index`).
4. Deploy: `npx vercel deploy --prod --yes`.

### Cloudflare Workers (`https://codesentra-edge.darshanbhadane2007.workers.dev`)

```powershell
cd EDISem3\cloud\cloudflare
npx wrangler deploy --dry-run
npx wrangler deploy
```

`EDISem3/frontend/public/_headers` and `EDISem3/cloud/vercel.json` both serve `/assets/*` and `/hero-cinematic-4k.mp4` with `Cache-Control: public, max-age=31536000, immutable` and add `X-Robots-Tag: noindex, nofollow` on `/workspace` and `/settings/*`.

---

## Security Notes

- Full security audit and threat model: [`docs/security.md`](docs/security.md), [`security/security-checklist.md`](security/security-checklist.md).
- `/api/docs` and `/api/openapi.json` are disabled in production.
- Secrets, GitHub OAuth/refresh tokens, and saved SMTP/Gmail App Passwords are encrypted server-side and never returned to the browser.
- Cloud archive uploads are capped at `3 MB`. Arbitrary user code is never executed on Vercel or Supabase.

---

## Contributing & License

- See [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), [CHANGELOG.md](CHANGELOG.md), and [`EDISem3/LICENSE`](EDISem3/LICENSE).
