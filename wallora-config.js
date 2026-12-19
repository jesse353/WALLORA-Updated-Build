/* WALLORA public Firebase web configuration.
   Use the current app origin for Firebase Auth so the OAuth helper remains same-origin
   on the production domain and on isolated Cloudflare preview/Worker hosts. */
window.WALLORA_CONFIG = {
  AUTH_PROVIDER: 'firebase',
  FIREBASE_VAPID_KEY: 'BFss9_RBQtxj8wk_Wx7Phr749c7XOZOw2jyYVYMEi4QKtAoiVkpngaj1fZubYREjDDZrQ3yvQYq_Y-QyyjFjOSg',
  FIREBASE_CONFIG: {
    apiKey: 'AIzaSyDh47nP5KzUVPN8QTkcMIi1SwBy8wX2NdU',
    authDomain: (typeof location !== 'undefined' && location.hostname) ? location.hostname : 'wallorawall.com',
    projectId: 'wallora-9c038',
    storageBucket: 'wallora-9c038.firebasestorage.app',
    messagingSenderId: '900030106226',
    appId: '1:900030106226:web:363bb580bd5fbea0bd50eb',
    measurementId: 'G-JEHWG4EXNE'
  }
};
