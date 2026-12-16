const crypto = require("node:crypto");
const admin = require("firebase-admin");

function json(res, status, body) {
  return res.status(status).setHeader("Cache-Control", "no-store").json(body);
}
function hash(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}
function service() {
  if (!admin.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!raw) throw new Error("Firebase service account is not configured");
    let account;
    try { account = JSON.parse(raw); } catch (_) { throw new Error("Firebase service account JSON is invalid"); }
    if (!account.project_id || !account.client_email || !account.private_key) throw new Error("Firebase service account JSON is incomplete");
    admin.initializeApp({ credential: admin.credential.cert(account), projectId: account.project_id, storageBucket: process.env.FIREBASE_STORAGE_BUCKET || "wallora-9c038.firebasestorage.app" });
  }
  return { auth: admin.auth(), db: admin.firestore(), bucket: admin.storage().bucket() };
}
function allowedOrigin(req) {
  const allowed = String(process.env.WALLORA_ALLOWED_ORIGINS || "").split(",").map(x => {
    try { return new URL(x.trim()).origin; } catch (_) { return ""; }
  }).filter(Boolean);
  const supplied = String(req.headers.origin || "").trim();
  if (supplied && supplied.toLowerCase() !== "null") {
    try { const parsed = new URL(supplied), origin = parsed.origin; const previewHosts = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].map(x => String(x || "").toLowerCase()).filter(Boolean); const currentPreview = process.env.VERCEL_ENV === "preview" && previewHosts.includes(parsed.host.toLowerCase()); return allowed.includes(origin) || currentPreview ? origin : ""; }
    catch (_) { return ""; }
  }
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim().toLowerCase();
  const proto = String(req.headers["x-forwarded-proto"] || "https").split(",")[0].trim().toLowerCase();
  if (!host || !/^[a-z0-9.-]+(?::[0-9]+)?$/.test(host) || !/^https?$/.test(proto)) return "";
  const origin = proto + "://" + host;
  const previewHosts = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].map(x => String(x || "").toLowerCase()).filter(Boolean); const currentPreview = process.env.VERCEL_ENV === "preview" && previewHosts.includes(host);
  return allowed.includes(origin) || currentPreview ? origin : "";
}
async function identity(req, auth) {
  const header = String(req.headers.authorization || "");
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) { const e = new Error("Sign in to continue."); e.status = 401; throw e; }
  try { return await auth.verifyIdToken(match[1], true); }
  catch (_) { const e = new Error("Your session has expired. Sign in again."); e.status = 401; throw e; }
}
const DAY = () => new Date().toISOString().slice(0, 10);
const clean = (v, max) => String(v || "").trim().slice(0, max);
const MEDIA_PUBLIC_ORIGIN = "https://wallora.jesseessej049.workers.dev";
function mediaPublicUrl(assetPath) {
  return MEDIA_PUBLIC_ORIGIN + "/media/public/" + String(assetPath).split("/").map(encodeURIComponent).join("/");
}
function imageExtension(type) {
  return type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
}
function counters() {
  return { profileViews:0, uniqueProfileViews:0, wallpaperViews:0, uniqueWallpaperViews:0,
    downloads:0, uniqueDownloads:0, likes:0, saves:0, follows:0, unfollows:0 };
}
async function dashboard(db, uid) {
  const profileRef = db.collection("publicProfiles").doc(uid);
  const profileSnap = await profileRef.get();
  if (!profileSnap.exists || !profileSnap.data().creatorEnabled) {
    const e = new Error("Enable Creator Mode to open your private dashboard."); e.status = 403; throw e;
  }
  const [aggSnap, followers, following, worksSnap] = await Promise.all([
    db.collection("users").doc(uid).collection("privateAnalytics").get(),
    profileRef.collection("followers").count().get(),
    profileRef.collection("following").count().get(),
    db.collection("publishedWallpapers").where("ownerUid", "==", uid).get()
  ]);
  const totals = counters(), byWork = new Map(), daily = new Map();
  aggSnap.forEach(doc => {
    const data = doc.data() || {};
    if (doc.id.startsWith("d_")) {
      for (const key of Object.keys(totals)) totals[key] += Number(data[key] || 0);
      daily.set(doc.id.slice(2), Object.fromEntries(Object.keys(totals).map(k => [k, Number(data[k] || 0)])));
    } else if (doc.id.startsWith("w_")) {
      const workId = String(data.workId || doc.id.split("_")[1] || "");
      const cur = byWork.get(workId) || { views:0, uniqueViews:0, downloads:0, uniqueDownloads:0, likes:0, saves:0 };
      for (const key of Object.keys(cur)) cur[key] += Number(data[key] || 0);
      byWork.set(workId, cur);
    }
  });
  const works = await Promise.all(worksSnap.docs.map(async d => {
    const v = d.data() || {}, metrics=byWork.get(d.id) || {views:0,uniqueViews:0,downloads:0,uniqueDownloads:0,likes:0,saves:0};
    const [likes,saves] = await Promise.all([
      d.ref.collection("likes").count().get(),
      db.collectionGroup("savedPublished").where("ownerUid","==",uid).where("workId","==",d.id).count().get()
    ]);
    metrics.likes=likes.data().count; metrics.saves=saves.data().count;
    return { id:d.id, title:clean(v.title,80), assetUrl:v.assetUrl || "", visibility:v.visibility || "private", featured:!!v.featured,
      createdAt:v.createdAt && v.createdAt.toDate ? v.createdAt.toDate().toISOString() : null, metrics };
  }));
  works.sort((a,b) => (b.metrics.views+b.metrics.downloads)-(a.metrics.views+a.metrics.downloads));
  totals.likes=works.reduce((n,w)=>n+w.metrics.likes,0);
  totals.saves=works.reduce((n,w)=>n+w.metrics.saves,0);
  return { totals, followers:followers.data().count, following:following.data().count,
    publishedCount:works.filter(w => w.visibility === "public").length, works, spotlight:{status:"not_assessed",message:"Creator Spotlight eligibility criteria have not been published yet."}, daily:Array.from(daily,([date,values])=>({date,...values})).sort((a,b)=>a.date.localeCompare(b.date)).slice(-30) };
}
module.exports = async function handler(req, res) {
  const origin = allowedOrigin(req);
  if (origin) { res.setHeader("Access-Control-Allow-Origin", origin); res.setHeader("Vary", "Origin"); res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS"); res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization"); }
  if (req.method === "OPTIONS") return origin ? res.status(204).end() : json(res,403,{error:"Origin not allowed."});
  if (req.method !== "POST") return json(res,405,{error:"Method not allowed."});
  if (!origin) return json(res,403,{error:"This WALLORA address is not authorised for creator services."});
  try {
    const {auth,db,bucket}=service();
    const body=req.body && typeof req.body==="object" ? req.body : {};
    const action=String(body.action || "");
    // Public, read-only showcase data. No sign-in is required to browse community work.
    if (action==="community") {
      const [worksSnap,profilesSnap]=await Promise.all([
        db.collection("publishedWallpapers").where("visibility","==","public").get(),
        db.collection("publicProfiles").where("creatorEnabled","==",true).get()
      ]);
      const profiles=new Map(profilesSnap.docs.map(d=>[d.id,{uid:d.id,...(d.data()||{})}]));
      const works=worksSnap.docs.map(d=>({id:d.id,...(d.data()||{})}))
        .filter(w=>w.ownerUid && w.assetUrl && w.title)
        .sort((a,b)=>{
          const at=a.createdAt&&a.createdAt.toMillis?a.createdAt.toMillis():0;
          const bt=b.createdAt&&b.createdAt.toMillis?b.createdAt.toMillis():0;
          return bt-at;
        }).slice(0,36);
      const ownerIds=[...new Set(works.map(w=>w.ownerUid))];
      await Promise.all(ownerIds.map(async id=>{
        if(!profiles.has(id)){
          const snap=await db.collection("publicProfiles").doc(id).get();
          if(snap.exists)profiles.set(id,{uid:id,...(snap.data()||{})});
        }
      }));
      const [creatorRows,workRows]=await Promise.all([
        Promise.all(profilesSnap.docs.map(async d=>{
          const p=profiles.get(d.id)||{};
          const followers=await d.ref.collection("followers").count().get();
          return {uid:d.id,displayName:clean(p.displayName,60),username:clean(p.username,24),
            bio:clean(p.bio,160),avatarUrl:clean(p.avatarUrl,2048),followers:followers.data().count};
        })),
        Promise.all(works.map(async w=>{
          const p=profiles.get(w.ownerUid)||{};
          const likes=await db.collection("publishedWallpapers").doc(w.id).collection("likes").count().get();
          return {id:w.id,title:clean(w.title,80),description:clean(w.description,240),
            assetUrl:w.assetUrl,ownerUid:w.ownerUid,ownerName:clean(p.displayName,60)||"WALLORA member",
            ownerUsername:clean(p.username,24),ownerAvatarUrl:clean(p.avatarUrl,2048),
            likes:likes.data().count,featured:!!w.featured,
            createdAt:w.createdAt&&w.createdAt.toDate?w.createdAt.toDate().toISOString():null};
        }))
      ]);
      creatorRows.sort((a,b)=>b.followers-a.followers);
      workRows.sort((a,b)=>b.likes-a.likes);
      return json(res,200,{success:true,creators:creatorRows.slice(0,24),popular:workRows.slice(0,8),gallery:workRows.slice(0,36)});
    }
    const user=await identity(req,auth), uid=user.uid;
    const profileRef=db.collection("publicProfiles").doc(uid);
    const profileSnap=await profileRef.get();
    const profile=profileSnap.exists ? profileSnap.data() : {};
    if (action==="authorizeMediaUpload") {
      const kind=String(body.kind||""), type=String(body.contentType||""), size=Number(body.contentLength||0);
      if (!["image/jpeg","image/png","image/webp"].includes(type)) return json(res,415,{error:"Choose a JPEG, PNG or WebP image."});
      const ext=imageExtension(type);
      let assetPath="";
      if (kind==="avatar" || kind==="banner") {
        if (!size || size>5*1024*1024) return json(res,413,{error:"Profile images must be under 5 MB."});
        assetPath="profileMedia/"+uid+"/"+kind+"."+ext;
      } else if (kind==="wallpaper") {
        const workId=clean(body.workId,80);
        if (!profile.creatorEnabled) return json(res,403,{error:"Enable Creator Mode before publishing."});
        if (!/^[A-Za-z0-9_-]{8,80}$/.test(workId)) return json(res,400,{error:"Invalid wallpaper ID."});
        if (!size || size<1024 || size>15*1024*1024) return json(res,413,{error:"Wallpaper must be between 1 KB and 15 MB."});
        assetPath="publishedWallpapers/"+uid+"/"+workId+"/original."+ext;
      } else {
        return json(res,400,{error:"Unsupported media type."});
      }
      return json(res,200,{success:true,uid,assetPath,assetUrl:mediaPublicUrl(assetPath)});
    }
    if (action==="checkPublicMedia") {
      const assetPath=clean(body.assetPath,500);
      const profileMatch=assetPath.match(/^profileMedia\/([A-Za-z0-9_-]{6,128})\/(avatar|banner)\.(jpg|png|webp)$/);
      const workMatch=assetPath.match(/^publishedWallpapers\/([A-Za-z0-9_-]{6,128})\/([A-Za-z0-9_-]{8,80})\/original\.(jpg|png|webp)$/);
      if (profileMatch) {
        const snap=await db.collection("publicProfiles").doc(profileMatch[1]).get();
        const field=profileMatch[2]==="avatar"?"avatarPath":"bannerPath";
        return json(res,200,{success:true,public:!!(snap.exists && snap.data()[field]===assetPath)});
      }
      if (workMatch) {
        const snap=await db.collection("publishedWallpapers").doc(workMatch[2]).get();
        const value=snap.exists?snap.data():{};
        return json(res,200,{success:true,public:!!(snap.exists && value.ownerUid===workMatch[1] && value.assetPath===assetPath && value.storageProvider==="r2" && value.visibility==="public")});
      }
      return json(res,200,{success:true,public:false});
    }
    if (action==="setCreatorMode") {
      if (typeof body.enabled !== "boolean") return json(res,400,{error:"Choose whether Creator Mode should be enabled."});
      const existing = profile || {};
      const next = {
        uid,
        displayName: clean(existing.displayName || user.name || "WALLORA member",60),
        username: clean(existing.username || "",24),
        bio: clean(existing.bio || "",160),
        avatarUrl: clean(existing.avatarUrl || "",2048),
        bannerUrl: clean(existing.bannerUrl || "",2048),
        creatorEnabled: body.enabled,
        createdAt: existing.createdAt || admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      };
      await profileRef.set(next,{merge:true});
      return json(res,200,{success:true,creatorEnabled:body.enabled});
    }
    if (action==="discover") {
      const [profiles, followingSnap] = await Promise.all([db.collection("publicProfiles").limit(40).get(), db.collection("users").doc(uid).collection("following").get()]);
      const followingIds = new Set(followingSnap.docs.map(d=>d.id));
      const people = await Promise.all(profiles.docs.filter(d=>d.id!==uid).map(async d=>{const p=d.data()||{};const count=await d.ref.collection("followers").count().get();return {uid:d.id,displayName:clean(p.displayName,60),username:clean(p.username,24),bio:clean(p.bio,160),avatarUrl:clean(p.avatarUrl,2048),creatorEnabled:!!p.creatorEnabled,followers:count.data().count,following:followingIds.has(d.id)};}));
      people.sort((a,b)=>Number(b.creatorEnabled)-Number(a.creatorEnabled)||b.followers-a.followers);
      return json(res,200,{success:true,people:people.slice(0,24)});
    }
    if (action==="searchUser") {
      const username=clean(body.username,24).replace(/^@/,"").toLowerCase();
      if (!/^[a-z0-9_]{3,20}$/.test(username)) return json(res,400,{error:"Enter a valid username."});
      const usernameSnap=await db.collection("usernames").doc(username).get();
      let targetUid=usernameSnap.exists?clean(usernameSnap.data().uid,128):"";
      let targetProfileSnap=null;
      if (!targetUid) {
        // Older profiles may have a publicProfiles record without a username index.
        const profilesSnap=await db.collection("publicProfiles").limit(200).get();
        const match=profilesSnap.docs.find(d=>{
          const p=d.data()||{};
          return clean(p.username,24).toLowerCase()===username ||
            clean(p.displayName,60).toLowerCase()===username;
        });
        if (match) { targetUid=match.id; targetProfileSnap=match; }
      }
      if (!targetUid) return json(res,200,{success:true,person:null});
      if (targetUid===uid) return json(res,200,{success:true,self:true});
      const targetRef=db.collection("publicProfiles").doc(targetUid);
      const [targetSnap,followingSnap,followersSnap]=await Promise.all([
        targetProfileSnap?Promise.resolve(targetProfileSnap):targetRef.get(),
        db.collection("users").doc(uid).collection("following").doc(targetUid).get(),
        targetRef.collection("followers").count().get()
      ]);
      if (!targetSnap.exists) return json(res,200,{success:true,person:null});
      const p=targetSnap.data()||{};
      return json(res,200,{success:true,person:{
        uid:targetUid,displayName:clean(p.displayName,60),username:clean(p.username,24),
        bio:clean(p.bio,160),avatarUrl:clean(p.avatarUrl,2048),
        creatorEnabled:!!p.creatorEnabled,followers:followersSnap.data().count,
        following:followingSnap.exists
      }});
    }
    if (action==="dashboard") {
      const data=await dashboard(db,uid);
      return json(res,200,{success:true,data});
    }
    if (action==="myWorks" || action==="publicWorks") {
      const ownerUid=action==="myWorks"?uid:clean(body.ownerUid,128);
      if(action==="publicWorks" && !ownerUid) return json(res,400,{error:"Profile ID is required."});
      if(action==="myWorks" && !profile.creatorEnabled) return json(res,403,{error:"Enable Creator Mode to manage publications."});
      const snap=await db.collection("publishedWallpapers").where("ownerUid","==",ownerUid).get();
      const works=snap.docs.map(d=>{const v=d.data()||{};return {id:d.id,title:clean(v.title,80),description:clean(v.description,240),assetUrl:v.assetUrl||"",visibility:v.visibility||"private",featured:!!v.featured,createdAt:v.createdAt&&v.createdAt.toDate?v.createdAt.toDate().toISOString():null}}).filter(w=>action==="myWorks"||w.visibility==="public").sort((a,b)=>(b.createdAt||"").localeCompare(a.createdAt||""));
      return json(res,200,{success:true,works});
    }
    if (action==="publish") {
      if (!profile.creatorEnabled) return json(res,403,{error:"Enable Creator Mode before publishing."});
      const workId=clean(body.workId,80), title=clean(body.title,80), description=clean(body.description,240), assetPath=clean(body.assetPath,300);
      if (!/^[A-Za-z0-9_-]{8,80}$/.test(workId) || title.length<2) return json(res,400,{error:"Add a title and try publishing again."});
      if (assetPath !== "publishedWallpapers/"+uid+"/"+workId+"/original.jpg" &&
          assetPath !== "publishedWallpapers/"+uid+"/"+workId+"/original.png" &&
          assetPath !== "publishedWallpapers/"+uid+"/"+workId+"/original.webp") return json(res,400,{error:"Invalid wallpaper upload path."});
      const pathMatch=assetPath.match(/^publishedWallpapers\/([A-Za-z0-9_-]{6,128})\/([A-Za-z0-9_-]{8,80})\/original\.(jpg|png|webp)$/);
      if (!pathMatch || pathMatch[1]!==uid || pathMatch[2]!==workId || !String(body.assetUrl||"").startsWith(MEDIA_PUBLIC_ORIGIN+"/media/public/")) return json(res,400,{error:"The R2 wallpaper upload was not found. Upload it again."});
      const assetUrl=mediaPublicUrl(assetPath);
      if (String(body.assetUrl)!==assetUrl) return json(res,400,{error:"Invalid public media URL."});
      const type=assetPath.endsWith(".png")?"image/png":assetPath.endsWith(".webp")?"image/webp":"image/jpeg";
      const ref=db.collection("publishedWallpapers").doc(workId), old=await ref.get();
      if (old.exists && old.data().ownerUid!==uid) return json(res,409,{error:"That publication ID is already in use."});
      await ref.set({ownerUid:uid,title,description,assetPath,assetUrl,storageProvider:"r2",mimeType:type,size:Number(body.size||0),visibility:"public",featured:old.exists?!!old.data().featured:false,createdAt:old.exists && old.data().createdAt ? old.data().createdAt : admin.firestore.FieldValue.serverTimestamp(),updatedAt:admin.firestore.FieldValue.serverTimestamp()},{merge:true});
      return json(res,200,{success:true,work:{id:workId,title,description,assetUrl,featured:old.exists?!!old.data().featured:false}});
    }
    if (action==="republish") {
      if (!profile.creatorEnabled) return json(res,403,{error:"Enable Creator Mode to republish work."});
      const workId=clean(body.workId,80), ref=db.collection("publishedWallpapers").doc(workId), snap=await ref.get();
      if (!snap.exists || snap.data().ownerUid!==uid) return json(res,404,{error:"Wallpaper not found."});
      const path=String(snap.data().assetPath||"");
      if (snap.data().storageProvider==="r2" && !/^publishedWallpapers\/[A-Za-z0-9_-]{6,128}\/[A-Za-z0-9_-]{8,80}\/original\.(jpg|png|webp)$/.test(path)) return json(res,404,{error:"The original wallpaper file is missing. Upload it again."});
      if (snap.data().storageProvider!=="r2") {
        const [exists]=await bucket.file(path).exists();
        if(!exists) return json(res,404,{error:"The original wallpaper file is missing. Upload it again."});
      }
      await ref.update({visibility:"public",updatedAt:admin.firestore.FieldValue.serverTimestamp()});
      return json(res,200,{success:true});
    }
    if (action==="unpublish" || action==="feature") {
      const workId=clean(body.workId,80), ref=db.collection("publishedWallpapers").doc(workId), snap=await ref.get();
      if (!snap.exists || snap.data().ownerUid!==uid) return json(res,404,{error:"Published wallpaper not found."});
      if (action==="unpublish") { await ref.update({visibility:"private",featured:false,updatedAt:admin.firestore.FieldValue.serverTimestamp()}); return json(res,200,{success:true}); }
      if (!profile.creatorEnabled) return json(res,403,{error:"Enable Creator Mode to manage featured work."});
      const featured=!!body.featured;
      if (featured) {
        const current=await db.collection("publishedWallpapers").where("ownerUid","==",uid).where("visibility","==","public").where("featured","==",true).get();
        if (!snap.data().featured && current.size>=3) return json(res,400,{error:"You can feature up to three wallpapers."});
      }
      await ref.update({featured,updatedAt:admin.firestore.FieldValue.serverTimestamp()});
      return json(res,200,{success:true,featured});
    }
    if (action==="engagementState") {
      const workId=clean(body.workId,80), workRef=db.collection("publishedWallpapers").doc(workId), workSnap=await workRef.get();
      if(!workSnap.exists || workSnap.data().visibility!=="public") return json(res,404,{error:"Published wallpaper not found."});
      const [like,save]=await Promise.all([
        workRef.collection("likes").doc(uid).get(),
        db.collection("users").doc(uid).collection("savedPublished").doc(workId).get()
      ]);
      return json(res,200,{success:true,liked:like.exists,saved:save.exists,ownWork:workSnap.data().ownerUid===uid});
    }
    if (action==="engage") {
      const type=String(body.type||""), workId=clean(body.workId,80);
      if(type!=="like" && type!=="save") return json(res,400,{error:"Unsupported engagement type."});
      if(!workId) return json(res,400,{error:"Published wallpaper ID is required."});
      const workRef=db.collection("publishedWallpapers").doc(workId), workSnap=await workRef.get();
      if(!workSnap.exists || workSnap.data().visibility!=="public") return json(res,404,{error:"Published wallpaper not found."});
      const ownerUid=workSnap.data().ownerUid;
      if(ownerUid===uid) return json(res,200,{success:true,active:false,ownWork:true});
      const edgeRef=type==="like" ? workRef.collection("likes").doc(uid) : db.collection("users").doc(uid).collection("savedPublished").doc(workId);
      const day=DAY(), actor=hash(uid), bucketNo=Math.floor(Date.now()/1800000);
      const eventRef=db.collection("privateAnalyticsEvents").doc(hash([ownerUid,type,workId,actor,day,bucketNo].join("|")));
      const dailyRef=db.collection("users").doc(ownerUid).collection("privateAnalytics").doc("d_"+day);
      const workAggRef=db.collection("users").doc(ownerUid).collection("privateAnalytics").doc("w_"+workId+"_"+day);
      let active=false;
      await db.runTransaction(async tx=>{
        const [edge,event]=await Promise.all([tx.get(edgeRef),tx.get(eventRef)]);
        if(edge.exists){tx.delete(edgeRef);active=false;return;}
        tx.set(edgeRef,{uid,workId,ownerUid,createdAt:admin.firestore.FieldValue.serverTimestamp()});
        active=true;
        if(!event.exists){
          tx.create(eventRef,{ownerUid,actorHash:actor,type,target:workId,day,createdAt:admin.firestore.FieldValue.serverTimestamp()});
          const field=type==="like"?"likes":"saves", inc=admin.firestore.FieldValue.increment(1);
          tx.set(dailyRef,{[field]:inc,updatedAt:admin.firestore.FieldValue.serverTimestamp()},{merge:true});
          tx.set(workAggRef,{workId,[field]:inc,updatedAt:admin.firestore.FieldValue.serverTimestamp()},{merge:true});
        }
      });
      return json(res,200,{success:true,active});
    }
    if (action==="event") {
      const type=String(body.type||""), allowed=["profile_view","wallpaper_view","download","follow","unfollow"];
      if (!allowed.includes(type)) return json(res,400,{error:"Unsupported analytics event."});
      let ownerUid=clean(body.ownerUid,128), workId=clean(body.workId,80);
      if (type==="profile_view") {
        if (!ownerUid || ownerUid===uid) return json(res,200,{success:true,recorded:false});
        const p=await db.collection("publicProfiles").doc(ownerUid).get();
        if (!p.exists) return json(res,404,{error:"Public profile not found."});
      } else if (["wallpaper_view","download","like","save"].includes(type)) {
        if (!workId) return json(res,400,{error:"Published wallpaper ID is required."});
        const w=await db.collection("publishedWallpapers").doc(workId).get();
        if (!w.exists || w.data().visibility!=="public") return json(res,404,{error:"Published wallpaper not found."});
        ownerUid=w.data().ownerUid;
        if (ownerUid===uid) return json(res,200,{success:true,recorded:false});
      } else {
        if (!ownerUid || ownerUid===uid) return json(res,200,{success:true,recorded:false});
        const p=await db.collection("publicProfiles").doc(ownerUid).get();
        if (!p.exists) return json(res,404,{error:"Public profile not found."});
      }
      const day=DAY(), bucketNo=Math.floor(Date.now()/1800000), actor=hash(uid);
      const target=workId || ownerUid;
      const eventKey=hash([ownerUid,type,target,actor,day,bucketNo].join("|"));
      const uniqueKey=hash([ownerUid,type,target,actor,day].join("|"));
      const eventRef=db.collection("privateAnalyticsEvents").doc(eventKey);
      const uniqueRef=db.collection("privateAnalyticsUnique").doc(uniqueKey);
      const dailyRef=db.collection("users").doc(ownerUid).collection("privateAnalytics").doc("d_"+day);
      const field={profile_view:"profileViews",wallpaper_view:"wallpaperViews",download:"downloads",like:"likes",save:"saves",follow:"follows",unfollow:"unfollows"}[type];
      const uniqueField={profile_view:"uniqueProfileViews",wallpaper_view:"uniqueWallpaperViews",download:"uniqueDownloads"}[type];
      const workRef=workId?db.collection("users").doc(ownerUid).collection("privateAnalytics").doc("w_"+workId+"_"+day):null;
      await db.runTransaction(async tx=>{
        const [eventSnap,uniqueSnap]=await Promise.all([tx.get(eventRef),tx.get(uniqueRef)]);
        if (eventSnap.exists) return;
        tx.create(eventRef,{ownerUid,actorHash:actor,type,target,day,createdAt:admin.firestore.FieldValue.serverTimestamp()});
        const inc=admin.firestore.FieldValue.increment(1);
        const update={[field]:inc,updatedAt:admin.firestore.FieldValue.serverTimestamp()};
        if(uniqueField && !uniqueSnap.exists) update[uniqueField]=1;
        tx.set(dailyRef,update,{merge:true});
        if(workRef && ["wallpaper_view","download","like","save"].includes(type)){
          const wf=type==="wallpaper_view"?"views":type==="download"?"downloads":type==="like"?"likes":"saves";
          const wu=type==="wallpaper_view"?"uniqueViews":type==="download"?"uniqueDownloads":null;
          const wupdate={workId, [wf]:inc, updatedAt:admin.firestore.FieldValue.serverTimestamp()};
          if(wu && !uniqueSnap.exists) wupdate[wu]=1;
          tx.set(workRef,wupdate,{merge:true});
        }
        if(!uniqueSnap.exists)tx.create(uniqueRef,{ownerUid,actorHash:actor,type,target,day,createdAt:admin.firestore.FieldValue.serverTimestamp()});
      });
      return json(res,200,{success:true,recorded:true});
    }
    return json(res,400,{error:"Unsupported creator action."});
  } catch (error) {
    const status=Number(error&&error.status)||500;
    if(status>=500)console.error("[WALLORA creator API]",error&&error.message);
    return json(res,status,{error:status>=500?"Creator services are temporarily unavailable. Please try again.":String(error.message||"Creator request failed.")});
  }
};
