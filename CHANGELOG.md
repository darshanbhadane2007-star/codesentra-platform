# Changelog

All notable changes to CodeSentra AI are documented in this file.

## [Unreleased]

### Security
- Added `script-src 'self' https://accounts.google.com` to `Content-Security-Policy` in `EDISem3/cloud/vercel.json`.
- Added startup warning in `EDISem3/backend/app/main.py` when `JWT_SECRET` uses the development placeholder.
- Added `PUT` to local `CORSMiddleware` `allow_methods` in `EDISem3/backend/app/main.py`.
- Added per-IP sliding-window rate limiting on cloud auth and GitHub Device Flow endpoints.
- Added full read-only security documentation in `security/` (`threat-model.md`, `secrets.md`, `attack-surface.md`, `security-checklist.md`).

### Added
- Dedicated interactive `TestRunsPage` with live GitHub Actions job/step polling, auto-selection of the newest run, workflow auto-detection, 1-click workflow installation (`workflow` OAuth scope), and optional bottom export bar.
- Animated interactive `ImpactGraphPage` with live SVG signal flow, hover/click blast-radius spotlight, `Auto-trace` mode, zoom controls, and workspace micro-interactions.
- Live merge/conflict status (`GET /compare-status`), PR mergeability check (`GET /pulls/{number}`), and inline **Edit & Push to GitHub** (`PUT /file` with SHA optimistic locking).
- In-app **Issues**, **Pull requests**, and **Actions** views (`RepoActivityPage`).
- Functional **Settings** tab (`SettingsPage`) with persisted score threshold, GitHub integration status/disconnect, session verification, API health check, and n8n webhook status.
- Retrained `rf_regression_v2` on 94,240 labeled rows across 5 datasets (`ROC-AUC 0.8162`, `PR-AUC 0.2753`), exported to pure-Python `.json.gz` (`max_diff = 3.33e-16`), plus `convert_rtptorrent.py` and `retrain_regression.py`.
- `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `start-local.ps1`, `EDISem3/backend/.env.example`, `EDISem3/cloud/tests/conftest.py`, `docs/AUDIT.md`, and `docs/FIXES.md`.

### Fixed
- Fixed GitHub OAuth `workflow` + `repo` scope handling, workspace redirect after verification, and `disconnect_github()` unlinking `github_accounts`.
- Fixed cloud ML standalone import (`codesentra_ml.forest`) in `EDISem3/cloud/ml/codesentra_ml/model_io.py`.
- Fixed `utf-8-sig` BOM handling and `SimpleImputer(keep_empty_features=True)` in `retrain_regression.py`.
- Enforced accurate 3 MB cloud archive upload limit with clear `413` messaging and GitHub URL fallback.
- Restored horizontal side-by-side GitHub + Google buttons on `/login`.
