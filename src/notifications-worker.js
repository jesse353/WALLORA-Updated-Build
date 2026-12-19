import { getDocument, setDocument, deleteDocument, runQuery, getServiceAccessToken } from "./firestore-rest.js";

const ROOT = "projects/wallora-9c038/databases/(default)/documents";
const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});
async function tokenId(token) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(token)));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}
const userPath = uid => "users/" + encodeURIComponent(uid);
const validTime = value => typeof value === "string" &&
  /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) && Number(value.slice(3, 5)) % 5 === 0;

export async function handleNotifications(request, env, uid) {
  if (request.method !== "POST") return json(405, { error: "Method not allowed." });
  const body = await request.json().catch(() => ({}));
  const action = String(body.action || "");
  const tokensPath = userPath(uid) + "/pushTokens";

  if (action === "status") {
    const token = String(body.token || "").trim();
    if (!token) return json(200, { success: true, enabled: false, platform: null });
    const saved = await getDocument(env, tokensPath, await tokenId(token));
    const valid = saved.exists && saved.data.token === token;
    return json(200, { success: true, enabled: valid, platform: valid ? String(saved.data.platform || "") : null });
  }

  if (action === "test") {
    const token = String(body.token || "").trim();
    if (token.length < 20 || token.length > 4096) return json(400, { error: "Enable notifications on this device first." });
    const saved = await getDocument(env, tokensPath, await tokenId(token));
    if (!saved.exists || saved.data.token !== token) return json(403, { error: "This device is not registered for WALLORA notifications." });
    const access = await getServiceAccessToken(env);
    const response = await fetch("https://fcm.googleapis.com/v1/projects/wallora-9c038/messages:send", {
      method: "POST",
      headers: { authorization: "Bearer " + access, "content-type": "application/json" },
      body: JSON.stringify({ message: {
        token,
        notification: { title: "WALLORA · Test notification", body: "Push delivery is working on this device." },
        data: { notificationId: "wallora_test_" + Date.now(), type: "test", url: "/", title: "WALLORA · Test notification", body: "Push delivery is working on this device." },
        android: { priority: "HIGH", notification: { sound: "default" } },
        webpush: { headers: { Urgency: "high", TTL: "300" }, notification: { title: "WALLORA · Test notification", body: "Push delivery is working on this device.", icon: "/wallora-notification.svg" } },
        apns: { headers: { "apns-push-type": "alert", "apns-priority": "10" }, payload: { aps: { alert: { title: "WALLORA · Test notification", body: "Push delivery is working on this device." }, sound: "default" } } }
      }})
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return json(502, { success: false, error: result.error?.message || "Firebase could not deliver the test notification." });
    return json(200, { success: true, messageId: result.name || null });
  }

  if (action === "register") {
    const token = String(body.token || "").trim();
    const platform = String(body.platform || "");
    if (token.length < 20 || token.length > 4096 || !["web", "android"].includes(platform)) {
      return json(400, { error: "A valid web or Android push token is required." });
    }
    await setDocument(env, tokensPath, await tokenId(token), {
      token, platform, userAgent: String(body.userAgent || "").slice(0, 300),
      timezone: String(body.timezone || "UTC").slice(0, 80), updatedAt: { __serverTimestamp: true }
    }, { merge: true });
    return json(200, { success: true });
  }

  if (action === "dailyPreferences") {
    const user = await getDocument(env, "users", uid);
    const current = user.data.dailyReminders || {};
    const timezone = String(body.timezone || current.timezone || "UTC").slice(0, 80);
    try { new Intl.DateTimeFormat("en", { timeZone: timezone }); }
    catch (_) { return json(400, { error: "A valid timezone is required." }); }
    const morningTime = body.morningTime === undefined ? String(current.morningTime || "08:00") : body.morningTime;
    const eveningTime = body.eveningTime === undefined ? String(current.eveningTime || "20:00") : body.eveningTime;
    if (!validTime(morningTime) || !validTime(eveningTime)) {
      return json(400, { error: "Choose valid reminder times in five-minute increments." });
    }
    if (morningTime === eveningTime) return json(400, { error: "Choose different times for morning and evening reminders." });
    const hasChanges = typeof body.enabled === "boolean" || body.morningTime !== undefined || body.eveningTime !== undefined;
    if (!hasChanges) return json(200, {
      success: true, enabled: !!current.enabled, timezone: current.timezone || timezone, morningTime, eveningTime
    });
    const enabled = typeof body.enabled === "boolean" ? body.enabled : !!current.enabled;
    if (enabled) {
      const tokens = await runQuery(env, { from: [{ collectionId: "pushTokens" }], limit: 1 }, ROOT + "/users/" + encodeURIComponent(uid));
      if (!tokens.length) return json(400, { error: "Enable push notifications on this device before turning on Daily reminders." });
    }
    await setDocument(env, "users", uid, {
      dailyReminders: { enabled, timezone, morningTime, eveningTime, updatedAt: { __serverTimestamp: true } }
    }, { merge: true });
    return json(200, { success: true, enabled, timezone, morningTime, eveningTime });
  }

  if (action === "unregister") {
    const token = String(body.token || "").trim();
    if (!token) return json(400, { error: "Push token is required." });
    await deleteDocument(env, tokensPath, await tokenId(token));
    return json(200, { success: true });
  }

  if (action === "list") {
    const rows = await runQuery(env, {
      from: [{ collectionId: "notifications" }],
      orderBy: [{ field: { fieldPath: "createdAt" }, direction: "DESCENDING" }],
      limit: 100
    }, ROOT + "/" + userPath(uid));
    const legacy = rows.filter(row => {
      const type = String(row.data.type || "").toLowerCase();
      const title = String(row.data.title || "").trim().toLowerCase();
      const text = String(row.data.body || "").trim().toLowerCase();
      return type === "test" || title === "wallora is connected" ||
        text === "this is a test notification for this device.";
    });
    for (const row of legacy) await deleteDocument(env, userPath(uid) + "/notifications", row.id);
    const notifications = rows.filter(row => !legacy.some(item => item.id === row.id)).map(row => ({
      id: row.id, title: String(row.data.title || ""), body: String(row.data.body || ""),
      type: String(row.data.type || "activity"), url: String(row.data.url || "/"),
      read: !!row.data.read, createdAt: row.data.createdAt || null
    }));
    return json(200, { success: true, notifications });
  }

  if (action === "markRead") {
    const id = String(body.id || "").trim();
    if (!/^[A-Za-z0-9_-]{10,150}$/.test(id)) return json(400, { error: "A valid notification ID is required." });
    const existing = await getDocument(env, userPath(uid) + "/notifications", id);
    if (!existing.exists) return json(404, { error: "Notification not found." });
    await setDocument(env, userPath(uid) + "/notifications", id, {
      read: true, readAt: { __serverTimestamp: true }
    }, { merge: true });
    return json(200, { success: true });
  }

  return json(400, { error: "Unsupported notification action." });
}
