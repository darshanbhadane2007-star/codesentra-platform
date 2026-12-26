# CodeSentra on Cloudflare Workers (Static Assets + Edge API Proxy)

Serves the built React SPA (`EDISem3/frontend/dist`) globally from Cloudflare Workers Static Assets with SPA routing fallback and streams `/api/*` requests to the Python FastAPI backend (`API_ORIGIN`).

## Features
- **Static edge delivery:** Instant SPA delivery from Cloudflare's global edge (`not_found_handling: "single-page-application"`).
- **Streaming API proxy:** Forwards `/api/*` requests without buffering bodies, preserving auth headers and `X-Request-ID`.
- **Observability:** Workers Logs and Traces enabled in `wrangler.jsonc`.
- **Security headers:** Applies `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and `Content-Security-Policy` to HTML/assets and `no-store` to `/api/*`.

## Deploy Steps (PowerShell)

```powershell
# 1. Build the frontend
npm run build --prefix EDISem3/frontend

# 2. Authenticate once with Cloudflare
cd EDISem3/cloud/cloudflare
npx wrangler login

# 3. Run locally (optional)
npx wrangler dev

# 4. Deploy to Cloudflare Workers
npx wrangler deploy
```

> Note: Keep `API_ORIGIN` pointing at your live FastAPI host (defaults to `https://codesentra-darshan.vercel.app`). Never commit API tokens or secrets to `wrangler.jsonc`.
