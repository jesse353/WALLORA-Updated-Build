const crypto = require("node:crypto");
const admin = require("firebase-admin");

const PREFIX = Buffer.from("302a300506032b6570032100", "hex");
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT = 8;

function json(res, status, body) {
  return res.status(status).setHeader("Cache-Control", "no-store").json(body);
}
function hash(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}
function decodeBase58(value) {
  if (typeof value !== "string" || value.length < 32 || value.length > 50) throw new Error("Invalid wallet address");
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let n = 0n;
  for (const char of value) {
    const digit = alphabet.indexOf(char);
    if (digit < 0) throw new Error("Invalid wallet address");
    n = n * 58n + BigInt(digit);
  }
  let hex = n.toString(16);
  if (hex.length % 2) hex = "0" + hex;
  let body = hex === "00" ? Buffer.alloc(0) : Buffer.from(hex, "hex");
  let zeros = 0;
  while (zeros < value.length && value[zeros] === "1") zeros++;
  const key = Buffer.concat([Buffer.alloc(zeros), body]);
  if (key.length !== 32) throw new Error("Invalid Solana public key");
  return key;
}
function signatureBytes(value) {
  if (typeof value !== "string" || value.length > 256) throw new Error("Invalid signature");
  const bytes = Buffer.from(value, "base64");
  if (bytes.length !== 64 || bytes.toString("base64").replace(/=+$/, "") !== value.replace(/=+$/, "")) {
    throw new Error("Invalid signature");
  }
  return bytes;
}
function service() {
  if (admin.apps.length) return { auth: admin.auth(), db: admin.firestore() };
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("Firebase service account is not configured");
  let account;
  try { account = JSON.parse(raw); } catch (_) { throw new Error("Firebase service account JSON is invalid"); }
  if (!account.project_id || !account.client_email || !account.private_key) throw new Error("Firebase service account JSON is incomplete");
  admin.initializeApp({ credential: admin.credential.cert(account), projectId: account.project_id });
  return { auth: admin.auth(), db: admin.firestore() };
}
function allowedOrigin(req) {
  const allowed = String(process.env.WALLORA_ALLOWED_ORIGINS || "")
    .split(",").map(x => {
      try { return new URL(x.trim()).origin; } catch (_) { return ""; }
    }).filter(Boolean);
  const suppliedOrigin = String(req.headers.origin || "").trim();

  // Browsers normally send Origin on POST requests. Some embedded wallet
  // webviews send the opaque value "null" instead; treat only that value
  // like a missing Origin and validate the request host against the explicit
  // allowlist below. Any other supplied Origin must still match exactly.
  if (suppliedOrigin && suppliedOrigin.toLowerCase() !== "null") {
    try {
      const origin = new URL(suppliedOrigin).origin;
      return allowed.includes(origin) ? origin : "";
    } catch (_) {
      return "";
    }
  }

  // Some embedded wallet webviews omit Origin on same-origin POSTs.
  // In that case, accept only a host/protocol pair that independently
  // matches the explicit allowlist; never trust an arbitrary forwarded host.
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "")
    .split(",")[0].trim().toLowerCase();
  const proto = String(req.headers["x-forwarded-proto"] || "https")
    .split(",")[0].trim().toLowerCase();
  if (!host || !/^[a-z0-9.-]+(?::[0-9]+)?$/.test(host) || !/^https?$/.test(proto)) return "";
  const derivedOrigin = proto + "://" + host;
  return allowed.includes(derivedOrigin) ? derivedOrigin : "";
}
function baseMessage(origin, address, nonce, issuedAt, expiresAt) {
  const url = new URL(origin);
  return [
    url.host + " wants you to sign in with your Solana account:",
    address,
    "",
    "Sign in to WALLORA. This request will not trigger a blockchain transaction or cost any SOL.",
    "",
    "URI: " + origin,
    "Version: 1",
    "Chain ID: solana:mainnet",
    "Nonce: " + nonce,
    "Issued At: " + issuedAt,
    "Expiration Time: " + expiresAt
  ].join("\n");
}
async function rateLimit(db, req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  const ip = forwarded || String(req.socket && req.socket.remoteAddress || "unknown");
  const ref = db.collection("walletAuthRateLimits").doc(hash(ip));
  const now = Date.now();
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    const data = snap.exists ? snap.data() : {};
    const start = Number(data.start || 0);
    const count = start > now - RATE_WINDOW_MS ? Number(data.count || 0) : 0;
    if (count >= RATE_LIMIT) {
      const error = new Error("Too many wallet sign-in attempts. Please wait a few minutes.");
      error.status = 429;
      throw error;
    }
    tx.set(ref, { start: count ? start : now, count: count + 1, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
  });
}
module.exports = async function handler(req, res) {
  const origin = allowedOrigin(req);
  // Temporary, privacy-conscious diagnostics for wallet-webview origin failures.
  // Never log wallet addresses, signatures, nonces, or authentication tokens.
  const rawOrigin = req.headers.origin;
  const rawHost = req.headers.host;
  const forwardedHost = req.headers["x-forwarded-host"];
  const forwardedProto = req.headers["x-forwarded-proto"];
  const refererOrigin = (() => {
    try { return req.headers.referer ? new URL(req.headers.referer).origin : null; }
    catch (_) { return "invalid"; }
  })();
  console.info("[WALLORA origin diagnostic]", {
    method: req.method,
    action: req.body && typeof req.body === "object" ? String(req.body.action || "") : "",
    originPresent: typeof rawOrigin === "string" && rawOrigin.length > 0,
    originValue: typeof rawOrigin === "string" ? rawOrigin.slice(0, 200) : null,
    host: typeof rawHost === "string" ? rawHost.slice(0, 200) : null,
    forwardedHost: typeof forwardedHost === "string" ? forwardedHost.slice(0, 200) : null,
    forwardedProto: typeof forwardedProto === "string" ? forwardedProto.slice(0, 80) : null,
    refererOrigin,
    userAgent: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"].slice(0, 180) : null,
    acceptedOrigin: origin || null
  });
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }
  if (req.method === "OPTIONS") return origin ? res.status(204).end() : json(res, 403, { error: "Origin not allowed" });
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });
  if (!origin) return json(res, 403, { error: "This WALLORA address is not authorised for wallet sign-in." });

  try {
    const { auth, db } = service();
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const action = String(body.action || "");
    const address = String(body.address || "");
    const publicKey = decodeBase58(address);

    if (action === "challenge") {
      await rateLimit(db, req);
      const nonce = crypto.randomBytes(24).toString("base64url");
      const issuedAt = new Date().toISOString();
      const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS).toISOString();
      const message = baseMessage(origin, address, nonce, issuedAt, expiresAt);
      await db.collection("walletAuthNonces").doc(hash(nonce)).create({
        address, origin, message, expiresAt: new Date(expiresAt),
        used: false, createdAt: admin.firestore.FieldValue.serverTimestamp()
      });
      return json(res, 200, { nonce, message, expiresAt });
    }

    if (action === "verify") {
      const nonce = String(body.nonce || "");
      const signature = signatureBytes(body.signature);
      if (!/^[A-Za-z0-9_-]{20,80}$/.test(nonce)) return json(res, 400, { error: "Invalid or expired sign-in request. Please try again." });
      const ref = db.collection("walletAuthNonces").doc(hash(nonce));
      const snap = await ref.get();
      if (!snap.exists) return json(res, 401, { error: "That sign-in request has expired or was already used. Please try again." });
      const challenge = snap.data();
      if (challenge.address !== address || challenge.origin !== origin || challenge.used || !challenge.expiresAt || challenge.expiresAt.toMillis() < Date.now()) {
        return json(res, 401, { error: "That sign-in request has expired or was already used. Please try again." });
      }
      const key = crypto.createPublicKey({ key: Buffer.concat([PREFIX, publicKey]), format: "der", type: "spki" });
      const valid = crypto.verify(null, Buffer.from(challenge.message, "utf8"), key, signature);
      if (!valid) return json(res, 401, { error: "The wallet signature could not be verified. No account was signed in." });

      const walletHash = hash(address);
      const uid = "sol_" + walletHash;
      await db.runTransaction(async tx => {
        const fresh = await tx.get(ref);
        if (!fresh.exists || fresh.data().used || fresh.data().address !== address ||
            fresh.data().origin !== origin || fresh.data().expiresAt.toMillis() < Date.now()) {
          const error = new Error("That sign-in request has already been used. Please try again.");
          error.status = 409;
          throw error;
        }
        tx.update(ref, { used: true, usedAt: admin.firestore.FieldValue.serverTimestamp() });
        tx.set(db.collection("walletAuthAccounts").doc(walletHash), {
          uid, walletAddress: address, lastSignInAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
      });
      const token = await auth.createCustomToken(uid, {
        authMethod: "solana",
        walletAddress: address,
        walletVerified: true
      });
      return json(res, 200, { token, address, verified: true });
    }
    return json(res, 400, { error: "Unsupported wallet sign-in action." });
  } catch (error) {
    const status = Number(error && error.status) || 500;
    if (status >= 500) console.error("[WALLORA wallet auth]", error && error.message);
    return json(res, status, {
      error: status >= 500
        ? "Wallet sign-in is temporarily unavailable. Please try again later."
        : String(error.message || "Wallet sign-in failed.")
    });
  }
};
