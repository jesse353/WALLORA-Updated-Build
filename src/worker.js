const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store"
};

function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/_cloudflare-health") {
      return json(200, {
        ok: true,
        service: "WALLORA Cloudflare edge",
        apiMode: "vercel-bridge",
        checkedAt: new Date().toISOString()
      });
    }

    // Safe readiness check: confirms the private R2 bucket binding exists
    // without exposing bucket contents, credentials, or object names.
    if (url.pathname === "/media/_health") {
      return json(env.WALLORA_MEDIA ? 200 : 503, {
        ok: !!env.WALLORA_MEDIA,
        service: "WALLORA media storage",
        storage: env.WALLORA_MEDIA ? "r2-bound" : "not-configured"
      });
    }

    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      const configuredOrigin = String(env.WALLORA_API_ORIGIN || "").trim();
      let upstream;
      try {
        upstream = new URL(configuredOrigin);
      } catch {
        return json(503, { error: "WALLORA API origin is not configured." });
      }

      // Only permit a fixed HTTPS origin. Incoming paths and query strings are
      // preserved, but callers cannot use this Worker as an arbitrary proxy.
      if (upstream.protocol !== "https:" || upstream.username || upstream.password) {
        return json(503, { error: "WALLORA API origin configuration is invalid." });
      }

      const target = new URL(url.pathname + url.search, upstream.origin);
      const headers = new Headers(request.headers);
      headers.delete("host");
      headers.delete("cf-connecting-ip");
      headers.delete("x-forwarded-for");
      headers.delete("x-real-ip");

      // Cloudflare supplies this header at the edge. Forward only that value
      // so the existing Vercel wallet rate limiter sees the visitor IP rather
      // than treating every request as the same proxy connection.
      const clientIp = request.headers.get("cf-connecting-ip");
      if (clientIp) headers.set("x-forwarded-for", clientIp);

      try {
        const response = await fetch(target, {
          method: request.method,
          headers,
          body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
          redirect: "manual"
        });
        // Preserve upstream cache headers: wallet-auth and creator endpoints
        // already return no-store, while public market/calendar routes set
        // their own short-lived caching policy.
        return new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers: response.headers
        });
      } catch {
        return json(502, { error: "WALLORA API upstream is temporarily unavailable." });
      }
    }

    return env.ASSETS.fetch(request);
  }
};
