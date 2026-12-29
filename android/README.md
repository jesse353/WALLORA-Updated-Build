# WALLORA Android app

The Android app is a native WebView companion for the live WALLORA website at `https://wallorawall.com`. It keeps the website as the source of truth while providing Android-native wallpaper setting, Firebase Cloud Messaging, Google Credential Manager sign-in, and Solana Mobile Wallet Adapter intent handoff for compatible Seeker wallets.

## Production website

The Gradle default is already set to:

```properties
WALLORA_URL=https://wallorawall.com
```

You can override it locally with a Gradle property when building a deliberate test variant. Do not use the old preview Worker URL for a production APK.

## Build

From the `android/` directory:

```bash
gradle --no-daemon clean assembleDebug
```

The debug workflow builds against the production WALLORA domain and verifies the package/version metadata. The signed workflow creates a signed APK artifact for device testing; it does not publish to an app store or change the live website.

## Native integrations

- **Google sign-in:** Android Credential Manager returns a Google ID token; the existing Firebase Web SDK exchanges it, preserving the same WALLORA Firebase account/session and cloud-sync behavior.
- **Solana wallet:** WALLORA's web app registers the official Mobile Wallet Adapter Wallet Standard. The Android WebView forwards `solana-wallet:` association intents to the Android system so a compatible Seeker wallet can open.
- **Notifications:** Firebase Cloud Messaging token is registered with the existing WALLORA web push integration.
- **Wallpaper setting:** the native bridge accepts JPEG/PNG exports and applies them as the device home-screen wallpaper.
- **Solana calendar widget:** the existing native widget remains included in the app.

## Security and limitations

- The privileged WebView only loads pages from `wallorawall.com`; external HTTPS pages open in the user's browser.
- File and content access remain disabled.
- Wallet connection requires a compatible Solana Mobile Wallet Adapter wallet installed on the device and user approval in that wallet.
- The native calendar widget and full device behavior still require a real Seeker test before being described as fully verified.


## Android Solana wallet connection

The Android APK includes Solana Mobile's native Mobile Wallet Adapter client (clientlib-ktx). The WebView calls a narrow JavaScript bridge for wallet discovery, authorization, and message signing; the native SDK launches the installed MWA-compatible wallet and returns only the public address/signature to WALLORA. The production chain is explicitly set to Solana mainnet. This supports MWA-compatible Android wallets (including Jupiter Mobile where its MWA handler is installed), rather than relying on browser-extension injection inside Android WebView.

The web/PWA wallet discovery path remains available separately through Wallet Standard and browser-supported Mobile Wallet Adapter registration. Seeker Connect remains an additional Seeker-specific path, not the universal Android transport.

APK version for this repair: 1.0.5 (versionCode 8).


### Launcher branding
The Android adaptive launcher foreground now uses the official WALLORA two-part orange wing mark from the supplied brand reference. The full WALLORA wordmark remains reserved for full-logo placements; launcher icons use the emblem so it remains legible at app-icon size.


The Android launcher now uses the supplied complete WALLORA artwork, including the orange emblem and WALLORA wordmark, in the adaptive icon safe area. Native Android wallet discovery uses the same `WalloraNativeMWA` bridge contract consumed by the deployed wallet-discovery script.
