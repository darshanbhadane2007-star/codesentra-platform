# CodeSentra AI — Project-Specific Security Checklist

**Legend:** `[x]` Verified implemented in current code · `[~]` Partial / needs hardening · `[ ]` Missing / requires action  
**Mode:** Read-only assessment. Reflects exact repository state on `main`.

---

## 1. Authentication
- [x] PBKDF2-SHA256 password hashing with 16-byte random salt & 310,000 iterations (`EDISem3/backend/app/core/security.py:13-16`)
- [x] Constant-time signature & password comparison (`hmac.compare_digest`)
- [x] Server-side Google ID token RS256 verification against Google JWKS (`google_login.py:15-35`)
- [x] GitHub Device Flow with `__Host-cs-device` HttpOnly, Secure, SameSite=Strict cookie + nonce check (`cloud/api/index.py`)
- [~] Local `github_oauth.py` uses state cookie; cloud enforces `Origin` check on Device Flow POST routes
- [ ] MFA / passkey authentication (current `passkey` label is demo-only mode)

## 2. Authorization / RBAC
- [x] All project, archive, GitHub, ML, and automation endpoints require valid Bearer token (`CurrentUser`)
- [x] Projects and archives are scoped strictly to `user["id"]` (tested in `test_project_records_are_private_to_the_account`)
- [x] No unauthenticated admin surface exists
- [ ] GitHub account re-linking in `cloud/app/services/github_oauth.py:233-244` lacks explicit user confirmation/notification when transferring a `github_id` from another CodeSentra account (**High — see `threat-model.md` T2**)

## 3. Session / Token Security
- [x] Logout records token SHA-256 digest in `revoked_sessions` (`auth.py:37-44`)
- [x] Cloud enforces `JWT_SECRET` length `>= 32` at startup (`cloud/api/index.py:4`)
- [~] `EDISem3/backend/app/core/config.py:41` and `docker-compose.yml:9` still contain default placeholder fallbacks if `JWT_SECRET` is unset (**Medium — see `secrets.md` S1**)
- [ ] Access tokens stored in `localStorage`/`sessionStorage` instead of `HttpOnly` cookies (**High — see `threat-model.md` T1**)

## 4. Input Validation
- [x] Pydantic bounds validation on ML requests (`max_length=500` / `100`), commit payloads (`content <= 512 KB`), and auth models
- [x] Repository owner/repo regex (`_OWNER_REPO_RE`), 40-hex commit SHA regex on `/diff`, strict workflow filename regex on `/run-tests`
- [x] Content-length validation (`3.2 MB` max on cloud middleware)

## 5. Injection (SQL / Command / Path)
- [x] Parameterized SQLite queries (`?` placeholders) throughout backend
- [x] Zero `eval(`, `exec(`, `shell=True`, `verify=False`, or `pickle.loads` in `backend/app` and `cloud/app` (verified by grep scan)
- [x] Path traversal blocked on `/browse`, `PUT /file` (blocks `..`, `\`, leading `/`, `.git`, control chars), and `/archives` (sanitized basename)

## 6. XSS / CSRF
- [x] React auto-escaping across workspace; `githubService.ts:280` inserts one-time code via `.textContent`
- [x] `X-Frame-Options: DENY` + `CSP: frame-ancestors 'none'; object-src 'none'; base-uri 'self'`
- [x] Device Flow cookie uses `__Host-` prefix + `HttpOnly; Secure; SameSite=Strict` + `Origin` header check
- [ ] Missing `script-src` directive in CSP (**Medium — see `attack-surface.md` A5**)

## 7. API Security
- [x] Consistent `401` on all protected endpoints (10/10 verified live)
- [x] `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow` on `/api/*`
- [~] Local `EDISem3/backend/app/main.py:22` omits `PUT` in CORS `allow_methods` (**Low — see `attack-surface.md` A1**)

## 8. Rate Limiting / Abuse
- [~] Per-instance sliding-window rate limits added on cloud auth/device POST routes (`10–30/min`, returns `429` + `Retry-After`)
- [ ] Distributed/shared rate-limit store across serverless instances (in-memory `_rate_buckets` resets on cold start) (**Medium — see `threat-model.md` T3**)
- [ ] No rate limiting on local `EDISem3/backend` or non-auth write routes (`PUT /file`, `POST /run-tests`)

## 9. File Uploads
- [x] Extension allowlist (`.zip`, `.tar.gz`, `.tgz`) enforced server-side (`archives.py:12,24`)
- [x] Cloud upload capped at `3 MB` server-side and client-side
- [x] Archives stored privately in Vercel Blob and **never extracted** on server

## 10. Database Security
- [x] Cloud SQLite snapshot encrypted with Fernet (`CODESENTRA_DATA_KEY`) before storing in Supabase
- [x] Optimistic concurrency (`expected` version check) prevents silent overwrite
- [x] Gateway RPC protected by server-side `x-codesentra-sync` key

## 11. Secrets & Encryption
- [x] GitHub user access tokens sealed with Fernet at rest (`github_tokens` table)
- [x] `.env` excluded in `.gitignore` and `.dockerignore`
- [x] HSTS (`max-age=63072000; includeSubDomains; preload`) active on production
- [ ] Rotate any n8n MCP bearer token previously pasted in external chat/transcript (**High — see `secrets.md` S3**)
- [ ] Add automated `gitleaks` secret scanning to GitHub Actions CI (**Medium — see `secrets.md` S6**)

## 12. CORS
- [x] Explicit origin allowlist (`CORS_ORIGINS`), never wildcard `*` with credentials
- [~] Add `PUT` to local `allow_methods` if cross-origin local requests are used

## 13. Dependency Security
- [x] Python runtime dependencies pinned to exact versions in `requirements.txt`
- [ ] Add automated `pip-audit` and `npm audit --audit-level=high` jobs to CI (**Medium — see `attack-surface.md` A4**)

## 14. Logging / Monitoring
- [x] Structured JSON request logs with `X-Request-ID`, `Server-Timing`, route, status, and duration — no query strings, headers, or exception details leaked (verified by `test_failure_and_recovery`)
- [x] n8n `CS-12` monitors `/api/health`, `/api/ready`, `/api/auth/github/available` every 10 minutes
- [ ] Centralized error alerting (Sentry / Slack / Discord) on `5xx` spikes or `dead_letter` webhooks

## 15. Deployment / Infrastructure
- [x] `Dockerfile` runs as non-root `appuser` with `/api/health` `HEALTHCHECK`
- [x] `.dockerignore` excludes `.git`, `.env*`, `.venv`, `node_modules`, and large videos
- [x] Full security headers configured in `EDISem3/cloud/vercel.json`
- [ ] Docker Desktop not yet installed locally; container image build not yet executed end-to-end

## 16. Data Privacy & Error Handling
- [x] Generic `503` error response masks internal exception strings
- [x] Legacy browser GitHub token cleared on load (`ImportProjectPage.tsx:77`)
- [x] Unauthenticated `/api/projects` and `/api/github/*` return `401` with no metadata leakage

## 17. Backup / Recovery
- [x] Versioned SQLite snapshots stored in Supabase PostgreSQL + original Blob migration backup retained
- [ ] Document and test periodic restore drill from Supabase snapshot back to clean SQLite file
