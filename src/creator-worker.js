import { getDocument, setDocument, runQuery, commitWrites, encodeFields, getServiceAccessToken } from "./firestore-rest.js";

let certCache = null;
let certExpiry = 0;

function b64url(value) {
  const normalized = String(value).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
function derTlv(bytes, offset) {
  const tag = bytes[offset];
  let length = bytes[offset + 1], cursor = offset + 2;
  if (length & 128) {
    const count = length & 127; length = 0;
    for (let i = 0; i < count; i++) length = length * 256 + bytes[cursor++];
  }
  return { tag, start: offset, contentStart: cursor, end: cursor + length, next: cursor + length };
}
function certSpki(pem) {
  const body = String(pem).replace(/-----BEGIN CERTIFICATE-----|-----END CERTIFICATE-----|\s/g, "");
  const der = b64url(body);
  const outer = derTlv(der, 0), tbs = derTlv(der, outer.contentStart);
  let cursor = tbs.contentStart, field = derTlv(der, cursor);
  if (field.tag === 160) { cursor = field.next; field = derTlv(der, cursor); }
  for (let i = 0; i < 5; i++) { cursor = field.next; field = derTlv(der, cursor); }
  if (field.tag !== 48 || field.end > der.length) throw new Error("Invalid Firebase certificate.");
  return der.slice(field.start, field.end);
}
async function identity(request) {
  const match = String(request.headers.get("authorization") || "").match(/^Bearer\s+(.+)$/i);
  if (!match) throw Object.assign(new Error("Sign in to continue."), { status: 401 });
  const parts = match[1].split(".");
  if (parts.length !== 3) throw Object.assign(new Error("Your session is invalid. Sign in again."), { status: 401 });
  let header, claims;
  try {
    header = JSON.parse(new TextDecoder().decode(b64url(parts[0])));
    claims = JSON.parse(new TextDecoder().decode(b64url(parts[1])));
  } catch (_) { throw Object.assign(new Error("Your session is invalid. Sign in again."), { status: 401 }); }
  const now = Math.floor(Date.now() / 1000);
  if (header.alg !== "RS256" || !header.kid || claims.aud !== "wallora-9c038" ||
      claims.iss !== "https://securetoken.google.com/wallora-9c038" ||
      typeof claims.sub !== "string" || !claims.sub || !Number.isFinite(Number(claims.exp)) || Number(claims.exp) <= now ||
      !Number.isFinite(Number(claims.iat)) || Number(claims.iat) > now ||
      !Number.isFinite(Number(claims.auth_time)) || Number(claims.auth_time) > now) {
    throw Object.assign(new Error("Your session has expired. Sign in again."), { status: 401 });
  }
  if (!certCache || Date.now() >= certExpiry) {
    const response = await fetch("https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com");
    if (!response.ok) throw Object.assign(new Error("Sign-in verification is temporarily unavailable."), { status: 503 });
    certCache = await response.json();
    const age = Number(((response.headers.get("cache-control") || "").match(/max-age=(\d+)/i) || [])[1] || 3000);
    certExpiry = Date.now() + Math.max(60, Math.min(age, 21600)) * 1000;
  }
  const cert = certCache[header.kid];
  if (!cert) { certExpiry = 0; throw Object.assign(new Error("Your sign-in key has expired. Sign in again."), { status: 401 }); }
  const key = await crypto.subtle.importKey("spki", certSpki(cert),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64url(parts[2]),
    new TextEncoder().encode(parts[0] + "." + parts[1]));
  if (!valid) throw Object.assign(new Error("Your session could not be verified. Sign in again."), { status: 401 });
  return { uid: claims.sub, name: claims.name || "" };
}

const clean = (value, max) => String(value || "").trim().slice(0, max);
const mediaUrl = (path, origin) => String(origin || "https://wallora.walloraapp.workers.dev") + "/media/public/" + String(path).split("/").map(encodeURIComponent).join("/");
const extFor = type => type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
const reply = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});
function firestoreName(collection, id) {
  return "projects/wallora-9c038/databases/(default)/documents/" +
    String(collection).split("/").map(encodeURIComponent).join("/") + "/" + encodeURIComponent(String(id));
}
async function digestHex(value) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(value))));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}
function transformWrite(collection, id, transforms) {
  return {
    transform: {
      document: firestoreName(collection, id),
      fieldTransforms: transforms
    }
  };
}
async function recordAnalytics(env, ownerUid, type, target, actorUid, workId = "") {
  const day = new Date().toISOString().slice(0, 10);
  const bucketNo = Math.floor(Date.now() / 1800000);
  const actorHash = await digestHex(actorUid);
  const eventId = await digestHex([ownerUid, type, target, actorHash, day, bucketNo].join("|"));
  const uniqueId = await digestHex([ownerUid, type, target, actorHash, day].join("|"));
  const event = await getDocument(env, "privateAnalyticsEvents", eventId);
  if (event.exists) return false;
  const unique = await getDocument(env, "privateAnalyticsUnique", uniqueId);
  const eventFields = encodeFields({
    ownerUid, actorHash, type, target, day, createdAt: { __serverTimestamp: true }
  });
  const writes = [{
    update: { name: firestoreName("privateAnalyticsEvents", eventId), fields: eventFields },
    currentDocument: { exists: false }
  }];
  if (!unique.exists) {
    writes.push({
      update: {
        name: firestoreName("privateAnalyticsUnique", uniqueId),
        fields: encodeFields({ ownerUid, actorHash, type, target, day, createdAt: { __serverTimestamp: true } })
      },
      currentDocument: { exists: false }
    });
  }
  const field = {
    profile_view: "profileViews", wallpaper_view: "wallpaperViews",
    download: "downloads", like: "likes", save: "saves",
    follow: "follows", unfollow: "unfollows"
  }[type];
  const uniqueField = {
    profile_view: "uniqueProfileViews",
    wallpaper_view: "uniqueWallpaperViews",
    download: "uniqueDownloads"
  }[type];
  const dailyTransforms = [{ fieldPath: field, increment: { integerValue: "1" } },
    { fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }];
  if (uniqueField && !unique.exists) dailyTransforms.push({ fieldPath: uniqueField, increment: { integerValue: "1" } });
  writes.push(transformWrite("users/" + ownerUid + "/privateAnalytics", "d_" + day, dailyTransforms));
  if (workId && ["wallpaper_view", "download", "like", "save"].includes(type)) {
    const workField = type === "wallpaper_view" ? "views" : type === "download" ? "downloads" : type === "like" ? "likes" : "saves";
    const workUnique = type === "wallpaper_view" ? "uniqueViews" : type === "download" ? "uniqueDownloads" : "";
    const workTransforms = [{ fieldPath: workField, increment: { integerValue: "1" } },
      { fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }];
    if (workUnique && !unique.exists) workTransforms.push({ fieldPath: workUnique, increment: { integerValue: "1" } });
    writes.push(transformWrite("users/" + ownerUid + "/privateAnalytics", "w_" + workId + "_" + day, workTransforms));
  }
  try {
    await commitWrites(env, writes);
    return true;
  } catch (error) {
    if (error.status === 409 || error.status === 412 ||
        (error.status === 400 && /precondition|already exists|conflict/i.test(String(error.message || "")))) return false;
    throw error;
  }
}
const profileFields = p => ({
  displayName: clean(p.displayName, 60), username: clean(p.username, 24),
  bio: clean(p.bio, 160), avatarUrl: clean(p.avatarUrl, 2048),
  bannerUrl: clean(p.bannerUrl, 2048), creatorEnabled: !!p.creatorEnabled
});

async function list(env, parent, collectionId, limit = 100, where = null) {
  const parentPath = parent
    ? "projects/wallora-9c038/databases/(default)/documents/" + parent
    : "projects/wallora-9c038/databases/(default)/documents";
  const structuredQuery = { from: [{ collectionId }], limit };
  if (where) structuredQuery.where = { fieldFilter: {
    field: { fieldPath: where.field },
    op: "EQUAL",
    value: { stringValue: String(where.value) }
  }};
  const rows = await runQuery(env, structuredQuery, parentPath);
  return rows;
}

async function listSavedForWork(env, ownerUid, workId) {
  const parent = "projects/wallora-9c038/databases/(default)/documents";
  const structuredQuery = {
    from: [{ collectionId: "savedPublished", allDescendants: true }],
    where: { fieldFilter: {
      field: { fieldPath: "ownerUid" }, op: "EQUAL", value: { stringValue: ownerUid }
    }},
    limit: 1000
  };
  const rows = await runQuery(env, structuredQuery, parent);
  return rows.filter(row => row.data.workId === workId);
}

async function creatorDashboard(env, uid) {
  const profile = await getDocument(env, "publicProfiles", uid);
  if (!profile.exists || !profile.data.creatorEnabled) {
    return reply(403, { error: "Enable Creator Mode to open your private dashboard." });
  }
  const [analytics, followers, following, workRows] = await Promise.all([
    list(env, "users/" + uid, "privateAnalytics", 1000),
    list(env, "publicProfiles/" + uid, "followers", 1000),
    list(env, "publicProfiles/" + uid, "following", 1000),
    list(env, "", "publishedWallpapers", 300, { field: "ownerUid", value: uid })
  ]);
  const keys = ["profileViews","uniqueProfileViews","wallpaperViews","uniqueWallpaperViews",
    "downloads","uniqueDownloads","likes","saves","follows","unfollows"];
  const totals = Object.fromEntries(keys.map(key => [key, 0]));
  const byWork = new Map(), daily = new Map();
  for (const row of analytics) {
    const data = row.data || {};
    if (row.id.startsWith("d_")) {
      for (const key of keys) totals[key] += Number(data[key] || 0);
      daily.set(row.id.slice(2), Object.fromEntries(keys.map(key => [key, Number(data[key] || 0)])));
    } else if (row.id.startsWith("w_")) {
      const workId = clean(data.workId || row.id.split("_")[1], 80);
      const current = byWork.get(workId) || { views:0, uniqueViews:0, downloads:0, uniqueDownloads:0, likes:0, saves:0 };
      for (const key of Object.keys(current)) current[key] += Number(data[key] || 0);
      byWork.set(workId, current);
    }
  }
  const works = await Promise.all(workRows.map(async row => {
    const data = row.data || {};
    const metrics = byWork.get(row.id) || { views:0, uniqueViews:0, downloads:0, uniqueDownloads:0, likes:0, saves:0 };
    const [likes, saves] = await Promise.all([
      list(env, "publishedWallpapers/" + row.id, "likes", 1000),
      listSavedForWork(env, uid, row.id)
    ]);
    metrics.likes = likes.length;
    metrics.saves = saves.length;
    return {
      id: row.id, title: clean(data.title, 80), assetUrl: data.assetUrl || "",
      visibility: data.visibility || "private", featured: !!data.featured,
      createdAt: data.createdAt || null, metrics
    };
  }));
  works.sort((a, b) => (b.metrics.views + b.metrics.downloads) - (a.metrics.views + a.metrics.downloads));
  totals.likes = works.reduce((sum, work) => sum + work.metrics.likes, 0);
  totals.saves = works.reduce((sum, work) => sum + work.metrics.saves, 0);
  return reply(200, { success: true, data: {
    totals, followers: followers.length, following: following.length,
    publishedCount: works.filter(work => work.visibility === "public").length,
    works,
    spotlight: { status: "not_assessed", message: "Creator Spotlight eligibility criteria have not been published yet." },
    daily: Array.from(daily, ([date, values]) => ({ date, ...values }))
      .sort((a, b) => a.date.localeCompare(b.date)).slice(-30)
  }});
}

async function handleKnown(request, env, body) {
  const action = clean(body.action, 40);
  if (action === "community") {
    const [allWorks, profileRows] = await Promise.all([
      list(env, "", "publishedWallpapers", 300),
      list(env, "", "publicProfiles", 300)
    ]);
    const profiles = new Map(profileRows.map(row => [row.id, { uid: row.id, ...row.data }]));
    const works = allWorks.map(row => ({ id: row.id, ...row.data }))
      .filter(work => work.ownerUid && work.assetUrl && work.title && work.visibility === "public")
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
      .slice(0, 36);
    const ownerIds = [...new Set(works.map(work => work.ownerUid))];
    await Promise.all(ownerIds.map(async id => {
      if (!profiles.has(id)) {
        const profile = await getDocument(env, "publicProfiles", id);
        if (profile.exists) profiles.set(id, { uid: id, ...profile.data });
      }
    }));
    const creatorRows = await Promise.all(profileRows
      .filter(row => row.data.creatorEnabled)
      .map(async row => {
        const followers = await list(env, "publicProfiles/" + row.id, "followers", 1000);
        const p = row.data || {};
        return {
          uid: row.id, displayName: clean(p.displayName, 60), username: clean(p.username, 24),
          bio: clean(p.bio, 160), avatarUrl: clean(p.avatarUrl, 2048), followers: followers.length
        };
      }));
    const workRows = await Promise.all(works.map(async work => {
      const p = profiles.get(work.ownerUid) || {};
      const likes = await list(env, "publishedWallpapers/" + work.id, "likes", 1000);
      return {
        id: work.id, title: clean(work.title, 80), description: clean(work.description, 240),
        assetUrl: work.assetUrl, ownerUid: work.ownerUid,
        ownerName: clean(p.displayName, 60) || "WALLORA member",
        ownerUsername: clean(p.username, 24), ownerAvatarUrl: clean(p.avatarUrl, 2048),
        likes: likes.length, featured: !!work.featured, createdAt: work.createdAt || null
      };
    }));
    creatorRows.sort((a, b) => b.followers - a.followers);
    workRows.sort((a, b) => b.likes - a.likes);
    return reply(200, {
      success: true, creators: creatorRows.slice(0, 24),
      popular: workRows.slice(0, 8), gallery: workRows.slice(0, 36)
    });
  }
  if (action === "checkPublicMedia") {
    const assetPath = clean(body.assetPath, 500);
    const profileMatch = assetPath.match(/^profileMedia\/([A-Za-z0-9_-]{6,128})\/(avatar|banner)\.(jpg|png|webp)$/);
    if (profileMatch) {
      const profile = await getDocument(env, "publicProfiles", profileMatch[1]);
      const field = profileMatch[2] === "avatar" ? "avatarPath" : "bannerPath";
      return reply(200, { success: true, public: !!(profile.exists && profile.data[field] === assetPath) });
    }
    const workMatch = assetPath.match(/^publishedWallpapers\/([A-Za-z0-9_-]{6,128})\/([A-Za-z0-9_-]{8,80})\/original\.(jpg|png|webp)$/);
    if (workMatch) {
      const work = await getDocument(env, "publishedWallpapers", workMatch[2]);
      return reply(200, { success: true, public: !!(work.exists && work.data.ownerUid === workMatch[1] &&
        work.data.assetPath === assetPath && work.data.storageProvider === "r2" && work.data.visibility === "public") });
    }
    return reply(200, { success: true, public: false });
  }

  if (action === "communityForProfile") {
    const ownerUid = clean(body.ownerUid, 128);
    if (!ownerUid) return reply(400, { error: "Profile ID is required." });
    const ref = await getDocument(env, "communities", ownerUid);
    if (!ref.exists || ref.data.status !== "active") return reply(200, { success: true, community: null });
    const [profile, members] = await Promise.all([
      getDocument(env, "publicProfiles", ownerUid),
      list(env, "communities/" + ownerUid, "members", 1000)
    ]);
    const p = profile.data || {}, v = ref.data || {};
    return reply(200, { success: true, community: {
      id: ownerUid, ownerUid, name: clean(v.name, 48), description: clean(v.description, 180),
      creatorName: clean(p.displayName, 60), creatorUsername: clean(p.username, 24),
      avatarUrl: clean(p.avatarUrl, 2048), memberCount: members.length
    }});
  }
  if (action === "communities") {
    const rows = await list(env, "", "communities", 60, { field: "status", value: "active" });
    const communities = await Promise.all(rows.map(async row => {
      const [profile, members] = await Promise.all([
        getDocument(env, "publicProfiles", row.id),
        list(env, "communities/" + row.id, "members", 1000)
      ]);
      const p = profile.data || {}, v = row.data || {};
      return {
        id: row.id, ownerUid: row.id, name: clean(v.name, 48), description: clean(v.description, 180),
        creatorName: clean(p.displayName, 60) || "WALLORA creator",
        creatorUsername: clean(p.username, 24), avatarUrl: clean(p.avatarUrl, 2048),
        memberCount: members.length, createdAt: v.createdAt || null
      };
    }));
    communities.sort((a, b) => b.memberCount - a.memberCount);
    return reply(200, { success: true, communities });
  }

  if (action === "authorizeMediaUpload" || action === "setCreatorMode" ||
      action === "myWorks" || action === "publicWorks" || action === "searchUser" ||
      action === "discover" || action === "dashboard" || action === "myCommunity" ||
      action === "createCommunity" || action === "joinCommunity" || action === "leaveCommunity") {
    const user = await identity(request), uid = user.uid;
    const profileDoc = await getDocument(env, "publicProfiles", uid);
    const profile = profileDoc.data || {};

    if (action === "authorizeMediaUpload") {
      const kind = clean(body.kind, 20), type = clean(body.contentType, 40), size = Number(body.contentLength || 0);
      if (!["image/jpeg", "image/png", "image/webp"].includes(type)) return reply(415, { error: "Choose a JPEG, PNG or WebP image." });
      const ext = extFor(type);
      let assetPath = "";
      if (kind === "avatar" || kind === "banner") {
        if (!size || size > 5 * 1024 * 1024) return reply(413, { error: "Profile images must be under 5 MB." });
        assetPath = "profileMedia/" + uid + "/" + kind + "." + ext;
      } else if (kind === "wallpaper") {
        const workId = clean(body.workId, 80);
        if (!profile.creatorEnabled) return reply(403, { error: "Enable Creator Mode before publishing." });
        if (!/^[A-Za-z0-9_-]{8,80}$/.test(workId)) return reply(400, { error: "Invalid wallpaper ID." });
        if (!size || size < 1024 || size > 15 * 1024 * 1024) return reply(413, { error: "Wallpaper must be between 1 KB and 15 MB." });
        assetPath = "publishedWallpapers/" + uid + "/" + workId + "/original." + ext;
      } else return reply(400, { error: "Unsupported media type." });
      return reply(200, { success: true, uid, assetPath, assetUrl: mediaUrl(assetPath, new URL(request.url).origin) });
    }

    if (action === "myCommunity") {
      const [collections, community] = await Promise.all([
        list(env, "users/" + uid, "collections", 1000),
        getDocument(env, "communities", uid)
      ]);
      const members = community.exists ? await list(env, "communities/" + uid, "members", 1000) : [];
      const joined = members.some(row => row.id === uid);
      return reply(200, {
        success: true, community: community.exists ? {
          id: uid, ownerUid: uid, name: clean(community.data.name, 48),
          description: clean(community.data.description, 180), memberCount: members.length
        } : null,
        eligible: collections.length >= 10, collectionCount: collections.length, joined
      });
    }

    if (action === "createCommunity") {
      if (!profile.creatorEnabled) return reply(403, { error: "Enable Creator Mode before creating a community." });
      const name = clean(body.name, 48), description = clean(body.description, 180);
      if (name.length < 3) return reply(400, { error: "Community name must be at least 3 characters." });
      const collections = await list(env, "users/" + uid, "collections", 1000);
      if (collections.length < 10) return reply(403, {
        error: "Create 10 collections first to unlock your community.", collectionCount: collections.length, required: 10
      });
      const existing = await getDocument(env, "communities", uid);
      if (existing.exists) return reply(409, { error: "You already have a community." });
      const now = { __serverTimestamp: true };
      await setDocument(env, "communities", uid, {
        ownerUid: uid, name, description, status: "active", createdAt: now, updatedAt: now
      }, { create: true });
      await setDocument(env, "communities/" + uid + "/members", uid, {
        uid, role: "owner", joinedAt: now
      }, { merge: true });
      return reply(200, { success: true, community: { id: uid, ownerUid: uid, name, description, memberCount: 1 }, collectionCount: collections.length });
    }

    if (action === "joinCommunity" || action === "leaveCommunity") {
      const ownerUid = clean(body.ownerUid, 128);
      if (!ownerUid || ownerUid === uid) return reply(400, { error: "Choose a community to join." });
      const community = await getDocument(env, "communities", ownerUid);
      if (!community.exists || community.data.status !== "active") return reply(404, { error: "Community not found." });
      const collection = "communities/" + ownerUid + "/members";
      if (action === "joinCommunity") {
        await setDocument(env, collection, uid, {
          uid, role: "member", joinedAt: { __serverTimestamp: true }
        }, { merge: true });
      } else {
        const member = await getDocument(env, collection, uid);
        if (member.exists) await commitWrites(env, [{
          delete: firestoreName(collection, uid), currentDocument: { exists: true }
        }]);
      }
      const members = await list(env, "communities/" + ownerUid, "members", 1000);
      return reply(200, { success: true, joined: action === "joinCommunity", memberCount: members.length });
    }

    if (action === "setCreatorMode") {
      if (typeof body.enabled !== "boolean") return reply(400, { error: "Choose whether Creator Mode should be enabled." });
      const next = {
        uid,
        displayName: clean(profile.displayName || user.name || "WALLORA member", 60),
        username: clean(profile.username, 24), bio: clean(profile.bio, 160),
        avatarUrl: clean(profile.avatarUrl, 2048), bannerUrl: clean(profile.bannerUrl, 2048),
        creatorEnabled: body.enabled,
        updatedAt: { __serverTimestamp: true }
      };
      if (!profile.createdAt) next.createdAt = { __serverTimestamp: true };
      await setDocument(env, "publicProfiles", uid, next, { merge: true });
      return reply(200, { success: true, creatorEnabled: body.enabled });
    }

    if (action === "dashboard") return await creatorDashboard(env, uid);

    if (action === "engagementState") {
      const workId = clean(body.workId, 80);
      const work = await getDocument(env, "publishedWallpapers", workId);
      if (!work.exists || work.data.visibility !== "public") return reply(404, { error: "Published wallpaper not found." });
      const [like, save] = await Promise.all([
        getDocument(env, "publishedWallpapers/" + workId + "/likes", uid),
        getDocument(env, "users/" + uid + "/savedPublished", workId)
      ]);
      return reply(200, { success: true, liked: like.exists, saved: save.exists, ownWork: work.data.ownerUid === uid });
    }

    if (action === "event") {
      const type = clean(body.type, 32);
      const allowed = ["profile_view", "wallpaper_view", "download", "follow", "unfollow"];
      if (!allowed.includes(type)) return reply(400, { error: "Unsupported analytics event." });
      let ownerUid = clean(body.ownerUid, 128), workId = clean(body.workId, 80);
      if (type === "profile_view" || type === "follow" || type === "unfollow") {
        if (!ownerUid || ownerUid === uid) return reply(200, { success: true, recorded: false });
        const targetProfile = await getDocument(env, "publicProfiles", ownerUid);
        if (!targetProfile.exists) return reply(404, { error: "Public profile not found." });
      } else {
        if (!workId) return reply(400, { error: "Published wallpaper ID is required." });
        const work = await getDocument(env, "publishedWallpapers", workId);
        if (!work.exists || work.data.visibility !== "public") return reply(404, { error: "Published wallpaper not found." });
        ownerUid = clean(work.data.ownerUid, 128);
        if (ownerUid === uid) return reply(200, { success: true, recorded: false });
      }
      const target = workId || ownerUid;
      const recorded = await recordAnalytics(env, ownerUid, type, target, uid, workId);
      return reply(200, { success: true, recorded });
    }

    if (action === "engage") {
      const type = clean(body.type, 12), workId = clean(body.workId, 80);
      if (type !== "like" && type !== "save") return reply(400, { error: "Unsupported engagement type." });
      if (!workId) return reply(400, { error: "Published wallpaper ID is required." });
      const work = await getDocument(env, "publishedWallpapers", workId);
      if (!work.exists || work.data.visibility !== "public") return reply(404, { error: "Published wallpaper not found." });
      const ownerUid = clean(work.data.ownerUid, 128);
      if (ownerUid === uid) return reply(200, { success: true, active: false, ownWork: true });
      const collection = type === "like" ? "publishedWallpapers/" + workId + "/likes" : "users/" + uid + "/savedPublished";
      const id = type === "like" ? uid : workId;
      const edge = await getDocument(env, collection, id);
      const name = firestoreName(collection, id);
      if (edge.exists) {
        await commitWrites(env, [{ delete: name, currentDocument: { exists: true } }]);
        return reply(200, { success: true, active: false });
      }
      const fields = encodeFields({
        uid, workId, ownerUid, createdAt: { __serverTimestamp: true }
      });
      await commitWrites(env, [{
        update: { name, fields },
        currentDocument: { exists: false }
      }]);
      try { await recordAnalytics(env, ownerUid, type, workId, uid, workId); }
      catch (error) { console.warn("[WALLORA engagement analytics]", error && error.message); }
      return reply(200, { success: true, active: true });
    }

    if (action === "myWorks" || action === "publicWorks") {
      const ownerUid = action === "myWorks" ? uid : clean(body.ownerUid, 128);
      if (action === "myWorks" && !profile.creatorEnabled) return reply(403, { error: "Enable Creator Mode to manage publications." });
      if (!ownerUid) return reply(400, { error: "Profile ID is required." });
      const rows = await list(env, "", "publishedWallpapers", 200, { field: "ownerUid", value: ownerUid });
      const works = rows.filter(row => row.data.ownerUid === ownerUid &&
        (action === "myWorks" || row.data.visibility === "public"))
        .map(row => ({
          id: row.id, title: clean(row.data.title, 80), description: clean(row.data.description, 240),
          assetUrl: row.data.assetUrl || "", visibility: row.data.visibility || "private",
          featured: !!row.data.featured, createdAt: row.data.createdAt || null
        })).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
      return reply(200, { success: true, works });
    }

    if (action === "publish") {
      if (!profile.creatorEnabled) return reply(403, { error: "Enable Creator Mode before publishing." });
      const workId = clean(body.workId, 80), title = clean(body.title, 80);
      const description = clean(body.description, 240), assetPath = clean(body.assetPath, 300);
      if (!/^[A-Za-z0-9_-]{8,80}$/.test(workId) || title.length < 2) return reply(400, { error: "Add a title and try publishing again." });
      const expected = new RegExp("^publishedWallpapers/" + uid + "/" + workId + "/original\\.(jpg|png|webp)$");
      if (!expected.test(assetPath)) return reply(400, { error: "Invalid wallpaper upload path." });
      const assetUrl = mediaUrl(assetPath, new URL(request.url).origin);
      if (String(body.assetUrl || "") !== assetUrl) return reply(400, { error: "The R2 wallpaper upload was not found. Upload it again." });
      const ref = await getDocument(env, "publishedWallpapers", workId);
      if (ref.exists && ref.data.ownerUid !== uid) return reply(409, { error: "That publication ID is already in use." });
      const fields = {
        ownerUid: uid, title, description, assetPath, assetUrl, storageProvider: "r2",
        mimeType: assetPath.endsWith(".png") ? "image/png" : assetPath.endsWith(".webp") ? "image/webp" : "image/jpeg",
        size: Number(body.size || 0), visibility: "public", featured: ref.exists ? !!ref.data.featured : false,
        updatedAt: { __serverTimestamp: true }
      };
      if (!ref.exists || !ref.data.createdAt) fields.createdAt = { __serverTimestamp: true };
      await setDocument(env, "publishedWallpapers", workId, fields, { merge: true });
      return reply(200, { success: true, work: { id: workId, title, description, assetUrl, featured: fields.featured } });
    }

    if (action === "republish" || action === "unpublish" || action === "feature") {
      const workId = clean(body.workId, 80);
      if (!/^[A-Za-z0-9_-]{8,80}$/.test(workId)) return reply(400, { error: "Published wallpaper ID is required." });
      const work = await getDocument(env, "publishedWallpapers", workId);
      if (!work.exists || work.data.ownerUid !== uid) return reply(404, { error: "Published wallpaper not found." });
      if (action === "republish") {
        if (!profile.creatorEnabled) return reply(403, { error: "Enable Creator Mode to republish work." });
        const path = String(work.data.assetPath || "");
        if (!/^publishedWallpapers\/[A-Za-z0-9_-]{6,128}\/[A-Za-z0-9_-]{8,80}\/original\.(jpg|png|webp)$/.test(path)) {
          return reply(404, { error: "The original wallpaper file is missing. Upload it again." });
        }
        if (work.data.storageProvider === "r2") {
          const object = await env.WALLORA_MEDIA.head(path);
          if (!object) return reply(404, { error: "The original wallpaper file is missing. Upload it again." });
        } else {
          const token = await getServiceAccessToken(env);
          const bucket = String(env.FIREBASE_STORAGE_BUCKET || "wallora-9c038.firebasestorage.app");
          const url = "https://storage.googleapis.com/storage/v1/b/" + encodeURIComponent(bucket) +
            "/o/" + encodeURIComponent(path);
          const response = await fetch(url, { headers: { authorization: "Bearer " + token } });
          if (response.status === 404) return reply(404, { error: "The original wallpaper file is missing. Upload it again." });
          if (!response.ok) throw new Error("Legacy wallpaper storage could not be checked.");
        }
        await setDocument(env, "publishedWallpapers", workId, {
          visibility: "public", updatedAt: { __serverTimestamp: true }
        }, { merge: true });
        return reply(200, { success: true });
      }
      if (action === "unpublish") {
        await setDocument(env, "publishedWallpapers", workId, {
          visibility: "private", featured: false, updatedAt: { __serverTimestamp: true }
        }, { merge: true });
        return reply(200, { success: true });
      }
      if (!profile.creatorEnabled) return reply(403, { error: "Enable Creator Mode to manage featured work." });
      const featured = !!body.featured;
      if (featured) {
        const current = await list(env, "", "publishedWallpapers", 300, { field: "ownerUid", value: uid });
        const count = current.filter(row => row.data.visibility === "public" && row.data.featured).length;
        if (!work.data.featured && count >= 3) return reply(400, { error: "You can feature up to three wallpapers." });
      }
      await setDocument(env, "publishedWallpapers", workId, {
        featured, updatedAt: { __serverTimestamp: true }
      }, { merge: true });
      return reply(200, { success: true, featured });
    }

    if (action === "searchUser") {
      const username = clean(body.username, 24).replace(/^@/, "").toLowerCase();
      if (!/^[a-z0-9_]{3,20}$/.test(username)) return reply(400, { error: "Enter a valid username." });
      const index = await getDocument(env, "usernames", username);
      let targetUid = clean(index.data.uid, 128), target = null;
      if (!targetUid) {
        const profiles = await list(env, "", "publicProfiles", 300);
        target = profiles.find(row => clean(row.data.username, 24).toLowerCase() === username ||
          clean(row.data.displayName, 60).toLowerCase() === username) || null;
        targetUid = target ? target.id : "";
      }
      if (!targetUid) return reply(200, { success: true, person: null });
      if (targetUid === uid) return reply(200, { success: true, self: true });
      target = target || await getDocument(env, "publicProfiles", targetUid);
      if (!target || target.exists === false) return reply(200, { success: true, person: null });
      const following = await getDocument(env, "users/" + uid + "/following", targetUid);
      const followers = await list(env, "publicProfiles/" + targetUid, "followers", 1000);
      return reply(200, { success: true, person: {
        uid: targetUid, ...profileFields(target.data), followers: followers.length, following: following.exists
      }});
    }

    if (action === "discover") {
      const profiles = await list(env, "", "publicProfiles", 100);
      const followingRows = await list(env, "users/" + uid, "following", 1000);
      const followingIds = new Set(followingRows.map(row => row.id));
      const people = await Promise.all(profiles.filter(row => row.id !== uid).map(async row => {
        const followers = await list(env, "publicProfiles/" + row.id, "followers", 1000);
        return { uid: row.id, ...profileFields(row.data), followers: followers.length, following: followingIds.has(row.id) };
      }));
      people.sort((a, b) => Number(b.creatorEnabled) - Number(a.creatorEnabled) || b.followers - a.followers);
      return reply(200, { success: true, people: people.slice(0, 24) });
    }
  }
  return null;
}

export async function handleCreator(request, env) {
  if (request.method === "OPTIONS") return reply(204, {});
  if (request.method !== "POST") return reply(405, { error: "Method not allowed." });
  let body;
  try { body = await request.json(); } catch (_) { return reply(400, { error: "Invalid request body." }); }
  try {
    return await handleKnown(request, env, body);
  } catch (error) {
    const status = Number(error && error.status) || 500;
    if (status >= 500) console.error("[WALLORA Cloudflare creator]", error && error.message);
    return reply(status, { error: status >= 500 ? "Creator services are temporarily unavailable. Please try again." : String(error.message || "Creator request failed.") });
  }
}
