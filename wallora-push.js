const V="10.14.1", C=window.WALLORA_CONFIG||{}, F=C.FIREBASE_CONFIG||{};
let sdkTask, nativeToken="", registeredToken="", authUnsub, foregroundReady=false;

async function sdk(){
 if(sdkTask)return sdkTask;
 sdkTask=(async()=>{
  const b="https://www.gstatic.com/firebasejs/"+V+"/";
  const [a,u,m]=await Promise.all([
   import(b+"firebase-app.js"),
   import(b+"firebase-auth.js"),
   import(b+"firebase-messaging.js")
  ]);
  const app=a.getApps().length?a.getApp():a.initializeApp(F);
  const auth=u.getAuth(app);
  authUnsub=u.onAuthStateChanged(auth,user=>{
   if(user&&nativeToken)call("register",{token:nativeToken,platform:"android",userAgent:"WALLORA Android"})
    .catch(e=>console.warn("[WALLORA FCM token]",e));
  });
  return{a,u,m,app,auth};
 })();
 return sdkTask;
}

async function token(){
 const s=await sdk(),user=s.u.getAuth(s.app).currentUser;
 if(!user)throw Error("Sign in to use WALLORA notifications.");
 return user.getIdToken();
}

async function call(action,extra={}){
 const t=await token();
 const r=await fetch("/api/notifications",{
  method:"POST",
  headers:{"Content-Type":"application/json",Authorization:"Bearer "+t},
  body:JSON.stringify({action,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC",...extra})
 });
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw Error(d.error||"Notifications unavailable.");
 return d;
}

function escapeHtml(v){
 return String(v||"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
}

async function loadInbox(){
 const host=document.getElementById("walloraNotificationList");
 if(!host)return;
 host.textContent="Loading…";
 try{
  const d=await call("list"),items=d.notifications||[];
  host.innerHTML=items.length?items.map(n=>
   '<button class="li" data-wallora-notice="'+escapeHtml(n.id)+'" data-wallora-url="'+escapeHtml(n.url)+'" style="text-align:left;opacity:'+(n.read?".65":"1")+'"><span class="tx"><b>'+escapeHtml(n.title)+'</b><small>'+escapeHtml(n.body)+'</small><small>'+(n.read?"Read":"New")+'</small></span></button>'
  ).join(""):'<p class="note">You’re all caught up. New activity will appear here.</p>';
 }catch(e){
  host.innerHTML='<p class="note">'+escapeHtml(e.message)+'</p>';
 }
}

function setupForeground(s){
 if(foregroundReady||window.WalloraWallpaper)return;
 const msg=s.m.getMessaging(s.app);
 s.m.onMessage(msg,payload=>{
  const data=payload.data||{},title=data.title||payload.notification?.title||"WALLORA";
  const body=data.body||payload.notification?.body||"You have a new update.";
  navigator.serviceWorker.ready.then(sw=>sw.showNotification(title,{
   body,icon:"/wallora-notification.svg",data:{...data,url:data.url||"/"},tag:data.notificationId||undefined
  })).catch(e=>console.warn("[WALLORA foreground notification]",e));
 });
 foregroundReady=true;
}

async function enable(){
 if(window.WalloraWallpaper){
  if(typeof window.WalloraWallpaper.notificationsEnabled==="function"&&!window.WalloraWallpaper.notificationsEnabled())
   throw Error("Allow WALLORA notifications in Android settings, then try again.");
  if(!nativeToken)throw Error("Android notifications are still starting. Please try again in a moment.");
  await call("register",{token:nativeToken,platform:"android",userAgent:"WALLORA Android"});
  registeredToken=nativeToken;
  return "android";
 }
 const ua=String(navigator.userAgent||"");
 const ios=/iPhone|iPad|iPod/i.test(ua)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
 const iosVersion=(ua.match(/OS (\d+)[._](\d+)/i)||[]);
 const iosMajor=Number(iosVersion[1]||0),iosMinor=Number(iosVersion[2]||0);
 const standalone=!!navigator.standalone||window.matchMedia("(display-mode: standalone)").matches;
 if(ios&&!standalone)
  throw Error("On iPhone, web push works after you install WALLORA: open it in Safari, tap Share, choose Add to Home Screen, then open WALLORA from its new Home Screen icon and enable notifications there.");
 if(ios&&(iosMajor<16||(iosMajor===16&&iosMinor<4)))
  throw Error("WALLORA web push requires iOS 16.4 or later. Update iOS, add WALLORA to your Home Screen, then enable notifications from the installed app.");
 if(!("Notification"in window)||!("serviceWorker"in navigator)||!("PushManager"in window))
  throw Error("Web push is unavailable in this browser. On iPhone, use iOS 16.4 or later and open WALLORA from its Home Screen icon.");
 const key=String(C.FIREBASE_VAPID_KEY||"").trim();
 if(!key)throw Error("Firebase Web Push VAPID public key has not been configured yet.");
 if(await Notification.requestPermission()!=="granted")
  throw Error("Notification permission was not granted.");
 const s=await sdk();setupForeground(s);const reg=await navigator.serviceWorker.register("/firebase-messaging-sw.js");
 const msg=s.m.getMessaging(s.app);
 const t=await s.m.getToken(msg,{vapidKey:key,serviceWorkerRegistration:reg});
 if(!t)throw Error("Could not obtain a browser push token.");
 await call("register",{token:t,platform:"web",userAgent:navigator.userAgent});
 registeredToken=t;
 setupForeground(s);
 return "web";
}

document.addEventListener("click",async e=>{
 const b=e.target.closest("[data-wallora-notice]");
 if(!b)return;
 try{await call("markRead",{id:b.dataset.walloraNotice});await loadInbox()}catch(x){}
 const u=b.dataset.walloraUrl||"/";
 if(u.startsWith("/")||u.startsWith(location.origin+"/"))location.href=u;
});

async function registerNativeToken(token){
 if(!token)throw Error("Android push token is missing.");
 nativeToken=token;registeredToken=token;
 const s=await sdk();
 if(s.auth.currentUser)await call("register",{token,platform:"android",userAgent:"WALLORA Android"});
 return true;
}

async function getDailyPreferences(){return call("dailyPreferences");}
async function setDailyReminders(enabled){if(enabled)await enable();return call("dailyPreferences",{enabled:!!enabled});}
async function saveDailyPreferences(preferences){return call("dailyPreferences",preferences||{});}


async function saveEventReminder(event, minutes=10){
 if(!event||!event.id||!event.startAt)throw Error("This event does not have a confirmed date yet.");
 if(!registeredToken&&!nativeToken)await enable();
 const t=await token();
 const r=await fetch("/api/event-reminders",{
  method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+t},
  body:JSON.stringify({action:"save",id:event.id,title:event.title,startAt:event.startAt,endAt:event.endAt,place:event.place,url:event.url,minutes})
 });
 const d=await r.json().catch(()=>({}));
 if(!r.ok||!d.success)throw Error(d.error||"Could not save this event reminder.");
 return d.reminder;
}
async function removeEventReminder(id){
 const t=await token();
 const r=await fetch("/api/event-reminders",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+t},body:JSON.stringify({action:"remove",id})});
 const d=await r.json().catch(()=>({}));
 if(!r.ok||!d.success)throw Error(d.error||"Could not remove this reminder.");
 return true;
}
async function listEventReminders(){
 const t=await token(),r=await fetch("/api/event-reminders",{headers:{Authorization:"Bearer "+t}});
 const d=await r.json().catch(()=>({}));
 if(!r.ok||!d.success)throw Error(d.error||"Could not load event reminders.");
 return d.reminders||[];
}

async function unregisterCurrentToken(){
 const s=await sdk();
 let t=registeredToken||nativeToken;
 if(!t&&"serviceWorker"in navigator&&"Notification"in window&&Notification.permission==="granted"){
  try{
   const reg=await navigator.serviceWorker.getRegistration("/");
   if(reg)t=await s.m.getToken(s.m.getMessaging(s.app),{
    vapidKey:String(C.FIREBASE_VAPID_KEY||"").trim(),serviceWorkerRegistration:reg
   });
  }catch(e){}
 }
 if(t)await call("unregister",{token:t});
 registeredToken="";nativeToken="";
 return true;
}

async function currentToken(){
 if(registeredToken||nativeToken)return registeredToken||nativeToken;
 if(window.WalloraWallpaper)return nativeToken||"";
 if(!("Notification"in window)||Notification.permission!=="granted"||!("serviceWorker"in navigator))return "";
 const key=String(C.FIREBASE_VAPID_KEY||"").trim();
 if(!key)return "";
 const s=await sdk();
 setupForeground(s);
 const reg=await navigator.serviceWorker.getRegistration("/");
 if(!reg)return "";
 try{return await s.m.getToken(s.m.getMessaging(s.app),{vapidKey:key,serviceWorkerRegistration:reg})||""}
 catch(e){console.warn("[WALLORA push token lookup]",e);return ""}
}
async function sendTestNotification(){
 const t=await currentToken();
 if(!t)throw Error("Enable push notifications on this device first.");
 return call("test",{token:t});
}
async function getStatus(){
 const t=await currentToken();
 if(t&&!window.WalloraWallpaper&&t!==registeredToken){
  await call("register",{token:t,platform:"web",userAgent:navigator.userAgent});
  registeredToken=t;
 }
 return call("status",{token:t});
}
window.WalloraPush={enable,loadInbox,registerNativeToken,unregisterCurrentToken,sendTestNotification,getStatus,getDailyPreferences,setDailyReminders,saveDailyPreferences,saveEventReminder,removeEventReminder,listEventReminders};
window.addEventListener("wallora:notifications-open",loadInbox);
