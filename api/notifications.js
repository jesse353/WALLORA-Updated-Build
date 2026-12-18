const admin = require("firebase-admin");
const { tokenId } = require("../lib/wallora-notifications");

function json(res, status, body) {
  return res.status(status).setHeader("Cache-Control", "no-store").json(body);
}
function service() {
  if (!admin.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!raw) throw new Error("Firebase service account is not configured");
    const account = JSON.parse(raw);
    admin.initializeApp({ credential: admin.credential.cert(account), projectId: account.project_id });
  }
  return { auth: admin.auth(), db: admin.firestore() };
}
function allowedOrigin(req) {
  const allowed = String(process.env.WALLORA_ALLOWED_ORIGINS || "https://wallora-pink.vercel.app").split(",").map(x => {
    try { return new URL(x.trim()).origin; } catch (_) { return ""; }
  }).filter(Boolean);
  const supplied = String(req.headers.origin || "").trim();
  if (supplied && supplied.toLowerCase() !== "null") {
    try {
      const parsed = new URL(supplied), origin = parsed.origin;
      const previewHosts = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]
        .map(x => String(x || "").toLowerCase()).filter(Boolean);
      const currentPreview = process.env.VERCEL_ENV === "preview" && previewHosts.includes(parsed.host.toLowerCase());
      return allowed.includes(origin) || currentPreview ? origin : "";
    } catch (_) { return ""; }
  }
  return "";
}
async function identity(req, auth) {
  const match = String(req.headers.authorization || "").match(/^Bearer\s+(.+)$/i);
  if (!match) { const e = new Error("Sign in to manage notifications."); e.status = 401; throw e; }
  try { return await auth.verifyIdToken(match[1], true); }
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
  if (!origin) return json(res, 403, { error: "This WALLORA address is not authorised for notifications." });
  try {
    const { auth, db } = service();
    const user = await identity(req, auth), uid = user.uid;
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const action = String(body.action || "");
    const tokensRef = db.collection("users").doc(uid).collection("pushTokens");
    if (action === "status") {
      const token = String(body.token || "").trim();
      if (!token) return json(res, 200, { success: true, enabled: false, platform: null });
      const doc = await tokensRef.doc(tokenId(token)).get();
      const valid = doc.exists && doc.data().token === token;
      return json(res, 200, { success: true, enabled: valid, platform: valid ? String(doc.data().platform || "") : null });
    }
    if (action === "test") {
      const token = String(body.token || "").trim();
      if (token.length < 20 || token.length > 4096) {
        return json(res, 400, { error: "This device has no valid push token. Enable notifications on this device first." });
      }
      const tokenDoc = await tokensRef.doc(tokenId(token)).get();
      if (!tokenDoc.exists || tokenDoc.data().token !== token) {
        return json(res, 400, { error: "This device is not registered. Enable notifications on this device first." });
      }
      const { sendToUser } = require("../lib/wallora-notifications");
      const result = await sendToUser({
        admin, db, uid, onlyToken: token, storeInbox: false,
        notification: {
          title: "WALLORA is connected",
          body: "This is a test notification for this device.",
          type: "test",
          url: "/"
        }
      });
      return json(res, 200, { success: true, acceptedByFcm: result.delivered === 1, delivered: result.delivered, failed: result.invalid, platform: String(tokenDoc.data().platform || "") });
    }
    if (action === "register") {
      const token = String(body.token || "").trim();
      const platform = String(body.platform || "");
      if (token.length < 20 || token.length > 4096 || !["web", "android"].includes(platform)) {
        return json(res, 400, { error: "A valid web or Android push token is required." });
      }
      const id = tokenId(token);
      await tokensRef.doc(id).set({
        token, platform, userAgent: String(body.userAgent || "").slice(0, 300),
        timezone: String(body.timezone || "UTC").slice(0, 80),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
      return json(res, 200, { success: true });
    }
    if (action === "dailyPreferences") {
      const userRef = db.collection("users").doc(uid);
      const snap = await userRef.get();
      const current = snap.exists ? (snap.data().dailyReminders || {}) : {};
      const timezone = String(body.timezone || current.timezone || "UTC").slice(0, 80);
      try { new Intl.DateTimeFormat("en", { timeZone: timezone }); } catch (_) { return json(res, 400, { error: "A valid timezone is required." }); }
      const validTime = value => typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) && Number(value.slice(3, 5)) % 5 === 0;
      const morningTime = body.morningTime === undefined ? String(current.morningTime || "08:00") : body.morningTime;
      const eveningTime = body.eveningTime === undefined ? String(current.eveningTime || "20:00") : body.eveningTime;
      if (!validTime(morningTime) || !validTime(eveningTime)) return json(res, 400, { error: "Choose valid reminder times in five-minute increments." });
      if (morningTime === eveningTime) return json(res, 400, { error: "Choose different times for morning and evening reminders." });
      const hasChanges = typeof body.enabled === "boolean" || body.morningTime !== undefined || body.eveningTime !== undefined;
      if (!hasChanges) return json(res, 200, { success: true, enabled: !!current.enabled, timezone: current.timezone || timezone, morningTime, eveningTime });
      const enabled = typeof body.enabled === "boolean" ? body.enabled : !!current.enabled;
      if (enabled) { const tokens = await tokensRef.limit(1).get(); if (tokens.empty) return json(res, 400, { error: "Enable push notifications on this device before turning on Daily reminders." }); }
      const preferences = { enabled, timezone, morningTime, eveningTime, updatedAt: admin.firestore.FieldValue.serverTimestamp() };
      await userRef.set({ dailyReminders: preferences }, { merge: true });
      return json(res, 200, { success: true, enabled, timezone, morningTime, eveningTime });
    }
    if (action === "unregister") {
      const token = String(body.token || "").trim();
      if (!token) return json(res, 400, { error: "Push token is required." });
      await tokensRef.doc(tokenId(token)).delete();
      return json(res, 200, { success: true });
    }
    if (action === "list") {
      const inbox = db.collection("users").doc(uid).collection("notifications");
      const snap = await inbox.orderBy("createdAt", "desc").limit(100).get();
      const legacyTests = snap.docs.filter(d => {
        const v = d.data() || {};
        const type = String(v.type || "").toLowerCase();
        const title = String(v.title || "").trim().toLowerCase();
        const body = String(v.body || "").trim().toLowerCase();
        return type === "test" || title === "wallora is connected" ||
          body === "this is a test notification for this device.";
      });
      if (legacyTests.length) {
        const batch = db.batch();
        legacyTests.forEach(d => batch.delete(d.ref));
        await batch.commit();
      }
      const notifications = snap.docs.filter(d => !legacyTests.some(t => t.id === d.id)).map(d => {
        const v = d.data() || {};
        return { id: d.id, title: String(v.title || ""), body: String(v.body || ""),
          type: String(v.type || "activity"), url: String(v.url || "/"),
          read: !!v.read, createdAt: v.createdAt && v.createdAt.toDate ? v.createdAt.toDate().toISOString() : null };
      });
      return json(res, 200, { success: true, notifications });
    }
    if (action === "markRead") {
      const id = String(body.id || "").trim();
      if (!/^[A-Za-z0-9_-]{10,150}$/.test(id)) return json(res, 400, { error: "A valid notification ID is required." });
      const ref = db.collection("users").doc(uid).collection("notifications").doc(id);
      const snap = await ref.get();
      if (!snap.exists) return json(res, 404, { error: "Notification not found." });
      await ref.update({ read: true, readAt: admin.firestore.FieldValue.serverTimestamp() });
      return json(res, 200, { success: true });
    }
    return json(res, 400, { error: "Unsupported notification action." });
  } catch (error) {
    const status = Number(error && error.status) || 500;
    if (status >= 500) console.error("[WALLORA notifications]", error && error.message);
    return json(res, status, { error: status >= 500 ? "Notifications are temporarily unavailable." : String(error.message || "Notification request failed.") });
  }
};
