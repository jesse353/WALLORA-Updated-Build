/* WALLORA public Firebase web configuration.
   This file contains client-side project identifiers only. Never add service-account keys here.
   Firebase Auth helpers are reverse-proxied through wallorawall.com in vercel.json
   so redirect sign-in stays same-origin on browsers with partitioned storage. */
window.WALLORA_CONFIG = {
  AUTH_PROVIDER: 'firebase',
  FIREBASE_CONFIG: {
    apiKey: 'AIzaSyDh47nP5KzUVPN8QTkcMIi1SwBy8wX2NdU',
    authDomain: 'wallorawall.com',
    projectId: 'wallora-9c038',
    storageBucket: 'wallora-9c038.firebasestorage.app',
    messagingSenderId: '900030106226',
    appId: '1:900030106226:web:363bb580bd5fbea0bd50eb',
    measurementId: 'G-JEHWG4EXNE'
  }
};
