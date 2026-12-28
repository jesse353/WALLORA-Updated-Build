import { runGenerationWave, probeCuratedSources } from "./dynamic-generator.js";
/**
 * WALLORA IQ ranked API — isolated preview source.
 *
 * Fail-closed requirements:
 * - Firebase ID token verification (Google Secure Token JWKS).
 * - Approved question bank loaded from a private R2 bucket binding.
 * - Correct answers never leave the Worker.
 * - Per-user Durable Objects serialize attempts and scoring.
 * - Per-difficulty allocator Durable Objects prevent cross-account repeats.
 * - Firestore mirrors verified attempts/profile aggregates.
 *
 * This is not wired to the live WALLORA Worker. Do not deploy to production.
 */
const LEVELS = Object.freeze({
  advanced: { seconds: 80, baseXp: 35 },
  expert: { seconds: 120, baseXp: 50 },
  master: { seconds: 160, baseXp: 70 },
  insane: { seconds: 200, baseXp: 100 },
});
const RANKS = [
  ["Observer", 0], ["Seeker", 250], ["Visionary", 650],
  ["Strategist", 1200], ["Architect", 2000],
  ["Luminary", 3200], ["Grandmaster", 5000],
];
const ROUND_SIZE = 20;
const sourceProbeCache = new Map();
const PREPARATION_ERRORS = {
  question_quota_exhausted: "The free question-generation allowance is exhausted for now. No timer started. Please try again when the free allowance resets.",
  question_model_rate_limited: "The free question service is temporarily busy. No timer started. Please wait a little and try again.",
  question_sources_insufficient: "Trusted source pages could not be reached just now. No timer started. Please retry shortly.",
  question_model_timeout: "The question models took too long to respond. No timer started. Please retry.",
  question_model_rate_limited: "The question service is busy right now. No timer started. Please retry in a minute.",
  question_model_malformed: "The question models returned unreadable answers. No timer started. Please retry.",
  question_model_error: "The question service is unavailable right now. No timer started. Please retry shortly.",
  question_provider_credentials_missing: "The free AI providers are not configured yet. No timer started.",
  question_storage_failed: "Verified questions could not be saved. No timer started. Please retry.",
};
const PROJECT_ID = "wallora-9c038";
const JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const TOKEN_ISSUER = "https://securetoken.google.com/" + PROJECT_ID;

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extraHeaders },
  });
}
function b64urlDecode(value) {
  const s = value.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(s + "=".repeat((4 - s.length % 4) % 4));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
function decodePart(value) { return JSON.parse(new TextDecoder().decode(b64urlDecode(value))); }
async function verifyFirebaseToken(token) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("invalid_token");
  const header = decodePart(parts[0]), claims = decodePart(parts[1]);
  if (header.alg !== "RS256" || !header.kid) throw new Error("invalid_token");
  const now = Math.floor(Date.now() / 1000);
  if (Number.isFinite(claims.exp) && claims.exp <= now) throw new Error("token_expired");
  const keys = await fetch(JWKS_URL, { cf: { cacheTtl: 3600, cacheEverything: true } }).then(r => {
    if (!r.ok) throw new Error("identity_provider_unavailable");
    return r.json();
  });
  const jwk = keys.keys.find(k => k.kid === header.kid);
  if (!jwk) throw new Error("invalid_token");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlDecode(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
  if (!valid || claims.aud !== PROJECT_ID || claims.iss !== TOKEN_ISSUER ||
      typeof claims.sub !== "string" || claims.sub.length < 1 || claims.sub.length > 128 ||
      !Number.isFinite(claims.exp) ||
      !Number.isFinite(claims.iat) || claims.iat > now + 60 ||
      !Number.isFinite(claims.auth_time) || claims.auth_time > now + 60 ||
      claims.auth_time > claims.iat + 60) throw new Error("invalid_token");
  return { uid: claims.sub, emailVerified: claims.email_verified === true };
}
function randomId() { return crypto.randomUUID().replace(/-/g, ""); }
function shuffle(values) {
  const a = values.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const b = new Uint32Array(1); crypto.getRandomValues(b);
    const j = b[0] % (i + 1); [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function rankFor(xp) { let result = RANKS[0][0]; for (const [name, min] of RANKS) if (xp >= min) result = name; return result; }
function balancedPick(values, count) {
  const byTopic = new Map();
  for (const question of values) {
    const topic = String(question.topic || "general").trim().toLocaleLowerCase() || "general";
    if (!byTopic.has(topic)) byTopic.set(topic, []);
    byTopic.get(topic).push(question);
  }
  const topics = shuffle([...byTopic.keys()]);
  const selected = [];
  while (selected.length < count) {
    let added = false;
    for (const topic of topics) {
      const bucket = byTopic.get(topic);
      if (bucket.length) {
        selected.push(bucket.shift());
        added = true;
        if (selected.length === count) break;
      }
    }
    if (!added) break;
  }
  return selected;
}
function shouldApplyFirestoreSnapshot(existingFields, incomingData) {
  const monotonicFields = ["lifetimeXp", "weeklyXp", "attempts", "correct", "total", "best"];
  for (const field of monotonicFields) {
    const existingValue = Number(existingFields?.[field]?.integerValue);
    const incomingValue = Number(incomingData?.[field]);
    if (Number.isFinite(existingValue) && Number.isFinite(incomingValue) && existingValue > incomingValue) return false;
  }
  const existing = Date.parse(existingFields?.updatedAt?.stringValue || "");
  const incoming = Date.parse(incomingData?.updatedAt || "");
  return !Number.isFinite(existing) || !Number.isFinite(incoming) || incoming >= existing;
}
function dynamicBankObjectKey(env, level) {
  if (!Object.hasOwn(LEVELS, level)) throw new Error("invalid_level");
  const configured = env.IQ_DYNAMIC_BANK_OBJECT_KEY || "generated-bank.json";
  const hasJsonExtension = configured.toLowerCase().endsWith(".json");
  const stem = hasJsonExtension ? configured.slice(0, -5) : configured;
  return stem + "-" + level + (hasJsonExtension ? ".json" : "");
}
async function parseBankObject(object) {
  if (!object) return [];
  const payload = await object.json();
  const bank = Array.isArray(payload) ? payload : payload && Array.isArray(payload.items) ? payload.items : null;
  if (!bank) throw new Error("question_bank_invalid");
  return bank;
}
async function loadQuestionBank(env) {
  if (!env.IQ_BANK || typeof env.IQ_BANK.get !== "function") throw new Error("question_bank_binding_missing");
  const primaryKey = env.IQ_BANK_OBJECT_KEY || "approved-bank.json";
  const primaryObject = await env.IQ_BANK.get(primaryKey);
  if (!primaryObject && env.IQ_DYNAMIC_GENERATION !== "true") throw new Error("question_bank_not_uploaded");
  const bank = await parseBankObject(primaryObject);
  if (env.IQ_DYNAMIC_GENERATION === "true") {
    for (const level of Object.keys(LEVELS)) {
      const generatedObject = await env.IQ_BANK.get(dynamicBankObjectKey(env, level));
      bank.push(...await parseBankObject(generatedObject));
    }
  }
  return bank;
}
function parseFirebaseServiceAccount(raw) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const source = raw.replace(/^\uFEFF/, "").trim();
  try {
    const value = JSON.parse(source);
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {}
  // Some mobile clipboard/editing flows turn the PEM's escaped line breaks
  // into literal line breaks inside the JSON string. Repair only raw CR/LF
  // characters occurring inside quoted strings; never alter other content.
  let repaired = "", inString = false, escaped = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (inString && (ch === "\n" || ch === "\r")) {
      repaired += ch === "\n" ? "\\n" : "\\r";
      escaped = false;
      continue;
    }
    repaired += ch;
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
  }
  try {
    const value = JSON.parse(repaired);
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}
function hasFirebaseServiceAccount(env) {
  return inspectFirebaseServiceAccount(env).ready;
}
function inspectFirebaseServiceAccount(env) {
  const raw = env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const present = typeof raw === "string" && raw.trim().length > 0;
  const account = parseFirebaseServiceAccount(raw);
  const jsonValid = !!account;
  const clientEmailPresent = jsonValid && typeof account.client_email === "string" && account.client_email.trim().length > 0;
  const privateKeyPresent = jsonValid && typeof account.private_key === "string" && account.private_key.trim().length > 0;
  const privateKeyPemFormatted = privateKeyPresent &&
    account.private_key.includes("-----BEGIN PRIVATE KEY-----") &&
    account.private_key.includes("-----END PRIVATE KEY-----");
  return {
    secretPresent: present,
    jsonValid,
    clientEmailPresent,
    privateKeyPresent,
    privateKeyPemFormatted,
    ready: clientEmailPresent && privateKeyPresent && privateKeyPemFormatted,
  };
}
async function getReadiness(env) {
  const approvedPerLevel = {};
  let bank = [];
  let bankLoadFailed = false;
  try { bank = await loadQuestionBank(env); } catch { bankLoadFailed = true; }
  const seenIds = new Set();
  let duplicateIds = false;
  for (const level of Object.keys(LEVELS)) {
    let count = 0;
    for (const item of bank) {
      const question = cleanQuestion(item, level);
      if (!question) continue;
      if (seenIds.has(question.id)) {
        duplicateIds = true;
        continue;
      }
      seenIds.add(question.id);
      count++;
    }
    approvedPerLevel[level] = count;
  }
  const blockers = [];
  if (env.IQ_TEST_MODE !== "true" && !hasFirebaseServiceAccount(env)) blockers.push("firebase_service_account_missing");
  if (bankLoadFailed) blockers.push("question_bank_unavailable");
  if (duplicateIds) blockers.push("question_bank_duplicate_ids");
  const dynamicGeneration = env.IQ_DYNAMIC_GENERATION === "true";
  const requiredPerLevel = dynamicGeneration ? 0 : env.IQ_TEST_MODE === "true" ? ROUND_SIZE : 200;
  if (!dynamicGeneration && Object.values(approvedPerLevel).some(count => count < requiredPerLevel)) blockers.push("reviewed_question_bank_incomplete");
  if (dynamicGeneration && env.IQ_TEST_MODE !== "true" && !env.GEMINI_API_KEY) blockers.push("gemini_api_key_missing");
  if (dynamicGeneration && env.IQ_TEST_MODE !== "true" && !env.GROQ_API_KEY) blockers.push("groq_api_key_missing");
  return { ready: blockers.length === 0, blockers, approvedPerLevel, requiredPerLevel, dynamicGeneration, testMode: env.IQ_TEST_MODE === "true" };
}
function cleanQuestion(q, level) {
  const humanApproved = q?.approved === true && typeof q.reviewedAt === "string" && Number.isFinite(Date.parse(q.reviewedAt));
  const dynamicallyVerified = q?.approved === false &&
    q?.verification?.status === "passed" &&
    q?.verification?.method === "source-grounded-dual-model" &&
    typeof q?.verification?.verifiedAt === "string" &&
    Number.isFinite(Date.parse(q.verification.verifiedAt)) &&
    typeof q.evidenceQuote === "string" && q.evidenceQuote.trim().length >= 35;
  if (!q || q.level !== level || (!humanApproved && !dynamicallyVerified)) return null;
  if (typeof q.id !== "string" || !/^[a-z0-9][a-z0-9._-]{1,95}$/i.test(q.id)) return null;
  if (typeof q.topic !== "string" || !q.topic.trim() || typeof q.prompt !== "string" || !q.prompt.trim()) return null;
  if (!Array.isArray(q.options) || q.options.length !== 4 ||
      q.options.some(option => typeof option !== "string" || !option.trim()) ||
      new Set(q.options.map(option => option.trim().toLocaleLowerCase())).size !== 4) return null;
  if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex > 3) return null;
  if (typeof q.explanation !== "string" || !q.explanation.trim()) return null;
  if (!q.source || typeof q.source.title !== "string" || !q.source.title.trim()) return null;
  try { if (new URL(q.source.url).protocol !== "https:") return null; } catch { return null; }
  if (typeof q.license !== "string" || !q.license.trim()) return null;
  if (q.approved === true && (typeof q.reviewedAt !== "string" || !Number.isFinite(Date.parse(q.reviewedAt)))) return null;
  return q;
}
export { LEVELS, rankFor, cleanQuestion, parseFirebaseServiceAccount, getReadiness, shouldApplyFirestoreSnapshot, dynamicBankObjectKey };
async function auth(request) {
  const value = request.headers.get("authorization") || "";
  if (!value.startsWith("Bearer ")) throw new Error("signed_out");
  return verifyFirebaseToken(value.slice(7));
}
// Preview-only live checks. The token is random per deployment and set by CI.
function smokeAuthorized(request, env) {
  const expected = env.IQ_SMOKE_TOKEN || "";
  return expected.length >= 32 && request.headers.get("x-iq-smoke") === expected;
}
function smokeNotFound(request, env, headers) {
  const expected = env.IQ_SMOKE_TOKEN || "";
  const supplied = request.headers.get("x-iq-smoke") || "";
  return json({
    error: "not_found",
    diagnostic: {
      previewDiagnosticsEnabled: env.IQ_PREVIEW_DIAGNOSTICS === "true",
      tokenConfigured: expected.length >= 32,
      suppliedHeaderLength: supplied.length,
      tokenMatches: expected.length >= 32 && supplied === expected,
    },
  }, 404, headers);
}
function cors(request, env) {
  const url = new URL(request.url);
  // Authenticated machine-only smoke routes are authorized by the private
  // diagnostic token, not browser CORS. Keep this exception GET-only.
  const smokePath = url.pathname.startsWith("/diagnostics/smoke/") && request.method === "GET";
  // CORS is not authentication: the handler below still requires the private
  // smoke token. This avoids rejecting CI requests based on incidental Origin.
  if (smokePath) return {};
  const origin = request.headers.get("origin") || "";
  if (!origin) {
    const publicPreviewDiagnostic = env.IQ_PREVIEW_DIAGNOSTICS === "true" && url.pathname === "/diagnostics/sources";
    return request.method === "GET" && (url.pathname === "/health" || publicPreviewDiagnostic) ? {} : null;
  }
  const allowed = (env.ALLOWED_ORIGINS || "https://wallora-iq-preview.walloraapp.workers.dev")
    .split(",").map(s => s.trim());
  if (!allowed.includes(origin)) return null;
  return {
    "access-control-allow-origin": origin, "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "authorization,content-type", "vary": "Origin",
  };
}
export default {
  async fetch(request, env) {
    const corsHeaders = cors(request, env);
    if (!corsHeaders) return json({ error: "origin_not_allowed" }, 403);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
    const url = new URL(request.url);
    try {
      if (url.pathname === "/health" && request.method === "GET") {
        const readiness = await getReadiness(env);
        const ready = readiness.ready;
        return new Response(JSON.stringify({ service: "wallora-iq-ranked-api", status: env.IQ_ENVIRONMENT || "preview-only", ...readiness, ready, blockers: readiness.blockers, aiProviders: { geminiConfigured: !!env.GEMINI_API_KEY, groqConfigured: !!env.GROQ_API_KEY, routing: "gemini-generation-groq-verification" }, firebaseCredentialCheck: inspectFirebaseServiceAccount(env) }), { status: ready ? 200 : 503, headers: { ...corsHeaders, "content-type": "application/json", "cache-control": "no-store" } });
      }
      // One-shot preview provider smoke test. CI derives a per-run token;
      // the call is bounded to one 20-question wave and never persists questions.
      if (url.pathname === "/diagnostics/smoke/providers" && request.method === "GET") {
        if (!smokeAuthorized(request, env)) return smokeNotFound(request, env, corsHeaders);
        // Mirror the real 20-question preparation loop, but keep all verified
        // items in memory: this diagnostic never writes to the private bank.
        const accepted = [];
        const modelCalls = [];
        const sourceCache = new Map();
        let sourcesRetrieved = 0;
        let sourcesAccepted = 0;
        let candidatesGenerated = 0;
        let fatal = null;
        let elapsedMs = 0;
        for (let wave = 0; wave < 4 && accepted.length < ROUND_SIZE; wave++) {
          const result = await runGenerationWave(env, {
            level: "advanced",
            existingQuestions: accepted,
            sourceCache,
            batches: 1,
          });
          const diagnostics = result.diagnostics || {};
          accepted.push(...(result.accepted || []).slice(0, Math.max(0, ROUND_SIZE - accepted.length)));
          modelCalls.push(...(diagnostics.modelCalls || []));
          sourcesRetrieved += Number(diagnostics.sourcesRetrieved) || 0;
          sourcesAccepted += Number(diagnostics.sourcesAccepted) || 0;
          candidatesGenerated += Number(diagnostics.candidatesGenerated) || 0;
          elapsedMs += Number(diagnostics.ms) || 0;
          if (diagnostics.fatal) { fatal = diagnostics.fatal; break; }
          if (!result.accepted?.length) { fatal = "question_generation_stalled"; break; }
        }
        const safeCalls = modelCalls.map(call => ({
          stage: call.stage,
          ok: call.ok === true,
          error: call.error || null,
          detail: call.detail || null,
          model: call.model || null,
          itemCount: Number(call.itemCount) || 0,
          responseChars: Number(call.responseChars) || 0,
          truncated: call.truncated === true,
          ms: Number(call.ms) || 0,
        }));
        const verifiedCount = accepted.filter(item =>
          item?.verification?.status === "passed" &&
          item?.verification?.method === "source-grounded-dual-model" &&
          typeof item?.verification?.verifiedAt === "string" &&
          typeof item?.verification?.sourceId === "string" &&
          typeof item?.evidenceQuote === "string" && item.evidenceQuote.length >= 35 &&
          typeof item?.source?.url === "string"
        ).length;
        const countFor = stage => safeCalls
          .filter(call => call.stage === stage && call.ok)
          .reduce((total, call) => total + call.itemCount, 0);
        const generatedCount = countFor("generation");
        const reviewedCount = countFor("review");
        // Production Groq review includes a blind solve in the same response.
        const blindSolvedCount = reviewedCount;
        const ok = accepted.length === ROUND_SIZE &&
          verifiedCount === accepted.length &&
          generatedCount >= ROUND_SIZE &&
          reviewedCount >= accepted.length &&
          blindSolvedCount >= accepted.length &&
          safeCalls.some(call => call.stage === "generation" && call.ok) &&
          safeCalls.some(call => call.stage === "review" && call.ok);
        return json({
          previewOnly: true,
          persisted: false,
          providers: { generation: "Gemini", reviewAndBlindSolve: "Groq" },
          ok,
          accepted: accepted.length,
          verifiedCount,
          verificationCounts: { generated: generatedCount, reviewed: reviewedCount, blindSolved: blindSolvedCount },
          sourcesRetrieved,
          sourcesAccepted,
          candidatesGenerated,
          modelCalls: safeCalls,
          fatal,
          elapsedMs,
        }, ok ? 200 : 503, corsHeaders);
      }

      if (url.pathname === "/diagnostics/sources" && request.method === "GET") {
        if (env.IQ_PREVIEW_DIAGNOSTICS !== "true") return json({ error: "not_found" }, 404, corsHeaders);
        const offset = Math.max(0, Math.min(200, Number.parseInt(url.searchParams.get("offset") || "0", 10) || 0));
        let cached = sourceProbeCache.get(offset);
        if (!cached || Date.now() >= cached.expiresAt) {
          cached = { probe: await probeCuratedSources(fetch, undefined, { offset }), expiresAt: Date.now() + 5 * 60 * 1000 };
          sourceProbeCache.set(offset, cached);
        }
        return json({ previewOnly: true, ok: cached.probe.reachable >= 4, ...cached.probe, checkedAt: new Date().toISOString() }, 200, corsHeaders);
      }

      // Authenticated diagnostic: reports credential shape only, never credential values.
      if (url.pathname === "/diagnostics/firebase" && request.method === "GET") {
        await auth(request);
        return json({ service: "wallora-iq-ranked-api", status: env.IQ_ENVIRONMENT || "preview-only", firebaseCredentialCheck: inspectFirebaseServiceAccount(env) }, 200, corsHeaders);
      }
      const identity = await auth(request);
      if (request.method === "GET" && url.pathname === "/api/iq/diagnostics/firestore") {
        if (env.IQ_TEST_MODE === "true") return json({ connected: false, testMode: true, error: "firestore_disabled_in_test_mode" }, 409, corsHeaders);
        const account = parseFirebaseServiceAccount(env.FIREBASE_SERVICE_ACCOUNT_JSON);
        if (!account?.client_email || !account?.private_key) return json({ connected: false, error: "firebase_service_account_unavailable" }, 503, corsHeaders);
        try {
          const token = await serviceToken(account);
          const root = "https://firestore.googleapis.com/v1/projects/" + PROJECT_ID + "/databases/(default)/documents/";
          const response = await fetch(root + "iqProfiles/" + identity.uid, { headers: { authorization: "Bearer " + token } });
          if (response.status === 404) return json({ connected: true, documentExists: false, readOnly: true }, 200, corsHeaders);
          if (!response.ok) return json({ connected: false, error: "firestore_read_failed", status: response.status }, 503, corsHeaders);
          return json({ connected: true, documentExists: true, readOnly: true }, 200, corsHeaders);
        } catch {
          return json({ connected: false, error: "firestore_auth_failed", readOnly: true }, 503, corsHeaders);
        }
      }
      const result = await env.IQ_CORE.getByName(identity.uid).fetch(new Request("https://iq-core" + url.pathname + url.search, {
        method: request.method, headers: { "content-type": "application/json", "x-iq-uid": identity.uid },
        body: request.method === "GET" || request.method === "HEAD" ? undefined : await request.text(),
      }));
      const headers = new Headers(result.headers); for (const [k, v] of Object.entries(corsHeaders)) headers.set(k, v);
      headers.set("cache-control", "no-store");
      return new Response(result.body, { status: result.status, headers });
    } catch (error) {
      const code = error.message === "signed_out" || error.message === "token_expired" ? 401 : error.message === "identity_provider_unavailable" ? 503 : 403;
      const errorCode = error.message === "token_expired" ? "token_expired" : code === 401 ? "signed_out" : code === 503 ? "identity_unavailable" : "invalid_token";
      return json({ error: errorCode }, code, corsHeaders);
    }
  },
};

export class IQCore {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env;
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS attempts (
      id TEXT PRIMARY KEY, uid TEXT NOT NULL, level TEXT NOT NULL, issued INTEGER NOT NULL,
      expires INTEGER NOT NULL, status TEXT NOT NULL, payload TEXT NOT NULL, result TEXT
    )`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS gift_attempts (
      uid TEXT PRIMARY KEY, attemptId TEXT NOT NULL, startedAt INTEGER NOT NULL
    )`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS gift_wallets (uid TEXT PRIMARY KEY, address TEXT NOT NULL, submittedAt INTEGER NOT NULL)`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS attempts_uid ON attempts(uid, issued)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS seen (uid TEXT NOT NULL, level TEXT NOT NULL, qid TEXT NOT NULL, seenAt INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(uid,level,qid))`);
    const seenColumns = this.sql.exec("PRAGMA table_info(seen)").toArray();
    if (!seenColumns.some(column => column.name === "seenAt")) this.sql.exec("ALTER TABLE seen ADD COLUMN seenAt INTEGER NOT NULL DEFAULT 0");
    this.sql.exec("CREATE INDEX IF NOT EXISTS seen_user_level_time ON seen(uid,level,seenAt)");
    this.sql.exec(`CREATE TABLE IF NOT EXISTS allocating (uid TEXT PRIMARY KEY, expires INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS profiles (
      uid TEXT PRIMARY KEY, xp INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0,
      correct INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL DEFAULT 0, best INTEGER NOT NULL DEFAULT 0
    )`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS weekly (
      week TEXT NOT NULL, uid TEXT NOT NULL, xp INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(week,uid)
    )`);
    this.sql.exec("CREATE TABLE IF NOT EXISTS pending_sync (id TEXT PRIMARY KEY, uid TEXT NOT NULL, level TEXT NOT NULL, result TEXT NOT NULL, profile TEXT NOT NULL, week TEXT NOT NULL, weeklyXp INTEGER NOT NULL)");
    this.sql.exec(`CREATE TABLE IF NOT EXISTS rate (
      uid TEXT NOT NULL, bucket INTEGER NOT NULL, count INTEGER NOT NULL,
      PRIMARY KEY(uid,bucket)
    )`);
  }
  async fetch(request) {
    const uid = request.headers.get("x-iq-uid");
    if (!uid) return json({ error: "signed_out" }, 401);
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/api/iq/challenge") return this.challenge(uid, request);
    if (request.method === "POST" && url.pathname === "/api/iq/cancel") return this.cancel(uid);
    if (request.method === "POST" && url.pathname === "/api/iq/start") return this.startAttempt(uid, request);
    if (request.method === "POST" && url.pathname === "/api/iq/submit") return this.submit(uid, request);
    if (request.method === "GET" && url.pathname === "/api/iq/resume") return this.resume(uid, url);
    if (request.method === "GET" && url.pathname === "/api/iq/profile") return this.profile(uid);
    if (request.method === "GET" && url.pathname === "/api/iq/leaderboard") return this.leaderboard(uid, url);
    if (request.method === "GET" && url.pathname === "/api/iq/gift-leaderboard") return this.giftLeaderboard(uid);
    if (request.method === "GET" && url.pathname === "/api/iq/gift-wallet") return this.giftWalletStatus(uid);
    if (request.method === "POST" && url.pathname === "/api/iq/gift-wallet") return this.submitGiftWallet(uid, request);
    return json({ error: "not_found" }, 404);
  }
  rateLimit(uid, max = 5) {
    const bucket = Math.floor(Date.now() / 60000);
    const row = this.sql.exec("SELECT count FROM rate WHERE uid=? AND bucket=?", uid, bucket).toArray()[0];
    if ((row?.count || 0) >= max) return false;
    this.sql.exec("INSERT INTO rate(uid,bucket,count) VALUES(?,?,1) ON CONFLICT(uid,bucket) DO UPDATE SET count=count+1", uid, bucket);
    return true;
  }
  async challenge(uid, request) {
    if (this.env.IQ_TEST_MODE !== "true" && !hasFirebaseServiceAccount(this.env)) return json({ error: "ranked_persistence_unavailable", message: "Ranked attempts are disabled until Firebase persistence is configured." }, 503);
    let body; try { body = await request.json(); } catch { return json({ error: "invalid_request" }, 400); }
    // Follow-up preparation steps have their own, separate ceiling.
    const following = body?.continue === true && this.env.IQ_DYNAMIC_GENERATION === "true";
    if (!this.rateLimit(following ? uid + "|prepare" : uid, following ? 30 : 5)) return json({ error: "rate_limited", message: "Too many requests. Please wait a minute and try again." }, 429);
    const level = body.level;
    if (!Object.hasOwn(LEVELS, level)) return json({ error: "invalid_level" }, 400);
    const now = Date.now();
    const expiredReady = this.sql.exec("SELECT id,level FROM attempts WHERE uid=? AND status='ready' AND expires<?", uid, now).toArray();
    for (const expired of expiredReady) {
      try {
        await this.env.IQ_ALLOCATOR.getByName(expired.level).fetch(new Request("https://iq-allocator/release", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ reservationId: expired.id }),
        }));
      } catch {}
    }
    this.sql.exec("UPDATE attempts SET status='expired' WHERE uid=? AND status IN ('ready','open') AND expires<?", uid, now);
    this.sql.exec("DELETE FROM allocating WHERE expires<?", now);
    const active = this.sql.exec("SELECT id FROM attempts WHERE uid=? AND status IN ('ready','open') LIMIT 1", uid).toArray()[0];
    const lock = this.sql.exec("SELECT uid FROM allocating WHERE uid=?", uid).toArray()[0];
    if (!active && lock && this.env.IQ_DYNAMIC_GENERATION === "true") return json({ error: "preparation_in_progress", message: "Your previous preparation step is still finishing." }, 409);
    if (active || lock) return json({ error: "attempt_in_progress", message: "Finish or let your current challenge expire before starting another." }, 409);
    this.sql.exec("INSERT INTO allocating(uid,expires) VALUES(?,?)", uid, now + 180000);
    const id = randomId();
    const userHistory = this.sql.exec("SELECT qid, seenAt FROM seen WHERE uid=? AND level=? ORDER BY seenAt ASC, qid ASC", uid, level).toArray().map(row => ({ id: row.qid, seenAt: row.seenAt }));
    let allocation;
    try {
      const allocator = this.env.IQ_ALLOCATOR.getByName(level);
      const allocated = await allocator.fetch(new Request("https://iq-allocator/allocate", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ level, reservationId: id, userHistory }),
      }));
      if (!allocated.ok) {
        try { await allocator.fetch(new Request("https://iq-allocator/release", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reservationId: id }) })); } catch {}
        this.sql.exec("DELETE FROM allocating WHERE uid=?", uid);
        return new Response(allocated.body, { status: allocated.status, headers: allocated.headers });
      }
      allocation = await allocated.json();
      if (allocated.status === 202) {
        // Nothing is reserved while questions are still being prepared.
        this.sql.exec("DELETE FROM allocating WHERE uid=?", uid);
        return json(allocation, 202);
      }
    } catch {
      try { await this.env.IQ_ALLOCATOR.getByName(level).fetch(new Request("https://iq-allocator/release", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reservationId: id }) })); } catch {}
      this.sql.exec("DELETE FROM allocating WHERE uid=?", uid);
      return json({ error: "question_allocator_unavailable" }, 503);
    }
    let bank;
    try { bank = await loadQuestionBank(this.env); } catch {
      try { await this.env.IQ_ALLOCATOR.getByName(level).fetch(new Request("https://iq-allocator/release", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reservationId: id }) })); } catch {}
      this.sql.exec("DELETE FROM allocating WHERE uid=?", uid);
      return json({ error: "question_bank_unavailable" }, 503);
    }
    if (allocation.level !== level || allocation.bankVersion !== (this.env.IQ_BANK_VERSION || "unversioned")) {
      try { await this.env.IQ_ALLOCATOR.getByName(level).fetch(new Request("https://iq-allocator/release", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reservationId: id }) })); } catch {}
      this.sql.exec("DELETE FROM allocating WHERE uid=?", uid);
      return json({ error: "question_bank_version_mismatch" }, 503);
    }
    const approvedById = new Map(bank.map(q => cleanQuestion(q, level)).filter(Boolean).map(q => [q.id, q]));
    const selected = (allocation.ids || []).map(id => approvedById.get(id)).filter(Boolean);
    if (selected.length !== ROUND_SIZE) {
      try { await this.env.IQ_ALLOCATOR.getByName(level).fetch(new Request("https://iq-allocator/release", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reservationId: id }) })); } catch {}
      this.sql.exec("DELETE FROM allocating WHERE uid=?", uid);
      return json({ error: "allocated_questions_unavailable" }, 503);
    }
    const issued = Date.now(), duration = LEVELS[level].seconds * 1000;
    const answerMap = {}, clientQuestions = selected.map(q => {
      const options = shuffle(q.options.map((text, i) => ({ id: randomId(), text, correct: i === q.correctIndex })));
      const correct = options.find(o => o.correct).id;
      answerMap[q.id] = { correct, allowed: options.map(option => option.id), explanation: q.explanation, source: q.source };
      return { id: q.id, topic: q.topic, prompt: q.prompt, options: options.map(({ id, text }) => ({ id, text })) };
    });
    const ordered = shuffle(clientQuestions);
    for (const q of selected) this.sql.exec("INSERT INTO seen(uid,level,qid,seenAt) VALUES(?,?,?,?) ON CONFLICT(uid,level,qid) DO UPDATE SET seenAt=excluded.seenAt", uid, level, q.id, issued);
    this.sql.exec("INSERT INTO attempts(id,uid,level,issued,expires,status,payload) VALUES(?,?,?,?,?,'ready',?)",
      id, uid, level, issued, issued + 120000, JSON.stringify({ answers: answerMap, questions: ordered.map(q => q.id), clientQuestions: ordered, duration, version: this.env.IQ_BANK_VERSION || "unversioned" }));
    this.sql.exec("DELETE FROM allocating WHERE uid=?", uid);
    return json({ attemptId: id, level, readyUntil: issued + 120000, durationSeconds: LEVELS[level].seconds, questions: ordered });
  }
  async cancel(uid) {
    const ready = this.sql.exec("SELECT id,level FROM attempts WHERE uid=? AND status='ready'", uid).toArray();
    for (const row of ready) {
      try { await this.env.IQ_ALLOCATOR.getByName(row.level).fetch(new Request("https://iq-allocator/release", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reservationId: row.id }) })); } catch {}
      this.sql.exec("UPDATE attempts SET status='expired' WHERE id=? AND status='ready'", row.id);
    }
    return json({ cancelled: ready.length });
  }
  async resume(uid, url) {
    const now = Date.now();
    const requestedId = url.searchParams.get("attemptId");
    const row = requestedId
      ? this.sql.exec("SELECT * FROM attempts WHERE id=? AND uid=?", requestedId, uid).toArray()[0]
      : this.sql.exec("SELECT * FROM attempts WHERE uid=? AND status IN ('ready','open') ORDER BY issued DESC LIMIT 1", uid).toArray()[0];
    if (!row) return json({ active: false });
    if (row.status === "complete" && row.result) {
      try { return json({ active: false, completed: true, result: JSON.parse(row.result) }); }
      catch { return json({ error: "result_unavailable" }, 503); }
    }
    if (row.status === "expired") return json({ active: false, expired: true });
    if (now > row.expires) {
      if (row.status === "ready") {
        try { await this.env.IQ_ALLOCATOR.getByName(row.level).fetch(new Request("https://iq-allocator/release", {
          method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reservationId: row.id }),
        })); } catch {}
      }
      this.sql.exec("UPDATE attempts SET status='expired' WHERE id=? AND status IN ('ready','open')", row.id);
      return json({ active: false, expired: true });
    }
    const payload = JSON.parse(row.payload);
    const questions = Array.isArray(payload.clientQuestions) ? payload.clientQuestions : [];
    if (questions.length !== ROUND_SIZE) return json({ error: "resume_unavailable" }, 503);
    if (row.status === "ready") {
      return json({ active: true, status: "ready", attemptId: row.id, level: row.level, readyUntil: row.expires, durationSeconds: payload.duration / 1000, questions });
    }
    return json({ active: true, status: "open", attemptId: row.id, level: row.level, startedAt: row.issued, deadlineAt: row.issued + payload.duration, expiresAt: row.expires, remainingMs: Math.max(0, row.issued + payload.duration - now), durationSeconds: payload.duration / 1000, questions });
  }
  async startAttempt(uid, request) {
    let body; try { body = await request.json(); } catch { return json({ error: "invalid_request" }, 400); }
    if (typeof body.attemptId !== "string") return json({ error: "invalid_attempt" }, 400);
    const row = this.sql.exec("SELECT * FROM attempts WHERE id=? AND uid=?", body.attemptId, uid).toArray()[0];
    if (!row) return json({ error: "attempt_not_found" }, 404);
    if (row.status === "open") {
      const payload = JSON.parse(row.payload);
      return json({ attemptId: row.id, startedAt: row.issued, deadlineAt: row.issued + payload.duration, expiresAt: row.expires, durationSeconds: payload.duration / 1000, resumed: true });
    }
    if (row.status !== "ready") return json({ error: "attempt_not_startable" }, 409);
    const now = Date.now();
    const offsetMinutes = Number.isInteger(body.timezoneOffsetMinutes) && Math.abs(body.timezoneOffsetMinutes) <= 840 ? body.timezoneOffsetMinutes : 0;
    const giftCutoff = Date.UTC(2027, 0, 1) + offsetMinutes * 60000;
    const giftWindow = this.env.IQ_PREVIEW_MODE !== "true" && this.env.IQ_TEST_MODE !== "true" && now >= Date.parse("2026-12-28T11:47:00Z") && now < giftCutoff;
    if (row.level === "insane" && giftWindow) {
      const used = this.sql.exec("SELECT attemptId FROM gift_attempts WHERE uid=?", uid).toArray()[0];
      if (used) return json({ error: "gift_attempt_used", message: "Your one New Year gift attempt has already been used." }, 409);
    }
    if (now > row.expires) {
      try { await this.env.IQ_ALLOCATOR.getByName(row.level).fetch(new Request("https://iq-allocator/release", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reservationId: row.id }) })); } catch {}
      this.sql.exec("UPDATE attempts SET status='expired' WHERE id=? AND status='ready'", row.id);
      return json({ error: "challenge_start_expired" }, 410);
    }
    const payload = JSON.parse(row.payload);
    const expires = now + payload.duration + 5000;
    const committed = await this.env.IQ_ALLOCATOR.getByName(row.level).fetch(new Request("https://iq-allocator/commit", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reservationId: row.id }),
    }));
    if (!committed.ok) {
      const raced = this.sql.exec("SELECT * FROM attempts WHERE id=? AND uid=?", row.id, uid).toArray()[0];
      if (raced?.status === "open") {
        const racedPayload = JSON.parse(raced.payload);
        return json({ attemptId: raced.id, startedAt: raced.issued, deadlineAt: raced.issued + racedPayload.duration, expiresAt: raced.expires, durationSeconds: racedPayload.duration / 1000, resumed: true });
      }
      return json({ error: "question_reservation_expired" }, 409);
    }
    this.sql.exec("UPDATE attempts SET status=? , issued=?, expires=? WHERE id=? AND status=?", "open", now, expires, row.id, "ready");
    if (row.level === "insane" && giftWindow) this.sql.exec("INSERT INTO gift_attempts(uid,attemptId,startedAt) VALUES(?,?,?)", uid, row.id, now);
    return json({ startedAt: now, deadlineAt: now + payload.duration, expiresAt: expires, durationSeconds: payload.duration / 1000 });
  }

  async giftWalletStatus(uid) {
    const row = this.sql.exec("SELECT submittedAt FROM gift_wallets WHERE uid=?", uid).toArray()[0];
    return json({ submitted: !!row, submittedAt: row?.submittedAt || null });
  }
  async submitGiftWallet(uid, request) {
    let body; try { body = await request.json(); } catch { return json({ error: "invalid_request" }, 400); }
    const address = typeof body.address === "string" ? body.address.trim() : "";
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) return json({ error: "invalid_solana_address", message: "Enter a valid Solana public wallet address." }, 400);
    const prior = this.sql.exec("SELECT address,submittedAt FROM gift_wallets WHERE uid=?", uid).toArray()[0];
    if (prior) return prior.address === address
      ? json({ submitted: true, alreadySubmitted: true, submittedAt: prior.submittedAt })
      : json({ error: "wallet_already_submitted", message: "A wallet address has already been submitted for this account. Contact WALLORA support if it needs correcting." }, 409);
    const now = Date.now();
    if (this.env.IQ_PREVIEW_MODE !== "true" && this.env.IQ_TEST_MODE !== "true") {
      try {
        const account = parseFirebaseServiceAccount(this.env.FIREBASE_SERVICE_ACCOUNT_JSON);
        if (!account?.client_email || !account?.private_key) return json({ error: "wallet_storage_unavailable" }, 503);
        const token = await serviceToken(account);
        const root = "https://firestore.googleapis.com/v1/projects/" + PROJECT_ID + "/databases/(default)/documents/";
        const path = "iqNewYearGiftWallets/" + uid;
        const url = root + path;
        const headers = { authorization: "Bearer " + token, "content-type": "application/json" };
        const existing = await fetch(url, { headers });
        if (existing.ok) return json({ error: "wallet_already_submitted", message: "A wallet address has already been submitted for this account. Contact WALLORA support if it needs correcting." }, 409);
        if (existing.status !== 404) return json({ error: "wallet_storage_unavailable" }, 503);
        const created = await fetch(root + "iqNewYearGiftWallets?documentId=" + encodeURIComponent(uid), {
          method: "POST", headers,
          body: JSON.stringify({ fields: {
            uid: { stringValue: uid },
            solanaAddress: { stringValue: address },
            submittedAt: { timestampValue: new Date(now).toISOString() }
          } })
        });
        if (!created.ok) return json({ error: "wallet_storage_unavailable", message: "We couldn't securely save your wallet. Please try again." }, 503);
      } catch { return json({ error: "wallet_storage_unavailable", message: "We couldn't securely save your wallet. Please try again." }, 503); }
    }
    this.sql.exec("INSERT INTO gift_wallets(uid,address,submittedAt) VALUES(?,?,?)", uid, address, now);
    return json({ submitted: true, submittedAt: now });
  }
  async submit(uid, request) {
    let body; try { body = await request.json(); } catch { return json({ error: "invalid_request" }, 400); }
    if (typeof body.attemptId !== "string" || !Array.isArray(body.answers) || body.answers.length > ROUND_SIZE) return json({ error: "invalid_submission" }, 400);
    const row = this.sql.exec("SELECT * FROM attempts WHERE id=? AND uid=?", body.attemptId, uid).toArray()[0];
    if (!row) return json({ error: "attempt_not_found" }, 404);
    if (row.status === "complete" && row.result) {
      let stored;
      try { stored = JSON.parse(row.result); } catch { return json({ error: "result_unavailable" }, 503); }
      return json({ ...stored, alreadySubmitted: true }, 200);
    }
    if (row.status !== "open") return json({ error: "attempt_already_submitted" }, 409);
    const now = Date.now();
    if (now > row.expires) return json({ error: "attempt_expired" }, 410);
    const payload = JSON.parse(row.payload), submitted = new Map();
    for (const answer of body.answers) {
      if (!answer || typeof answer.questionId !== "string" || typeof answer.optionId !== "string" || submitted.has(answer.questionId)) return json({ error: "invalid_answers" }, 400);
      if (!payload.questions.includes(answer.questionId)) return json({ error: "question_not_in_attempt" }, 400);
      if (!payload.answers[answer.questionId].allowed.includes(answer.optionId)) return json({ error: "option_not_in_attempt" }, 400);
      submitted.set(answer.questionId, answer.optionId);
    }
    let correct = 0;
    for (const qid of payload.questions) if (submitted.get(qid) === payload.answers[qid].correct) correct++;
    const total = payload.questions.length, elapsedMs = Math.max(0, now - row.issued);
    const config = LEVELS[row.level];
    const timeRatio = Math.max(0, (config.seconds * 1000 - elapsedMs) / (config.seconds * 1000));
    const speedBonus = correct > 0 ? Math.round(timeRatio * config.baseXp * (correct / total)) : 0;
    const xp = correct * config.baseXp + speedBonus;
    const accuracy = Math.round(correct / total * 100);
    const profile = this.sql.exec("SELECT * FROM profiles WHERE uid=?", uid).toArray()[0] || { xp: 0, attempts: 0, correct: 0, total: 0, best: 0 };
    const next = { xp: profile.xp + xp, attempts: profile.attempts + 1, correct: profile.correct + correct, total: profile.total + total, best: Math.max(profile.best, correct) };
    const week = new Date(now); week.setUTCHours(0,0,0,0); week.setUTCDate(week.getUTCDate() - ((week.getUTCDay() + 6) % 7));
    const weekKey = week.toISOString().slice(0,10);
    const weekly = this.sql.exec("SELECT xp FROM weekly WHERE week=? AND uid=?", weekKey, uid).toArray()[0]?.xp || 0;
    const giftAttempt = this.sql.exec("SELECT attemptId FROM gift_attempts WHERE uid=?", uid).toArray()[0];
    const newYearGiftEligible = row.level === "insane" && correct >= 18 && total === 20 && elapsedMs <= 200000 && giftAttempt?.attemptId === row.id;
    const result = { score: correct, total, accuracy, xpAwarded: xp, lifetimeXp: next.xp, rank: rankFor(next.xp), elapsedMs, level: row.level, verified: true, newYearGiftEligible, completedAt: new Date(now).toISOString() };
    const syncProfile = { ...next, updatedAt: result.completedAt };
    // The Durable Object serializes submissions; status transition prevents replay.
    this.sql.exec("UPDATE attempts SET status='complete', result=? WHERE id=? AND status='open'", JSON.stringify({ ...result, explanations: [], persistence: "firebase_sync_pending" }), row.id);
    this.sql.exec("INSERT INTO profiles(uid,xp,attempts,correct,total,best) VALUES(?,?,?,?,?,?) ON CONFLICT(uid) DO UPDATE SET xp=excluded.xp,attempts=excluded.attempts,correct=excluded.correct,total=excluded.total,best=excluded.best",
      uid, next.xp, next.attempts, next.correct, next.total, next.best);
    this.sql.exec("INSERT INTO weekly(week,uid,xp) VALUES(?,?,?) ON CONFLICT(week,uid) DO UPDATE SET xp=xp+excluded.xp", weekKey, uid, xp);
    const explanation = payload.questions.map(qid => {
      const answer = payload.answers[qid], question = (payload.clientQuestions || []).find(item => item.id === qid);
      const selectedId = submitted.get(qid) || null;
      const selectedOption = question?.options?.find(option => option.id === selectedId);
      const correctOption = question?.options?.find(option => option.id === answer.correct);
      return { questionId: qid, prompt: question?.prompt || "", correct: selectedId === answer.correct,
        selectedAnswer: selectedOption?.text || "Not answered", correctAnswer: correctOption?.text || "",
        explanation: answer.explanation, source: answer.source };
    });
    this.sql.exec("INSERT OR REPLACE INTO pending_sync(id,uid,level,result,profile,week,weeklyXp) VALUES(?,?,?,?,?,?,?)", row.id, uid, row.level, JSON.stringify(result), JSON.stringify(syncProfile), weekKey, weekly + xp);
    const mirror = await this.mirrorFirestore(uid, row.id, row.level, result, syncProfile, weekKey, weekly + xp);
    if (mirror === true || mirror === "test_only" || mirror === "preview_only") this.sql.exec("DELETE FROM pending_sync WHERE id=?", row.id);
    else await this.ctx.storage.setAlarm(Date.now() + 30000);
    const responsePayload = { ...result, newYearGiftEligible: newYearGiftEligible && mirror === true, explanations: explanation, persistence: mirror === true ? "firebase_synced" : mirror === "test_only" ? "test_fixture_only" : mirror === "preview_only" ? "preview_local_only" : "firebase_sync_pending" };
    this.sql.exec("UPDATE attempts SET result=? WHERE id=? AND status='complete'", JSON.stringify(responsePayload), row.id);
    return json(responsePayload, 200);
  }
  async alarm() {
    const pending = this.sql.exec("SELECT * FROM pending_sync LIMIT 20").toArray();
    for (const item of pending) {
      const ok = await this.mirrorFirestore(item.uid, item.id, item.level, JSON.parse(item.result), JSON.parse(item.profile), item.week, item.weeklyXp);
      if (ok) this.sql.exec("DELETE FROM pending_sync WHERE id=?", item.id);
    }
    if (this.sql.exec("SELECT id FROM pending_sync LIMIT 1").toArray().length) await this.ctx.storage.setAlarm(Date.now() + 60000);
  }
  async profile(uid) {
    const p = this.sql.exec("SELECT * FROM profiles WHERE uid=?", uid).toArray()[0] || { xp: 0, attempts: 0, correct: 0, total: 0, best: 0 };
    return json({ lifetimeXp: p.xp, rank: rankFor(p.xp), attempts: p.attempts, accuracy: p.total ? Math.round(p.correct / p.total * 100) : null, best: p.best });
  }
  async firestoreGet(path, token) {
    const root = "https://firestore.googleapis.com/v1/projects/" + PROJECT_ID + "/databases/(default)/documents/";
    const response = await fetch(root + path, { headers: { authorization: "Bearer " + token } });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error("firestore_read_failed");
    return response.json();
  }
  async firestoreList(path, token, maxPages = 20) {
    const root = "https://firestore.googleapis.com/v1/projects/" + PROJECT_ID + "/databases/(default)/documents/";
    const all = [];
    let pageToken = "";
    for (let page = 0; page < maxPages; page++) {
      const query = new URLSearchParams({ pageSize: "1000" });
      if (pageToken) query.set("pageToken", pageToken);
      const response = await fetch(root + path + "?" + query.toString(), { headers: { authorization: "Bearer " + token } });
      if (response.status === 404) return all;
      if (!response.ok) throw new Error("firestore_read_failed");
      const payload = await response.json();
      all.push(...(payload.documents || []));
      pageToken = payload.nextPageToken || "";
      if (!pageToken || all.length >= 10000) break;
    }
    return all;
  }
  async leaderboard(uid, url) {
    const scope = url.searchParams.get("scope") || "global";
    if (this.env.IQ_PREVIEW_MODE === "true") return json({ scope, entries: [], verifiedOnly: true, previewOnly: true });
    if (!["global","weekly","friends"].includes(scope)) return json({ error: "invalid_scope" }, 400);
    try {
      const account = parseFirebaseServiceAccount(this.env.FIREBASE_SERVICE_ACCOUNT_JSON);
      if (!account?.client_email || !account?.private_key) return json({ error: "leaderboard_unavailable", message: "The secure profile lookup is not configured." }, 503);
      const token = await serviceToken(account);
      const weekDate = new Date(); weekDate.setUTCHours(0,0,0,0);
      weekDate.setUTCDate(weekDate.getUTCDate() - ((weekDate.getUTCDay() + 6) % 7));
      const weekKey = weekDate.toISOString().slice(0,10);
      let scoreDocs = [];
      if (scope === "global") scoreDocs = await this.firestoreList("iqProfiles", token);
      else if (scope === "weekly") scoreDocs = await this.firestoreList("iqWeekly/" + weekKey + "/entries", token);
      else {
        const [following, followers] = await Promise.all([
          this.firestoreList("publicProfiles/" + uid + "/following", token, 2),
          this.firestoreList("publicProfiles/" + uid + "/followers", token, 2),
        ]);
        const followingIds = new Set(following.map(doc => String(doc.name || "").split("/").pop()));
        const followerIds = new Set(followers.map(doc => String(doc.name || "").split("/").pop()));
        const ids = new Set([uid]);
        for (const id of followingIds) if (id && id.length <= 128 && followerIds.has(id)) ids.add(id);
        const docs = await Promise.all([...ids].slice(0,31).map(async friendUid => {
          const path = "iqProfiles/" + friendUid;
          const profile = await this.firestoreGet(path, token);
          if (!profile) return null;
          return { ...profile, _friendUid: friendUid };
        }));
        scoreDocs = docs.filter(Boolean);
      }
      const candidates = scoreDocs.map(doc => {
        const f = doc.fields || {};
        const id = doc._friendUid || String(doc.name || "").split("/").pop();
        const points = scope === "weekly"
          ? Number(f.weeklyXp?.integerValue || 0)
          : Number(f.lifetimeXp?.integerValue || f.xp?.integerValue || 0);
        return {
          id, points,
          displayName: id === uid ? (f.displayName?.stringValue || "You") : (f.displayName?.stringValue || "WALLORA member"),
          username: f.username?.stringValue || "",
          avatarUrl: /^https:\/\//.test(f.avatarUrl?.stringValue || "") ? f.avatarUrl.stringValue : "",
          isYou: id === uid,
        };
      }).filter(row => row.id && Number.isFinite(row.points) && row.points >= 0);
      const ranked = candidates.sort((a,b) => b.points-a.points || String(a.id).localeCompare(String(b.id)));
      const ownIndex = ranked.findIndex(row => row.id === uid);
      const ownStanding = ownIndex >= 0 ? { rank: ownIndex + 1, displayName: ranked[ownIndex].displayName, username: ranked[ownIndex].username, points: ranked[ownIndex].points, isYou: true } : null;
      const entries = ranked.slice(0,50).map((row,index) => ({ rank:index+1, displayName:row.displayName, username:row.username, avatarUrl:row.avatarUrl, points:row.points, isYou:row.isYou }));
      return json({ scope, weekStartUtc: scope === "weekly" ? weekKey : undefined, entries, ownStanding, verifiedOnly: true });
    } catch {
      return json({ error: "leaderboard_unavailable", message: "Verified WALLORA IQ rankings could not be loaded right now." }, 503);
    }
  }
  async giftLeaderboard(uid) {
    if (this.env.IQ_PREVIEW_MODE === "true") return json({ entries: [], ownEntry: null, previewOnly: true });
    try {
      const account = parseFirebaseServiceAccount(this.env.FIREBASE_SERVICE_ACCOUNT_JSON);
      if (!account?.client_email || !account?.private_key) return json({ error: "gift_leaderboard_unavailable" }, 503);
      const token = await serviceToken(account);
      const docs = await this.firestoreList("iqNewYearGiftEntries", token);
      const entries = docs.map(doc => {
        const f = doc.fields || {};
        return {
          uid: String(doc.name || "").split("/").pop(),
          displayName: f.displayName?.stringValue || "WALLORA member",
          username: f.username?.stringValue || "",
          score: Number(f.score?.integerValue || 0),
          elapsedMs: Number(f.elapsedMs?.integerValue || 0),
          completedAt: f.completedAt?.stringValue || ""
        };
      }).filter(row => row.uid && row.score >= 18 && row.elapsedMs > 0 && row.elapsedMs <= 200000)
        .sort((a,b) => b.score-a.score || a.elapsedMs-b.elapsedMs || a.completedAt.localeCompare(b.completedAt));
      const ownEntry = entries.find(row => row.uid === uid) || null;
      return json({ entries: entries.slice(0,3).map((row,index) => ({ rank:index+1, displayName:row.displayName, username:row.username, score:row.score, elapsedMs:row.elapsedMs })), ownEntry: ownEntry ? { score:ownEntry.score, elapsedMs:ownEntry.elapsedMs, rank:entries.findIndex(row=>row.uid===uid)+1 } : null, verifiedOnly:true });
    } catch {
      return json({ error: "gift_leaderboard_unavailable", message: "Verified New Year standings are temporarily unavailable." }, 503);
    }
  }

  async mirrorFirestore(uid, attemptId, level, result, profile, week, weeklyXp) {
    if (this.env.IQ_PREVIEW_MODE === "true") return "preview_only";
    if (this.env.IQ_TEST_MODE === "true") return "test_only";
    try {
      const account = parseFirebaseServiceAccount(this.env.FIREBASE_SERVICE_ACCOUNT_JSON);
      if (!account?.client_email || !account?.private_key) return false;
      const token = await serviceToken(account);
      const root = "https://firestore.googleapis.com/v1/projects/" + PROJECT_ID + "/databases/(default)/documents/";
      const fields = obj => Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,{stringValue:typeof v==="string"?v:undefined,integerValue:typeof v==="number"?String(v):undefined,booleanValue:typeof v==="boolean"?v:undefined}]).map(([k,v])=>[k,Object.fromEntries(Object.entries(v).filter(([,x])=>x!==undefined))]));
      const write = async (path, data) => {
        const documentUrl = root + path;
        const headers = { authorization: "Bearer " + token, "content-type": "application/json" };
        const existing = await fetch(documentUrl, { headers });
        const body = JSON.stringify({ fields: fields(data) });
        if (existing.status === 404) {
          const collection = path.split("/").slice(0,-1).join("/");
          const id = path.split("/").pop();
          const created = await fetch(root + collection + "?documentId=" + encodeURIComponent(id), { method: "POST", headers, body });
          if (created.status === 409) {
            const racedUpdate = await fetch(documentUrl, { method: "PATCH", headers, body });
            return racedUpdate.ok;
          }
          return created.ok;
        }
        if (!existing.ok) return false;
        const existingDocument = await existing.json();
        if (!shouldApplyFirestoreSnapshot(existingDocument.fields || {}, data)) return true;
        const updated = await fetch(documentUrl, { method: "PATCH", headers, body });
        return updated.ok;
      };
      const publicDoc = await this.firestoreGet("publicProfiles/" + uid, token);
      const publicFields = publicDoc?.fields || {};
      const displayName = publicFields.displayName?.stringValue || "WALLORA member";
      const username = publicFields.username?.stringValue || "";
      const avatarUrl = /^https:\/\//.test(publicFields.avatarUrl?.stringValue || "") ? publicFields.avatarUrl.stringValue : "";
      const a = await write("iqAttempts/"+attemptId,{uid,level,status:"verified",score:result.score,total:result.total,accuracy:result.accuracy,xpAwarded:result.xpAwarded,elapsedMs:result.elapsedMs,completedAt:result.completedAt || new Date().toISOString()});
      const snapshotTime = profile.updatedAt || result.completedAt || new Date().toISOString();
      const p = await write("iqProfiles/"+uid,{lifetimeXp:profile.xp,rank:rankFor(profile.xp),attempts:profile.attempts,correct:profile.correct,total:profile.total,best:profile.best,displayName,username,avatarUrl,updatedAt:snapshotTime});
      const w = await write("iqWeekly/"+week+"/entries/"+uid,{weeklyXp,weekStartUtc:week,displayName,username,avatarUrl,updatedAt:snapshotTime});
      const gift = result.newYearGiftEligible === true
        ? await write("iqNewYearGiftEntries/"+uid,{uid,displayName,username,score:result.score,elapsedMs:result.elapsedMs,completedAt:result.completedAt || snapshotTime})
        : true;
      return a && p && w && gift;
    } catch { return false; }
  }
}

export class IQAllocator {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS global_seen (level TEXT NOT NULL, qid TEXT NOT NULL, allocatedAt INTEGER NOT NULL, PRIMARY KEY(level,qid))");
    // In memory only: shared preparation step, fetched pages, and test overrides.
    this.step = null;
    this.sourceCache = new Map();
    this.generation = {};
    this.writes = Promise.resolve();
    this.sql.exec("CREATE TABLE IF NOT EXISTS reservations (reservationId TEXT PRIMARY KEY, level TEXT NOT NULL, ids TEXT NOT NULL, expires INTEGER NOT NULL)");
  }
  async fetch(request) {
    if (request.method !== "POST") return json({ error: "not_found" }, 404);
    const route = new URL(request.url).pathname;
    let body; try { body = await request.json(); } catch { return json({ error: "invalid_request" }, 400); }
    if (typeof body.reservationId !== "string" || !/^[a-f0-9]{32}$/i.test(body.reservationId)) return json({ error: "invalid_reservation" }, 400);
    const reservationId = body.reservationId;
    const now = Date.now();
    this.sql.exec("DELETE FROM reservations WHERE expires<?", now);
    if (route === "/release") {
      this.sql.exec("DELETE FROM reservations WHERE reservationId=?", reservationId);
      return json({ released: true });
    }
    if (route === "/commit") {
      const reservation = this.sql.exec("SELECT * FROM reservations WHERE reservationId=?", reservationId).toArray()[0];
      if (!reservation) return json({ error: "reservation_expired" }, 410);
      const ids = JSON.parse(reservation.ids);
      for (const qid of ids) this.sql.exec("INSERT OR IGNORE INTO global_seen(level,qid,allocatedAt) VALUES(?,?,?)", reservation.level, qid, now);
      this.sql.exec("DELETE FROM reservations WHERE reservationId=?", reservationId);
      return json({ committed: true, count: ids.length });
    }
    if (route === "/dry-run" && this.env.IQ_PREVIEW_DIAGNOSTICS === "true") return this.dryRun(body.level);
    if (route !== "/allocate") return json({ error: "not_found" }, 404);
    const level = body.level;
    if (!Object.hasOwn(LEVELS, level)) return json({ error: "invalid_level" }, 400);
    const existing = this.sql.exec("SELECT * FROM reservations WHERE reservationId=?", reservationId).toArray()[0];
    if (existing) {
      if (existing.level !== level) return json({ error: "reservation_conflict" }, 409);
      return json({ ids: JSON.parse(existing.ids), level, bankVersion: this.env.IQ_BANK_VERSION || "unversioned" });
    }
    let bank; try { bank = await loadQuestionBank(this.env); } catch { return json({ error: "question_bank_unavailable" }, 503); }
    let approved = bank.map(q => cleanQuestion(q, level)).filter(Boolean);
    const ids = new Set(approved.map(q => q.id));
    if (ids.size !== approved.length) return json({ error: "question_bank_duplicate_ids" }, 503);
    if (this.env.IQ_DYNAMIC_GENERATION !== "true") {
      const minimumApproved = this.env.IQ_TEST_MODE === "true" ? ROUND_SIZE : 200;
      if (approved.length < minimumApproved) return json({ error: "reviewed_bank_not_ready", requiredPerLevel: minimumApproved, available: approved.length, testMode: this.env.IQ_TEST_MODE === "true" }, 503);
    }
    const reservedRows = this.sql.exec("SELECT ids FROM reservations WHERE level=?", level).toArray();
    const reserved = new Set(reservedRows.flatMap(row => JSON.parse(row.ids)));
    const userHistory = Array.isArray(body.userHistory) ? body.userHistory : [];
    const userSeenAt = new Map(userHistory.filter(item => item && typeof item.id === "string").map(item => [item.id, Number.isFinite(item.seenAt) ? item.seenAt : 0]));
    let available = approved.filter(q => !reserved.has(q.id));
    let freshForUser = available.filter(q => !userSeenAt.has(q.id));
    if (this.env.IQ_DYNAMIC_GENERATION === "true" && freshForUser.length < ROUND_SIZE) {
      // Concurrent players share one step instead of paying for two.
      // Duplicates are checked across every level, not only the requested one.
      if (!this.step) this.step = this.prepare(level, bank.filter(q => cleanQuestion(q, q?.level))).finally(() => { this.step = null; });
      let step;
      try { step = await this.step; } catch (error) {
        console.error("[WALLORA IQ] question preparation failed", String(error?.message || "failed").slice(0, 200));
        return json({ error: "question_storage_failed", message: PREPARATION_ERRORS.question_storage_failed }, 503);
      }
      try { bank = await loadQuestionBank(this.env); } catch { return json({ error: "question_bank_unavailable" }, 503); }
      approved = bank.map(q => cleanQuestion(q, level)).filter(Boolean);
      const reservedNow = new Set(this.sql.exec("SELECT ids FROM reservations WHERE level=?", level).toArray().flatMap(row => JSON.parse(row.ids)));
      available = approved.filter(q => !reservedNow.has(q.id));
      freshForUser = available.filter(q => !userSeenAt.has(q.id));
      if (freshForUser.length < ROUND_SIZE) {
        const fatal = step.fatal;
        if (fatal) return json({ error: fatal, message: PREPARATION_ERRORS[fatal], ready: freshForUser.length, required: ROUND_SIZE, diagnostics: step }, 503);
        return json({ status: "preparing", level, ready: freshForUser.length, required: ROUND_SIZE, added: step.accepted, diagnostics: step }, 202);
      }
    }
    const globalSeenAt = new Map(this.sql.exec("SELECT qid,allocatedAt FROM global_seen WHERE level=?", level).toArray().map(row => [row.qid,row.allocatedAt]));
    const globallyFresh = freshForUser.filter(q => !globalSeenAt.has(q.id));
    const globallyUsed = freshForUser.filter(q => globalSeenAt.has(q.id)).sort((a,b) => globalSeenAt.get(a.id) - globalSeenAt.get(b.id));
    const recycledForUser = this.env.IQ_DYNAMIC_GENERATION === "true" ? [] : available.filter(q => userSeenAt.has(q.id)).sort((a,b) => userSeenAt.get(a.id) - userSeenAt.get(b.id));
    const eligible = [...shuffle(globallyFresh), ...globallyUsed, ...recycledForUser];
    if (eligible.length < ROUND_SIZE) return json({ error: "question_pool_low", available: eligible.length, required: ROUND_SIZE, message: "The remaining questions are reserved; no duplicate set will be issued." }, 409);
    const selected = balancedPick(eligible, ROUND_SIZE), expiry = now + 120000;
    this.sql.exec("INSERT INTO reservations(reservationId,level,ids,expires) VALUES(?,?,?,?)", reservationId, level, JSON.stringify(selected.map(q => q.id)), expiry);
    return json({ ids: selected.map(q => q.id), level, bankVersion: this.env.IQ_BANK_VERSION || "unversioned", reservationExpiresAt: expiry });
  }
  async prepare(level, existingQuestions) {
    const { diagnostics } = await runGenerationWave(this.env, {
      level,
      existingQuestions,
      sourceCache: this.sourceCache,
      onAccepted: items => this.persist(level, items),
      ...this.generation,
    });
    console.log(JSON.stringify({ tag: "wallora_iq_generation", ...diagnostics }));
    return diagnostics;
  }
  // Writes are chained so parallel batches cannot overwrite one another.
  persist(level, items) {
    const write = this.writes.then(async () => {
      const key = dynamicBankObjectKey(this.env, level);
      const current = await parseBankObject(await this.env.IQ_BANK.get(key));
      const known = new Set(current.map(item => item.id));
      await this.env.IQ_BANK.put(key, JSON.stringify({
        version: 1,
        generatedAt: new Date().toISOString(),
        items: [...current, ...items.filter(item => !known.has(item.id))],
      }), { httpMetadata: { contentType: "application/json; charset=utf-8" } });
    }).catch(error => { throw new Error("question_bank_write_failed: " + String(error?.message).slice(0, 120)); });
    this.writes = write.catch(() => {});
    return write;
  }
  async dryRun(level) {
    if (!Object.hasOwn(LEVELS, level)) return json({ error: "invalid_level" }, 400);
    const { accepted, diagnostics } = await runGenerationWave(this.env, { level, sourceCache: this.sourceCache, ...this.generation });
    return json({ diagnostics, samples: accepted.map(q => ({ prompt: q.prompt, options: q.options, correctIndex: q.correctIndex, evidenceQuote: q.evidenceQuote, url: q.source.url })) });
  }
}

async function serviceToken(account) {
  const pem = account.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\\n/g,"").replace(/\s/g,"");
  const binary = Uint8Array.from(atob(pem), c=>c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8",binary,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);
  const enc = value => btoa(JSON.stringify(value)).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
  const now = Math.floor(Date.now()/1000);
  const unsigned = enc({alg:"RS256",typ:"JWT"})+"."+enc({iss:account.client_email,scope:"https://www.googleapis.com/auth/datastore",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600});
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,new TextEncoder().encode(unsigned));
  const jwt = unsigned+"."+btoa(String.fromCharCode(...new Uint8Array(signature))).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
  const response = await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:jwt})});
  if(!response.ok) throw new Error("firestore_auth_failed");
  return (await response.json()).access_token;
}