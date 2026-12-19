import { getDocument, setDocument, deleteDocument, runQuery, getServiceAccessToken } from "./firestore-rest.js";

const ROOT = "projects/wallora-9c038/databases/(default)/documents";
const safeId = value => String(value || "").replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 120);
const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});

export async function handleEventReminders(request, env, uid) {
  if (request.method === "GET") {
    const rows = await runQuery(env, { from: [{ collectionId: "eventReminders" }], orderBy: [{ field: { fieldPath: "startAt" }, direction: "ASCENDING" }], limit: 100 }, ROOT + "/users/" + encodeURIComponent(uid));
    return json(200, { success: true, reminders: rows.map(row => ({ id: row.id, ...row.data })) });
  }
  if (request.method !== "POST") return json(405, { success: false, error: "Method not allowed." });
  const body = await request.json().catch(() => ({}));
  const id = safeId(body.id);
  if (!id) return json(400, { success: false, error: "A valid event ID is required." });
  const path = "users/" + uid + "/eventReminders";
  if (body.action === "remove") {
    await deleteDocument(env, path, id);
    return json(200, { success: true, removed: true });
  }
  if (body.action !== "save") return json(400, { success: false, error: "Unsupported reminder action." });
  const title = String(body.title || "").trim().slice(0, 180);
  const start = Date.parse(body.startAt || "");
  const minutes = Number(body.minutes || 10);
  if (!title || !Number.isFinite(start) || start <= Date.now() || ![10, 30, 60].includes(minutes)) {
    return json(400, { success: false, error: "Choose a future event with a 10, 30 or 60 minute reminder." });
  }
  const startAt = new Date(start).toISOString();
  const dueAt = new Date(start - minutes * 60000).toISOString();
  await setDocument(env, path, id, {
    title, startAt, dueAt: { __timestampValue: dueAt }, reminderMinutes: minutes,
    place: String(body.place || "").slice(0, 180),
    url: /^https:\/\/(?:lu\.ma|luma\.com)\//i.test(String(body.url || "")) ? String(body.url) : "https://luma.com",
    sent: false, savedAt: new Date().toISOString()
  }, { merge: true });
  return json(200, { success: true, reminder: { id, title, startAt, dueAt, reminderMinutes: minutes } });
}

async function sendPush(env, token, notice) {
  const access = await getServiceAccessToken(env);
  const response = await fetch("https://fcm.googleapis.com/v1/projects/wallora-9c038/messages:send", {
    method: "POST",
    headers: { authorization: "Bearer " + access, "content-type": "application/json" },
    body: JSON.stringify({ message: {
      token,
      notification: { title: notice.title, body: notice.body },
      data: { notificationId: notice.id, type: "event", url: notice.url, title: notice.title, body: notice.body },
      android: { priority: "HIGH", notification: { sound: "default" } },
      webpush: { headers: { Urgency: "high", TTL: "3600" }, notification: { title: notice.title, body: notice.body, icon: "/apple-touch-icon.png", requireInteraction: true } },
      apns: { headers: { "apns-push-type": "alert", "apns-priority": "10" }, payload: { aps: { alert: { title: notice.title, body: notice.body }, sound: "default" } } }
    }})
  });
  if (!response.ok) throw new Error("Firebase push delivery failed.");
}

export async function runEventReminders(env) {
  const now = new Date();
  const rows = await runQuery(env, {
    from: [{ collectionId: "eventReminders", allDescendants: true }],
    where: { fieldFilter: { field: { fieldPath: "dueAt" }, op: "LESS_THAN_OR_EQUAL", value: { timestampValue: now.toISOString() } } },
    limit: 200
  });
  const stats = { due: rows.length, sent: 0, skipped: 0, failed: 0 };
  for (const row of rows) {
    const match = row.name.match(/\/users\/([^/]+)\/eventReminders\/([^/]+)$/);
    if (!match || row.data.sent || !row.data.startAt || Date.parse(row.data.startAt) <= now.getTime()) { stats.skipped++; continue; }
    const uid = decodeURIComponent(match[1]), id = row.id;
    const tokens = await runQuery(env, { from: [{ collectionId: "pushTokens" }], limit: 100 }, ROOT + "/users/" + encodeURIComponent(uid));
    const valid = tokens.map(x => String(x.data.token || "")).filter(Boolean);
    if (!valid.length) { stats.skipped++; continue; }
    const notice = {
      id: "event_" + id,
      title: "WALLORA · Event reminder",
      body: String(row.data.title || "Solana event") + " starts in " + Number(row.data.reminderMinutes || 10) + " minutes.",
      url: String(row.data.url || "https://luma.com")
    };
    let delivered = false;
    for (const token of valid) { try { await sendPush(env, token, notice); delivered = true; } catch (_) {} }
    if (delivered) {
      await setDocument(env, "users/" + uid + "/eventReminders", id, { sent: true, sentAt: now.toISOString() }, { merge: true });
      await setDocument(env, "users/" + uid + "/notifications", notice.id, {
        title: notice.title, body: notice.body, type: "event", url: notice.url, read: false, createdAt: { __serverTimestamp: true }
      }, { merge: true });
      stats.sent++;
    } else stats.failed++;
  }
  return stats;
}
