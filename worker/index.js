const VERCEL_ORIGIN = "https://wallora-pink.vercel.app";

export default {
  async fetch(request, env) {
    const incomingUrl = new URL(request.url);

    // Temporary compatibility bridge: keep every existing API route on the
    // currently working Vercel backend while Cloudflare serves the frontend.
    // This preserves Firebase Admin behavior until each API is ported and tested.
    if (incomingUrl.pathname.startsWith("/api/")) {
      const upstreamUrl = new URL(incomingUrl.pathname + incomingUrl.search, VERCEL_ORIGIN);
      const headers = new Headers(request.headers);

      // Preserve the browser's original Cloudflare hostname for the existing
      // origin allowlist checks. Use Cloudflare's connecting IP, not a
      // client-supplied forwarded-for value, for backend rate limiting.
      headers.set("x-forwarded-host", incomingUrl.host);
      headers.set("x-forwarded-proto", incomingUrl.protocol.slice(0, -1));
      const clientIp = request.headers.get("cf-connecting-ip");
      if (clientIp) headers.set("x-forwarded-for", clientIp);

      const init = {
        method: request.method,
        headers,
        redirect: "manual"
      };
      if (request.method !== "GET" && request.method !== "HEAD") {
        init.body = request.body;
      }

      return fetch(new Request(upstreamUrl.toString(), init));
    }

    // All non-API requests are served from the repository's static frontend.
    return env.ASSETS.fetch(request);
  }
};
