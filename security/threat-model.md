# CodeSentra AI — Threat Model

**Assessment Scope:** Full repository (`EDISem3/frontend`, `EDISem3/backend`, `EDISem3/cloud`, `EDISem3/ml`, `.github/workflows`, `supabase`, `n8n` automation config).  
**Mode:** Read-only assessment. No source files or configurations modified.  
**Live Deployment:** `https://codesentra-darshan.vercel.app` (Vercel serverless + Supabase PostgreSQL snapshots + Vercel Blob archives).

---

## 1. Assets

| Asset | Sensitivity | Storage Location |
|---|---|---|
| User accounts & PBKDF2 password hashes | High | SQLite snapshot encrypted in Supabase (`codesentra` schema) / local `codesentra.sqlite3` |
| CodeSentra access tokens (HMAC-SHA256 custom tokens) | High | Browser `localStorage` or `sessionStorage` (`s7.pulse.session`); revocation digests in `revoked_sessions` |
| GitHub OAuth / Device Flow user access tokens (`read:user user:email repo workflow`) | **Critical** | Encrypted with Fernet (`_seal_token`) inside `github_tokens` table |
| Repository metadata, diffs, analysis results, project records | Medium–High | SQLite `projects` table (encrypted snapshot in Supabase) |
| Uploaded archive files (`.zip`, `.tar.gz`, `.tgz`, max 3 MB cloud) | High | Private Vercel Blob (`archives/{user_id}/...`) or local `ARCHIVE_DIR` |
| Signing & encryption keys (`JWT_SECRET`, `CODESENTRA_DATA_KEY`, `CODESENTRA_SYNC_KEY`) | **Critical** | Server environment variables (Vercel / local `.env`) |
| Trained ML models (`.json.gz` pure-Python trees, `.json` sklearn joblib) | Low–Medium | `EDISem3/cloud/ml/models/`, `EDISem3/ml/models/` |

---

## 2. Trust Boundaries

1. **Browser (untrusted client) ↔ Vercel Edge / FastAPI API (`/api/*`)** — authenticated via `Authorization: Bearer <token>` and `__Host-cs-device` cookie (HttpOnly, Secure, SameSite=Strict).
2. **FastAPI API ↔ GitHub API (`api.github.com`, `github.com/login/*`)** — outbound TLS using sealed per-user GitHub token.
3. **FastAPI API ↔ Google Identity (`accounts.google.com`, `googleapis.com/oauth2/v3/certs`)** — server-side RS256 ID token verification via `PyJWKClient`.
4. **FastAPI API ↔ Supabase RPC (`codesentra_sync`) & Edge Function (`codesentra-events`)** — authenticated with `CODESENTRA_PUBLISHABLE` + `x-codesentra-sync`.
5. **FastAPI API ↔ Vercel Blob (private storage)** — authenticated with `BLOB_READ_WRITE_TOKEN`.
6. **External webhook / CI runner boundary** — GitHub Actions (`ubuntu-latest`) executes repository code outside Vercel/Supabase; `codesentra-run.py` runs user-selected tests in a local non-root network-disabled Docker container.

---

## 3. Actors

- **Anonymous visitor:** Can load landing page, `/login`, `/signup`, `/api/health`, `/api/ready`, `/api/auth/github/available`, initiate signup/login/device flow.
- **Authenticated user:** Can browse own projects, connect/disconnect GitHub, read/browse/diff/commit to repositories accessible by their GitHub token, dispatch workflows, upload archives (<=3 MB cloud), run ML endpoints.
- **Attacker (unauthenticated):** Probes public auth endpoints, attempts brute-force, forged tokens, path traversal, oversized payloads, CSRF/clickjacking.
- **Attacker (malicious authenticated user):** Attempts cross-tenant project access, path traversal via repo/file/archive names, malicious workflow file injection, oversized ML/archive payloads.
- **Third-party compromise:** Compromised GitHub/Google/Vercel/Supabase/n8n credential or malicious upstream repo content.

---

## 4. Entry Points

- Public SPA routes: `/`, `/login`, `/signup`, `/workspace`
- Public API: `GET /api/health`, `GET /api/ready`, `GET /api/auth/github/available`, `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/google`, `POST /api/auth/github/device/start`, `POST /api/auth/github/device/poll`, `GET /api/auth/github/callback`
- Authenticated API: `/api/auth/me`, `/api/auth/logout`, `/api/auth/github/device/connect`, `/api/github/*` (including `PUT /file`, `POST /run-tests`), `/api/projects/*`, `/api/archives`, `/api/ml/*`, `/api/automation/status`
- External webhook: Supabase Edge Function `POST /functions/v1/codesentra-events`

---

## 5. Threats & Prioritized Risk Register

### T1 — XSS token theft from `localStorage` / `sessionStorage`
- **Classification:** Security weakness
- **Severity:** **High**
- **Evidence:** `EDISem3/frontend/src/App.tsx:29,364`, `EDISem3/frontend/src/services/backend.ts:7` store CodeSentra bearer tokens in Web Storage (`s7.pulse.session`). `EDISem3/frontend/src/services/githubService.ts:280` uses `modal.innerHTML = ...` (currently static string only; code value is assigned via `.textContent`).
- **Attack scenario:** Any future XSS (e.g., compromised dependency or unsafe HTML rendering) can read `localStorage.getItem('s7.pulse.session')` and impersonate the user until token expiry (default 7 days) or logout.
- **Impact:** High (full account takeover + access to connected GitHub `repo` + `workflow` operations).
- **Likelihood:** Low–Medium (CSP currently lacks `script-src` directive).
- **Existing mitigations:** React auto-escaping; `auth.code` inserted via `textContent`; server-side `revoked_sessions` on logout; `CSP: frame-ancestors 'none'; object-src 'none'; base-uri 'self'`.
- **Missing mitigations:** `HttpOnly` session cookies instead of Web Storage; strict `script-src` CSP header.
- **Recommended fix:** Add `script-src 'self' https://accounts.google.com` to CSP and migrate bearer tokens to `HttpOnly; Secure; SameSite=Lax` cookies.

### T2 — Broad GitHub OAuth scopes (`repo` + `workflow`) + account re-linking on `connect`
- **Classification:** Security weakness / Potential risk requiring verification
- **Severity:** **High**
- **Evidence:** `EDISem3/cloud/api/index.py:3,82,86` requests `read:user user:email repo workflow`. `EDISem3/cloud/app/services/github_oauth.py:233-244` transfers an existing `github_accounts` binding to `user_id` if the caller proves live GitHub ownership via OAuth/Device Flow.
- **Attack scenario:** If a CodeSentra bearer token is stolen, the attacker can call `PUT /api/github/repos/{owner}/{repo}/file` to push arbitrary code or modify `.github/workflows/*.yml` on **any** repository the victim has write access to, then trigger `POST /run-tests`.
- **Impact:** Critical (arbitrary code push / CI execution in user's GitHub repos).
- **Likelihood:** Low (requires compromised CodeSentra session or GitHub token).
- **Existing mitigations:** Fernet encryption at rest for GitHub tokens; `same_origin` check on Device Flow endpoints; HttpOnly/Secure/SameSite=Strict `__Host-cs-device` cookie; path traversal validation on `PUT /file`; filename regex on `POST /run-tests`.
- **Missing mitigations:** Explicit confirmation step/email notification before transferring a `github_accounts` binding or modifying `.github/workflows/*`; granular GitHub App installation tokens limited to selected repositories instead of classic `repo workflow` OAuth scope.
- **Recommended fix:** Migrate to a GitHub App with per-repository installation permissions and add step-up confirmation for workflow writes.

### T3 — Serverless in-memory rate limiting bypass
- **Classification:** Missing control / Security weakness
- **Severity:** **Medium**
- **Evidence:** `EDISem3/cloud/api/index.py:9-39` stores `_rate_buckets: dict[str, list[float]]` in process memory.
- **Attack scenario:** Across Vercel cold starts / parallel serverless instances, or when spoofing `X-Forwarded-For` behind non-normalizing proxies, brute-force attempts against `/api/auth/login` or `/api/auth/github/device/poll` are not globally throttled.
- **Impact:** Medium (credential stuffing / quota exhaustion).
- **Likelihood:** Medium.
- **Existing mitigations:** Per-instance sliding-window rate limits (10–30 req/min); PBKDF2-SHA256 310,000 iterations (`EDISem3/backend/app/core/security.py:15`).
- **Missing mitigations:** Shared/distributed rate-limit store (Supabase/Upstash Redis) and account-level lockout/backoff; rate limiting on `EDISem3/backend` local server.
- **Recommended fix:** Back rate limits with Upstash Redis / Vercel Firewall rules / Supabase counter table.

### T4 — Default weak `JWT_SECRET` fallback in local backend config
- **Classification:** Security weakness
- **Severity:** **Medium** (Low in production, High if misconfigured locally/self-hosted)
- **Evidence:** `EDISem3/backend/app/core/config.py:41`: `jwt_secret: str = os.getenv("JWT_SECRET", "development-only-change-this-secret")`. Cloud entrypoint (`EDISem3/cloud/api/index.py:4`) enforces `assert len(os.environ['JWT_SECRET']) >= 32`.
- **Attack scenario:** Self-hosted/Docker deployment launched without overriding `JWT_SECRET` uses the publicly known literal string, allowing forged access tokens (`docker-compose.yml:9` also defaults to `change-me-local-dev-secret-at-least-32-chars`).
- **Impact:** High if deployed publicly without overriding.
- **Likelihood:** Low in Vercel (enforced), Medium in self-hosted setups.
- **Existing mitigations:** Vercel cloud entrypoint refuses to start without a >=32-char `JWT_SECRET`; `EDISem3/backend/.env.example` instructs generating a 48-byte random secret.
- **Missing mitigations:** Fail-closed check in `EDISem3/backend/app/core/config.py` / `main.py` when running outside explicit dev/test mode.
- **Recommended fix:** Reject default/known placeholder secrets unless `ENV=development` or `LOCAL_TEST=1`.

### T5 — Snapshot concurrency / single-writer lock on serverless
- **Classification:** Potential risk requiring verification
- **Severity:** **Low–Medium**
- **Evidence:** `EDISem3/cloud/api/index.py:8` uses `asyncio.Lock()` per process; `EDISem3/cloud/store.py:21-28` enforces optimistic concurrency via `codesentra_sync` raising `ConcurrentUpdate` (`409`).
- **Impact:** Failed writes under simultaneous multi-instance updates (safe against silent corruption, degrades UX).
- **Likelihood:** Low–Medium.
- **Existing mitigations:** Optimistic version check in Supabase PostgreSQL + `409 Conflict` response.
- **Missing mitigations:** Automatic client retry with exponential backoff on `409`.
- **Recommended fix:** Add row-level Postgres tables for high-churn entities (`github_tokens`, `projects`, `revoked_sessions`) over time.
