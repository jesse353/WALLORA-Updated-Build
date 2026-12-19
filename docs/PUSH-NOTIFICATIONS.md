# WALLORA push notifications — implementation and release checklist

## Implemented in this branch

- `POST /api/notifications` verifies Firebase ID tokens and supports:
  - `register`: stores a web or Android FCM token under the authenticated user's `users/{uid}/pushTokens`.
  - `unregister`: removes a device token.
  - `list`: returns the latest 50 items from the shared `users/{uid}/notifications` inbox.
  - `markRead`: marks one inbox item read.
- `lib/wallora-notifications.js` is server-only. It writes the shared inbox record, sends through Firebase Admin Messaging, and prunes invalid tokens.
- The creator API sends notifications for new follows and newly published wallpapers (up to the first 200 followers for a publication).
- The web Notifications sheet now reads the shared inbox instead of showing fabricated sample alerts. Browser permission is requested only when the user taps Enable push notifications.
- `firebase-messaging-sw.js` handles web background messages and notification clicks.
- Android includes Firebase Messaging Gradle integration, notification permission/channel setup, FCM token registration through the signed-in WebView session, and a native message service.

## Required project setup before push can work

1. Firebase Console → Project settings → Cloud Messaging → Web Push certificates: generate a key pair and copy the **public VAPID key** into `FIREBASE_VAPID_KEY` in `wallora-config.js`. The private key must never be committed or placed in browser code.
2. Firebase Console → Project settings → Your apps: register an Android app with package ID `com.wallora.app`, download its `google-services.json`, and place it at `android/app/google-services.json`. Do not replace it with a guessed or sample file.
3. Confirm the existing Vercel `FIREBASE_SERVICE_ACCOUNT_JSON` service account can send Firebase Cloud Messaging messages.
4. For preview deployments, set `WALLORA_ALLOWED_ORIGINS` to a comma-separated list containing the exact approved preview origin(s). The production origin `https://wallora-pink.vercel.app` is allowed by default.
5. Set the Android build property `WALLORA_URL=https://wallora-pink.vercel.app` before building.

## Still required before production release

- Add a proper WALLORA notification icon asset for Android and web.
- Review logout/device-token cleanup and notification preferences.
- Test browser permission, token refresh, foreground/background delivery, iOS Home Screen web push where supported, Android 13+ permission, notification taps, force-stop limitations, and cross-device read-state.
- Run a real Android Gradle build after the Firebase Android config file is supplied.
- Run production smoke tests after Vercel deployment. A Vercel Free daily deployment cap may prevent preview builds from being created immediately.

## Delivery behaviour and limits

- The shared inbox is account-based and can be read from the web or Android WebView.
- Push delivery requires the user to grant permission and the browser/device to support FCM.
- Web push can arrive while the site is closed if the browser's push service and service worker remain active.
- Android can receive notifications in the background. Android force-stop, revoked permissions, disabled OS notifications, no network, or vendor battery restrictions can delay or prevent delivery.
- The inbox remains available when the user next signs in, even if an immediate push could not be delivered.

Do not claim push is live until VAPID and Android Firebase configuration are supplied and end-to-end tests pass.
