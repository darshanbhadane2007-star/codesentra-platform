# Contributing to CodeSentra AI

Thank you for contributing to CodeSentra AI.

## Local Setup

1. Start the backend API (`EDISem3/backend`):
   - Copy `EDISem3/backend/.env.example` to `EDISem3/backend/.env` and set a random `JWT_SECRET` (32+ chars).
   - Run `.\start-local.ps1` from the repository root (Windows PowerShell), or start backend (`uvicorn app.main:app --port 8000`) and frontend (`npm run dev`) in separate terminals.
2. Never commit `.env`, API keys, OAuth tokens, or private datasets.

## Before Opening a Pull Request

Run all applicable checks:

```powershell
# Frontend typecheck, auth config check, and production build
npm run typecheck
npm run build

# Backend unit & API tests
EDISem3\backend\.venv\Scripts\python.exe -m pytest -q EDISem3/backend/tests

# ML unit tests
EDISem3\backend\.venv\Scripts\python.exe -m pytest -q EDISem3/ml/tests

# Cloud overlay tests
EDISem3\backend\.venv\Scripts\python.exe -m pytest -q EDISem3/cloud/tests
```

## Commit Style

Use Conventional Commits: `feat:`, `fix:`, `docs:`, `test:`, `chore:`, `refactor:`, `security:`. Keep commits small and focused on one logical change.

## Pull Requests

- Work on a dedicated branch; do not force-push to `main`.
- Fill out the pull request template including verification command outputs.
- Do not skip, delete, or weaken existing tests.
