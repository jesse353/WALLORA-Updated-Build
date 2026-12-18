
# WALLORA

WALLORA is a mobile-first wallpaper and personalisation web app with a dark, warm-amber interface. It combines wallpaper discovery and creation with optional account features, community publishing, Solana-related information, and Pokémon card market data.

**Live app:** https://wallora-pink.vercel.app

## CoinGecko Long Tail hackathon scope (1–15 December 2026)

WALLORA is an existing project. The separately scoped feature built for this hackathon is the CoinGecko-powered Solana Pulse market panel: it retrieves SOL/USD market data and a seven-day SOL price history through the `/api/coingecko` server route. The server reads the Demo API key from `COINGECKO_DEMO_API_KEY`, keeps the key out of browser code, and briefly caches responses. The Solana Pulse interface identifies CoinGecko as the market-data provider. This is the hackathon-specific addition; the wider wallpaper and personalisation product predates the event.

## Features

- Browse, preview, save, and organise wallpapers; create and customise designs.
- Preview living wallpapers that can respond to time, weather, and touch inside the app. The website cannot independently change a device's system wallpaper.
- Firebase-backed sign-in and account features, including public profiles, community discovery, following, creator publishing, and a private creator dashboard. Availability depends on Firebase and Vercel configuration.
- Solana Pulse: SOL market data from CoinGecko and public events from the Solana Foundation's Luma calendar.
- Pokémon card pricing and sealed-product data from configured third-party providers.
- An isolated Android WebView companion prototype in android/. It is not the production website and has not been certified as a published Android app.

## Tech stack

- Frontend: single-page HTML, CSS, and browser JavaScript (index.html and supporting wallora-*.js files).
- Server endpoints: Vercel serverless functions in api/ (Node.js 20+).
- Authentication, database, and media: Firebase Authentication, Cloud Firestore, Firebase Storage; trusted server operations use firebase-admin.
- External data: CoinGecko, PkmnPrices, Pokémon TCG API, and the public Solana Foundation Luma calendar.

## Run locally

Requirements: Node.js 20 or newer and npm.

1. Clone this repository.
2. Install dependencies with npm install.
3. Copy .env.example to .env.local and fill in only the credentials for services you intend to test. Never commit .env.local.
4. Run the app with the Vercel CLI so the api/ serverless routes are available: npx vercel dev.
5. Open the local URL printed by the CLI.

The Firebase browser configuration in wallora-config.js contains public client identifiers. Firebase security must be enforced by Authentication, Firestore rules, and Storage rules—not by hiding the web config.

## Environment variables

See .env.example for variable names and descriptions. Server credentials belong in Vercel project environment variables or a local untracked .env.local file. Never put service-account JSON, API secrets, private keys, or tokens in browser JavaScript.

- COINGECKO_DEMO_API_KEY: server-side CoinGecko Demo API key.
- PKMNPRICES_API_KEY: server-side Pokémon card pricing provider key.
- POKEMON_TCG_API_KEY: server-side Pokémon sealed-product data key.
- FIREBASE_SERVICE_ACCOUNT_JSON: Firebase Admin service-account JSON, server-side only.
- FIREBASE_STORAGE_BUCKET: optional Firebase Storage bucket override.
- WALLORA_ALLOWED_ORIGINS: comma-separated HTTPS origins allowed to call authenticated creator and wallet services.

## How CoinGecko API is used

The browser calls the same-origin /api/coingecko Vercel function. That server route requests the CoinGecko coins/markets endpoint for Solana (SOL) USD market information (price, market cap, volume, rank, 24-hour change, and high/low values), and the coins/solana/market_chart endpoint for seven-day price history used by the line chart.

The Demo API key is read server-side from COINGECKO_DEMO_API_KEY and sent to CoinGecko in a request header. It is not intended to be exposed to the browser. Responses are cached briefly by the server and the app also keeps a short-lived local display cache. Market data can be delayed or unavailable; it is informational, not an exchange quote or financial advice.

## How Solana is used

WALLORA includes Solana ecosystem information without requiring a wallet just to browse:

- Solana Pulse displays SOL market information sourced from CoinGecko.
- Events are retrieved server-side from the Solana Foundation's public Luma calendar feed.
- Optional wallet sign-in uses a short-lived server-generated challenge and verifies the wallet signature. Signing in does not submit an on-chain transaction or spend SOL.
- Wallet discovery uses Wallet Standard and the Android Mobile Wallet Adapter route where supported.

WALLORA does not ask users for a seed phrase or private key. Never enter or share a seed phrase or private key.

## API routes

| Route | Purpose |
|---|---|
| GET /api/coingecko?type=market | SOL market data |
| GET /api/coingecko?type=chart | Seven-day SOL chart data |
| GET /api/solana-events | Public Solana Foundation event listings |
| GET /api/pokemon-market?kind=featured | Featured Pokémon cards and sealed products |
| GET /api/pokemon-market?kind=search&name=Charizard | Search Pokémon cards |
| POST /api/creator | Creator, profile, community, and engagement actions |
| POST /api/wallet-auth | Optional Solana wallet challenge and signature verification |

## Screenshots

Captured from the live production app at [wallora-pink.vercel.app](https://wallora-pink.vercel.app) on a phone, in the mobile layout.

<table>
  <tr>
    <td align="center" valign="top" width="50%">
      <img src="docs/screenshots/home.png" alt="WALLORA Home screen showing the current wallpaper, library counters, quick actions, and Made for You picks" width="280"><br>
      <sub><b>Home</b><br>Current wallpaper with Customize and Change, library counters, Use Your Own Photo, Quick Actions, Made for You picks, and the Daily Canvas challenge.</sub>
    </td>
    <td align="center" valign="top" width="50%">
      <img src="docs/screenshots/explore.png" alt="WALLORA Explore screen showing search, category filters, a featured collection, and Today's Drop" width="280"><br>
      <sub><b>Explore</b><br>Discover tab with search, category filters, a featured collection, Today's Drop, Browse by Mood, and the WALLORA Heroes entry point.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="50%">
      <img src="docs/screenshots/create-studio.png" alt="WALLORA Create screen showing a live wallpaper preview, base styles, and zoom and position controls for an imported photo" width="280"><br>
      <sub><b>Create Studio</b><br>Live preview with base styles and a user-imported photo, plus Zoom, Left-right, and Up-down crop controls.</sub>
    </td>
    <td align="center" valign="top" width="50%">
      <img src="docs/screenshots/solana-pulse.png" alt="WALLORA Solana Pulse screen showing SOL market data, a seven-day price chart, a calendar, and verified Solana events" width="280"><br>
      <sub><b>Solana Pulse</b><br>SOL/USD market data from CoinGecko with a seven-day price trend, a calendar, and event listings from the Solana Foundation's public Luma calendar.</sub>
    </td>
  </tr>
</table>

Market figures in the Solana Pulse capture reflect the moment it was taken (15 December 2026) and are informational only.

## Checks

GitHub Actions runs JavaScript syntax checks for the creator API and inline scripts in index.html. Run checks locally:

    node scripts/check-inline-js.cjs
    node --check api/creator.js
    node --check api/coingecko.js
    node --check api/pokemon-market.js
    node --check api/solana-events.js
    node --check api/wallet-auth.js

Passing syntax checks do not replace live integration, account-permission, Firebase rules, or end-to-end testing.

## Deployment

The web app is deployed on Vercel. Connect the repository to a Vercel project, configure the required environment variables for enabled features, and deploy using the project's configured settings. Do not add credentials to source files or commit local environment files.

## Security and current limitations

- Never commit real environment files, Firebase service-account JSON, provider API keys, wallet secrets, or access tokens.
- The Firebase web config is client-side configuration, not an admin credential. Restrict Firebase access with production Authentication, Firestore, and Storage rules.
- Files under firebase/*.fragment are review fragments, not complete deployable rules files. Merge them carefully into existing live rules; do not deploy a fragment as a replacement.
- The Android wrapper is a prototype and has not been compiled or device-certified as part of this repository.
- Third-party services can rate-limit, change, or become unavailable. Some screens may show cached data or a temporary unavailable state.

## License

No open-source license has been added. Unless a license is added, the source remains under the repository owner's default copyright; public visibility alone does not grant permission to reuse it.
