const admin = require("firebase-admin");
const crypto = require("node:crypto");
const { sendToUser } = require("../lib/wallora-notifications");
const daily = require("../lib/wallora-daily-content");

function json(res, status, body) { return res.status(status).setHeader("Cache-Control", "no-store").json(body); }
function service() {
  if (!admin.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!raw) throw new Error("Firebase service account is not configured");
    const account = JSON.parse(raw);
    admin.initializeApp({ credential: admin.credential.cert(account), projectId: account.project_id });
  }
  return admin.firestore();
}
function localParts(date, timezone) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit", hourCycle:"h23" }).formatToParts(date);
  const out = Object.fromEntries(parts.map(p => [p.type,p.value]));
  return { date: out.year+"-"+out.month+"-"+out.day, hour:Number(out.hour), minute:Number(out.minute) };
}
function dailyItem(date, period) {
  const [y,m,d] = date.split("-").map(Number);
  const day = Math.floor((Date.UTC(y,m-1,d)-Date.UTC(y,0,1))/86400000);
  const pool = period === "evening" ? daily.evening : daily.morning;
  const item = pool[day % pool.length];
  return { title:item[0], body:item[1]+" "+item[2] };
}
function secretMatches(a,b) {
  const x=Buffer.from(String(a||"")), y=Buffer.from(String(b||""));
  return x.length===y.length && x.length>0 && crypto.timingSafeEqual(x,y);
}
module.exports = async function handler(req,res) {
  if (req.method !== "GET" && req.method !== "POST") return json(res,405,{error:"Method not allowed."});
  const expected=process.env.CRON_SECRET || process.env.WALLORA_DAILY_REMINDER_SECRET;
  const supplied=String(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
  if (!expected || !secretMatches(supplied,expected)) return json(res,401,{error:"Unauthorised."});
  try {
    const db=service(), now=new Date();
    const snap=await db.collection("users").where("dailyReminders.enabled","==",true).get();
    let considered=0,sent=0,skipped=0,failed=0;
    for (const userDoc of snap.docs) {
      considered++;
      const prefs=userDoc.data().dailyReminders||{}, timezone=String(prefs.timezone||"UTC");
      let local;
      try { local=localParts(now,timezone); } catch (_) { skipped++; continue; }
      const periods=[];
      const localMinutes=local.hour*60+local.minute;
      const due=(value)=>{const parts=String(value||"").split(":").map(Number);if(parts.length!==2||!Number.isFinite(parts[0])||!Number.isFinite(parts[1]))return false;const target=parts[0]*60+parts[1];return localMinutes>=target&&localMinutes<target+30;};
      if (due(prefs.morningTime||"08:00")) periods.push("morning");
      if (due(prefs.eveningTime||"20:00")) periods.push("evening");
      for (const period of periods) {
        const sendId=local.date.replace(/-/g,"")+"_"+period;
        const lockRef=userDoc.ref.collection("dailyReminderSends").doc(sendId);
        const claimed=await db.runTransaction(async tx=>{
          const old=await tx.get(lockRef), data=old.exists?old.data():{};
          if (data.status==="sent") return false;
          if (data.status==="sending" && data.startedAt && now-data.startedAt.toDate()<10*60*1000) return false;
          tx.set(lockRef,{status:"sending",period,date:local.date,startedAt:admin.firestore.FieldValue.serverTimestamp()},{merge:true});
          return true;
        });
        if (!claimed) { skipped++; continue; }
        try {
          const item=dailyItem(local.date,period);
          const delivery=await sendToUser({admin,db,uid:userDoc.id,notification:{id:"daily_"+sendId,title:period==="morning"?"WALLORA Daily · Morning":"WALLORA Daily · Evening",body:item.title+" — "+item.body,type:"daily",url:"/"}});
          if (!delivery || Number(delivery.delivered || 0) < 1) throw new Error("No registered device accepted the reminder.");
          await lockRef.set({status:"sent",sentAt:admin.firestore.FieldValue.serverTimestamp(),title:item.title,delivered:delivery.delivered},{merge:true});
          sent++;
        } catch (error) {
          await lockRef.set({status:"failed",error:String(error.message||"send failed").slice(0,240),failedAt:admin.firestore.FieldValue.serverTimestamp()},{merge:true});
          failed++;
        }
      }
    }
    return json(res,200,{success:true,considered,sent,skipped,failed,at:now.toISOString()});
  } catch(error) {
    console.error("[WALLORA Daily reminders]",error&&error.message);
    return json(res,500,{error:"Daily reminders could not be processed."});
  }
};
