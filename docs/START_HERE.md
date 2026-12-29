# Start Here — Project Map & New Project Guide

This folder looks busy at first glance because tooling configs (`.git`, `.github`, `.venv`, Docker, Vercel) sit next to the app folder (`EDISem3/`). **Do not move `EDISem3/` or its subfolders** — Docker, GitHub Actions, Vercel, and Cloudflare paths depend on their exact locations.

---

## 1. Where Every File Lives

### Main Application (`EDISem3/`)
| Folder | Purpose | Edit here when... |
|---|---|---|
| `EDISem3/frontend/` | React 19 + Vite 8 + Tailwind v4 website (landing page, login, onboarding, dashboard, `/settings/*`) | Changing UI, pages, theme, or `hero-cinematic-4k.mp4` |
| `EDISem3/backend/` | FastAPI API, auth, SQLite DB, GitHub OAuth, email delivery (Gmail/SMTP/Resend), tests | Adding or fixing backend APIs |
| `EDISem3/cloud/` | Vercel Python overlay (`api/index.py`, `store.py`), Supabase migrations, Cloudflare Worker (`cloudflare/`) | Deploying or updating cloud/edge configs |
| `EDISem3/ml/` | Datasets (`data/*.csv`), training scripts, Random Forest models, ML tests | Training or evaluating ML models |
| `EDISem3/automation/` | Exported n8n workflow definitions | Updating automation workflows |
| `EDISem3/benchmarks/` | Mutation & benchmark pilot results | Reviewing evaluation results |
| `EDISem3/scripts/` | Utility scripts (e.g. hero video renderer) | Regenerating media/assets |

### Documentation & Prompt Templates (`docs/`)
| File | Purpose |
|---|---|
| `docs/START_HERE.md` | This map & guide |
| `docs/UNIVERSAL_MASTER_PROMPT.md` | Copy-paste **0→100% master prompt** for starting any new project |
| `docs/AUDIT.md` | Full engineering audit log |
| `docs/FIXES.md` | Root-cause fixes & verification record |
| `docs/security.md` | Security hardening report |

### Root Files (Keep Where They Are)
| File / Folder | Purpose |
|---|---|
| `README.md` | Public project overview, local setup, env vars, testing, and live URLs |
| `start-local.ps1` | One-command Windows local dev launcher |
| `Dockerfile`, `docker-compose.yml`, `.dockerignore` | Containerized backend setup |
| `vercel.json` | Root Vercel config (disables direct Git auto-deploy on `main`) |
| `security/`, `SECURITY.md` | Threat model, checklist, and security reporting |
| `tools/` | Advisory CLI tools |
| `.venv/`, `.vercel/`, `.git/`, `.github/` | Python virtual env, Vercel link, Git history, CI workflows |
| `.env.local`, `EDISem3/backend/.env` | **Secrets — never commit or share** |
| `Untitled-1797949027928.n8n` | Empty 0-byte file (safe to delete manually if you don't need it) |

---

## 2. How to Start a Brand-New Project (Clean Setup)

1. **Create a new folder** inside `C:\Users\Admin\Desktop\all projects\`:
   ```text
   all projects/
   └── my-new-project/
       ├── frontend/       # Web / mobile UI
       ├── backend/        # API server & tests
       ├── docs/           # Architecture, notes, prompts
       └── README.md       # Overview & setup
   ```
2. **Initialize Git** inside the new folder:
   ```powershell
   git init
   ```
3. **Copy your master prompt** from [`docs/UNIVERSAL_MASTER_PROMPT.md`](UNIVERSAL_MASTER_PROMPT.md).
4. **Fill in Section 0 (`PROJECT BRIEF`)**:
   - Product name & domain
   - Core problem & users
   - Stack & integrations
   - Visual direction (light/dark, accent color)
   - Hosting target
5. **Paste it as your first prompt** in a new chat opened on `my-new-project`.
