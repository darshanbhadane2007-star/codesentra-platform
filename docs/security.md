# CodeSentra Security Architecture & Controls

This document describes the security controls implemented and verified in the current repository.

## 1. Security Architecture

CodeSentra runs across three layers:

1. **Frontend SPA** (`EDISem3/frontend`): React 19 + Vite, served from Vercel and Cloudflare Workers static assets with strict CSP (`script-src 'self' https://accounts.google.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.
2. **Cloudflare Edge Worker** (`EDISem3/cloud/cloudflare/src/index.ts`): Proxies `/api/*` requests to Vercel origin, sanitizes `X-Request-ID`, enforces security headers on both asset and API responses, and runs best-effort Workers KV throttling on auth routes (`30 req/min/IP`).
3. **FastAPI Backend** (`EDISem3/backend/app` + cloud overrides in `EDISem3/cloud/app` and `EDISem3/cloud/api/index.py`): Enforces authentication, authorization, input validation, rate limiting, SSRF/Git guards, and encrypted GitHub token storage.

## 2. Authentication

- **Scheme:** `HTTPBearer` (`fastapi.security.HTTPBearer`) on all protected routes via the centralized `CurrentUser` dependency (`EDISem3/backend/app/api/dependencies.py`).
- **Tokens:** HMAC-SHA256 signed bearer tokens (`EDISem3/backend/app/core/security.py`) with `sub`, `iss`, `iat`, `nbf`, `jti`, and `exp` claims.
  - Constant-time signature verification (`hmac.compare_digest`).
  - Rejects tokens longer than `2048` characters, malformed structures, wrong issuer, future `nbf`, expired `exp`, revoked sessions (`revoked_sessions` table), and deleted accounts.
  - `POST /api/auth/logout` hashes and stores the token digest in `revoked_sessions` so signed-out tokens are rejected immediately.
  - Production startup refuses the development placeholder or any `JWT_SECRET` shorter than 32 characters.
- **Passwords:** Salted `PBKDF2-HMAC-SHA256` (310,000 iterations) with constant-time comparison. Unknown email logins execute a dummy hash verification and return the exact same `401` message to minimize user enumeration signals.
- **Google Identity Services:** `POST /api/auth/google` verifies RS256 Google ID tokens via JWKS (`accounts.google.com`, `strict_aud=True`, `email_verified=True`) and binds accounts strictly by immutable Google `sub`, never by email alone.

## 3. Authorization & Mass-Assignment Protection

- Every project route (`GET /api/projects`, `DELETE /api/projects/{project_id}`, `GET /api/projects/{project_id}/analysis`, and local Git routes) scopes database queries strictly by `user_id`. Cross-user access returns `404`.
- Archive references in `POST /api/projects` must match the authenticated user's exact directory prefix and generated filename pattern.
- All request models (`LoginRequest`, `SignUpRequest`, `ProjectCreate`, `LocalGitProjectCreate`, `GitHubAnalyzeRequest`, `GitHubCommitFileRequest`, `AutoFix*`, `CandidateIn`, `PredictRequest`, `CommitRiskIn`, `RiskRequest`, `GoogleLogin`, `DevicePollRequest`) enforce `ConfigDict(extra="forbid")` and explicit bounds.

## 4. GitHub OAuth & Token Protection

- **State & CSRF:** Authorization requests sign `subject:nonce|timestamp` with HMAC-SHA256, bind an `HttpOnly`, `SameSite=Lax` cookie (`Secure` on HTTPS), and atomically consume the state digest in `consumed_oauth_states` to prevent replay within the 10-minute TTL.
- **Device Flow (Cloud):** Uses a Fernet-encrypted `__Host-cs-device` cookie (`HttpOnly`, `Secure`, `SameSite=Strict`), same-origin check, and strict `DevicePollRequest` validation.
- **Token Storage:** Persisted GitHub access tokens are encrypted with Fernet using a domain-separated key derived via HMAC-SHA256 from `JWT_SECRET` (`codesentra:github-token:v1`). Tokens are never returned to the frontend or written to logs.
- **No-Redirect & Host Allowlist:** Outbound GitHub API requests enforce `https://` with host allowlist (`github.com`, `api.github.com`) and disable redirects (`_NoRedirectHandler` / `allow_redirects=False`) so bearer tokens cannot leak off-host.
- **Disconnect:** `DELETE /api/github/disconnect` removes stored tokens and account bindings.

## 5. API Hardening, CORS & HTTPS

- **Middleware (`EDISem3/backend/app/main.py`):**
  - `TrustedHostMiddleware` using `ALLOWED_HOSTS`.
  - `CORSMiddleware` with explicit `CORS_ORIGINS` (no wildcard with credentials).
  - Global `security_and_limits_middleware` applying `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `X-Permitted-Cross-Domain-Policies: none`, `Cache-Control: private, no-store`, `Content-Security-Policy` on `/api/*`, and HSTS in production.
  - Validates and bounds `Content-Length` (`400` invalid, `413` oversized).
  - Sanitizes `X-Request-ID` against `^[A-Za-z0-9_-]{8,64}$`.
  - Catches unhandled exceptions and returns generic `500` JSON with `requestId` (no stack traces).
- **API Docs:** `/docs`, `/redoc`, and `/openapi.json` are disabled when `ENVIRONMENT=production` unless `ENABLE_DOCS=true`.

## 6. Rate Limiting

- **Standalone FastAPI (`main.py`):** Bounded sliding-window limiter (`_MAX_RATE_BUCKETS = 4096`) returning `429` with `Retry-After` on auth, OAuth callback, GitHub analyze, archive upload, and ML routes.
- **Cloud API (`cloud/api/index.py`):** Bounded sliding-window limiter on auth and device-flow endpoints, complemented by Cloudflare Workers KV edge throttling.
- **Known limitation:** In-memory rate limits are per-process/per-instance; distributed high-scale deployments should add Redis or Cloudflare Rate Limiting rules.

## 7. Repository Isolation, Git Safety & File Uploads

- **Owner/Repo & Ref Validation:** Rejects `.`, `..`, leading `-`, control characters, and lengths over 200 characters before any Git or GitHub API call.
- **Safe Git Execution (`github_oauth.py`):**
  - Credentials passed via `GIT_CONFIG_COUNT`/`GIT_CONFIG_KEY_0`/`GIT_CONFIG_VALUE_0` scoped to `https://github.com/` (never CLI argv).
  - Enforces `GIT_CONFIG_NOSYSTEM=1`, `protocol.file.allow=never`, `core.hooksPath=/dev/null`, `--end-of-options`, and explicit timeouts.
  - Cloud runtime never clones repositories; it inspects diffs and trees over GitHub REST API only.
- **Auto-Fix (`autofix.py`):** Never executes repository code. Validates `GEMINI_MODEL` against `^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$`, disables HTTP redirects on all outbound calls, and parses proposed Python/JSON fixes with `ast.parse`/`json.loads`.
- **Archive Uploads (`archives.py`):** Enforces extension allowlist (`.zip`, `.tar.gz`, `.tgz`), magic-byte content checks (`PK\x03\x04`/`PK\x05\x06`/`PK\x07\x08` or `\x1f\x8b`), non-empty check, resolved path containment within the user's directory, and size limits (`100 MB` local, `3 MB` cloud).

## 8. Frontend Safety

- Removed the last `innerHTML` usage (`githubService.ts` device-flow dialog now uses `document.createElement` + `textContent`).
- Validates redirect URLs match `https://github.com` before navigating to OAuth authorization.
- `npm audit --omit=dev` reports **0 vulnerabilities**.

## 9. Docker Hardening

- `Dockerfile`: Uses `python:3.12-slim-bookworm`, sets `PYTHONDONTWRITEBYTECODE=1`, `ENVIRONMENT=production`, `ENABLE_DOCS=false`, runs as non-root `10001:10001` (`appuser`), marks `/app` read-only, runs uvicorn with `--no-server-header --limit-concurrency 64 --timeout-keep-alive 15`, and includes a `HEALTHCHECK`.
- `docker-compose.yml`: Requires `JWT_SECRET`, binds port strictly to `127.0.0.1:8000`, sets `no-new-privileges:true`, `cap_drop: [ALL]`, `read_only: true`, `/tmp` `tmpfs` (`noexec,nosuid`), memory limit (`1g`), and CPU limit (`1.0`).

## 10. Secret Management & CI

- `.env`, database files, and private keys are excluded from Git and `.dockerignore`.
- `.github/workflows/security-audit.yml` runs backend + security `pytest` tests, `npm audit --omit=dev --audit-level=high`, and a tracked-secret filename check on push and pull requests.

## 11. Security Update Procedures & Reporting

- Review Dependabot alerts and run `npm audit --omit=dev` and `pip-audit` (when installed) regularly.
- Rotate `JWT_SECRET` (which also invalidates active tokens and requires GitHub reconnection for stored tokens) immediately if exposed.
- Report suspected vulnerabilities privately to the repository owner via GitHub Security Advisories (`darshanbhadane2007-star/AI_CODE_CHANGE_REGRESSION`).
