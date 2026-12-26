export interface Env {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
  API_ORIGIN: string;
}

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy":
    "script-src 'self' https://accounts.google.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
};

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

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const requestId = request.headers.get("X-Request-ID") || crypto.randomUUID();
    const incomingUrl = new URL(request.url);

    if (incomingUrl.pathname.startsWith("/api/")) {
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
        });
        const resHeaders = new Headers(upstreamRes.headers);
        resHeaders.set("Cache-Control", "private, no-store");
        resHeaders.set("X-Robots-Tag", "noindex, nofollow");
        resHeaders.set("X-Request-ID", requestId);
        return new Response(upstreamRes.body, {
          status: upstreamRes.status,
          statusText: upstreamRes.statusText,
          headers: resHeaders,
        });
      } catch (err) {
        console.error(
          JSON.stringify({
            level: "error",
            event: "api_proxy_failed",
            requestId,
            path: incomingUrl.pathname,
            error: err instanceof Error ? err.message : "upstream_error",
          }),
        );
        return new Response(
          JSON.stringify({ detail: "Upstream API unavailable. Please retry.", requestId }),
          {
            status: 502,
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "private, no-store",
              "X-Request-ID": requestId,
            },
          },
        );
      }
    }

    const assetResponse = await env.ASSETS.fetch(request);
    return withSecurityHeaders(assetResponse, requestId);
  },
};
