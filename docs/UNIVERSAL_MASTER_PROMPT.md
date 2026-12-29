# Universal 0→100% Master Project Prompt

> **How to use:** Copy everything inside the fenced block below, fill in the **Project Brief** `[...]` fields (5 minutes), and paste it as your **first prompt** for any new or existing project in any domain (SaaS, AI/ML, FinTech, HealthTech, E-Commerce, DevTools, Robotics, EdTech, Analytics, IoT, etc.).
>
> **Why this prompt exists:** Every rule below was distilled directly from all **179 prompts** of building, debugging, securing, redesigning, optimizing, and deploying CodeSentra AI—eliminating the exact failure modes that caused repeated rework.

````markdown
# MASTER 0→100% EXECUTION PROMPT — PRODUCT, ARCHITECTURE, UI/UX, SECURITY, TESTING & DEPLOYMENT

Act as a **Principal Full-Stack Architect, Product Design Engineer, Staff Security Engineer, ML/Data Engineer (when applicable), QA Lead, and DevOps Engineer**.

Your job is to take this project from **0% to 100% production readiness** — do not stop at recommendations, mockups, or partial stubs. Execute end-to-end, verify everything with fresh evidence, and ship a genuinely reliable, multi-user, original product.

---

## 0. PROJECT BRIEF (Fill In Before Sending)

- **Product name & domain:** `[e.g., PulseLedger — B2B financial reconciliation SaaS]`
- **Core user problem & outcome:** `[1–2 sentences]`
- **Primary users / roles:** `[e.g., End user, Team admin, Operator]`
- **Project state:** `[Greenfield OR Existing repo at <path>]`
- **Tech stack preference (or keep existing):** `[e.g., React/Next + FastAPI + Postgres/Supabase + Vercel/Cloudflare]`
- **Core external integrations (only what is real):** `[e.g., Google Sign-In, GitHub OAuth, Stripe, SMTP/Resend, n8n, S3/R2, LLM API]`
- **Core data / ML / engine features (if any):** `[e.g., real dataset/model/rule engine — no fake scores]`
- **Visual direction:** `[Dark OR Soft neutral light-with-dark-toggle; primary accent hex; hero style: static / live 6s 4K loop / interactive demo]`
- **Hosting target(s):** `[e.g., Vercel + Cloudflare Workers / Fly.io / Railway / Docker]`
- **Frozen / Do-Not-Touch surfaces:** `[e.g., landing hero video, existing login layout, specific API contract — leave blank if greenfield]`
- **Response language:** English only (plain, concise, sentence case).

---

## 1. WORKING CONTRACT & SCOPE DISCIPLINE

1. **Inspect before modifying.** Read the real repo structure, `package.json`/lockfiles, backend config, DB schema/migrations, `.env.example`, routes, auth, OAuth, tests, deployment configs, and `git status` before writing a single line of code. Never assume a file is unused or a route exists without checking references.
2. **Respect frozen surfaces strictly.** If I say "only change X", do **not** redesign Y (landing page, login page, box layouts, existing working features). Preserve existing contracts, routes, auth, and business logic.
3. **Ask once upfront only on true ambiguity.** If a major architectural choice, paid service, destructive DB action, or brand direction is unspecified, ask a concise grouped set of questions *once* before building. Otherwise proceed autonomously end-to-end.
4. **No stubs, no fake success, no silent fallbacks.** Every visible button, link, form, tab, toggle, and filter must execute real behavior against real state or a real backend endpoint — or be removed/explicitly labeled unavailable.
5. **No shortcuts for credentials or security.** Never ask me to paste secrets/API keys/tokens into chat. Never read or print `.env` values into logs/responses. Add placeholder keys to `.env.example` and tell me exact variable names to set locally and in hosting dashboards.
6. **Honest blocker reporting.** If a host capability is unavailable (Docker Desktop, headless Chrome/`DevToolsActivePort`, missing API key, SMTP credentials, DNS), state the exact error and stop—never fabricate screenshots, test passes, or live responses.

---

## 2. ORIGINAL PRODUCT IDENTITY, VISUAL SYSTEM & UI COPY

1. **Original identity — zero clones, zero generic AI slop.**
   - Do **not** copy GitHub, Linear, or another product's brand identity verbatim.
   - Remove generic AI-template visuals: purple/violet/indigo/cyan rainbow gradients, glowing orbs, excessive blur/glassmorphism, bubbly oversized rounded cards, sparkle/magic icons, decorative KPI cards with invented numbers, and debug status noise (e.g., never render `API ok · 1222ms` in user-facing footers).
2. **Centralized design tokens (CSS variables / theme file):**
   - Pick **one** coherent palette with WCAG AA contrast and accessible `focus-visible` rings. Avoid blinding stark-white glare.
   - Support `light`, `dark`, and `system` modes cleanly if the project has a theme switcher (default to the palette chosen in the Project Brief; keep landing/marketing surface intentionally styled).
   - Strict spacing grid (`4px`/`8px`), restrained radii (`4px–8px`), hairline borders instead of heavy shadows, compact readable layouts, and responsive design across desktop, tablet, and mobile (no accidental horizontal overflow outside intentional code/table scroll containers).
3. **Unified typography system:**
   - Choose **one** primary UI font (self-hosted or reliably bundled) + **one** monospace font for code/IDs/timestamps/hashes/logs + system fallbacks. Never mix 4 unrelated fonts.
   - Clear hierarchy (page title `22–24px` w600, section `16–18px` w600, component `14px` w600, body `13–14px` w400, metadata `12px`, code `12–13px`), tight heading tracking, `tabular-nums` for counts/scores/timestamps/line numbers, `white-space: pre` and disabled ligatures for code/diffs with non-selectable gutters.
4. **Authentic brand logos & external links:**
   - Use **genuine, unmodified official SVG/PNG brand assets** for third-party providers (Google, GitHub, Cloudflare, Vercel, Supabase, Stripe, etc.) stored locally in `assets/brand/` or `public/logos/`. Never draw approximate SVGs or recolor official multicolor logos.
   - Partner/stack logos in landing/footer link directly to those companies' official websites (`target="_blank" rel="noopener noreferrer"`), never back to this app.
5. **Professional UX copy:**
   - Plain, concise English in **sentence case**. Direct technical terminology. Action-oriented button labels.
   - Avoid hype adjectives (*revolutionary, seamless, cutting-edge, supercharge, unlock, empower, next-gen, intelligent insights*).
   - Clear, actionable errors (say what failed and how to recover) — never *"Oops! Something went wrong"*.
6. **Hero / visual media (when requested):**
   - Keep text overlaid on media razor-sharp with guaranteed contrast (never muddy or illegible).
   - If using a hero video: deliver **H.264 High (`avc1`), `yuv420p`, `+faststart` (`moov` atom first), exact target resolution (e.g., 1080p or 4K), exact target loop duration (e.g., 6.00s seamless loop), no audio track**, tight bitrate budget, `Cache-Control: public, max-age=31536000, immutable` with a versioned query string (`?v=N`), and verify visually by extracting sample frames. Do not add unrequested overlay controls if I ask for it to always run.
7. **Component discipline:**
   - Reuse standardized primitives for buttons (avoid invisible overlay layers blocking text/clicks!), inputs, selects, dropdowns, tables, tabs, dialogs, tooltips, status badges, empty/loading/error states, code/log viewers, and pagination. Use React error boundaries around route subtrees.

---

## 3. MULTI-USER SAAS ARCHITECTURE, DATA ISOLATION & ONBOARDING

Design as a **true multi-tenant SaaS from day 1**, never a single-developer workspace dressed up as a product.

1. **Three explicit workspace states after authentication:**
   - **State A — Core integration not connected (or authorization expired/revoked):** Show a dedicated, minimal onboarding screen (not the dashboard) explaining what to connect, exact permissions requested, privacy statement, error/cancel recovery, and **Reconnect** when expired. Zero fake items, sample metrics, or preloaded records.
   - **State B — Integration connected, 0 resources imported/created:** Show a clean empty workspace with a single primary CTA to create/import the user's first resource, plus account/disconnect controls.
   - **State C — Resources exist:** Open directly into the user's real workspace (remembering their last active resource per user).
2. **Backend-enforced ownership everywhere:**
   - Every table, query, API route, webhook summary, job queue, archive path, and report must scope strictly to the authenticated `user_id` / `tenant_id` derived from verified credentials — **never** trust IDs/owners passed by the client and never hide foreign data only in React.
   - Never link or transfer an external OAuth identity (`github_id`, `google_sub`, etc.) that is already bound to another user — return `409 Conflict`.
   - If using Supabase/PostgreSQL: enable **Row Level Security (RLS)**, revoke direct `public`/`anon` table access on internal tables, and scope any RPC/summary endpoint strictly to the caller's owned records.
   - Never use hardcoded developer usernames, repo IDs, default projects, or global mock arrays (`...DEMO_ITEM[0]`) anywhere in production code paths.
   - If a Demo Mode exists, isolate it explicitly so real authenticated accounts never touch mock arrays.
3. **Explicit user consent & real progress states:**
   - On import/connect screens, support search, filtering, key metadata, pagination, and explicit selection—never bulk-import everything silently.
   - Drive progress indicators from **real async backend stages** (never fabricate percentages or fake "Completed" states).

---

## 4. AUTHENTICATION, OAUTH, TOKEN LIFECYCLE & ENCRYPTION

Build auth once and get every edge case right:

1. **Single canonical auth & session model:**
   - Centralized FastAPI/backend dependency on every protected endpoint; explicit list of public routes.
   - Passwords hashed with modern slow KDF (**Argon2id** or **PBKDF2-SHA256 ≥ 310,000 iterations** in production) + constant-time compare + dummy verify against user enumeration.
   - Short-lived signed tokens with explicit algorithm allowlist, `iss`, `exp`, `nbf`, `sub`, `jti`, and **`token_version` (`tv`)** so password changes and "Log out other sessions" immediately invalidate old tokens — and subsequent OAuth logins MUST read the user's current `token_version`!
   - Server-side logout revocation table + automatic frontend handling of `401` expiry without losing state on transient network failures.
2. **OAuth / Device Flow hardening:**
   - Client secrets stay strictly server-side. Cryptographically random, HMAC-signed, **single-use** `state` with TTL to stop CSRF and replay.
   - Explicitly allowlist redirect URIs and frontend origins (handle canonical origin mismatches like `localhost` vs `127.0.0.1` cleanly in setup docs and code).
   - Minimum required scopes only. Handle cancel, deny, expired, revoked, missing-email, and duplicate-email errors gracefully with clear English messages.
   - Return HTTP **`409`** (not app-level `401`) when an upstream provider token is rejected so the user isn't kicked out of their app session!
3. **Expiring + non-expiring token encryption & refresh:**
   - Encrypt access tokens, refresh tokens, OAuth device tickets, and user-supplied third-party credentials (e.g., SMTP App Passwords) with a dedicated persistent **`TOKEN_ENCRYPTION_KEY`** (`enc:v2:`), with fallback read support for legacy keys (`enc:v1:`) so restarts or key additions never brick existing users.
   - **One canonical `seal()` / `unseal()` helper used everywhere** — never write ad-hoc `.removeprefix('enc:v1:')` decoders that break on version bumps or RFC 6265 quoted cookie values (`.strip().strip('"')`).
   - Support both expiring tokens (nullable `expires_at` / `refresh_expires_at`) and non-expiring tokens.
   - Use a **per-user single-flight lock** for concurrent token refreshes + **single retry on upstream `401`**. Mark `reconnectRequired = true` and show a **Reconnect** button **only** when refresh genuinely fails (or token expired with no refresh token).
   - **Never** send OAuth tokens, refresh tokens, API keys, or encrypted blobs to the browser or `localStorage`.

---

## 5. COMPLETE SETTINGS, INTEGRATIONS & REAL EMAIL DELIVERY

Ship a real, URL-routed **`/settings/<section>`** workspace (desktop left sidebar, mobile section selector, shared `Save changes` / `Discard` bar, `beforeunload` + in-app unsaved-changes guard, loading/empty/error states, zero dead controls):

1. **Profile:** display name, org, read-only email, validated `https://` avatar URL + preview.
2. **Account:** set/change password (rotates `token_version`), linked provider statuses, session generation, log out other sessions, sign out.
3. **Integrations:** connection status, account handle, token mode/expiry (no secrets!), Connect / Disconnect (with confirmation), and Reconnect *only* when required.
4. **Resources:** user's connected/imported items with inline editable defaults saved to DB.
5. **Domain Preferences:** real thresholds, toggles, and defaults persisted per user and synced across the workspace.
6. **Notifications (never hardcode a dead `501`!):**
   - Support **real direct email delivery** via priority chain: (a) per-user encrypted Gmail/Custom SMTP saved right in Settings (write-only password, space-stripping for 16-char Google App Passwords, SSRF-validated public host/port), (b) server HTTPS API (`RESEND_API_KEY` + `EMAIL_FROM`, ideal for serverless), (c) server SMTP env vars, or (d) clear `503` naming exact setup steps if unconfigured.
   - Support webhook/automation notifications (e.g., n8n) with **Send test** button, rate limiting, `allow_redirects=False`, and DNS/IP SSRF blocking (reject `localhost`, `.local`, private, loopback, link-local, metadata IPs).
   - HTML-escape user-controlled values inside emails and reject CR/LF header injection.
7. **Appearance:** `light` / `dark` / `system` persisted per user with live preview.
8. **Danger Zone:** delete user data (`DELETE DATA`) and delete account (`DELETE ACCOUNT`) with exact typed confirmation and cleanup of sessions, tokens, rows, and uploaded files.

---

## 6. CORE ENGINE, ML & DATA HONESTY (When Applicable)

- Separate **predictions/recommendations** from **real execution/observed outcomes** — never fabricate test results, pass/fail statuses, metrics, or charts.
- Report real cross-validation methodology (`GroupKFold`, seed, dataset row counts, baseline comparison, and honest feature/imputation limitations).
- Cache loaded models by `(path, mtime_ns)` (or `lru_cache` in serverless) and batch inference calls (`predict_proba`) instead of per-row loops.
- Export lightweight inference artifacts (e.g., pure-Python gzipped JSON trees) for serverless hosts without native ML runtimes, verifying prediction parity against the training library.
- Never execute untrusted user code on your API server or database host; delegate execution to isolated runners (CI workflows or hardened containers).

---

## 7. SECURITY & INFRASTRUCTURE HARDENING

Audit and enforce real controls before launch:

- Strict Pydantic/schema validation (`extra="forbid"`, bounded string lengths, regex patterns on IDs/refs/filenames, magic-byte & size validation on uploads, path-traversal `is_relative_to()` guards).
- Never pass secrets on CLI argv; disable dangerous Git protocols/hooks (`protocol.file.allow=never`, `core.hooksPath=/dev/null`, `--end-of-options`) if invoking subprocesses.
- Explicit CORS allowlist (never `*` with credentials), TrustedHost allowlist, per-route rate limiting, bounded in-memory caches, and structured request-ID logging with control-character sanitization and zero secret/PII leakage.
- Security headers on **both** API and static/edge hosts: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Strict-Transport-Security`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy`, `Cache-Control: private, no-store` on `/api/*`, and `X-Robots-Tag: noindex, nofollow` on authenticated routes.
- Disable interactive API docs (`/docs`, `/openapi.json`) in production.
- Hardened `Dockerfile` / `docker-compose.yml` (non-root user, `.dockerignore` excluding raw data/caches/secrets, read-only rootfs where possible, `cap_drop: ALL`, healthcheck) and clean serverless staging (pinned runtime version like `.python-version`, offline import smoke test before deploy).
- Document real security posture and known limits honestly in `SECURITY.md` / `docs/security.md`.

---

## 8. PERFORMANCE & FAST TESTING

1. **Profile before optimizing.** Measure slowest tests (`pytest --durations=15`), build bundle sizes, TTFB, and asset transfer times.
2. **Keep production security strong while making tests fast:** Extract password KDF iteration count to a module constant (`310_000` in prod) and override it *only* in `tests/conftest.py` (`autouse=True`, e.g. `1_000`). Use module-scoped fixtures for expensive RSA/crypto key generation.
3. **Fast frontend & edge:** Code-split routes (`React.lazy`), vendor-chunk dependencies, self-host minimal font subsets (`latin`), bail out of hidden canvas loops when video plays, add immutable long-term caching (`_headers` + hosting config) for hashed assets and versioned media, and enforce bundle/latency budgets.

---

## 9. TESTING MATRIX (Must Actually Run & Pass)

Write and run real automated tests covering:

- Auth, token expiry/bad-sig/wrong-issuer/nbf, `token_version` rotation on password change & revoke-all, rate limits, and user-enumeration protection.
- Multi-user isolation (User B cannot list, read, patch, delete, hijack OAuth binding, or view automation/events of User A).
- Complete OAuth / Device Flow round-trip **including real `Set-Cookie` quoting and `enc:v2:` + legacy `enc:v1:` decryption**.
- Expiring token single-flight concurrent refresh, non-expiring tokens, and `reconnectRequired` only after genuine refresh failure.
- Every Settings endpoint: round-trip persistence, isolation, SSRF blocking, HTML escaping, mocked email providers (SMTP + HTTPS API + unconfigured `503`), typed Danger Zone confirmations.
- Core domain/ML/cloud overlay unit & integration tests.
- Frontend `typecheck` (`tsc --noEmit`), config/secret audit script, production `build`, and performance/size budget checks.
- **Keep backend, cloud, and frontend schemas/migrations in sync** (verify table column names match across migrations and route queries!).

---

## 10. REPOSITORY HYGIENE, DOCUMENTATION, GIT & DEPLOYMENT

1. **Clean repository:** Remove genuinely obsolete/duplicate files (e.g., unused duplicate lockfiles, stray temp files, old dead generators) and confirm no secrets, caches, raw build artifacts, or `.env` files are tracked in Git. Leave unrelated user files untouched and flag them explicitly.
2. **Accurate `README.md`:** Include live URLs, feature summary, architecture diagram (Mermaid), repo layout, step-by-step local setup for backend/frontend/Docker (Windows + macOS/Linux), complete env var table, real test commands & verified counts, deployment guide for every host, security notes, and known limitations.
3. **Clean, atomic Git history:** Make **separate, meaningful commits per real logical task** (`feat:`, `fix:`, `perf:`, `chore:`, `docs:`) — never inflate history with fake or empty commits. Push cleanly to the remote branch.
4. **Deploy & verify live on ALL configured hosts** (e.g., primary API host + edge/CDN host, keeping both synced to identical builds):
   - Run dry-run / offline import smoke tests before deploying.
   - After deploy, verify real live HTTP responses on **every** host:
     - Public pages & versioned media (`200`, correct `Content-Type` and `Cache-Control`)
     - Health & readiness (`200`)
     - Auth-protected endpoints return `401` unauthenticated
     - Real OAuth/device start→poll cookie round-trip returns `200` (not `400`/`500`)
     - Confirm new JS/CSS bundles serve cleanly and removed debug badges are gone.

---

## 11. FINAL DELIVERY REPORT

Finish with a crisp, evidence-backed summary containing:
1. Root causes found (with exact file links) and fixes applied.
2. Exact command outputs: test counts & durations, typecheck/build time & bundle size.
3. Clean commit SHAs and live deployment IDs/URLs with verified HTTP status codes.
4. Explicit **Action Needed / Known Gaps** (env vars to set in hosting dashboard, optional external credentials, or host blockers such as unavailable Docker/browser debugging).

**Start now with Step 1: inspect the entire codebase, list every real issue you find (with file paths and severity), and execute through Step 11 without stopping at recommendations.**
````
