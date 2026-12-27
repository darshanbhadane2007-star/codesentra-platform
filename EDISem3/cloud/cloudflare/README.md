# CodeSentra on Cloudflare Workers

Serves the built React SPA (`EDISem3/frontend/dist`) globally from Cloudflare Workers Static Assets with SPA routing fallback, Smart Placement, Workers KV edge state, a scheduled origin health probe, and a streaming `/api/*` proxy to the Python FastAPI backend (`API_ORIGIN`).

## Active Cloudflare Services

| Service | Status | Purpose |
| --- | --- | --- |
| **Workers + Static Assets** | Live | Global edge SPA delivery (`not_found_handling: "single-page-application"`) |
| **Global CDN / Universal SSL / Baseline DDoS** | Live | Automatic on `*.workers.dev` |
| **Smart Placement** | Live | Routes Worker execution closer to `API_ORIGIN` (`bom1`) |
| **Workers Logs & Traces** | Live | Structured JSON logs (`head_sampling_rate: 1`) and traces (`0.1`) |
| **Workers KV (`CODESENTRA_EDGE_KV`)** | Live | Stores latest Cron health probe snapshot and best-effort auth throttling |
| **Cron Trigger (`*/15 * * * *`)** | Live | Probes `${API_ORIGIN}/api/health` every 15 minutes and logs latency |
| **Edge Status Endpoint (`GET /api/edge/info`)** | Live | Returns edge colo, country, placement, KV probe snapshot, and `X-Request-ID` |
| **Security Headers** | Live | `nosniff`, `DENY`, `strict-origin-when-cross-origin`, `Permissions-Policy`, HSTS, CSP |

## Not Enabled (and Why)

| Service | Reason |
| --- | --- |
| **D1** | Redundant with Supabase Postgres (`darshan-project-services`) |
| **Queues / Workflows** | Redundant with n8n Cloud workflows unless edge-native retries are needed |
| **R2** | No large artifact bucket requirement yet (can be added if storing archive exports) |
| **Workers AI** | Model ID/budget not configured yet; requires authenticated endpoint before enabling |
| **Turnstile** | Requires creating a Turnstile widget site key and `wrangler secret put` secret key |
| **DNS, WAF Custom Rules, Load Balancing, Bot Management, Email Routing, Cloudflare One / Access / SASE, Magic Transit, CASB, DLP, Browser Isolation, Spectrum, Network Interconnect** | Requires a custom domain or paid/Enterprise plan (not available on free `*.workers.dev`) |

> Note: KV-based throttling on `POST /api/auth/*` is eventually consistent (best-effort edge protection) and complements backend rate limiting. Never commit tokens or secrets to `wrangler.jsonc`.

## Local & Deploy Commands (PowerShell)

```powershell
# 1. Build frontend
npm run build --prefix EDISem3/frontend

# 2. Generate binding types after wrangler.jsonc changes
cd EDISem3/cloud/cloudflare
npx wrangler types

# 3. Run locally
npx wrangler dev

# 4. Deploy to Cloudflare Workers
npx wrangler deploy
```

> Google Login note: add `https://codesentra-edge.darshanbhadane2007.workers.dev` under **Authorized JavaScript origins** in Google Cloud Console for OAuth sign-in on the `workers.dev` hostname.
