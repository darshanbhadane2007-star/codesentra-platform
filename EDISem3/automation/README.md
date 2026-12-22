# CodeSentra | n8n integration

Scope: darshanbhadane2007-star/AI_CODE_CHANGE_REGRESSION (GitHub repository ID 1465676546), main and deploy/cloud. Do not install this gateway repository-wide for other accounts or repositories. This is independent of user sign-in and does not modify project ownership or application state.

## Phase 1 — verified gateway and durable outbox

- Supabase migration: ../cloud/migrations/003_n8n_integration.sql.
- Edge Function: ../cloud/supabase/functions/codesentra-events/index.ts.
- GitHub webhook destination: https://lljfbdodedqjpnyqdxic.supabase.co/functions/v1/codesentra-events
- The gateway validates HMAC-SHA256 using the original request bytes. A valid ping returns 200. Invalid signatures/repositories return 403. A valid selected event returns 202, duplicate events return 200. Events outside approved branches and actions are ignored.
- Only metadata required for a push or PR is forwarded. No GitHub token, source code, patch, commit message or private user email is forwarded.
- A durable private PostgreSQL queue deduplicates by delivery ID and request body SHA-256. The worker uses leases and three attempts, then dead-letters. The cron job is disabled by the configuration row until explicitly enabled. A forwarded state means n8n returned HTTP 2xx, not that its downstream workflows finished.
- Header token and signing secret live in Supabase Vault. The Edge Function alone uses its built-in server service role. Public client roles cannot call these RPCs. Never provide n8n the service-role key.

## Connecting credentials

Keep the destination in the Edge Function fixed. Use the existing CS-01 webhook https://rdxrusher.app.n8n.cloud/webhook/codesentra-verified-events. Set n8n Header Auth credential header name **x-codesentra-token** and use the value of Vault secret **codesentra_n8n_header_v1** from the Supabase Vault dashboard (not the secret UUID). Do not paste the value in an AI prompt or workflow node. Keep credentials in the provider dashboards. The dispatch secret is used only by the Supabase scheduler and need not be copied.

Set a repo webhook with content type application/json, secret from Vault **codesentra_github_webhook_v1**, and push and pull_request events. Keep SSL verification enabled. Confirm GitHub ping returns HTTP 200. CS-01 must deduplicate durably by deliveryId (not workflow static data under concurrency). Acknowledge only durable acceptance. Publish CS-01 only after its credential and tests are verified. Once the user confirms readiness, enable the scheduler by setting codesentra.automation_config.enabled=true for singleton. Leave it false until then. Disable with enabled=false.

## CS-02/03/04

Existing native GitHub workflow .github/workflows/codesentra-advisor.yml already ranks changes, runs the priority group and all remaining backend tests in an isolated container, measures missed failures and generates codesentra-plan and codesentra-execution artifacts. Do not launch a duplicate execution from a webhook. The exported inactive subworkflow n8n/CS-02-04-ci-evidence.json validates input and gets the actual advisor run for the matching SHA. Import it, then bind a GitHub HTTP Header Auth credential with Authorization: Bearer [fine-grained token scoped to this repository, Actions read only] or short-lived GitHub App token with equivalent permission. Treat no matching run as pending. Recheck via a bounded scheduled job or Wait node until completed. Validate the exact run ID/attempt and fetch its codesentra-execution artifact for counts. No run conclusion alone establishes selected-test recall or coverage. The workflow's JavaScript has local fixture tests; the n8n credential and live workflow execution remain unverified.

## Actual backend API contract

The CI workflow CodeSentra automation contract exports OpenAPI from the real cloud application alongside migrations and the advisor workflow. This is a private GitHub Actions artifact. Use the run artifact, not the SPA fallback at /openapi.json. The existing FastAPI endpoints are user-scoped. Do not send guessed user IDs or reuse user browser sessions in n8n.

POST /api/github/analyze requires a CodeSentra user bearer token and JSON with owner, repo, baseRef, targetRef (all required strings). Use commit SHA refs for stable analysis. It is not an n8n service endpoint. GET /api/github/repos and GET /api/github/status also require the current user's token. POST /api/projects expects name, sourceType, baseRef, targetRef and optionally description, repoUrl, defaultBranch, language, status, filesCount, storagePath and metadata. No caller-set userId. GET /api/projects is owned by the authenticated account. Prefer GitHub Actions evidence for unattended integration instead of bypassing these user-scoped APIs.

## Rollback / operational checks

Set enabled=false to pause forwarding. Do not delete Vault secrets or existing project tables. Query automation_deliveries by state and count; never select decrypted secrets into chat. Replaying dead letters requires reviewing the event and confirming durable dedupe downstream before resetting state and attempts. Capture provider responses using status codes only. Keep the deployment gate disabled until end-to-end GitHub -> gateway -> CS-01 -> CI evidence passes. AI provider credentials, Checks write permission, notification destinations, retraining, external repository support and dashboard reporting are separate modules.
