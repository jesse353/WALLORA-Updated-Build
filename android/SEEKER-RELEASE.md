# WALLORA — Seeker dApp Store release

This workflow packages the live WALLORA web app in Solana Mobile's official Android WebView shell. It is intentionally separate from the existing native MWA prototype and does not change the production website.

## App identity

- Display name: WALLORA
- Android application ID: `com.wallora.app`
- Release version: `1.0.0` (version code `3`)
- Hosted app: `https://wallora-pink.vercel.app`
- Web manifest: `/manifest.json`

The web app already registers Solana Mobile Wallet Adapter through `@solana-mobile/wallet-standard-mobile`. The official WebView shell routes wallet intents through Android instead of relying on a browser Trusted Web Activity.

## Permanent signing key — one-time setup

The release keystore is permanent. Every future APK update must use the exact same keystore and alias. Never commit the keystore or its passwords to Git.

Create a new keystore once on a trusted computer, outside the repository:

```bash
keytool -genkeypair -v -keystore wallora-release.jks -alias android -keyalg RSA -keysize 2048 -validity 10000
```

Use a strong store password and key password. Keep an offline backup. Then convert the keystore to a single-line Base64 value:

- macOS/Linux: `base64 -w 0 wallora-release.jks`
- PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("wallora-release.jks"))`

For the first build, add these two GitHub Actions repository secrets (Settings → Secrets and variables → Actions):

- `SOLANA_MOBILE_KEYSTORE_PASSWORD`: choose a strong, unique keystore password.
- `SOLANA_MOBILE_KEY_PASSWORD`: choose a strong, unique key password (it may be the same).

If `WALLORA_ANDROID_KEYSTORE_BASE64` is not present, the workflow creates the permanent JKS keystore, signs the APK, and uploads a separately encrypted `wallora-release-keystore-backup` artifact. The repository is public, so the signing key is encrypted before upload; never upload a plain keystore. Download the encrypted backup immediately and keep at least two secure copies. It is the permanent signing identity for every future WALLORA Android update. To reuse it later, decrypt it with the same keystore password, encode the JKS file as Base64, and add it as `WALLORA_ANDROID_KEYSTORE_BASE64`.

Do not paste the keystore, Base64 value, or passwords into chat or commit them to the repository. Never lose the keystore: a different key cannot update the published app.

## Build

After adding all three secrets, open Actions → **WALLORA Seeker release APK** → Run workflow. The workflow uses Solana Mobile's official `webshell init` and `webshell build` commands, verifies the APK signature, and uploads `wallora-seeker-release-apk`.

## Before submitting

- Install and test the signed APK on a physical Android device, including Firebase sign-in, wallet connect/signing, wallpaper import/save, navigation, and external links.
- Confirm the package ID in the APK matches the Publisher Portal app.
- Prepare a 512×512 opaque app icon, 1200×600 banner, and 4–8 accurate screenshots.
- Confirm public Terms of Service and Privacy Policy URLs are available.
- Submit the signed APK and complete Publisher Portal signing/publishing steps with the publisher wallet.

A successful build is not the same as a completed device test or an approved store listing.
