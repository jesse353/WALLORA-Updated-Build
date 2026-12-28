import { handlePokemonMarket } from "./pokemon-market.js";
import { handleCreator } from "./creator-worker.js";
import { handleWalletAuth } from "./wallet-auth-worker.js";
import { handleCoinGecko } from "./coingecko.js";
import { handleSolanaEvents } from "./solana-events.js";
import { runDailyReminders } from "./daily-reminders-worker.js";
import { handleEventReminders, runEventReminders } from "./event-reminders-worker.js";
import { handleNotifications } from "./notifications-worker.js";

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store"
};

function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}


let firebaseCertsCache = null;
let firebaseCertsExpiry = 0;
function decodeBase64Url(value) {
  const text = String(value);
  const normalized = text.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const raw = atob(padded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
function readDerTlv(bytes, offset) {
  const tag = bytes[offset];
  let length = bytes[offset + 1], cursor = offset + 2;
  if (length & 0x80) {
    const count = length & 0x7f;
    length = 0;
    for (let i = 0; i < count; i++) length = length * 256 + bytes[cursor++];
  }
  return {tag, start:offset, contentStart:cursor, end:cursor + length, next:cursor + length};
}
function certificateSpki(pem) {
  const base64 = String(pem).replace(/-----BEGIN CERTIFICATE-----|-----END CERTIFICATE-----|\s/g, "");
  const der = decodeBase64Url(base64);
  const outer = readDerTlv(der, 0);
  const tbs = readDerTlv(der, outer.contentStart);
  let cursor = tbs.contentStart;
  let field = readDerTlv(der, cursor);
  if (field.tag === 0xa0) { cursor = field.next; field = readDerTlv(der, cursor); }
  for (let i = 0; i < 5; i++) { cursor = field.next; field = readDerTlv(der, cursor); }
  if (field.tag !== 0x30 || field.end > der.length) throw new Error("Invalid Firebase signing certificate.");
  return der.slice(field.start, field.end);
}
async function verifyFirebaseIdToken(request) {
  const match = String(request.headers.get("authorization") || "").match(/^Bearer\s+(.+)$/i);
  if (!match) throw new Error("Sign in to upload media.");
  const parts = match[1].split(".");
  if (parts.length !== 3) throw new Error("Your session is invalid. Sign in again.");
  let header, claims;
  try {
    header = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[0])));
    claims = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[1])));
  } catch (_) { throw new Error("Your session is invalid. Sign in again."); }
  const now = Math.floor(Date.now() / 1000);
  if (header.alg !== "RS256" || !header.kid || claims.aud !== "wallora-9c038" ||
      claims.iss !== "https://securetoken.google.com/wallora-9c038" ||
      typeof claims.sub !== "string" || !claims.sub || Number(claims.exp) <= now ||
      !Number.isFinite(Number(claims.iat)) || Number(claims.iat) > now ||
      !Number.isFinite(Number(claims.auth_time)) || Number(claims.auth_time) > now) {
    throw new Error("Your session has expired. Sign in again.");
  }
  if (!firebaseCertsCache || Date.now() >= firebaseCertsExpiry) {
    const response = await fetch("https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com");
    if (!response.ok) throw new Error("Sign-in verification is temporarily unavailable.");
    firebaseCertsCache = await response.json();
    const cacheControl = response.headers.get("cache-control") || "";
    const maxAge = Number((cacheControl.match(/max-age=(\d+)/i) || [])[1] || 3000);
    firebaseCertsExpiry = Date.now() + Math.max(60, Math.min(maxAge, 21600)) * 1000;
  }
  const certificate = firebaseCertsCache[header.kid];
  if (!certificate) { firebaseCertsExpiry = 0; throw new Error("Your sign-in key has expired. Sign in again."); }
  const publicKey = await crypto.subtle.importKey("spki", certificateSpki(certificate),
    {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"}, false, ["verify"]);
  const signed = new TextEncoder().encode(parts[0] + "." + parts[1]);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", publicKey, decodeBase64Url(parts[2]), signed);
  if (!valid) throw new Error("Your session could not be verified. Sign in again.");
  return {uid:claims.sub};
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Firebase Auth redirect helper proxy.
    // Serving these endpoints on the same origin as WALLORA avoids Safari's
    // cross-site storage partitioning between workers.dev and firebaseapp.com.
    if (url.pathname.startsWith("/__/auth/") || url.pathname === "/__/firebase/init.json") {
      const firebaseAuthUrl = new URL(url.pathname + url.search, "https://wallora-9c038.firebaseapp.com");
      const proxyHeaders = new Headers(request.headers);
      proxyHeaders.delete("host");
      proxyHeaders.delete("cf-connecting-ip");
      proxyHeaders.delete("x-forwarded-for");
      const proxyRequest = new Request(firebaseAuthUrl.toString(), {
        method: request.method,
        headers: proxyHeaders,
        body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
        redirect: "follow"
      });
      try {
        return await fetch(proxyRequest);
      } catch (_) {
        return new Response("Firebase sign-in helper is temporarily unavailable.", {
          status: 502,
          headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" }
        });
      }
    }

    if (url.pathname === "/api/_cloudflare-health") {
      return json(200, {
        ok: true,
        service: "WALLORA Cloudflare edge",
        apiMode: "cloudflare-media; cloudflare-creator; cloudflare-wallet-auth; cloudflare-notifications; cloudflare-event-reminders; cloudflare-daily-reminders; cloudflare-solana-events",
        pushConfigured: !!env.FIREBASE_SERVICE_ACCOUNT_JSON,
        checkedAt: new Date().toISOString()
      });
    }

    // Safe readiness check: confirms the private R2 bucket binding exists.
    if (url.pathname === "/api/pokemon-market") {
      return handlePokemonMarket(request, env);
    }

    if (url.pathname === "/api/wallet-auth") {
      return handleWalletAuth(request, env);
    }

    if (url.pathname === "/api/notifications") {
      let identity;
      try { identity = await verifyFirebaseIdToken(request); }
      catch (error) { return json(401, { success: false, error: error.message || "Sign in to manage notifications." }); }
      try { return await handleNotifications(request, env, identity.uid); }
      catch (error) {
        return json(Number(error && error.status) || 500, {
          success: false, error: error.message || "Notifications are temporarily unavailable."
        });
      }
    }

    if (url.pathname === "/api/event-reminders") {
      if (!["GET", "POST"].includes(request.method)) return json(405, { error: "Method not allowed." });
      let identity;
      try { identity = await verifyFirebaseIdToken(request); }
      catch (error) { return json(401, { success: false, error: error.message || "Sign in to manage event reminders." }); }
      try { return await handleEventReminders(request, env, identity.uid); }
      catch (error) {
        return json(Number(error && error.status) || 500, { success: false, error: error.message || "Could not manage event reminders." });
      }
    }

    if (url.pathname === "/api/coingecko") {
      return handleCoinGecko(request, env);
    }

    if (url.pathname === "/api/solana-events") {
      return handleSolanaEvents(request);
    }

    if (url.pathname === "/media/_health") {
      return json(env.WALLORA_MEDIA ? 200 : 503, {
        ok: !!env.WALLORA_MEDIA,
        service: "WALLORA media storage",
        storage: env.WALLORA_MEDIA ? "r2-bound" : "not-configured"
      });
    }

    const mediaOrigin = url.origin;
    const configuredMediaOrigins = String(env.WALLORA_ALLOWED_MEDIA_ORIGINS || "")
      .split(",").map(origin => origin.trim()).filter(Boolean);
    const allowedMediaOrigins = [
      "https://wallora.walloraapp.workers.dev",
      ...configuredMediaOrigins
    ];
    const requestOrigin = request.headers.get("origin") || "";
    let corsOrigin = "";
    try {
      const parsedOrigin = new URL(requestOrigin);
      if (parsedOrigin.origin === requestOrigin &&
          (parsedOrigin.origin === url.origin || allowedMediaOrigins.includes(parsedOrigin.origin))) {
        corsOrigin = parsedOrigin.origin;
      }
    } catch (_) {}
    const mediaCors = {
      "Access-Control-Allow-Origin": corsOrigin || "null",
      "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type, X-Wallora-Media-Kind, X-Wallora-Work-Id",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    };
    const mediaJson = (status, body) => new Response(JSON.stringify(body), {
      status, headers: { ...JSON_HEADERS, ...mediaCors }
    });

    if (url.pathname === "/media/upload" && request.method === "OPTIONS") {
      return new Response(null, { status: corsOrigin ? 204 : 403, headers: mediaCors });
    }

    async function creatorRequest(payload, authorization) {
      const localHeaders = new Headers({
        "content-type": "application/json",
        "origin": mediaOrigin
      });
      if (authorization) localHeaders.set("authorization", authorization);
      const localRequest = new Request(mediaOrigin + "/api/creator", {
        method: "POST", headers: localHeaders, body: JSON.stringify(payload)
      });
      const localResponse = await handleCreator(localRequest, env);
      if (localResponse) {
        const data = await localResponse.json().catch(() => ({}));
        return { response: localResponse, data };
      }
      const response = json(400, { error: "Unsupported creator action." });
      return { response, data: { error: "Unsupported creator action." } };
    }

    if (url.pathname === "/api/creator") {
      const result = await handleCreator(request, env);
      if (!result) return mediaJson(400, { error: "Unsupported creator action." });
      const headers = new Headers(result.headers);
      if (corsOrigin) {
        headers.set("Access-Control-Allow-Origin", corsOrigin);
        headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
        headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
        headers.set("Vary", "Origin");
      }
      return new Response(result.body, { status: result.status, headers });
    }

    if (url.pathname === "/media/upload" && request.method === "POST") {
      if (!env.WALLORA_MEDIA) return mediaJson(503, { error: "Media storage is not configured." });
      if (!corsOrigin) return mediaJson(403, { error: "This WALLORA address is not authorised for media uploads." });
      const authorization = request.headers.get("authorization") || "";
      if (!/^Bearer\s+.+$/i.test(authorization)) return mediaJson(401, { error: "Sign in to upload media." });
      const contentType = String(request.headers.get("content-type") || "").toLowerCase();
      if (!["image/jpeg", "image/png", "image/webp"].includes(contentType)) {
        return mediaJson(415, { error: "Choose a JPEG, PNG or WebP image." });
      }
      const kind = String(request.headers.get("x-wallora-media-kind") || "");
      const workId = String(request.headers.get("x-wallora-work-id") || "");
      const maxBytes = kind === "wallpaper" ? 15 * 1024 * 1024 : kind === "creation" ? 60 * 1024 * 1024 : 5 * 1024 * 1024;
      let bytes;
      try {
        // Browsers may omit Content-Length for file uploads. Validate the
        // actual request body rather than treating a missing header as empty.
        bytes = await request.arrayBuffer();
      } catch (_) {
        return mediaJson(400, { error: "The uploaded image could not be read. Please try again." });
      }
      const length = bytes.byteLength;
      if (length < 1 || length > maxBytes) {
        return mediaJson(413, { error: kind === "wallpaper" ? "Wallpaper must be under 15 MB." : "Profile images must be under 5 MB." });
      }

      let grant;
      if (kind === "avatar" || kind === "banner" || kind === "creation") {
        try {
          const identity = await verifyFirebaseIdToken(request);
          const ext = contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
          const suffix = kind === "creation" ? Date.now() + "-" + crypto.randomUUID() : kind;
          const folder = kind === "creation" ? "creationMedia" : "profileMedia";
          const assetPath = folder + "/" + identity.uid + "/" + suffix + "." + ext;
          grant = { uid: identity.uid, assetPath,
            assetUrl: mediaOrigin + "/media/public/" + assetPath.split("/").map(encodeURIComponent).join("/") };
        } catch (error) {
          return mediaJson(401, { error: error.message || "Your session could not be verified." });
        }
      } else {
        try {
          const result = await creatorRequest({
            action: "authorizeMediaUpload", kind, workId, contentType, contentLength: length
          }, authorization);
          if (!result.response.ok || !result.data.success) {
            return mediaJson(result.response.status || 403, { error: result.data.error || "This upload is not authorised." });
          }
          grant = result.data;
        } catch (_) {
          return mediaJson(502, { error: "The media authorisation service is temporarily unavailable." });
        }
      }

      try {
        const stored = await env.WALLORA_MEDIA.put(grant.assetPath, bytes, {
          httpMetadata: { contentType, cacheControl: "public, max-age=300" },
          customMetadata: { ownerUid: grant.uid, mediaKind: kind }
        });
        return new Response(JSON.stringify({
          success: true,
          assetPath: grant.assetPath,
          assetUrl: grant.assetUrl,
          etag: stored && stored.etag || ""
        }), { status: 200, headers: { ...JSON_HEADERS, ...mediaCors } });
      } catch (_) {
        return new Response(JSON.stringify({ error: "The image could not be saved. Please try again." }), {
          status: 500, headers: { ...JSON_HEADERS, ...mediaCors }
        });
      }
    }

    if (url.pathname.startsWith("/media/public/") && (request.method === "GET" || request.method === "HEAD")) {
      if (!env.WALLORA_MEDIA) return new Response("Media storage unavailable.", { status: 503 });
      let assetPath = "";
      try {
        assetPath = url.pathname.slice("/media/public/".length).split("/").map(decodeURIComponent).join("/");
      } catch (_) {
        return new Response("Invalid media path.", { status: 400 });
      }
      if (!assetPath || assetPath.includes("..") || assetPath.startsWith("/") || assetPath.length > 500) {
        return new Response("Invalid media path.", { status: 400 });
      }

      try {
        const profileAsset = assetPath.match(/^profileMedia\/([A-Za-z0-9_-]{6,128})\/(avatar|banner)\.(jpg|png|webp)$/);
        const creationAsset = assetPath.match(/^creationMedia\/([A-Za-z0-9_-]{6,128})\/[A-Za-z0-9_-]+\.(jpg|png|webp)$/);
        if (profileAsset || creationAsset) {
          const ownerUid = (profileAsset || creationAsset)[1];
          const expectedKind = profileAsset ? profileAsset[2] : "creation";
          const object = await env.WALLORA_MEDIA.get(assetPath);
          if (!object || !object.customMetadata ||
              object.customMetadata.ownerUid !== ownerUid ||
              object.customMetadata.mediaKind !== expectedKind) {
            return new Response("Media not found.", { status: 404, headers: { "Cache-Control": "no-store" } });
          }
          const headers = new Headers({
            "Content-Type": object.httpMetadata && object.httpMetadata.contentType || "application/octet-stream",
            "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
            "Access-Control-Allow-Origin": "*",
            "X-Content-Type-Options": "nosniff"
          });
          if (object.httpEtag) headers.set("ETag", object.httpEtag);
          if (request.method === "HEAD") return new Response(null, { status: 200, headers });
          return new Response(object.body, { status: 200, headers });
        }
        const check = await creatorRequest({ action: "checkPublicMedia", assetPath });
        if (!check.response.ok || !check.data.success || !check.data.public) {
          return new Response("Media not found.", { status: 404, headers: { "Cache-Control": "no-store" } });
        }
        const object = await env.WALLORA_MEDIA.get(assetPath);
        if (!object) return new Response("Media not found.", { status: 404, headers: { "Cache-Control": "no-store" } });
        const headers = new Headers({
          "Content-Type": object.httpMetadata && object.httpMetadata.contentType || "application/octet-stream",
          "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
          "Access-Control-Allow-Origin": "*",
          "X-Content-Type-Options": "nosniff"
        });
        if (object.httpEtag) headers.set("ETag", object.httpEtag);
        if (request.method === "HEAD") return new Response(null, { status: 200, headers });
        return new Response(object.body, { status: 200, headers });
      } catch (_) {
        return new Response("Media service temporarily unavailable.", { status: 502, headers: { "Cache-Control": "no-store" } });
      }
    }

    if (url.pathname === "/api/firebase-init" && (request.method === "GET" || request.method === "HEAD")) {
      return json(200, {
        apiKey: "AIzaSyDh47nP5KzUVPN8QTkcMIi1SwBy8wX2NdU",
        authDomain: url.hostname,
        databaseURL: "",
        messagingSenderId: "900030106226",
        projectId: "wallora-9c038",
        storageBucket: "wallora-9c038.firebasestorage.app"
      });
    }

    // Synthetic IQ route is preview-only and backed by isolated Worker/DO storage.
    if (url.pathname.startsWith("/api/__test/iq/")) {
      if (!env.WALLORA_IQ_TEST_API) return json(503, { error: "iq_test_service_unavailable" });
      if (!String(request.headers.get("authorization") || "").startsWith("Bearer ")) return json(401, { error: "signed_out" });
      const requestOrigin = request.headers.get("origin");
      if (requestOrigin && requestOrigin !== url.origin) return json(403, { error: "origin_not_allowed" });
      const target = new URL(request.url);
      target.pathname = target.pathname.replace(/^\/api\/__test/, "/api");
      if (target.pathname === "/api/iq/health") target.pathname = "/health";
      const headers = new Headers(request.headers);
      headers.set("origin", "https://wallora-iq-preview.walloraapp.workers.dev");
      return env.WALLORA_IQ_TEST_API.fetch(new Request(target.toString(), {
        method: request.method,
        headers,
        body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body
      }));
    }

    // WALLORA IQ ranked API — routed through a preview-only service binding.
    if (url.pathname === "/api/iq" || url.pathname.startsWith("/api/iq/")) {
      if (!env.WALLORA_IQ_API) return json(503, { error: "iq_service_unavailable" });
      // This route is same-origin only. Preserve the isolated API preview origin gate across this trusted service hop.
      const requestOrigin = request.headers.get("origin");
      if (requestOrigin && requestOrigin !== url.origin) return json(403, { error: "origin_not_allowed" });
      const upstreamHeaders = new Headers(request.headers);
      upstreamHeaders.set("origin", "https://wallora-iq-preview.walloraapp.workers.dev");
      const upstreamUrl = new URL(request.url);
      if (upstreamUrl.pathname === "/api/iq/health") upstreamUrl.pathname = "/health";
      return env.WALLORA_IQ_API.fetch(new Request(upstreamUrl.toString(), {
        method: request.method, headers: upstreamHeaders,
        body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body
      }));
    }

    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      return json(404, { error: "This WALLORA API route is not available on this release." });
    }

    const assetResponse = await env.ASSETS.fetch(request);
    if (["/", "/index.html", "/wallora-config.js", "/manifest.webmanifest", "/wallora-icon.svg", "/apple-touch-icon.png", "/wallora-push.js", "/wallora-events.js", "/wallora-market.js", "/firebase-messaging-sw.js"].includes(url.pathname)) {
      const headers = new Headers(assetResponse.headers);
      headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
      headers.set("Pragma", "no-cache");
      headers.set("Expires", "0");
      return new Response(assetResponse.body, {
        status: assetResponse.status,
        statusText: assetResponse.statusText,
        headers
      });
    }
    return assetResponse;
  },
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(Promise.all([
      runDailyReminders(env).then(result => console.log("[WALLORA Daily] scheduled run", JSON.stringify(result))).catch(error => console.error("[WALLORA Daily] scheduled run failed", String(error && error.message || error))),
      runEventReminders(env).then(result => console.log("[WALLORA Events] scheduled run", JSON.stringify(result))).catch(error => console.error("[WALLORA Events] scheduled run failed", String(error && error.message || error)))
    ]));
  }
};
