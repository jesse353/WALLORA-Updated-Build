# WALLORA Native Seeker Android

This branch is the native Android application track for Solana Mobile Seeker. It does **not** load the WALLORA website in a WebView and does not use the Solana Mobile WebView shell generator.

## Native functionality in this milestone

- Native Android activity and interface.
- Native Solana Mobile Wallet Adapter connection flow.
- User-approved detached message-signing request through the connected wallet.
- Live SOL price, 24-hour movement, market capitalization and 24-hour volume from the WALLORA CoinGecko server endpoint.
- CoinGecko source attribution and client refresh timestamp.
- Upcoming Solana events from the WALLORA public event feed, with source attribution and unavailable/error states.
- Native Android image picker and WallpaperManager home-screen wallpaper setting.
- Native Android home-screen Solana calendar widget.
- Firebase Cloud Messaging receiver and notification channel components are included; authenticated device-token registration and end-to-end push delivery still require device verification.

## Production configuration

The native app calls the production API at `https://wallorawall.com`. The CoinGecko key remains server-side and is not embedded in the APK.

## Build

The GitHub Actions workflow **WALLORA Native Seeker production APK** builds both debug and release variants, restores the existing permanent WALLORA signing key, verifies the release signature and checks the package/version metadata.

- Package: `com.wallora.app`
- Version: `1.1.0`
- Version code: `6`
- Minimum Android: API 26
- Target Android: API 35

## Not yet ported

This is a native feature milestone, not yet a complete native port of the full WALLORA website. Native wallpaper browsing/search, Studio creation tools, Firebase Google sign-in/profile management, creator/social features, Pokémon market, full seven-day Pulse chart, event reminders with confirmed push delivery, and the full app navigation still need implementation. Those must not be described as working native features until implemented and tested.

## Device verification required

A successful cloud build verifies compilation and signing, not Seeker runtime behavior. Install on a physical Seeker and test MWA wallet handoff/signing, API responses, wallpaper setting, widget refresh, notifications and upgrade installation before store submission.
