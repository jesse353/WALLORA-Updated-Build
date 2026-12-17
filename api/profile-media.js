const crypto = require("node:crypto");
const admin = require("firebase-admin");

function json(res, status, body) {
  return res.status(status).setHeader("Cache-Control", "no-store").json(body);
}
function serviceAuth() {
  if (!admin.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!raw) throw new Error("Firebase service account is not configured");
    let account;
    try { account = JSON.parse(raw); } catch (_) { throw new Error("Firebase service account JSON is invalid"); }
    if (!account.project_id || !account.client_email || !account.private_key) throw new Error("Firebase service account JSON is incomplete");
    admin.initializeApp({ credential: admin.credential.cert(account), projectId: account.project_id });
  }
  return admin.auth();
}
function allowedOrigin(req) {
  const allowed = String(process.env.WALLORA_ALLOWED_ORIGINS || "").split(",").map(x => {
    try { return new URL(x.trim()).origin; } catch (_) { return ""; }
  }).filter(Boolean);
  const supplied = String(req.headers.origin || "").trim();
  if (supplied && supplied.toLowerCase() !== "null") {
    try {
      const parsed = new URL(supplied), origin = parsed.origin;
      const previewHosts = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].map(x => String(x || "").toLowerCase()).filter(Boolean);
      const currentPreview = process.env.VERCEL_ENV === "preview" && previewHosts.includes(parsed.host.toLowerCase());
      return allowed.includes(origin) || currentPreview ? origin : "";
    } catch (_) { return ""; }
  }
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim().toLowerCase();
  const proto = String(req.headers["x-forwarded-proto"] || "https").split(",")[0].trim().toLowerCase();
  if (!host || !/^[a-z0-9.-]+(?::[0-9]+)?$/.test(host) || !/^https?$/.test(proto)) return "";
  const origin = proto + "://" + host;
  const previewHosts = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].map(x => String(x || "").toLowerCase()).filter(Boolean);
  const currentPreview = process.env.VERCEL_ENV === "preview" && previewHosts.includes(host);
  return allowed.includes(origin) || currentPreview ? origin : "";
}
function awsEncode(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}
function hmac(key, value, encoding) {
  return crypto.createHmac("sha256", key).update(value, "utf8").digest(encoding);
}
function presignPut({ accountId, bucket, accessKey, secretKey, key, contentType }) {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const date = amzDate.slice(0, 8);
  const host = accountId + ".r2.cloudflarestorage.com";
  const canonicalUri = "/" + awsEncode(bucket) + "/" + key.split("/").map(awsEncode).join("/");
  const scope = date + "/auto/s3/aws4_request";
  const params = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": accessKey + "/" + scope,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": "300",
    "X-Amz-SignedHeaders": "content-type;host"
  };
  const canonicalQuery = Object.keys(params).sort().map(k => awsEncode(k) + "=" + awsEncode(params[k])).join("&");
  const canonicalHeaders = "content-type:" + contentType.trim() + "\nhost:" + host + "\n";
  const canonicalRequest = ["PUT", canonicalUri, canonicalQuery, canonicalHeaders, "content-type;host", "UNSIGNED-PAYLOAD"].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, crypto.createHash("sha256").update(canonicalRequest).digest("hex")].join("\n");
  const kDate = hmac("AWS4" + secretKey, date);
  const kRegion = hmac(kDate, "auto");
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning).update(stringToSign).digest("hex");
  return "https://" + host + canonicalUri + "?" + canonicalQuery + "&X-Amz-Signature=" + signature;
}
async function verifyUser(req) {
  const match = String(req.headers.authorization || "").match(/^Bearer\s+(.+)$/i);
  if (!match) { const e = new Error("Sign in to upload profile images."); e.status = 401; throw e; }
  try { return await serviceAuth().verifyIdToken(match[1], true); }
  catch (_) { const e = new Error("Your session has expired. Sign in again."); e.status = 401; throw e; }
}
module.exports = async function handler(req, res) {
  const origin = allowedOrigin(req);
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  }
  if (req.method === "OPTIONS") return origin ? res.status(204).end() : json(res, 403, { error: "Origin not allowed." });
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed." });
  if (!origin) return json(res, 403, { error: "This WALLORA address is not authorised for profile uploads." });
  try {
    const user = await verifyUser(req);
    const accountId = String(process.env.R2_ACCOUNT_ID || "");
    const bucket = String(process.env.R2_BUCKET_NAME || "");
    const accessKey = String(process.env.R2_ACCESS_KEY_ID || "");
    const secretKey = String(process.env.R2_SECRET_ACCESS_KEY || "");
    const publicBase = String(process.env.R2_PUBLIC_BASE_URL || "").replace(/\/+$/, "");
    if (![accountId, bucket, accessKey, secretKey, publicBase].every(Boolean)) {
      return json(res, 503, { error: "Cloudflare image storage is not configured yet." });
    }
    if (!/^[a-f0-9]{32}$/i.test(accountId)) return json(res, 503, { error: "Cloudflare storage account configuration is invalid." });
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const kind = String(body.kind || "");
    const contentType = String(body.contentType || "").toLowerCase();
    const size = Number(body.size || 0);
    const extByType = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
    const maxSize = kind === "creation" ? 60 * 1024 * 1024 : 5 * 1024 * 1024;
    if (!["avatar", "banner", "creation"].includes(kind) || !extByType[contentType] || !Number.isSafeInteger(size) || size < 1 || size > maxSize) {
      return json(res, 400, { error: kind === "creation" ? "Choose a PNG, JPEG or WebP creation image under 60 MB." : "Choose a PNG, JPEG or WebP image under 5 MB." });
    }
    const random = crypto.randomBytes(12).toString("hex");
    const prefix = kind === "creation" ? "creationMedia/" : "profileMedia/";
    const key = prefix + user.uid + "/" + kind + "-" + Date.now() + "-" + random + "." + extByType[contentType];
    const uploadUrl = presignPut({ accountId, bucket, accessKey, secretKey, key, contentType });
    const publicUrl = publicBase + "/" + key.split("/").map(awsEncode).join("/");
    return json(res, 200, { success: true, uploadUrl, publicUrl, key, expiresIn: 300 });
  } catch (error) {
    const status = Number(error && error.status) || 500;
    if (status >= 500) console.error("[WALLORA R2 profile media]", error && error.message);
    return json(res, status, { error: status >= 500 ? "Profile image upload is temporarily unavailable." : String(error.message || "Upload failed.") });
  }
};
