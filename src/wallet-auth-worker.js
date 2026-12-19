import { getDocument, setDocument, commitWrites, encodeFields } from "./firestore-rest.js";

const PROJECT_ID = "wallora-9c038";
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT = 8;
const PREFIX = new Uint8Array([0x30,0x2a,0x30,0x05,0x06,0x03,0x2b,0x65,0x70,0x03,0x21,0x00]);

function bytesToBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function hex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}
async function sha256(value) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(value)))));
}
function decodeBase58(value) {
  if (typeof value !== "string" || value.length < 32 || value.length > 50) throw new Error("Invalid wallet address.");
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let number = 0n;
  for (const char of value) {
    const digit = alphabet.indexOf(char);
    if (digit < 0) throw new Error("Invalid wallet address.");
    number = number * 58n + BigInt(digit);
  }
  let encoded = number.toString(16);
  if (encoded.length % 2) encoded = "0" + encoded;
  const raw = encoded === "00" ? new Uint8Array() : Uint8Array.from(encoded.match(/.{2}/g).map(x => parseInt(x, 16)));
  let zeros = 0;
  while (zeros < value.length && value[zeros] === "1") zeros++;
  const key = new Uint8Array(zeros + raw.length);
  key.set(raw, zeros);
  if (key.length !== 32) throw new Error("Invalid Solana public key.");
  return key;
}
function decodeSignature(value) {
  if (typeof value !== "string" || value.length > 256) throw new Error("Invalid signature.");
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  let raw;
  try { raw = atob(padded); } catch (_) { throw new Error("Invalid signature."); }
  const bytes = Uint8Array.from(raw, char => char.charCodeAt(0));
  if (bytes.length !== 64) throw new Error("Invalid signature.");
  return bytes;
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
function response(status, body, origin) {
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "vary": "Origin"
  };
  if (origin) {
    headers["access-control-allow-origin"] = origin;
    headers["access-control-allow-methods"] = "POST, OPTIONS";
    headers["access-control-allow-headers"] = "Content-Type";
  }
  return new Response(JSON.stringify(body), { status, headers });
}
function acceptedOrigin(request, env) {
  const url = new URL(request.url);
  const configured = String(env.WALLORA_ALLOWED_ORIGINS || "").split(",")
    .map(value => { try { return new URL(value.trim()).origin; } catch (_) { return ""; } })
    .filter(Boolean);
  const allowed = new Set([
    "https://wallora.walloraapp.workers.dev",
    "https://cloudflare-mainline-migration-wallora.walloraapp.workers.dev",
    ...configured
  ]);
  const supplied = String(request.headers.get("origin") || "").trim();
  if (supplied && supplied.toLowerCase() !== "null") {
    try {
      const parsed = new URL(supplied);
      if (parsed.origin !== supplied || !allowed.has(parsed.origin)) return "";
      return parsed.origin;
    } catch (_) { return ""; }
  }
  return allowed.has(url.origin) ? url.origin : "";
}
function documentName(collection, id) {
  return "projects/" + PROJECT_ID + "/databases/(default)/documents/" +
    String(collection).split("/").map(encodeURIComponent).join("/") + "/" + encodeURIComponent(String(id));
}
async function rateLimit(env, request) {
  const ip = String(request.headers.get("cf-connecting-ip") || "unknown").slice(0, 100);
  const id = await sha256(ip);
  const ref = "walletAuthRateLimits";
  for (let attempt = 0; attempt < 3; attempt++) {
    const snap = await getDocument(env, ref, id);
    const now = Date.now();
    const start = Number(snap.data.start || 0);
    const count = start > now - RATE_WINDOW_MS ? Number(snap.data.count || 0) : 0;
    if (count >= RATE_LIMIT) {
      const error = new Error("Too many wallet sign-in attempts. Please wait a few minutes.");
      error.status = 429; throw error;
    }
    const fields = encodeFields({
      start: count ? start : now,
      count: count + 1,
      updatedAt: { __serverTimestamp: true }
    });
    const write = {
      update: { name: documentName(ref, id), fields },
      updateMask: { fieldPaths: ["start", "count", "updatedAt"] },
      currentDocument: snap.exists ? { updateTime: snap.updateTime } : { exists: false }
    };
    try { await commitWrites(env, [write]); return; }
    catch (error) {
      const retryable = error.status === 409 || error.status === 412 ||
        (error.status === 400 && /precondition|already exists|conflict/i.test(String(error.message || "")));
      if (attempt === 2 || !retryable) throw error;
    }
  }
}
async function serviceAccount(env) {
  let account;
  try { account = JSON.parse(String(env.FIREBASE_SERVICE_ACCOUNT_JSON || "")); }
  catch (_) { throw new Error("Firebase service account secret is missing or invalid."); }
  if (account.project_id !== PROJECT_ID || !account.client_email || !account.private_key) {
    throw new Error("Firebase service account secret does not match WALLORA.");
  }
  return account;
}
async function createFirebaseCustomToken(env, uid, address) {
  const account = await serviceAccount(env);
  const now = Math.floor(Date.now() / 1000);
  const header = bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claims = bytesToBase64Url(new TextEncoder().encode(JSON.stringify({
    iss: account.client_email, sub: account.client_email,
    aud: "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit",
    iat: now, exp: now + 3600, uid,
    claims: { authMethod: "solana", walletAddress: address, walletVerified: true }
  })));
  const unsigned = header + "." + claims;
  const pem = String(account.private_key).replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const binary = atob(pem);
  const keyBytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", keyBytes,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  return unsigned + "." + bytesToBase64Url(new Uint8Array(signature));
}
async function verifyWalletSignature(address, message, signatureBytes) {
  const publicKey = decodeBase58(address);
  const key = await crypto.subtle.importKey("raw", publicKey, { name: "Ed25519" }, false, ["verify"]);
  return crypto.subtle.verify("Ed25519", key, signatureBytes, new TextEncoder().encode(message));
}
async function handle(request, env) {
  const origin = acceptedOrigin(request, env);
  if (request.method === "OPTIONS") return response(origin ? 204 : 403, {}, origin);
  if (request.method !== "POST") return response(405, { error: "Method not allowed." }, origin);
  if (!origin) return response(403, { error: "This WALLORA address is not authorised for wallet sign-in." }, "");
  try {
    const body = await request.json();
    const action = String(body.action || "");
    const address = String(body.address || "");
    decodeBase58(address);

    if (action === "challenge") {
      await rateLimit(env, request);
      const nonceBytes = crypto.getRandomValues(new Uint8Array(24));
      const nonce = bytesToBase64Url(nonceBytes);
      const issuedAt = new Date().toISOString();
      const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS).toISOString();
      const message = baseMessage(origin, address, nonce, issuedAt, expiresAt);
      await setDocument(env, "walletAuthNonces", await sha256(nonce), {
        address, origin, message,
        expiresAt: { __timestampValue: expiresAt },
        used: false, createdAt: { __serverTimestamp: true }
      }, { create: true });
      return response(200, { nonce, message, expiresAt }, origin);
    }

    if (action === "verify") {
      const nonce = String(body.nonce || "");
      if (!/^[A-Za-z0-9_-]{20,80}$/.test(nonce)) return response(400, { error: "Invalid or expired sign-in request. Please try again." }, origin);
      const signature = decodeSignature(body.signature);
      const nonceId = await sha256(nonce);
      const ref = await getDocument(env, "walletAuthNonces", nonceId);
      if (!ref.exists) return response(401, { error: "That sign-in request has expired or was already used. Please try again." }, origin);
      const challenge = ref.data || {};
      const expiry = Date.parse(challenge.expiresAt || "");
      if (challenge.address !== address || challenge.origin !== origin || challenge.used ||
          !Number.isFinite(expiry) || expiry < Date.now()) {
        return response(401, { error: "That sign-in request has expired or was already used. Please try again." }, origin);
      }
      const valid = await verifyWalletSignature(address, challenge.message, signature);
      if (!valid) return response(401, { error: "The wallet signature could not be verified. No account was signed in." }, origin);

      const walletHash = await sha256(address);
      const uid = "sol_" + walletHash;
      const accountRef = await getDocument(env, "walletAuthAccounts", walletHash);
      const nonceWrite = {
        update: { name: documentName("walletAuthNonces", nonceId), fields: encodeFields({
          used: true, usedAt: { __serverTimestamp: true }
        }) },
        updateMask: { fieldPaths: ["used", "usedAt"] },
        currentDocument: { updateTime: ref.updateTime }
      };
      const accountWrite = {
        update: { name: documentName("walletAuthAccounts", walletHash), fields: encodeFields({
          uid, walletAddress: address, lastSignInAt: { __serverTimestamp: true }
        }) },
        updateMask: { fieldPaths: ["uid", "walletAddress", "lastSignInAt"] },
        currentDocument: accountRef.exists ? { updateTime: accountRef.updateTime } : { exists: false }
      };
      try { await commitWrites(env, [nonceWrite, accountWrite]); }
      catch (_) { return response(409, { error: "That sign-in request has already been used. Please try again." }, origin); }
      const token = await createFirebaseCustomToken(env, uid, address);
      return response(200, { token, address, verified: true }, origin);
    }
    return response(400, { error: "Unsupported wallet sign-in action." }, origin);
  } catch (error) {
    const status = Number(error && error.status) || 500;
    if (status >= 500) console.error("[WALLORA Cloudflare wallet auth]", error && error.message);
    return response(status, {
      error: status >= 500 ? "Wallet sign-in is temporarily unavailable. Please try again later." :
        String(error.message || "Wallet sign-in failed.")
    }, origin);
  }
}
export async function handleWalletAuth(request, env) {
  return handle(request, env);
}
