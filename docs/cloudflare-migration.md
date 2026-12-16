# WALLORA Cloudflare Migration

Status: Phase 1 Worker scaffold committed on the migration branch. This does not change production hosting. The first preview uses a fixed-origin API bridge to the existing Vercel backend so Firebase and wallet behavior can be tested without prematurely porting the sensitive services.

## Safety rules

- Keep the current Vercel production deployment and domain live until Cloudflare passes end-to-end tests.
- Do not change Firebase project IDs, user UIDs, authentication providers, Firestore collections, or existing documents as part of hosting migration.
- Do not migrate or delete existing Firebase Storage objects during the first hosting cutover.
- Never commit service-account JSON, API keys, private keys, or production secrets.
- Use a dedicated migration branch and Cloudflare preview hostname before production DNS changes.

## Repository audit (main branch)

WALLORA is a single-page HTML/CSS/JS application with static assets and five Vercel Node.js API routes:

| Route | Current responsibility | Migration notes |
|---|---|---|
| `POST /api/wallet-auth` | Solana challenge creation, signature verification, nonce/rate-limit Firestore writes, Firebase custom-token creation | Highest risk. Uses Node `crypto`, `firebase-admin`, Firestore transactions, and Firebase custom tokens. Must preserve exact challenge message, origin validation, nonce single-use/expiry, rate limiting, and UID derivation. |
| `POST /api/creator` | Creator mode, profiles, community, publishing, following/engagement analytics | Highest risk. Uses Firebase Admin Auth/Firestore and Firebase Storage object existence/metadata checks. Preserve all action names and response shapes. |
| `GET /api/coingecko` | SOL market and chart proxy | Straightforward Fetch API Worker port; keep API key server-side and response caching. |
| `GET /api/solana-events` | Public Solana event feed proxy | Straightforward Fetch API Worker port; preserve source and caching behavior. |
| `GET /api/pokemon-market` | Card search, featured data, sealed products, price history | Straightforward Fetch API Worker port; preserve provider keys server-side and response shapes. |

The frontend calls these same-origin paths. Keep the paths unchanged to minimize frontend changes.

## Authentication and data compatibility

- Browser Firebase Authentication currently handles email/password and Google sign-in directly.
- Wallet sign-in calls `/api/wallet-auth`, then passes the returned Firebase custom token to Firebase client `signInWithCustomToken`.
- Creator APIs verify Firebase ID tokens and use Firebase Admin to read/write Firestore.
- Existing Firebase collections include wallet authentication records and creator/profile data. These remain in the existing Firebase project.
- `wallora-config.js` contains public Firebase web configuration. It is not a server credential.
- Current server routes depend on `FIREBASE_SERVICE_ACCOUNT_JSON`; never expose it to browser code or commit it.

Cloudflare Workers does not provide a drop-in Vercel Node.js request/response runtime. In particular, do not assume `firebase-admin` will run unchanged in Workers. Evaluate and implement a Worker-compatible Firebase Admin bridge using Google OAuth/service-account JWT plus Firebase Auth and Firestore REST APIs, or another explicitly supported server-side integration. Preserve transactional guarantees for nonce consumption, rate limits, follows/engagement, and analytics. Validate Firebase ID tokens securely; do not trust decoded, unverified JWT claims.

## Storage migration strategy

Keep existing Firebase Storage URLs and objects working during the first Cloudflare deployment. Do not switch profile, banner, or wallpaper upload paths to R2 until the R2 upload, authorization, MIME/size validation, delivery, and rollback paths are tested. Migrate existing objects only as a separate verified operation with URL compatibility or updated Firestore references.

## Required secrets/configuration

Inventory current Vercel environment variables before migration. Expected names from `.env.example`:

- `FIREBASE_SERVICE_ACCOUNT_JSON`
- `FIREBASE_STORAGE_BUCKET`
- `WALLORA_ALLOWED_ORIGINS`
- `COINGECKO_DEMO_API_KEY`
- `PKMNPRICES_API_KEY`
- `POKEMON_TCG_API_KEY`

Set secrets only through Cloudflare's secret/configuration controls. Do not copy secrets into source files.

## Cutover gates

1. Worker preview serves the existing SPA and static assets correctly.
2. All five API paths return compatible responses.
3. Email/password sign-up and sign-in pass using existing Firebase accounts.
4. Google popup and redirect sign-in pass on the Cloudflare preview origin after Firebase authorized-domain configuration.
5. Wallet challenge and verify pass; replay, expiry, wrong-origin, and rate-limit cases fail safely.
6. Creator mode, profile reads/writes, publishing, community, follows, likes/saves, and private analytics pass.
7. Existing Firebase Storage media continues to load and existing uploads remain functional.
8. CoinGecko, Solana events, and Pokémon endpoints pass with secrets configured.
9. Mobile browser and Android/Seeker wallet-webview flows pass.
10. Production domain is switched only after all gates pass; Vercel remains available for rollback.

## Phase 1: Cloudflare Worker scaffold

The migration branch now contains:

- `wrangler.jsonc`: Workers Static Assets configuration, SPA fallback, and API-first routing.
- `.assetsignore`: excludes server code, internal docs, Android source, and project metadata from public static asset uploads.
- `src/worker.js`: serves the existing SPA through the Assets binding and forwards only same-path `/api/*` requests to the fixed HTTPS Vercel API origin. It also exposes `/api/_cloudflare-health` to identify the preview and its current API mode.

This is deliberately a bridge, not the completed backend migration. The existing Vercel API remains responsible for all five API routes in Phase 1. This avoids silently disabling wallet authentication, Creator Mode, publishing, follows, analytics, Pokémon data, CoinGecko, or Solana events while the Worker backend is being ported and tested.

### Preview origin allowlist requirement

The first Cloudflare preview hostname must be added to the existing Vercel `WALLORA_ALLOWED_ORIGINS` environment variable before wallet-auth and creator API calls can succeed through the preview. Preserve the existing entries and append the exact HTTPS Workers preview origin; then redeploy the Vercel backend so the setting takes effect. Do not replace the allowlist with only the new hostname. Do not share service-account JSON or API keys in chat.

### Next phases

1. Deploy the scaffold only to a Cloudflare `workers.dev` preview and confirm the SPA assets and health endpoint.
2. Add the exact preview hostname to Vercel's allowed-origin list and test all existing API routes through the bridge.
3. Port and test the three public GET routes to Workers.
4. Port wallet authentication and creator services with equivalent Firebase Auth, Firestore transaction, Storage metadata, and security behavior. Do not remove the bridge fallback until each route passes its tests.
5. Complete mobile/Seeker wallet-webview tests, then plan a separate production cutover with rollback.

No production deployment, DNS, Firebase configuration, or user data has been changed by these commits.

## Git-triggered build verification

This commit is intentionally limited to migration documentation. Its purpose is to trigger the connected Cloudflare Git build from the configured production branch, `migration/cloudflare-workers`. It does not alter application code, Firebase data, API behavior, or DNS.
