import { getDocument, setDocument, runQuery, getServiceAccessToken } from "./firestore-rest.js";
import { morning, evening } from "./daily-content.js";

const PROJECT_ID = "wallora-9c038";
const ROOT = "projects/" + PROJECT_ID + "/databases/(default)/documents";

function localParts(date, timezone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return {
    date: values.year + "-" + values.month + "-" + values.day,
    hour: Number(values.hour), minute: Number(values.minute)
  };
}
function dailyItem(date, period) {
  const [year, month, day] = date.split("-").map(Number);
  const index = Math.floor((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / 86400000);
  const pool = period === "evening" ? evening : morning;
  const item = pool[index % pool.length];
  return { title: item[0], body: item[1] + " " + item[2] };
}
function due(value, local) {
  const parts = String(value || "").split(":").map(Number);
  if (parts.length !== 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) return false;
  const current = local.hour * 60 + local.minute, target = parts[0] * 60 + parts[1];
  return current >= target && current < target + 30;
}
async function sendPush(env, token, notice) {
  const access = await getServiceAccessToken(env);
  const response = await fetch("https://fcm.googleapis.com/v1/projects/" + PROJECT_ID + "/messages:send", {
    method: "POST",
    headers: { authorization: "Bearer " + access, "content-type": "application/json" },
    body: JSON.stringify({ message: {
      token,
      notification: { title: notice.title, body: notice.body },
      data: { notificationId: notice.id, type: "daily", url: "/", title: notice.title, body: notice.body },
      android: { priority: "HIGH", notification: { sound: "default" } },
      webpush: { headers: { Urgency: "high", TTL: "3600" }, notification: {
        title: notice.title, body: notice.body, icon: "/android/app/src/main/res/mipmap-mdpi/ic_launcher.jpg", requireInteraction: true
      }},
      apns: { headers: { "apns-push-type": "alert", "apns-priority": "10" },
        payload: { aps: { alert: { title: notice.title, body: notice.body }, sound: "default" } } }
    }})
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error?.message || "Firebase push delivery failed.");
  return true;
}
async function processUser(env, user, now, stats) {
  const prefs = user.data.dailyReminders || {};
  if (!prefs.enabled) return;
  let local;
  try { local = localParts(now, String(prefs.timezone || "UTC")); }
  catch (_) { stats.skipped++; return; }
  const periods = [];
  if (due(prefs.morningTime || "08:00", local)) periods.push("morning");
  if (due(prefs.eveningTime || "20:00", local)) periods.push("evening");
  for (const period of periods) {
    const sendId = local.date.replace(/-/g, "") + "_" + period;
    const lockPath = "users/" + user.id + "/dailyReminderSends";
    const lock = await getDocument(env, lockPath, sendId);
    const data = lock.data || {};
    const started = Date.parse(data.startedAt || "");
    if (data.status === "sent" || (data.status === "sending" && Number.isFinite(started) && now.getTime() - started < 600000)) {
      stats.skipped++; continue;
    }
    const startedAt = now.toISOString();
    await setDocument(env, lockPath, sendId, {
      status: "sending", period, date: local.date, startedAt
    }, { merge: true });
    try {
      const tokens = await runQuery(env, {
        from: [{ collectionId: "pushTokens" }], limit: 100
      }, ROOT + "/users/" + encodeURIComponent(user.id));
      const validTokens = tokens.map(row => String(row.data.token || "")).filter(Boolean);
      if (!validTokens.length) throw new Error("No registered push device is available.");
      const item = dailyItem(local.date, period);
      const notice = {
        id: "daily_" + sendId,
        title: period === "morning" ? "WALLORA Daily · Morning" : "WALLORA Daily · Evening",
        body: item.title + " — " + item.body
      };
      await setDocument(env, "users/" + user.id + "/notifications", notice.id, {
        title: notice.title, body: notice.body, type: "daily", url: "/", read: false,
        createdAt: { __serverTimestamp: true }
      }, { merge: true });
      let delivered = 0, lastError = "";
      for (const token of validTokens) {
        try { await sendPush(env, token, notice); delivered++; }
        catch (error) { lastError = String(error.message || "Push delivery failed."); }
      }
      if (!delivered) throw new Error(lastError || "No device accepted the reminder.");
      await setDocument(env, lockPath, sendId, {
        status: "sent", sentAt: { __serverTimestamp: true }, title: item.title, delivered
      }, { merge: true });
      stats.sent++;
    } catch (error) {
      await setDocument(env, lockPath, sendId, {
        status: "failed", error: String(error.message || "send failed").slice(0, 240),
        failedAt: { __serverTimestamp: true }
      }, { merge: true });
      stats.failed++;
    }
  }
}
export async function runDailyReminders(env) {
  const now = new Date();
  const users = await runQuery(env, {
    from: [{ collectionId: "users" }],
    where: { fieldFilter: { field: { fieldPath: "dailyReminders.enabled" }, op: "EQUAL", value: { booleanValue: true } } },
    limit: 500
  });
  const stats = { considered: users.length, sent: 0, skipped: 0, failed: 0, at: now.toISOString() };
  for (const user of users) await processUser(env, user, now, stats);
  return stats;
}
