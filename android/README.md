# WALLORA Native Android (development branch)

This branch contains the first native Android implementation of WALLORA. It is a separate Android application and does not replace or modify the live website.

## Native Solana Mobile Wallet Adapter

The Android app uses the Solana Mobile Wallet Adapter Kotlin client library directly. It is not a WebView and does not rely on browser-based Wallet Standard MWA.

The initial wallet test flow:
1. Tap **Connect Jupiter Wallet** and approve the connection in a compatible wallet.
2. WALLORA displays the connected account's public key.
3. Tap **Sign a WALLORA Message** and approve the message-signing request.
4. WALLORA displays the returned signature.

The app never asks for a seed phrase or private key. Signing is initiated by the user and approved in the wallet.

## CoinGecko data

The native app requests SOL market data from the existing server endpoint:

`https://wallora-pink.vercel.app/api/coingecko?type=market`

The CoinGecko Demo API key remains on the server and is not bundled in the APK. If the server endpoint is not configured or CoinGecko is temporarily unavailable, the app displays an unavailable message.

## Build locally

Requirements: Android Studio, JDK 17, Android SDK 35, and Gradle 8.9.

From this directory:

```bash
gradle :app:assembleDebug
```

The debug APK is produced at:

`app/build/outputs/apk/debug/app-debug.apk`

## Cloud build

GitHub Actions builds the debug APK on pushes to `feature/native-seeker-android`. Open the repository's **Actions** tab, select **WALLORA Native Android APK**, then download the `wallora-native-debug-apk` artifact after a successful run.

## Current development scope and test status

This is the first native integration milestone: native app shell, wallet connection, detached message-signing request, and server-proxied SOL market summary. It is not yet a full native port of WALLORA's wallpaper studio, gallery, account, creator, or community features.

A successful cloud compile does not prove device compatibility. The APK must still be installed and tested on a physical Android device with Jupiter Mobile, including wallet connection and an actual approved message signature, before MWA can be described as verified.
