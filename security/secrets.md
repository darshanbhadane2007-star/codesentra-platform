# CodeSentra AI — Secrets Management Assessment

**Mode:** Read-only analysis. **No secret values, tokens, keys, or passwords are reproduced in this document.**

---

## 1. Where Secrets Are Expected

| Secret / Variable | Purpose | Expected Location | Required In |
|---|---|---|---|
| `JWT_SECRET` | HMAC-SHA256 signing key for CodeSentra access tokens | Server env (Vercel / `.env`) | Backend & Cloud (cloud enforces >=32 chars) |
| `CODESENTRA_DATA_KEY` | Fernet symmetric encryption key for Supabase snapshots & sealed GitHub tokens | Vercel Production env | Cloud only |
| `CODESENTRA_SYNC_KEY` | Shared auth header (`x-codesentra-sync`) for Supabase RPC `codesentra_sync` & automation status | Vercel Production env | Cloud only |
| `CODESENTRA_PUBLISHABLE` | Supabase gateway `apikey` header | Vercel Production env | Cloud only |
| `BLOB_READ_WRITE_TOKEN` | Private Vercel Blob storage auth for archive uploads | Vercel Production env | Cloud only |
| `GITHUB_CLIENT_ID` | Public GitHub OAuth App / Device Flow client ID (non-secret identifier) | `cloud/api/index.py`, env | Backend & Cloud |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth secret (local web OAuth flow only; unused in cloud Device Flow) | Local `.env` | Local Backend only |
| `GOOGLE_CLIENT_ID` | Public Google Identity client ID (non-secret identifier) | `AuthPage.tsx`, `google_login.py` | Frontend & Backend |
| `DATABASE_PATH`, `ARCHIVE_DIR`, `LOCAL_REPOSITORY_ROOTS` | Local filesystem paths (non-secret config) | Local `.env` | Local Backend only |

---

## 2. Environment & Configuration Handling

- `EDISem3/backend/app/core/config.py:9` loads `EDISem3/backend/.env` via `python-dotenv`.
- `EDISem3/backend/.env.example` documents required local variables with placeholder values only.
- `.gitignore` and `.dockerignore` exclude `.env` and `.env.*` (keeping `!.env.example`).
- `EDISem3/cloud/api/index.py:4` hard-fails at startup if `JWT_SECRET` is missing or shorter than 32 characters.

---

## 3. Actual Findings

### S1 — Default fallback secret strings in local config & Docker Compose
- **Classification:** Security weakness
- **Severity:** **Medium**
- **Evidence:**
  - `EDISem3/backend/app/core/config.py:41` falls back to a literal development placeholder when `JWT_SECRET` is unset.
  - `docker-compose.yml:9` falls back to a literal placeholder when `JWT_SECRET` is unset.
- **Affected location:** `EDISem3/backend/app/core/config.py`, `docker-compose.yml`.
- **Why it matters:** If a self-hosted or Docker deployment omits `JWT_SECRET`, anyone reading the public repo can forge valid bearer tokens.
- **Recommended fix:** Require explicit `JWT_SECRET` (minimum 32 random chars) unless `LOCAL_TEST=1` or `ENV=development`.

### S2 — Public OAuth client identifiers hardcoded in source (informational)
- **Classification:** Recommendation (not a leaked secret)
- **Severity:** **Low / Informational**
- **Evidence:**
  - `EDISem3/cloud/api/index.py:3` and `EDISem3/cloud/tests/conftest.py:14` embed the GitHub OAuth `GITHUB_CLIENT_ID` literal.
  - `EDISem3/frontend/src/components/auth/AuthPage.tsx:172` embeds the Google OAuth Client ID literal.
- **Affected location:** `EDISem3/cloud/api/index.py`, `EDISem3/frontend/src/components/auth/AuthPage.tsx`, `EDISem3/cloud/tests/conftest.py`.
- **Why it matters:** Client IDs are public by design in OAuth/Device Flow, but hardcoding them makes environment separation (staging vs. prod) harder.
- **Recommended fix:** Read from `import.meta.env.VITE_*` / server env vars for cleaner environment isolation.

### S3 — Prior n8n MCP bearer token exposed in chat/external client config (requires rotation verification)
- **Classification:** Potential risk requiring verification
- **Severity:** **High**
- **Evidence:** Earlier session setup involved an n8n MCP Server HTTP bearer token configured in local client settings (`~/.gemini/config/mcp_config.json`, outside the repository). No secret value is stored in this file or verified in tracked repo source.
- **Affected location:** External local MCP client configuration (`mcp_config.json`, outside git repo).
- **Why it matters:** Any bearer token previously pasted into chat logs or transcripts should be treated as exposed and rotated.
- **Recommended fix:** Rotate the n8n MCP access token in **n8n Settings → MCP** and update `~/.gemini/config/mcp_config.json`.

### S4 — Client-side bearer token exposure risk
- **Classification:** Security weakness
- **Severity:** **High**
- **Evidence:** `EDISem3/frontend/src/App.tsx:29,364` and `EDISem3/frontend/src/services/backend.ts:7` persist the CodeSentra access token in `localStorage` or `sessionStorage` (`s7.pulse.session`).
- **Affected location:** `EDISem3/frontend/src/App.tsx`, `EDISem3/frontend/src/services/backend.ts`.
- **Why it matters:** Readable by any JavaScript running in the origin. Note: GitHub user access tokens are **never** returned to or stored in the browser (`ImportProjectPage.tsx:77` actively clears legacy `s7.github_token`).
- **Recommended fix:** Move CodeSentra session tokens into `HttpOnly; Secure; SameSite=Lax` cookies.

### S5 — Logging & Error Exposure Review
- **Classification:** Existing control (verified) + minor recommendation
- **Severity:** **Low**
- **Evidence:**
  - `EDISem3/cloud/api/index.py:18-27` catches unhandled exceptions, returns a generic `503` message with `X-Request-ID`, and logs only `event`, `request_id`, `route`, `method`, `status`, `duration_ms`, and exception class name — no query strings, headers, bodies, or tokens. Verified by `EDISem3/cloud/tests/test_cloud_runtime.py::test_failure_and_recovery`.
  - `EDISem3/backend/app/api/routes/github.py` forwards GitHub API `message` strings on write failures (safe, does not log `Authorization` header).
- **Recommended fix:** Ensure future exception handlers preserve this redaction pattern.

### S6 — Git History & Secret Scanning
- **Classification:** Missing control / Potential risk requiring verification
- **Severity:** **Medium**
- **Evidence:** `.gitignore` blocks `.env` and `.env.*`, and no `SECRET`/`KEY` literal secrets were found in `EDISem3/backend/app` or `EDISem3/cloud/app`. However, no automated secret scanner (`gitleaks` / `trufflehog`) is configured in `.github/workflows/`.
- **Recommended fix:** Add `gitleaks` to CI and run a one-time history scan before making the repo public.

---

## 4. Secret Rotation Requirements

| Secret | Rotation Impact | Procedure |
|---|---|---|
| `JWT_SECRET` | Immediately invalidates all active user sessions | Update in Vercel env, redeploy |
| `CODESENTRA_DATA_KEY` | **Destructive if rotated blindly** — breaks decrypting existing Supabase snapshots & sealed GitHub tokens | Re-encrypt snapshot & `github_tokens` rows before replacing key |
| `CODESENTRA_SYNC_KEY` | Breaks Vercel ↔ Supabase sync until both match | Update SHA-256 digest in `codesentra.sync_access` + Vercel env together |
| `BLOB_READ_WRITE_TOKEN` | Breaks archive uploads/reads until redeployed | Rotate in Vercel Blob dashboard, update env, redeploy |
| n8n MCP token | Disconnects MCP client until updated | Regenerate in n8n UI, update local `mcp_config.json` |
