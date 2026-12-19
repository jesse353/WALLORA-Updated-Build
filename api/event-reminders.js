const admin = require("firebase-admin");
const { sendToUser } = require("../lib/wallora-notifications");

const json = (res, status, body) => res.status(status).setHeader("Cache-Control", "no-store").json(body);
function service() {
  if (!admin.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!raw) throw new Error("Firebase service account is not configured.");
    const account = JSON.parse(raw);
    admin.initializeApp({ credential: admin.credential.cert(account), projectId: account.project_id });
  }
  return admin.firestore();
}
function safeId(value) {
  return String(value || "").replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 120);
}
function sameSecret(a, b) {
  const x = Buffer.from(String(a || "")), y = Buffer.from(String(b || ""));
  return x.length === y.length && x.length > 0 && require("node:crypto").timingSafeEqual(x, y);
}
async function identity(req, auth) {
  const match = String(req.headers.authorization || "").match(/^Bearer\\s+(.+)$/i);
  if (!match) { const e = new Error("Sign in to manage event reminders."); e.status = 401; throw e; }
  try { return await auth.verifyIdToken(match[1], true); }
  catch (_) { const e = new Error("Your session has expired. Sign in again."); e.status = 401; throw e; }
}
async function sendDueReminders(db, now) {
  const snap = await db.collectionGroup("eventReminders")
    .where("dueAt", "<=", admin.firestore.Timestamp.fromDate(now))
    .limit(200).get();
  const stats = { due: snap.size, sent: 0, skipped: 0, failed: 0 };
  for (const doc of snap.docs) {
    const data = doc.data() || {}, parts = doc.ref.path.split("/");
    if (parts.length !== 4 || parts[0] !== "users" || parts[2] !== "eventReminders" ||
        data.sent || !data.startAt || data.startAt.toDate().getTime() <= now.getTime()) {
      stats.skipped++; continue;
    }
    const uid = parts[1], lock = doc.ref;
    const claimed = await db.runTransaction(async tx => {
      const current = await tx.get(lock), value = current.data() || {};
      if (value.sent) return false;
      const startedAt = value.sendingAt && value.sendingAt.toDate ? value.sendingAt.toDate().getTime() : 0;
      if (value.status === "sending" && startedAt && now.getTime() - startedAt < 10 * 60 * 1000) return false;
      tx.set(lock, { status: "sending", sendingAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      return true;
    });
    if (!claimed) { stats.skipped++; continue; }
    const notice = {
      id: "event_" + safeId(doc.id),
      title: "WALLORA · Event reminder",
      body: String(data.title || "Solana event") + " starts in " + Number(data.reminderMinutes || 10) + " minutes.",
      type: "event", url: "/"
    };
    try {
      const delivery = await sendToUser({ admin, db, uid, notification: notice });
      if (!delivery || Number(delivery.delivered || 0) < 1) throw new Error("No registered device accepted this event reminder.");
      await lock.set({
        sent: true, status: "sent", sentAt: admin.firestore.FieldValue.serverTimestamp(),
        delivered: delivery.delivered
      }, { merge: true });
      stats.sent++;
    } catch (error) {
      await lock.set({
        status: "failed", lastError: String(error.message || "Push delivery failed.").slice(0, 240),
        failedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
      stats.failed++;
    }
  }
  return stats;
}
module.exports = async function handler(req, res) {
  if (!["GET", "POST"].includes(req.method)) return json(res, 405, { success: false, error: "Method not allowed." });
  const expected = process.env.CRON_SECRET || process.env.WALLORA_EVENT_REMINDER_SECRET;
  const supplied = String(req.headers.authorization || "").replace(/^Bearer\\s+/i, "");
  const isCron = !!expected && sameSecret(supplied, expected);
  try {
    const db = service();
    if (isCron) {
      const stats = await sendDueReminders(db, new Date());
      return json(res, 200, { success: true, ...stats, at: new Date().toISOString() });
    }
    const user = await identity(req, admin.auth());
    const collection = db.collection("users").doc(user.uid).collection("eventReminders");
    if (req.method === "GET") {
      const snap = await collection.orderBy("startAt", "asc").limit(100).get();
      return json(res, 200, { success: true, reminders: snap.docs.map(d => ({ id: d.id, ...d.data() })) });
    }
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const id = safeId(body.id);
    if (!id) return json(res, 400, { success: false, error: "A valid event ID is required." });
    const ref = collection.doc(id);
    if (body.action === "remove") {
      await ref.delete();
      return json(res, 200, { success: true, removed: true });
    }
    if (body.action !== "save") return json(res, 400, { success: false, error: "Unsupported reminder action." });
    const title = String(body.title || "").trim().slice(0, 180);
    const start = Date.parse(body.startAt || "");
    const minutes = Number(body.minutes || 10);
    if (!title || !Number.isFinite(start) || start <= Date.now() || ![10, 30, 60].includes(minutes)) {
      return json(res, 400, { success: false, error: "Choose a future event with a 10, 30 or 60 minute reminder." });
    }
    const startAt = new Date(start), dueAt = new Date(start - minutes * 60000);
    await ref.set({
      title, startAt: admin.firestore.Timestamp.fromDate(startAt),
      endAt: body.endAt && Number.isFinite(Date.parse(body.endAt)) ? admin.firestore.Timestamp.fromDate(new Date(body.endAt)) : null,
      dueAt: admin.firestore.Timestamp.fromDate(dueAt), reminderMinutes: minutes,
      place: String(body.place || "").slice(0, 180),
      url: /^https:\\/\\/(?:lu\\.ma|luma\\.com)\\//i.test(String(body.url || "")) ? String(body.url) : "https://luma.com",
      sent: false, status: "scheduled", savedAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
    return json(res, 200, { success: true, reminder: { id, title, startAt: startAt.toISOString(), dueAt: dueAt.toISOString(), reminderMinutes: minutes } });
  } catch (error) {
    const status = Number(error.status) || 500;
    if (status >= 500) console.error("[WALLORA event reminders]", error && error.message);
    return json(res, status, { success: false, error: status === 500 ? "Event reminders are temporarily unavailable." : error.message });
  }
};
