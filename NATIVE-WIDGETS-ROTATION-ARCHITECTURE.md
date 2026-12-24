# WALLORA Native Widgets and Smart Rotation — Architecture Review

**Branch:** `feat/wallora-native-widgets-rotation`
**Base:** `feat/seeker-native-android-v1`
**Status:** discovery only; no Android source files changed.

## Verified project baseline

- Application ID / namespace: `com.wallora.app`.
- Android Gradle Plugin: 8.7.3.
- Kotlin Android plugin: 2.0.21.
- Compile SDK 35; target SDK 35; minimum SDK 26.
- Java/Kotlin target: 17.
- Current native build config: versionCode 6, versionName 1.1.0 on the inspected branch.
- Existing manifest permissions include INTERNET, POST_NOTIFICATIONS and SET_WALLPAPER.
- Existing `SolanaCalendarWidget` is registered in the manifest and reads `/api/solana-events`.
- Existing native MainActivity applies a user-selected image through Android `WallpaperManager.setBitmap(... FLAG_SYSTEM)`.
- Existing Firebase messaging service is registered. Its token registration is intentionally deferred until native Firebase auth is wired.
- WorkManager is not currently listed in the app dependencies. No WorkManager-based scheduled rotation has been verified.
- Existing widget and wallpaper application flows must be preserved.

## Proposed additional widgets

1. **Wallpaper glance** — show the user's current/selected WALLORA wallpaper and open the relevant app screen when tapped.
2. **Daily line** — show a rotating WALLORA affirmation, with a tap-through to the Daily area.
3. **SOL glance** — compact SOL price/24-hour movement using the existing approved market-data endpoint; show stale/unavailable state instead of invented values.

The current Solana Calendar widget is not to be replaced or modified as part of adding these widgets.

## Smart Wallpaper Rotation

- User chooses wallpapers or an existing collection, frequency, local active window and optional days.
- Provide clear enable/pause/resume/skip/apply-now controls.
- Use Android-supported scheduled background work with reboot/timezone rescheduling and battery-aware constraints.
- Rotation must be opt-in and must explain that Android wallpaper changes will occur automatically.
- Never override a manual wallpaper choice without the user's configured policy. Provide a pause/manual override that takes effect immediately.
- Handle missing/deleted assets, offline state, permission denial, low storage and process death.
- Store only required schedule metadata and asset IDs; preserve existing scene IDs and registry.

## Implementation notes

- Create new AppWidgetProvider classes, XML provider metadata and RemoteViews layouts for each additional widget.
- Add only the minimum required dependencies after confirming compatible versions.
- WorkManager is the preferred scheduler for deferrable recurring rotation. Avoid exact alarms unless a strict user-visible timing requirement justifies the additional permission and policy review.
- Avoid frequent polling. Refresh SOL price using the existing server endpoint/cache and mark it stale if its timestamp exceeds the accepted threshold.
- For wallpaper images, reuse approved WALLORA asset URLs and existing native download/apply logic; do not store large base64 images in widget preferences.
- Test on physical Android / Seeker hardware and at least one mainstream launcher.

## Required tests

- Widget resize, launcher restore, device reboot, offline launch, missing image, signed-out and signed-in state.
- Battery saver and background restrictions.
- Timezone change and daylight-saving transition.
- Pause, skip, manual wallpaper override, permission denial and failed image fetch.
- Existing Solana Calendar widget remains functional.
- Existing wallet connection, sign-in, profile and SOLANA PULSE regression suite passes.

## Release boundary

No change to the package ID, signing, release workflow, existing Solana Calendar widget, existing app navigation, or current APK. Build a separate debug APK for review only after implementation and automated checks. Do not publish a production APK without explicit user approval.
