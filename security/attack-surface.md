# CodeSentra AI — Attack Surface Inventory

**Production Origin:** `https://codesentra-darshan.vercel.app`  
**Mode:** Read-only assessment. All findings reflect actual code on `main`.

---

## 1. Public (Unauthenticated) Endpoints

| Method | Path | Exposure | Notes |
|---|---|---|---|
| `GET` | `/`, `/login`, `/signup`, `/workspace` | Public SPA | Static assets served via Vercel CDN |
| `GET` | `/hero-cinematic-4k.mp4`, `/mark.svg`, `/favicon.ico`, `/codesentra-run.py`, `/codesentra-impact.py` | Public static | Scripts are intentionally downloadable local tools |
| `GET` | `/api/health` | Public | Returns `{"status":"ok","service":"codesentra-api"}` |
| `GET` | `/api/ready` | Public | Executes `SELECT id FROM users LIMIT 1` |
| `GET` | `/api/auth/github/available` | Public | Returns `{"enabled":true,"mode":"device"}` on cloud |
| `POST` | `/api/auth/signup` | Public | Creates account; per-instance rate limit `10/min` on cloud |
| `POST` | `/api/auth/login` | Public | Verifies PBKDF2 password; per-instance rate limit `15/min` on cloud |
| `POST` | `/api/auth/google` | Public | Verifies Google RS256 ID token via `PyJWKClient`; rate limit `15/min` on cloud |
| `POST` | `/api/auth/github/device/start` | Public (cloud) | Requires matching `Origin`; rate limit `10/min`; sets `__Host-cs-device` cookie |
| `POST` | `/api/auth/github/device/poll` | Cookie (cloud) | Requires matching `Origin` + signed cookie + nonce; rate limit `30/min` |
| `GET` | `/api/auth/github/signup`, `/callback` | Public (local) | Disabled on cloud without `GITHUB_CLIENT_SECRET` (`503`) |

---

## 2. Authenticated API Endpoints (`Authorization: Bearer`)

| Method | Path | Key User Inputs | Risk Focus |
|---|---|---|---|
| `GET` | `/api/auth/me` | — | Returns profile |
| `POST` | `/api/auth/logout` | — | Records token digest in `revoked_sessions` |
| `POST` | `/api/auth/github/device/connect` | `Origin` header | Re-links GitHub token (`repo workflow` scope) |
| `GET` | `/api/github/status` | — | Returns connected login, avatar, scope |
| `DELETE` | `/api/github/disconnect` | — | Deletes `github_tokens` + `github_accounts` |
| `GET` | `/api/github/repos` | — | Lists accessible repos (2 pages max on cloud) |
| `GET` | `/api/github/repos/{owner}/{repo}/branches` | `owner`, `repo` | Regex validated (`_OWNER_REPO_RE`) |
| `GET` | `/api/github/repos/{owner}/{repo}/summary` | `owner`, `repo` | Proxied GitHub metadata |
| `GET` | `/api/github/repos/{owner}/{repo}/browse` | `ref`, `path` | Path traversal blocked (`..`, `\`, control chars); 128 KB preview cap |
| `GET` | `/api/github/repos/{owner}/{repo}/diff` | `base`, `target` (40-hex), `single` | Strict hex regex on SHAs |
| `GET` | `/api/github/repos/{owner}/{repo}/history/{kind}` | `kind` enum, `page >= 1` | Enum `{commits, pulls, issues, actions}` |
| `GET` | `/api/github/repos/{owner}/{repo}/workflows` | `owner`, `repo` | Returns workflow filenames |
| `GET` | `/api/github/repos/{owner}/{repo}/runs/{run_id}/jobs` | `run_id >= 1` | Returns job/step metadata |
| `GET` | `/api/github/repos/{owner}/{repo}/compare-status` | `base`, `head` | URL-encoded comparison |
| `GET` | `/api/github/repos/{owner}/{repo}/pulls/{number}` | `number >= 1` | PR mergeability metadata |
| `POST` | `/api/github/repos/{owner}/{repo}/run-tests` | `ref`, `workflow` regex, `selectedFiles` (<=200) | Dispatches GitHub Actions workflow |
| `PUT` | `/api/github/repos/{owner}/{repo}/file` | `path`, `branch`, `content` (<=512 KB), `message`, `sha` | **High-value write surface**: blocks `..`, `\`, `.git`; commits directly to GitHub |
| `POST` | `/api/github/analyze` | `owner`, `repo`, `baseRef`, `targetRef` | Rejects `>=300` files / truncated trees (`413`) |
| `GET/POST/DELETE` | `/api/projects`, `/{project_id}`, `/{project_id}/analysis` | Project JSON / ID | Scoped to `user["id"]` |
| `POST` | `/api/archives` | Multipart file, `project_id`, `variant` | Suffix allowlist (`.zip`, `.tar.gz`, `.tgz`), sanitized filename, 3 MB cloud cap, stored unextracted |
| `POST/GET` | `/api/projects/local-git*` | Local path | **Disabled on cloud (`422`)**; restricted to `LOCAL_REPOSITORY_ROOTS` locally |
| `POST` | `/api/ml/predict`, `/api/ml/risk` | JSON arrays (max 500 / 100) | Pydantic bounds validation |
| `GET` | `/api/automation/status` | — | Proxies Supabase RPC using server-side `CODESENTRA_SYNC_KEY` |

---

## 3. External Webhooks, Third-Party Integrations & Storage

- **Supabase Edge Function (`POST /functions/v1/codesentra-events`):** Receives GitHub webhook events (`verify_jwt: false`, expects webhook signature verification — confirm active secret in Supabase dashboard).
- **Supabase PostgreSQL (`codesentra` schema):** Encrypted SQLite snapshot (`codesentra_sync` RPC), project index, `automation_ci_results`.
- **Vercel Blob (private):** Stores uploaded archives (`archives/{user_id}/...`) and pre-migration snapshot backup.
- **GitHub API / GitHub Actions:** OAuth/Device Flow, read/write contents, workflow dispatch, job/step polling.
- **n8n Cloud (`rdxrusher.app.n8n.cloud`):** Orchestrates `CS-01 → CS-02 → CS-03 → CS-04` and `CS-12` health monitoring.
- **Google Identity Services:** Client-side script `https://accounts.google.com/gsi/client?hl=en` + server-side RS256 verification.

---

## 4. Notable Exposure Findings

### A1 — Local backend CORS omits `PUT` method
- **Classification:** Security weakness / Functional defect
- **Severity:** **Low**
- **Evidence:** `EDISem3/backend/app/main.py:22`: `allow_methods=["GET", "POST", "DELETE", "OPTIONS"]`.
- **Affected location:** `EDISem3/backend/app/main.py`.
- **Why it matters:** Cross-origin `PUT /api/github/repos/{owner}/{repo}/file` requests directly to port `8000` (bypassing Vite proxy) fail CORS preflight. Same-origin Vercel production is unaffected.
- **Recommended fix:** Add `"PUT"` to `allow_methods` in `main.py` if direct cross-origin access is needed.

### A2 — No dedicated Admin surface (positive)
- There are no `/admin` routes, privilege-escalation endpoints, or role flags in the current codebase. All user resources are tenant-scoped to `user["id"]`.

### A3 — Code execution boundary (positive)
- Neither Vercel nor Supabase executes user-submitted or analyzed repository code. Execution is isolated exclusively to **GitHub Actions runners** or the user's local **non-root, network-disabled Docker container** (`codesentra-run.py`).

### A4 — Dependency & Supply-Chain Exposure
- **Classification:** Potential risk requiring verification
- **Severity:** **Medium**
- **Evidence:** Frontend (`package.json`, React 19, Vite 8) and Python (`requirements.txt`, pinned) have no automated `npm audit` / `pip-audit` gate in CI workflows.
- **Recommended fix:** Add `pip-audit` and `npm audit --audit-level=high` checks to GitHub Actions CI.

### A5 — No strict `script-src` in CSP header
- **Classification:** Missing control
- **Severity:** **Medium**
- **Evidence:** `EDISem3/cloud/vercel.json:37`: `frame-ancestors 'none'; object-src 'none'; base-uri 'self'`.
- **Affected location:** `EDISem3/cloud/vercel.json`.
- **Why it matters:** Without `script-src`, CSP does not restrict inline or third-party script execution if an HTML injection bug is ever introduced.
- **Recommended fix:** Add `script-src 'self' https://accounts.google.com` and test Google Sign-In and Vite assets carefully before enforcing.
