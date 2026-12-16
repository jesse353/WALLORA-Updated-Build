importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");
firebase.initializeApp({apiKey:"AIzaSyDh47nP5KzUVPN8QTkcMIi1SwBy8wX2NdU",authDomain:"wallora-9c038.firebaseapp.com",projectId:"wallora-9c038",storageBucket:"wallora-9c038.firebasestorage.app",messagingSenderId:"900030106226",appId:"1:900030106226:web:363bb580bd5fbea0bd50eb",measurementId:"G-JEHWG4EXNE"});
const messaging=firebase.messaging();
messaging.onBackgroundMessage(p=>self.registration.showNotification(p.notification?.title||"WALLORA",{body:p.notification?.body||"You have a new update.",icon:"/icons/wallora-notification.png",badge:"/icons/wallora-badge.png",data:p.data||{url:"/"}}));
self.addEventListener("notificationclick",e=>{e.notification.close();const raw=e.notification.data?.url||"/",url=raw.startsWith("https://")?raw:new URL(raw,self.location.origin).href;e.waitUntil(clients.openWindow(url))});