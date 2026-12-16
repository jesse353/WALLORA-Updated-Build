# WALLORA — Seeker dApp Store release

This workflow packages WALLORA in Solana Mobile's official Android WebView shell. It is intentionally separate from the existing native MWA prototype.

## App identity

- Display name: WALLORA
- Android application ID: `com.wallora.app`
- Current test update: `1.0.1` (version code `4`)
- Test APK hosted app: the Vercel preview for `feat/seeker-webshell-release`
- Intended public release host: `https://wallora-pink.vercel.app`
- Web manifest: `/manifest.json`

The test APK uses the branch preview so it can exercise the new cloud-sync code without changing the production website. Before store submission, change the WebView URL back to the production domain after the production web deployment has been approved and verified.

## Permanent signing key

The signing key created by the first successful build is permanent. Every future APK update must use the exact same keystore and alias. Never commit the keystore or its passwords to Git.

The first successful release generated the signing key in the isolated GitHub Actions runner and uploaded an encrypted backup artifact named `wallora-release-keystore-backup` (artifact ID `16972846338`). The workflow now restores that original encrypted backup and decrypts it using the existing `SOLANA_MOBILE_KEYSTORE_PASSWORD` secret. It must fail rather than silently create a replacement key if the original backup cannot be restored.

Repository Actions secrets required:
- `SOLANA_MOBILE_KEYSTORE_PASSWORD`
- `SOLANA_MOBILE_KEY_PASSWORD`

An optional `WALLORA_ANDROID_KEYSTORE_BASE64` secret can be used if a verified Base64 copy of the same original JKS is available. Do not paste passwords, keystore bytes, or Base64 values into chat or commit them to the repository.

## Build

Open Actions → **WALLORA Seeker release APK** → Run workflow. The workflow checks inline JavaScript and the pure cloud-sync logic, restores the permanent signing key, uses Solana Mobile's official `webshell init` and `webshell build` commands, verifies the APK package/signature, and uploads the signed APK.

## Before submitting

- Install and test the signed APK on a physical Android device, including Firebase sign-in, wallet connect/signing, wallpaper import/save, cloud sync, navigation, and external links.
- Confirm the package ID in the APK matches the Publisher Portal app.
- Prepare a 512×512 opaque app icon, 1200×600 banner, and 4–8 accurate screenshots.
- Confirm public Terms of Service and Privacy Policy URLs are available.
- Submit the signed APK and complete Publisher Portal signing/publishing steps with the publisher wallet.

A successful build is not the same as a completed device test or an approved store listing.
