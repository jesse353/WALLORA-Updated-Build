const crypto = require("crypto");
const admin = require("firebase-admin");

const PROJECT_ID = "wallora-9c038";
const NONCE_TTL_MS = 5 * 60 * 1000;
const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

function json(res, status, body) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("Pragma", "no-cache");
  return res.status(status).json(body);
}

function getAdmin() {
  if (admin.apps.length) return admin;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("AUTH_NOT_CONFIGURED");
  let serviceAccount;
  try { serviceAccount = JSON.parse(raw); } catch (_) { throw new Error("AUTH_NOT_CONFIGURED"); }
  if (!serviceAccount.project_id || !serviceAccount.client_email || !serviceAccount.private_key) {
    throw new Error("AUTH_NOT_CONFIGURED");
  }
  if (serviceAccount.project_id !== PROJECT_ID) throw new Error("AUTH_NOT_CONFIGURED");
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    projectId: PROJECT_ID
  });
  return admin;
}

function decodeBase58(value) {
  if (typeof value !== "string" || value.length < 32 || value.length > 50) return null;
  let n = 0n;
  for (const ch of value) {
    const digit = BASE58.indexOf(ch);
    if (digit < 0) return null;
    n = n * 58n + BigInt(digit);
  }
  let hex = n.toString(16);
  if (hex.length % 2) hex = "0" + hex;
  let body = n === 0n ? Buffer.alloc(0) : Buffer.from(hex, "hex");
  let zeros = 0;
  while (zeros < value.length && value[zeros] === "1") zeros++;
  const out = Buffer.concat([Buffer.alloc(zeros), body]);
  return out.length === 32 ? out : null;
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
    return parsed.protocol === "https:" && parsed.host === host;
  } catch (_) { return false; }
}

function makeMessage(host, address, nonce, issuedAt, expiresAt) {
  return [
    host + " wants you to sign in with your Solana account:",
    address,
    "",
    "Sign in to WALLORA. This request will not send a transaction or move funds.",
    "",
    "URI: https://" + host + "/",
    "Version: 1",
    "Chain ID: solana:mainnet",
    "Nonce: " + nonce,
    "Issued At: " + issuedAt,
    "Expiration Time: " + expiresAt
  ].join("\n");
}

function verifySignature(address, message, signature) {
  const pub = decodeBase58(address);
  if (!pub || typeof signature !== "string" || signature.length > 256) return false;
  let sig;
  try { sig = Buffer.from(signature, "base64"); } catch (_) { return false; }
  if (sig.length !== 64 || sig.toString("base64").replace(/=+$/, "") !== signature.replace(/=+$/, "")) return false;
  try {
    const key = crypto.createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, pub]),
      format: "der",
      type: "spki"
    });
    return crypto.verify(null, Buffer.from(message, "utf8"), key, sig);
  } catch (_) { return false; }
}

module.exports = async function handler(req, res) {
  res.setHeader("Vary", "Origin");
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed." });
  if (!sameOrigin(req)) return json(res, 403, { error: "Request origin not allowed." });

  const body = req.body || {};
  const action = body.action;
  const address = String(body.publicKey || "");
  if (!decodeBase58(address)) return json(res, 400, { error: "That wallet address is not valid." });

  let fb;
  try { fb = getAdmin(); } catch (_) {
    return json(res, 503, { error: "Wallet sign-in is not configured on the server yet." });
  }
  const db = fb.firestore();
  const now = Date.now();
  const docId = crypto.createHash("sha256").update(address + ":" + String(body.nonce || "")).digest("hex");

  if (action === "nonce") {
    const ip = String(req.headers["x-forwarded-for"] || "unknown").split(",")[0].trim();
    const bucket = Math.floor(now / 600000);
    const limitRef = db.collection("walloraWalletAuthLimits").doc(
      crypto.createHash("sha256").update(ip + ":" + bucket).digest("hex")
    );
    try {
      await db.runTransaction(async tx => {
        const snap = await tx.get(limitRef);
        const count = snap.exists ? Number(snap.data().count || 0) : 0;
        if (count >= 12) throw new Error("RATE_LIMITED");
        tx.set(limitRef, { count: count + 1, bucket, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
      });
    } catch (error) {
      if (error && error.message === "RATE_LIMITED") return json(res, 429, { error: "Too many wallet sign-in attempts. Wait a few minutes and try again." });
      return json(res, 503, { error: "Could not start wallet sign-in. Please try again." });
    }
    const nonce = crypto.randomBytes(24).toString("base64url");
    const issuedAt = new Date(now).toISOString();
    const expiresAt = new Date(now + NONCE_TTL_MS).toISOString();
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
    if (!host || !/^[a-z0-9.-]+(?::\d+)?$/i.test(host)) return json(res, 400, { error: "Could not identify this website." });
    const message = makeMessage(host, address, nonce, issuedAt, expiresAt);
    const ref = db.collection("walloraWalletNonces").doc(
      crypto.createHash("sha256").update(address + ":" + nonce).digest("hex")
    );
    try {
      await ref.create({
        address,
        nonce,
        message,
        createdAt: admin.firestore.Timestamp.fromMillis(now),
        expiresAt: admin.firestore.Timestamp.fromMillis(now + NONCE_TTL_MS),
        consumed: false
      });
    } catch (_) { return json(res, 503, { error: "Could not start wallet sign-in. Please try again." }); }
    return json(res, 200, { nonce, message, expiresAt });
  }

  if (action !== "verify") return json(res, 400, { error: "Unsupported wallet authentication action." });
  const nonce = String(body.nonce || "");
  const message = String(body.message || "");
  const signature = String(body.signature || "");
  if (!/^[A-Za-z0-9_-]{24,64}$/.test(nonce) || message.length > 1200) {
    return json(res, 400, { error: "The sign-in request is invalid or expired. Please try again." });
  }
  if (!verifySignature(address, message, signature)) {
    return json(res, 401, { error: "Wallet signature could not be verified." });
  }

  const ref = db.collection("walloraWalletNonces").doc(docId);
  try {
    await db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new Error("NONCE_INVALID");
      const data = snap.data();
      if (data.address !== address || data.nonce !== nonce || data.message !== message ||
          data.consumed || !data.expiresAt || data.expiresAt.toMillis() < Date.now()) {
        throw new Error("NONCE_INVALID");
      }
      tx.update(ref, { consumed: true, consumedAt: admin.firestore.FieldValue.serverTimestamp() });
    });
  } catch (_) {
    return json(res, 401, { error: "That sign-in request has expired or was already used. Try again." });
  }

  try {
    const uid = "solana_" + address;
    const token = await fb.auth().createCustomToken(uid, {
      walletAddress: address,
      walletProvider: "solana",
      walletVerified: true
    });
    return json(res, 200, { token, publicKey: address });
  } catch (_) {
    return json(res, 503, { error: "Wallet was verified, but account sign-in is temporarily unavailable." });
  }
};
