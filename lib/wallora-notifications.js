const crypto = require("node:crypto");

function tokenId(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

async function sendToUser({ admin, db, uid, notification }) {
  const title = String(notification && notification.title || "WALLORA").trim().slice(0, 80);
  const body = String(notification && notification.body || "").trim().slice(0, 180);
  const type = String(notification && notification.type || "activity").trim().slice(0, 32);
  const url = String(notification && notification.url || "/").trim().slice(0, 500);
  if (!uid || !title || !body) throw new Error("A recipient, title and message are required.");

  const noticeId = String(notification.id || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 140);
  const inboxRef = db.collection("users").doc(uid).collection("notifications").doc(noticeId || undefined);
  await inboxRef.set({
    title, body, type, url, read: false,
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  });

  const tokensSnap = await db.collection("users").doc(uid).collection("pushTokens").get();
  const tokens = tokensSnap.docs.map(d => ({ id: d.id, token: d.data().token })).filter(x => x.token);
  if (!tokens.length) return { stored: true, delivered: 0, invalid: 0 };

  const result = await admin.messaging().sendEachForMulticast({
    tokens: tokens.map(x => x.token),
    notification: { title, body },
    data: { notificationId: inboxRef.id, type, url },
    webpush: { notification: { title, body, icon: "/icons/wallora-notification.png", badge: "/icons/wallora-badge.png", data: { url } }, fcmOptions: { link: url.startsWith("https://") ? url : undefined } },
    android: { priority: "high", notification: { channelId: "wallora_updates", clickAction: "OPEN_WALLORA" } }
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
  return { stored: true, delivered: result.successCount, invalid: result.failureCount };
}

module.exports = { sendToUser, tokenId };
