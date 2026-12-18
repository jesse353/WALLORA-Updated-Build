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

1. The public Web Push VAPID key is populated in `wallora-config.js`. Confirm it matches the active key pair in Firebase Console → Project settings → Cloud Messaging → Web Push certificates. Never commit or expose the private key.
2. `android/app/google-services.json` is included for Firebase project `wallora-9c038` and package `com.wallora.app`; confirm the Android app registration in Firebase Console matches those identifiers before release.
3. The Vercel `FIREBASE_SERVICE_ACCOUNT_JSON` variable exists in Production and Preview. Confirm its service account has Firebase Cloud Messaging send permission; the presence of the variable alone does not prove that permission.
4. The push PR Preview branch has a branch-scoped `WALLORA_ALLOWED_ORIGINS` entry for the approved preview origin. The API fallback allows `https://wallorawall.com` and `https://www.wallorawall.com`; set `WALLORA_ALLOWED_ORIGINS` explicitly in Vercel for production and preview environments.
5. The Android build defaults to `https://wallora-pink.vercel.app` through `WALLORA_URL` in `android/app/build.gradle.kts`.

## Still required before production release

- Android now uses a dedicated monochrome WALLORA notification vector; browser notifications use the platform default icon until a public web icon asset is added.
- The user-facing Send Test control and test-only API action have been removed; old test-type inbox records are filtered and cleaned during inbox loading.
- Review logout/device-token cleanup and notification preferences.
- Test browser permission, token refresh, foreground/background delivery, iOS Home Screen web push where supported, Android 13+ permission, notification taps, force-stop limitations, and cross-device read-state.
- Run a real Android Gradle build with the included Firebase Android config.
- Run production smoke tests after Vercel deployment. A Vercel Free daily deployment cap may prevent preview builds from being created immediately.

## Delivery behaviour and limits

- The shared inbox is account-based and can be read from the web or Android WebView.
- Push delivery requires the user to grant permission and the browser/device to support FCM.
- Web push can arrive while the site is closed if the browser's push service and service worker remain active.
- Android can receive notifications in the background. Android force-stop, revoked permissions, disabled OS notifications, no network, or vendor battery restrictions can delay or prevent delivery.
- The inbox remains available when the user next signs in, even if an immediate push could not be delivered.

Do not claim push is live until VAPID and Android Firebase configuration are supplied and end-to-end tests pass.


## WALLORA Daily scheduled reminders

- Users explicitly enable Daily reminders from the WALLORA Daily detail sheet. Enabling also requests/registers push permission on the current device.
- The backend stores the user's IANA timezone and sends the morning edition during 08:00 local time and the evening edition during 20:00 local time.
- A GitHub Actions workflow checks every 15 minutes and calls `/api/daily-reminders`. Configure the same high-entropy `WALLORA_DAILY_REMINDER_SECRET` in GitHub Actions repository secrets and Vercel Production environment variables, then redeploy.
- The endpoint uses a per-user/date/edition Firestore idempotency record; repeated scheduler runs do not send duplicate editions.
- Delivery depends on FCM permissions, valid device tokens, and device/browser notification settings.
