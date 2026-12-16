# WALLORA push notifications — rollout checklist

This feature is deliberately split into server delivery, client registration, event wiring and platform setup. Do not enable the UI or claim push delivery until every platform check below passes.

## Backend added in this branch

- `POST /api/notifications` authenticates Firebase ID tokens and supports:
  - `register`: stores an FCM token under `users/{uid}/pushTokens/{sha256(token)}`.
  - `unregister`: removes the current device token.
  - `list`: returns the latest 50 inbox notifications for the signed-in user.
  - `markRead`: marks one notification read, scoped to the authenticated user.
- `lib/wallora-notifications.js` persists a notification in the shared inbox and sends it to all registered FCM tokens for that user. Invalid/expired FCM tokens are pruned.
- There is no client-callable send action. Only trusted server code may import and call `sendToUser`.

## Required Firebase / Vercel configuration

1. Firebase Console → Project settings → Cloud Messaging: generate a Web Push certificate key pair (VAPID). Store the public key as `NEXT_PUBLIC_FIREBASE_VAPID_KEY` (or `FIREBASE_WEB_VAPID_KEY`) for the browser client. Never put a private key in browser code.
2. Download the Android app's `google-services.json` from Firebase Console after registering the Android application ID. Place it at `android/app/google-services.json`; do not commit service-account credentials.
3. Ensure the existing Vercel `FIREBASE_SERVICE_ACCOUNT_JSON` service account has Firebase Cloud Messaging send permission. The existing API already relies on this server-side credential.
4. Ensure `WALLORA_ALLOWED_ORIGINS` includes the production WALLORA origin and any approved preview origin.

## Still required before release

- Web: add Firebase Messaging SDK initialization, request permission only after an explicit user gesture, get/register the FCM token, add a root-scope `firebase-messaging-sw.js`, and handle foreground/background messages.
- Android: add the Google Services Gradle plugin and Firebase Messaging SDK, register the FCM token with this endpoint, create the notification channel, and handle notification taps/deep links.
- Event producers: call `sendToUser` from trusted server-side follow and publish flows. Do not send notifications from browser code. Existing follow actions must be identified and moved behind authenticated server endpoints if currently performed directly from the client.
- UI: replace sample alerts with the shared inbox from `list`; mark messages read using `markRead`; keep preference controls meaningful and default to off until permission is granted.
- Security: add Firestore rules that deny direct client writes to `pushTokens` and `notifications`; all mutations must pass through authenticated server APIs.
- QA: test web foreground/background/closed-browser delivery on supported browsers, Android foreground/background/force-stopped behaviour, token refresh, sign-out/unregister, cross-device inbox/read-state sync, and denied permissions.

## Delivery limitations

Push requires explicit opt-in and a supported browser/device. A closed browser may still receive web push if its service worker and OS/browser push service are active. Android force-stop behaviour is controlled by Android and cannot be guaranteed by the app. A device that has revoked permission, disabled notifications, or lost network access cannot receive an immediate alert; the shared inbox remains available on next sign-in.
