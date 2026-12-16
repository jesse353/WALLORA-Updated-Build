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

      try {
        const response = await fetch(target, {
          method: request.method,
          headers,
          body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
          redirect: "manual",
          cache: "no-store"
        });
        const responseHeaders = new Headers(response.headers);
        responseHeaders.set("cache-control", "no-store");
        return new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers: responseHeaders
        });
      } catch {
        return json(502, { error: "WALLORA API upstream is temporarily unavailable." });
      }
    }

    return env.ASSETS.fetch(request);
  }
};
