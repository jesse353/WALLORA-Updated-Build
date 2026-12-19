# WALLORA Android companion

This Android app wraps the production WALLORA web app at
`https://wallora-pink.vercel.app` and adds native Android wallpaper setting.
It uses the same hosted WALLORA app rather than a separate Android-only
account or content database.

## Account and library

- Firebase web authentication runs inside the hosted WALLORA page.
- Favorites and collection names/items use WALLORA's existing per-account
  Firestore sync.
- Studio creations are being added to the same cloud sync in the companion
  release work; that path must pass the two-device test before release.
- The WebView keeps its own site storage and Firebase session. It must not be
  treated as a separate account system.
- Email/password authentication is the safest sign-in path to validate first.
  Google OAuth popups and Solana wallet adapters require explicit Android
  WebView/device verification; do not assume every browser wallet provider
  is injected into the WebView.

## Build

The default `WALLORA_URL` is already set to the production site in
`android/app/build.gradle.kts`. To build locally:

1. Open the `android/` folder in Android Studio.
2. Let Gradle sync.
3. Build and install the debug APK on an Android device.
4. Sign in with an existing WALLORA account.
5. Confirm the profile, saved wallpapers and collections match the website.
6. Open a wallpaper's export sheet and tap **Set as Wallpaper**.

The native bridge receives exported JPEG/PNG data and calls Android
`WallpaperManager` to set the home-screen wallpaper. The website alone cannot
change system wallpaper.

## Safety and current limitations

- The bridge accepts JPEG and PNG and limits encoded payload size.
- The WebView is restricted to HTTPS navigation on the configured WALLORA host.
- The current native setter targets the home screen (`FLAG_SYSTEM`), not the
  lock screen.
- This is a debug build path, not a signed Seeker release.
- Google OAuth, Solana Mobile Wallet Adapter, notifications, account restore,
  and end-to-end two-device sync still require device-level verification before
  a public APK release.
