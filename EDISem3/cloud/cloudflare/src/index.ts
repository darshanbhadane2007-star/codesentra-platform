interface HealthProbeSnapshot {
  ok: boolean;
  status: number | null;
  latencyMs: number;
  checkedAt: string;
  error?: string;
}

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Content-Security-Policy":
    "script-src 'self' https://accounts.google.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
};

const HEALTH_CACHE_KEY = "health:latest";
const RATE_LIMIT_WINDOW_SEC = 60;
const RATE_LIMIT_MAX_REQUESTS = 30;
const THROTTLED_PREFIXES = [
  "/api/auth/login",
  "/api/auth/signup",
  "/api/auth/register",
  "/api/auth/google",
  "/api/auth/github/device",
];

function jsonResponse(body: unknown, status: number, requestId: string, extra?: Record<string, string>): Response {
  const headers = new Headers({
    ...SECURITY_HEADERS,
    "Content-Type": "application/json",
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Request-ID": requestId,
    ...extra,
  });
  return new Response(JSON.stringify(body), { status, headers });
}

function withSecurityHeaders(response: Response, requestId: string): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(key)) headers.set(key, value);
  }
  headers.set("X-Request-ID", requestId);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function isThrottledPath(pathname: string, method: string): boolean {
  if (method !== "POST") return false;
  return THROTTLED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/**
 * Best-effort edge throttling using Workers KV (eventually consistent).
 * Complements backend rate limiting; never relied on as the sole security boundary.
 */
async function checkAuthThrottle(
  kv: KVNamespace,
  request: Request,
  pathname: string,
): Promise<{ allowed: boolean; retryAfter: number }> {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const bucket = Math.floor(Date.now() / (RATE_LIMIT_WINDOW_SEC * 1000));
  const key = `rl:${ip}:${bucket}:${pathname.slice(0, 48)}`;

  try {
    const raw = await kv.get(key);
    const count = raw ? Number.parseInt(raw, 10) || 0 : 0;
    if (count >= RATE_LIMIT_MAX_REQUESTS) {
      return { allowed: false, retryAfter: RATE_LIMIT_WINDOW_SEC };
    }
    await kv.put(key, String(count + 1), { expirationTtl: RATE_LIMIT_WINDOW_SEC * 2 });
    return { allowed: true, retryAfter: 0 };
  } catch (err) {
    console.error(
      JSON.stringify({
        event: "kv_throttle_error",
        error: err instanceof Error ? err.message : "kv_error",
      }),
    );
    return { allowed: true, retryAfter: 0 };
  }
}

async function probeOriginHealth(env: Env): Promise<HealthProbeSnapshot> {
  const started = Date.now();
  const checkedAt = new Date().toISOString();
  try {
    const res = await fetch(new URL("/api/health", env.API_ORIGIN).toString(), {
      method: "GET",
      signal: AbortSignal.timeout(5000),
      headers: { "User-Agent": "codesentra-edge-probe/1.0" },
    });
    const snapshot: HealthProbeSnapshot = {
      ok: res.ok,
      status: res.status,
      latencyMs: Date.now() - started,
      checkedAt,
    };
    await env.CODESENTRA_EDGE_KV.put(HEALTH_CACHE_KEY, JSON.stringify(snapshot), {
      expirationTtl: 3600,
    });
    return snapshot;
  } catch (err) {
    const snapshot: HealthProbeSnapshot = {
      ok: false,
      status: null,
      latencyMs: Date.now() - started,
      checkedAt,
      error: err instanceof Error ? err.message : "probe_failed",
    };
    try {
      await env.CODESENTRA_EDGE_KV.put(HEALTH_CACHE_KEY, JSON.stringify(snapshot), {
        expirationTtl: 3600,
      });
    } catch {
      // ignore KV write failure during outage logging
    }
    return snapshot;
  }
}

const REQUEST_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const incomingRid = request.headers.get("X-Request-ID") || "";
    const requestId = REQUEST_ID_RE.test(incomingRid) ? incomingRid : crypto.randomUUID();
    const incomingUrl = new URL(request.url);

    if (incomingUrl.pathname === "/api/edge/info" && request.method === "GET") {
      let lastProbe: HealthProbeSnapshot | null = null;
      try {
        lastProbe = await env.CODESENTRA_EDGE_KV.get<HealthProbeSnapshot>(HEALTH_CACHE_KEY, "json");
      } catch (err) {
        console.error(
          JSON.stringify({
            event: "edge_info_kv_read_failed",
            requestId,
            error: err instanceof Error ? err.message : "kv_error",
          }),
        );
      }
      const cf = request.cf as { colo?: string; country?: string } | undefined;
      const publicProbe = lastProbe
        ? {
            ok: lastProbe.ok,
            status: lastProbe.status,
            latencyMs: lastProbe.latencyMs,
            checkedAt: lastProbe.checkedAt,
          }
        : null;
      return jsonResponse(
        {
          service: "codesentra-edge",
          placement: "smart",
          colo: cf?.colo ?? null,
          country: cf?.country ?? null,
          kvBound: true,
          cronSchedule: "*/15 * * * *",
          lastProbe: publicProbe,
          requestId,
        },
        200,
        requestId,
      );
    }

    if (incomingUrl.pathname.startsWith("/api/")) {
      if (isThrottledPath(incomingUrl.pathname, request.method)) {
        const throttle = await checkAuthThrottle(env.CODESENTRA_EDGE_KV, request, incomingUrl.pathname);
        if (!throttle.allowed) {
          console.log(
            JSON.stringify({
              event: "edge_auth_rate_limited",
              requestId,
              path: incomingUrl.pathname,
            }),
          );
          return jsonResponse(
            { detail: "Too many authentication requests. Please retry shortly.", requestId },
            429,
            requestId,
            { "Retry-After": String(throttle.retryAfter) },
          );
        }
      }

      const targetUrl = new URL(incomingUrl.pathname + incomingUrl.search, env.API_ORIGIN);
      const upstreamHeaders = new Headers(request.headers);
      upstreamHeaders.set("X-Request-ID", requestId);
      upstreamHeaders.set("X-Forwarded-Host", incomingUrl.host);
      upstreamHeaders.set("X-Forwarded-Proto", incomingUrl.protocol.replace(":", ""));
      upstreamHeaders.delete("host");

      try {
        const upstreamRes = await fetch(targetUrl.toString(), {
          method: request.method,
          headers: upstreamHeaders,
          body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
          redirect: "manual",
          signal: AbortSignal.timeout(25000),
        });
        const resHeaders = new Headers(upstreamRes.headers);
        for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
          if (!resHeaders.has(key)) resHeaders.set(key, value);
        }
        resHeaders.set("Cache-Control", "private, no-store");
        resHeaders.set("X-Robots-Tag", "noindex, nofollow");
        resHeaders.set("X-Request-ID", requestId);
        return new Response(upstreamRes.body, {
          status: upstreamRes.status,
          statusText: upstreamRes.statusText,
          headers: resHeaders,
        });
      } catch (err) {
        const isTimeout = err instanceof DOMException && (err.name === "TimeoutError" || err.name === "AbortError");
        console.error(
          JSON.stringify({
            event: isTimeout ? "api_proxy_timeout" : "api_proxy_failed",
            requestId,
            path: incomingUrl.pathname,
            error: err instanceof Error ? err.message : "upstream_error",
          }),
        );
        return jsonResponse(
          {
            detail: isTimeout
              ? "Upstream API timed out. Please retry."
              : "Upstream API unavailable. Please retry.",
            requestId,
          },
          isTimeout ? 504 : 502,
          requestId,
        );
      }
    }

    const assetResponse = await env.ASSETS.fetch(request);
    return withSecurityHeaders(assetResponse, requestId);
  },

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      probeOriginHealth(env).then((snapshot) => {
        console.log(
          JSON.stringify({
            event: "scheduled_health_probe",
            cron: controller.cron,
            ok: snapshot.ok,
            status: snapshot.status,
            latencyMs: snapshot.latencyMs,
            error: snapshot.error ?? null,
          }),
        );
      }),
    );
  },
} satisfies ExportedHandler<Env>;
