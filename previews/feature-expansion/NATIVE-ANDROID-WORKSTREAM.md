# WALLORA Native Expansion — Android Workstream

**Status:** Architecture discovery required. No native source files have been changed.

## 1. WALLORA Widgets

Build genuine Android App Widgets in the existing native app, not web shortcuts.

Initial widget concepts:
- **Wallpaper glance:** current/featured wallpaper with tap-through to the app.
- **Daily line:** WALLORA affirmation with a tap-through action.
- **SOL glance:** SOL price and 24-hour movement with a clear stale-data state.
- **Clock/date:** optional minimal WALLORA-styled clock.

Implementation requirements:
- Inspect the current package, activity/navigation model, Firebase session handling, wallpaper storage, and existing notification/data refresh patterns first.
- Use Android's supported widget APIs and update constraints. Avoid aggressive background polling.
- Handle signed-out state, missing data, network failure, stale prices and app upgrades.
- Provide resize-aware layouts, accessibility descriptions and monochrome/adaptive icon compatibility.
- Keep widget data minimal; never expose private profile or collection information on the lock screen.

## 2. Smart Wallpaper Rotation

Build an actual Android wallpaper rotation capability using Android's wallpaper APIs.

Expected behaviour:
- User selects one or more existing WALLORA collections or wallpapers.
- User chooses a schedule and timezone-aware active window.
- User can pause, skip, apply now, or manually override.
- The app explains and requests the required system permission/consent.
- Rotation respects Android background execution limits, battery restrictions and reboot recovery.
- Failures are visible and recoverable; never silently replace a manually chosen wallpaper.

## 3. Architecture discovery gate

Before coding, inspect and record:
1. The active native Android branch and exact package/application ID.
2. Gradle/AGP/Kotlin versions and min/target SDK.
3. Existing Activity/Compose or view architecture and navigation.
4. Wallpaper asset and collection data access paths.
5. Firebase authentication/session lifecycle.
6. Existing WorkManager, receivers, services and notification permissions.
7. Current release/signing workflow and how debug builds are distributed.

Do not create duplicate services, change the package ID, rotate secrets, alter signing, or modify the current production APK workflow as part of initial discovery.

## 4. Acceptance tests

- Widget renders correctly on supported Android launchers and common sizes.
- Widget remains useful offline and shows when data is stale.
- Signed-out and signed-in states behave safely.
- Rotation schedule survives reboot and timezone changes.
- Pause/manual override is respected.
- No unexpected wallpaper replacement occurs after permission denial, app update or worker retry.
- Battery/background behaviour is tested on a physical Seeker device.
- Existing sign-in, profiles, collections, wallet integrations and SOLANA PULSE pass regression tests.

## 5. Release boundary

Keep this work on a dedicated native feature branch. Build a debug APK for review only. Do not alter the production app or publish a release until the user reviews the build and explicitly approves it.
