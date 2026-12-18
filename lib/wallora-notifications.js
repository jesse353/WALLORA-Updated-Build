const crypto = require("node:crypto");

function tokenId(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

async function sendToUser({ admin, db, uid, notification, onlyToken = "", storeInbox = true }) {
  const title = String(notification && notification.title || "WALLORA").trim().slice(0, 80);
  const body = String(notification && notification.body || "").trim().slice(0, 180);
  const type = String(notification && notification.type || "activity").trim().slice(0, 32);
  const url = String(notification && notification.url || "/").trim().slice(0, 500);
  if (!uid || !title || !body) throw new Error("A recipient, title and message are required.");

  const noticeId = String(notification.id || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 140);
  const inboxCollection = db.collection("users").doc(uid).collection("notifications");
  const inboxRef = storeInbox ? (noticeId ? inboxCollection.doc(noticeId) : inboxCollection.doc()) : null;
  if (inboxRef) await inboxRef.set({
    title, body, type, url, read: false,
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  });
  const notificationId = inboxRef ? inboxRef.id : crypto.randomUUID();

  const tokensSnap = await db.collection("users").doc(uid).collection("pushTokens").get();
  const tokens = tokensSnap.docs.map(d => ({ id: d.id, token: d.data().token }))
    .filter(x => x.token && (!onlyToken || x.token === onlyToken));
  if (!tokens.length) return { stored: true, delivered: 0, invalid: 0 };

  const result = await admin.messaging().sendEachForMulticast({
    tokens: tokens.map(x => x.token),
    // Include a visible notification payload. iOS Safari Home Screen web apps
    // do not support invisible/data-only pushes; APNs must receive an alert payload.
    notification: { title, body },
    data: { notificationId, type, url, title, body },
    webpush: {
      headers: { Urgency: "high", TTL: "3600" },
      notification: { title, body, icon: "/apple-touch-icon.png", requireInteraction: true }
    },
    apns: {
      headers: { "apns-push-type": "alert", "apns-priority": "10" },
      payload: { aps: { alert: { title, body }, sound: "default" } }
    },
    android: { priority: "high", notification: { title, body, sound: "default" } }
  });

  const stale = [];
  result.responses.forEach((response, index) => {
    if (!response.success && response.error && [
      "messaging/invalid-registration-token",
      "messaging/registration-token-not-registered"
    ].includes(response.error.code)) stale.push(tokens[index].id);
  });
  if (stale.length) {
    const batch = db.batch();
    stale.forEach(id => batch.delete(db.collection("users").doc(uid).collection("pushTokens").doc(id)));
    await batch.commit();
  }
  return { stored: !!inboxRef, delivered: result.successCount, invalid: result.failureCount };
}

module.exports = { sendToUser, tokenId };
