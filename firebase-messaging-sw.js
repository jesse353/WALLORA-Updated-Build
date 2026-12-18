importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");
firebase.initializeApp({apiKey:"AIzaSyDh47nP5KzUVPN8QTkcMIi1SwBy8wX2NdU",authDomain:"wallora-9c038.firebaseapp.com",projectId:"wallora-9c038",storageBucket:"wallora-9c038.firebasestorage.app",messagingSenderId:"900030106226",appId:"1:900030106226:web:363bb580bd5fbea0bd50eb",measurementId:"G-JEHWG4EXNE"});
const messaging=firebase.messaging();
messaging.onBackgroundMessage(p=>{
 // A Web Push notification payload is displayed by the browser itself.
 // Only synthesize a notification for data-only messages to avoid duplicates.
 if(p.notification)return;
 const data=p.data||{};
 self.registration.showNotification(data.title||p.notification?.title||"WALLORA",{
  body:data.body||p.notification?.body||"You have a new update.",
  icon:"/apple-touch-icon.png",
  badge:"/apple-touch-icon.png",
  tag:data.notificationId||undefined,
  data:{...data,url:data.url||"/"}
 });
});
self.addEventListener("notificationclick",e=>{
 e.notification.close();
 const raw=e.notification.data?.url||"/",url=new URL(raw,self.location.origin);
 if(url.origin!==self.location.origin)return;
 e.waitUntil(clients.openWindow(url.href));
});
