# WALLORA Android companion (prototype)

This is an isolated Android WebView companion for WALLORA, with native wallpaper setting, Firebase Cloud Messaging, and a native Solana calendar home-screen widget. The website remains the primary experience.

## Configure the hosted app URL

Create or edit `android/gradle.properties` and add:

```properties
WALLORA_URL=https://wallora.walloraapp.workers.dev
```

Use the exact HTTPS origin where the WALLORA web app is hosted. The app blocks navigation away from that host because the native JavaScript bridge can set the device wallpaper.

## Build

1. Open the `android/` folder in Android Studio.
2. Let Gradle sync.
3. The default `WALLORA_URL` is the current production Worker origin, `https://wallora.walloraapp.workers.dev`. Use the custom domain only after it is attached to the Cloudflare Worker and its routes are verified.
4. Build and install the debug APK on an Android device.
5. From WALLORA, choose a wallpaper, open its export sheet, then tap **Set as Wallpaper**.

The native bridge receives the exported JPEG/PNG and calls Android `WallpaperManager` for the home-screen wallpaper. The user must install and open this companion app for native setting to be available. The website alone cannot change system wallpaper.

## Safety notes

- The bridge accepts only JPEG and PNG images and limits encoded payload size.
- The WebView allows only HTTPS navigation to the configured host.
- This prototype sets the home-screen wallpaper (`FLAG_SYSTEM`), not the lock-screen wallpaper.
- No wallet, seed phrase, account credential, or unrelated phone data is accessed.
- Browser/iPhone use remains on the website and uses the existing export/share flow.

## Current limitations

The native widget and messaging service are present in source, but this scaffold has not yet been compiled, signed, installed, or tested on a Seeker. The widget fetches the next dated event from `/api/solana-events` and refreshes on Android's widget update schedule. A real device test and configured production URL are required before calling these native features production-ready.
