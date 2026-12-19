# WALLORA Android — Full product shell

This branch changes the launcher from the reduced four-section proof-of-concept screen to the existing WALLORA production application.

## Product delivery architecture

- The Android launcher opens `https://wallorawall.com/` using Android Browser Helper's Trusted Web Activity launcher.
- When the production domain has a valid Digital Asset Links association for this package and signing certificate, Android presents it as a verified full-screen TWA.
- Until that association is published, Android Browser Helper falls back to a Chrome Custom Tab. This is deliberate: it still opens the complete live WALLORA product instead of a blank screen or a stripped-down native imitation.
- The production site remains the source of truth for the existing Home, Explore, Create, Living, Profile, wallpaper, creator/social, Heroes, Pokémon, Solana Pulse, Solana Events and WALLORA Daily experiences.
- The native calendar widget and FCM service remain packaged. Their end-to-end delivery and Seeker device behavior still require explicit testing.

## Important native capability boundary

The retained `.MainActivity` contains the earlier native MWA, market, events and WallpaperManager proof-of-concept. It is no longer the launcher screen and is not yet integrated as a bridge into the web experience. Do not claim that the full native bridge, push delivery, or native wallet handoff is complete merely because the product opens in the Android package.

The website already registers Wallet Standard and Mobile Wallet Adapter for Android secure contexts. Confirm actual MWA wallet handoff inside the chosen browser/TWA on a physical Seeker before release.

## Digital Asset Links setup

The release workflow prints the SHA-256 fingerprint of the permanent WALLORA signing certificate. Publish the following JSON at:

`https://wallorawall.com/.well-known/assetlinks.json`

Use the exact SHA-256 certificate fingerprint printed by CI (uppercase hex, colon-separated), package name `com.wallora.app`, and relation `delegate_permission/common.handle_all_urls`.

Example structure (replace the fingerprint with the actual CI value; never publish this placeholder):

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.wallora.app",
      "sha256_cert_fingerprints": ["REPLACE_WITH_CI_SHA256_FINGERPRINT"]
    }
  }
]
```

The assetlinks file must be served as valid JSON over HTTPS with no redirect. Do not mark the TWA as verified until Android's Digital Asset Links verification succeeds.

## Release

- Package: `com.wallora.app`
- Version: `1.2.0`
- Version code: `7`
- Minimum Android: API 26
- Target Android: API 35

Build and signing verification do not prove the app's complete product parity or physical Seeker compatibility. Test login, existing user data, wallet handoff/signing, wallpaper flows, events, notifications and widget refresh on-device before store submission.
