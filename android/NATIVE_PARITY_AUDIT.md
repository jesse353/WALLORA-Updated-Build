# WALLORA Native Android — Feature Parity Audit

Audit date: 2026-12-19  
Audited source branch: `cloudflare/mainline-migration`  
Audited Android branch: `feat/seeker-native-android-v1`  
Status: **NOT FEATURE-PARITY COMPLETE — DO NOT PRESENT THIS APK AS THE WALLORA RELEASE**

## Executive finding

The existing Android APK is a small native capability proof-of-concept, not the WALLORA application. Its current `MainActivity.kt` constructs one programmatic screen containing Wallet, Solana Pulse, Solana Events and Wallpaper sections. It does not contain the product's primary navigation, wallpaper discovery experience, creation tools, Living experience, profile, collections, creator/social workflows or the rest of the website product.

This is confirmed by the current source, not inferred from the screenshot. The draft PR #55 also explicitly lists the missing features and describes itself as a foundation milestone.

## Existing product source

The product source on `cloudflare/mainline-migration` is a 471 KB `index.html` SPA. Its primary screen containers include:

- `s-home`
- `s-explore`
- `s-create`
- `s-living`
- `s-profile`

The source also contains product UI and modules for wallpaper details, saved wallpapers, creator profiles, following, collections, Heroes discovery, Pokémon search, Solana Pulse, Solana Events, WALLORA Daily and notification/reminder settings.

Existing shared browser modules include:

- `wallora-config.js` — Firebase configuration
- `wallora-wallets.js` — Wallet Standard and Mobile Wallet Adapter registration
- `wallora-market.js` — CoinGecko market data and chart rendering
- `wallora-events.js` — Solana event feed, calendar export and reminder actions
- `wallora-daily.js` and `lib/wallora-daily-content.js` — Daily content and saved editions
- `wallora-push.js` — push registration and preferences

The product's API/backend is implemented in the Cloudflare Worker and its imported modules. The app must continue to use the production data and identity systems rather than a new empty local data model.

## Current native Android implementation

The current `MainActivity.kt` is a programmatic Android View screen. It currently implements:

- MWA wallet connect and detached message signing
- A compact SOL market summary
- A basic Solana events list
- Android image picker and `WallpaperManager`

Other Android components include a calendar widget and an FCM receiver, but their presence in source is not proof of end-to-end delivery or physical-device behavior.

## Gap register

| Product capability | Current native APK |
|---|---|
| Home and main navigation | Missing |
| Explore, discovery, categories and filters | Missing |
| Wallpaper detail, save, download and collections | Missing |
| Studio / create workflows and controls | Missing |
| Phone image import into creation workflows | Missing (only direct wallpaper picker exists) |
| Living wallpapers and previews | Missing |
| Heroes discovery | Missing |
| User profile and account settings | Missing |
| Google/Firebase sign-in and account return flow | Missing |
| Existing saved/created data hydration | Missing |
| Creator Mode, public portfolios, follows and analytics | Missing |
| Pokémon search and card pricing | Missing |
| Full Solana Pulse experience and 7-day chart | Missing |
| WALLORA Daily and saved/archive content | Missing |
| Daily/event reminder preferences and verified push registration | Not complete |
| Solana event filtering, calendar export and reminder actions | Not complete |
| Native wallet adapter proof-of-concept | Present; device verification outstanding |
| Native wallpaper setting | Present; device verification outstanding |
| Native calendar widget | Source present; device verification outstanding |

## Implementation decision required before feature work

A full Kotlin rewrite of a 471 KB single-file SPA and its existing service modules is a substantial product migration. Recreating the UI without first mapping its state, storage, APIs and authentication would risk data loss and behavior regressions.

The safest delivery path is a **hybrid native Android application**:

1. Restore the full existing WALLORA product experience inside the Android package using the production web application as the source of truth, with a carefully scoped Android web runtime or Trusted Web Activity approach.
2. Preserve existing routes, screens, assets, Firebase identity, user data, Cloudflare APIs and working browser modules. Do not fork the product into a new empty data model.
3. Add native Android bridges only for capabilities that need native access: MWA handoff where required, Android wallpaper setting, image selection, notification permission/token handling, calendar intents and widgets.
4. Make the native navigation and visual treatment consistent with WALLORA; no standalone four-section landing screen.
5. Add automated smoke tests for the production app routes and bridge calls, then verify on a physical Solana Seeker.

This approach must be evaluated against MWA compatibility in the chosen runtime before implementation. Do not assume wallet handoff works in a WebView merely because it works in Chrome. If the WebView route cannot support the required MWA flow, use a supported browser/TWA handoff or a native wallet bridge.

## Release gates

Do not mark the native app complete or distribute it as the WALLORA release until all of the following pass:

- All five primary product screens and their existing feature flows are reachable.
- Existing signed-in users load their existing saved/created content and profile.
- Google sign-in returns to WALLORA correctly.
- Wallet connect and signing work on a physical Seeker.
- Wallpaper browsing, saving, Studio and creation flows work.
- Creator/social and Pokémon flows work against production services.
- Pulse, event feed, calendar export and reminders behave correctly.
- Notification permission and push delivery are verified on device.
- Wallpaper setting and calendar widget work on device.
- Compiled APK is inspected; package, icon, version and signature are verified.
- A feature-by-feature test report and real app screenshots are attached to the release.

## Scope protection

- Keep this work on a dedicated branch.
- Do not merge an incomplete native foundation into the live website branch.
- Do not replace production user data or Firebase collections.
- Do not use fabricated market values, fake events or placeholder feature cards.
- Do not call a successful Gradle build proof of product completion.
- Keep the current four-section APK labelled as a development foundation only.
