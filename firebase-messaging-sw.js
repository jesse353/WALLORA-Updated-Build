importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");
firebase.initializeApp({apiKey:"AIzaSyDh47nP5KzUVPN8QTkcMIi1SwBy8wX2NdU",authDomain:"wallora-9c038.firebaseapp.com",projectId:"wallora-9c038",storageBucket:"wallora-9c038.firebasestorage.app",messagingSenderId:"900030106226",appId:"1:900030106226:web:363bb580bd5fbea0bd50eb",measurementId:"G-JEHWG4EXNE"});
const messaging=firebase.messaging();
messaging.onBackgroundMessage(p=>{
 // FCM automatically displays messages that contain a notification payload.
 // Only manually display data-only messages to avoid duplicate alerts.
 if(p.notification)return;
 const data=p.data||{}, title=data.title||"WALLORA";
 const body=data.body||"You have a new update.";
 return self.registration.showNotification(title,{
  body,
  icon:"/android/app/src/main/res/mipmap-mdpi/ic_launcher.jpg",
  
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
