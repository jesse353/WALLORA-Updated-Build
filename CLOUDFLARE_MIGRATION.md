# WALLORA Cloudflare migration

This branch is a staging migration based on the current `main` branch. It does not change the production site or Firebase records.

## Current Cloudflare implementation

- Static SPA hosting through Workers Static Assets.
- Firebase Authentication redirect helper proxy.
- Firebase ID-token verification in the Worker.
- Creator/community API port using Firestore REST.
- Solana wallet challenge/signature authentication using WebCrypto.
- CoinGecko, Solana events, and Pokémon market API handlers.
- Direct R2 upload and delivery for profile avatars, banners, and Studio creations.
- WALLORA Daily scheduled-reminder handler and content module.

## Required Worker bindings

- `ASSETS`: Workers Static Assets.
- `WALLORA_MEDIA`: R2 bucket `wallora-storage`.
- Secret `FIREBASE_SERVICE_ACCOUNT_JSON`: a Firebase service-account JSON for project `wallora-9c038`.

The Firebase service-account secret `FIREBASE_SERVICE_ACCOUNT_JSON` has been added to the existing Cloudflare Worker runtime as a secret. A migration preview version has been uploaded, but its inherited runtime bindings and live Firebase operations still require preview verification before any production deployment. Do not commit the JSON or paste it into source files.

Optional secrets used by market/price handlers:
- `PKMNPRICES_API_KEY`
- `POKEMON_TCG_API_KEY`
- `COINGECKO_DEMO_API_KEY`

## Daily reminder schedule

The Worker includes a scheduled handler, but the 15-minute Cron Trigger is intentionally not enabled until `FIREBASE_SERVICE_ACCOUNT_JSON` is installed and a test delivery succeeds. This avoids a live schedule that silently fails.

## Domain cutover

The Cloudflare account currently has no `wallorawall.com` zone. The active Worker hostname is `wallora.walloraapp.workers.dev`; Firebase `authDomain`, creator media URLs, and wallet/media CORS allowlists on this branch use that hostname. Keep the existing production domain untouched until the zone is added, DNS records are verified, and the Cloudflare-hosted staging app passes authentication, profile-media, creator, wallet, and Daily reminder tests.

## Validation

The `.github/workflows/cloudflare-worker-syntax.yml` workflow runs `node --check` on every Worker module and passed for commit `629d633d16f00bc1671f63aa9d52ea313168c0e0`. Cloudflare Workers Builds is connected to this GitHub repository with `main` as the production branch and preview builds enabled for non-production branches. The migration branch is intended to produce a preview only; it is not the production branch. A successful syntax check does not replace deployed integration tests.
