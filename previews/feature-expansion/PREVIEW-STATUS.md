# WALLORA Feature Expansion — Preview Status

**Feature branch:** `feat/wallora-discovery`
**Native branch:** `feat/wallora-native-widgets-rotation`
**Production status:** Unchanged. No production deployment, route, domain attachment, or main-app integration has been made.

## Isolated previews

- **WALLORA IQ:** https://wallora-iq-preview.walloraapp.workers.dev
  - Cloudflare Worker: `wallora-iq-preview`
  - Header and hero clearly identify WALLORA IQ.
  - Four difficulty levels, 20 questions per level in the prototype (80 total).
  - Fictional leaderboard rows and hard-coded sample player names removed.
  - Global, Weekly and Friends views now show honest empty states. The preview does not submit or invent scores.
  - Local-only preview progress remains. This is not the production question bank or Firebase-backed history.
  - Production backend contract: [IQ-PRODUCTION-CONTRACT.md](./IQ-PRODUCTION-CONTRACT.md).

- **Atmosphere / Mood / Seasons:** https://wallora-feature-suite-preview.walloraapp.workers.dev
  - Cloudflare Worker: `wallora-feature-suite-preview`
  - Atmosphere now extracts a sample image palette in-browser when CORS permits, and previews how the adaptive accent would affect a WALLORA interface panel. Falls back safely when extraction is blocked.
  - Mood includes six mood pathways, wallpaper preview actions and sample image download controls. The Unsplash images are demo assets only, not the final WALLORA catalogue.
  - Seasons preview now shows six seasonal/cultural drop concepts. Event dates and live content are not connected.
  - The suite accepts the seven existing WALLORA theme IDs via query parameter and the existing parent-message bridge; it does not add a theme selector.

## Native Android

- Separate branch: `feat/wallora-native-widgets-rotation`.
- Baseline inspected: `com.wallora.app`, min SDK 26, target SDK 35, Kotlin 2.0.21, AGP 8.7.3, existing Solana Calendar widget and existing WallpaperManager image-apply flow.
- Architecture review: [NATIVE-WIDGETS-ROTATION-ARCHITECTURE.md](https://github.com/jesse353/WALLORA-Updated-Build/blob/feat/wallora-native-widgets-rotation/NATIVE-WIDGETS-ROTATION-ARCHITECTURE.md).
- No native source files changed yet. The existing Solana Calendar widget, package ID, signing and release workflow are protected.

## Production blockers / next gates

1. Build and verify the authenticated IQ API, server-authoritative scoring, Firestore security and 500+ reviewed question bank.
2. Connect Mood to existing WALLORA wallpaper IDs and existing download/save flows; remove all illustrative Unsplash assets from production.
3. Connect Atmosphere to the selected production wallpaper and existing theme state, then test contrast, performance and accessibility on devices.
4. Implement and test real Seasons event data, region/timezone rules, artwork rights and archive behaviour.
5. Implement native widgets and scheduled rotation on the isolated native branch; build and test a debug APK on physical devices.
6. Run regression tests against the current production app's sign-in, profiles, collections, five navigation destinations, wallpaper registry, SOLANA PULSE, wallet integrations and Cloudflare configuration.
7. Present final previews/builds for user review. Production merge/deploy and native release require explicit approval after review.

No deadline overrides these gates.


## Latest WALLORA IQ result-sharing update

- The isolated IQ result screen now includes a share-card composer with **Normal / Portrait (1080 × 1350)** and **Banner / Landscape (1600 × 900)** layouts.
- Cards render locally as PNG and provide Save Image plus native file sharing when supported, with a save fallback.
- Card identity uses the existing WALLORA profile context bridge (wallora:profile-context); missing photos use a WALLORA-styled default avatar and missing names use “WALLORA Member”. Preview-only name and avatar URL parameters are available for QA.
- Both layouts use WALLORA's matte-black, ember/amber, warm off-white and muted-grey aesthetic.
- This is still an isolated prototype: local preview scores are not server-verified, and the main WALLORA host has not been modified to send profile context. End-to-end profile handoff and physical-device sharing still require testing.


## Cloudflare deployment verification — 2026-12-24

- Updated isolated Worker: wallora-iq-preview.
- Preview URL remains: https://wallora-iq-preview.walloraapp.workers.dev
- Cloudflare accepted the latest Worker upload and returned deployment ID 8dbf4906f34c4c9dbe46a3cb07b90f94.
- Worker subdomain and preview URLs remain enabled. No custom domain route was attached.
- The uploaded Worker source was checked against the GitHub preview HTML and includes both result formats and the profile-context request bridge.
- JavaScript syntax check passed; no duplicate HTML IDs were found.
- External browser retrieval was unavailable in this validation environment, so actual visual rendering, image export and native share-sheet behavior still need manual review on iPhone and Android.


## Widgets and Smart Wallpaper Rotation concept previews

- The isolated feature-suite preview now includes **WALLORA Widgets** with wallpaper glance, Daily Line and SOL glance concepts. SOL glance deliberately shows no fabricated price; it identifies the need for verified live market data.
- The same preview includes **Smart Wallpaper Rotation** with collection selection, morning/afternoon/evening schedule concepts and a pause/enable interaction.
- These controls are visual concept interactions only. They do not create Android widgets, schedule WorkManager jobs or change a device wallpaper.
- The native Android implementation branch remains documentation-only; no native source, package ID, signing, existing Solana Calendar widget or release workflow was changed.
- Cloudflare accepted the feature-suite Worker upload. Deployment ID: 589492faa14d43e284157289661c74e0. Worker subdomain and preview URLs remain enabled.
- JavaScript syntax check passed and no duplicate HTML IDs were found. External browser retrieval is unavailable in this validation environment; visual and mobile interaction review remains manual.


## Feature-suite interaction pass — 2026-12-25

The isolated feature-suite page has been upgraded so every visible control in the five sections has an actual preview action:

- **Atmosphere:** switching sample wallpapers updates the image, palette, label and preview UI; browser canvas extraction attempts a sampled palette when the image host permits it; Apply atmosphere visibly applies the selected accent to the preview only.
- **Mood:** all six mood choices regenerate three recommendations; each recommendation has Preview and Download. Preview loads the selected artwork into Atmosphere. Download saves a file when CORS permits; otherwise the button becomes an explicit Open image fallback.
- **Seasons:** all six collection actions open a selected collection detail panel; users can preview the cover in Atmosphere, download the cover, and close the detail panel. Dates, licensing and actual WALLORA catalogue assets remain production data requirements.
- **Widgets:** Wallpaper, Daily Line and SOL glance tabs update the widget mockup and descriptive state. The Open WALLORA action opens the existing public site. SOL does not fabricate a quote or price; a verified market-data feed is not connected to this isolated preview.
- **Smart Wallpaper Rotation:** collection, daypart and editable time update the preview. Enable/Pause starts and stops a live countdown while the page remains open; a due checkpoint cycles the sample image. Manual override pauses the preview schedule and can resume it. It does not change the device wallpaper or survive page closure.
- The Seasons markup duplication was repaired. Rotation status binding and manual-override resume behavior were corrected. Widget layout now resets correctly when switching tabs.
- Both feature-suite and IQ scripts pass JavaScript syntax checks; no duplicate IDs or missing element references were found. All section tags are balanced in the inspected HTML.
- These are functional browser demonstrations, not the production native Android widget/rotation implementation. Native scheduling, real market feed, real WALLORA catalogue integration, profile handoff from the host, and physical-device checks remain separate integration/testing gates.


## Latest Cloudflare preview uploads — 2026-12-25

- **WALLORA IQ preview** Worker: wallora-iq-preview. Latest upload accepted; deployment ID: 367f1946fbe545b9bccdb9f022759033. Subdomain and preview URLs enabled.
- **WALLORA Feature Suite** Worker: wallora-feature-suite-preview. Latest upload accepted; deployment ID: c03b067abb1543e8bbf0e2b89ffd4f80. Subdomain and preview URLs enabled.
- Cloudflare's stored Worker source was queried after upload and checked for the current IQ portrait/banner exports, profile-avatar preload and host-profile request, plus the suite's Atmosphere apply action, Mood download handler, Seasons detail/close, widget tabs/open-site action, and editable rotation countdown/manual override.
- JavaScript syntax checks pass for both HTML previews. No duplicate IDs or missing getElementById references were found; all section tags are balanced.
- The preview URLs could not be independently opened by the external browser retrieval tool in this environment. Therefore, manual visual and interaction review on real iPhone/Android browsers remains outstanding; no claim of device-level QA is made.
- Scope comparison against cloudflare/mainline-migration-refresh shows only these seven preview/documentation paths on the isolated web branch. The native widgets/rotation branch remains documentation-only with one architecture file. No production branch, live site, existing Worker route, or native source was changed.

## Manual review checklist

1. Atmosphere: switch all three samples; confirm image, title, swatches and preview accents update; press Apply atmosphere and confirm only the preview changes.
2. Mood: select all six moods; confirm three recommendations appear each time; Preview sends an image to Atmosphere; Download saves or offers the Open image fallback.
3. Seasons: open all six collections; confirm detail copy and cover update; test Preview wallpaper, Download cover and Close.
4. Widgets: switch Wallpaper, Daily Line and SOL glance repeatedly; confirm the mock tile layout resets correctly; Open WALLORA opens the existing public site; SOL shows no fabricated market price.
5. Smart Wallpaper Rotation: change all three dayparts, custom time and each collection; enable/pause the countdown; confirm the preview cycles at its checkpoint; test Manual override and Resume/Exit behavior. Keep in mind the page must remain open and no device wallpaper is changed.
6. IQ: complete a challenge; switch between portrait and banner; verify profile name/photo or default avatar; save each PNG; test native share where supported.


## WALLORA IQ unique-question expansion — 2026-12-25

- Updated only `previews/discovery/index.html` on `feat/wallora-discovery`; the main website, production Worker, five navigation destinations, Firebase collections, profile flows, wallet integrations and other feature suites were not changed.
- Expanded the preview bank from 80 to **120 source concepts** (30 per level: Advanced, Expert, Master, Insane). Each source concept has 8 distinct prompt phrasings, for **960 question variants total** (240 per level).
- Each 20-question challenge now draws one variant per source concept, so the same concept cannot appear twice in one round. The existing continuous timers remain unchanged: Advanced 80s, Expert 120s, Master 160s, Insane 200s.
- Added a separate Cloudflare Durable Object allocator to the isolated `wallora-iq-preview` Worker. It allocates globally unique question-variant IDs across preview visitors and balances usage across source concepts. Ten simulated same-level visitors received 200 distinct question IDs in ten complete 20-question rounds, with no duplicate source concept inside any single round.
- Latest preview Worker version: `0ad44b2a-546a-4022-9e45-11ea31eebb6f`. The first allocator deployment was superseded by this balanced-allocation update. The Worker architecture was checked and its Durable Object binding is present. No production route or custom domain was attached.
- JavaScript syntax passed; the question bank was evaluated and verified at 120 source concepts / 960 variants. A ten-visitor allocator simulation passed. External browser retrieval was unavailable, so live page rendering and actual multi-device browser interaction still need manual testing.
- **Important limitation:** this is a large rotating, globally allocated preview pool, not literally infinite factual content. The 120 concepts are still prototype material; the production gate remains at least 500 fact-checked/editorially reviewed questions, secure server-held answer keys and Firebase-backed ranked attempts. Do not describe this preview as production-ready.


## WALLORA IQ secure backend foundation — 2026-12-25

- Added an isolated backend source package at `previews/iq-backend/`: Cloudflare Worker, SQLite-backed Durable Object, Wrangler configuration and setup/release documentation.
- Backend foundation verifies Firebase ID tokens against Google's Secure Token JWKS for the existing `wallora-9c038` project, requires an approved server-side bank, allocates 20 questions per attempt, keeps answer keys in the Worker/Durable Object, validates opaque option IDs, rejects replay/expired attempts, and computes score/XP/rank server-side.
- The API has a separate `/start` handshake so the continuous countdown begins only when the first question is ready to appear. Agreed durations remain Advanced 80s, Expert 120s, Master 160s and Insane 200s.
- Firestore mirror targets `iqAttempts`, `iqProfiles` and UTC-week `iqWeekly` documents. A pending-sync response is explicit; retry/reconciliation still needs to be completed and tested.
- Global/Weekly leaderboard output is deliberately disabled until a verified public-profile display adapter is connected. Friends is also explicitly unavailable until the existing WALLORA relationship schema is inspected. No raw UID is exposed, and no parallel social graph is created.
- Added editorial batch 001 with 12 source-backed questions (3 per difficulty), each with an authoritative source URL and rationale. They are all marked `approved: false` pending independent editorial review; they do not count toward the production bank threshold.
- Initial source-only status superseded on 2026-12-25: the separate IQ API preview Worker has now been deployed. It remains disconnected from the browser IQ prototype; Firebase service-account secret and the reviewed bank are still missing. Production remains unchanged.
- Remaining engineering gates at the time of this initial backend commit were later addressed in source: pending Firestore retry queue, public-profile/follow adapters, global no-repeat allocation, and per-user Durable Object sharding. The remaining release gates are the 800-question editorial bank, isolated Worker secrets/configuration, Firestore rules/IAM review, real two-account staging tests, browser integration and operational monitoring.


### IQ editorial batches and validation — 2026-12-25

- Added batch 002: 12 additional source-backed candidate questions, again balanced 3 per level. The two editorial files now contain **24 candidates total** (6 per level), with source URLs and answer rationales.
- All 24 candidates remain `approved: false`. They are source-checked drafts, not a reviewed production bank and do not count toward the 500-question launch gate.
- GitHub Actions validation run **51821920580** completed successfully: Worker module syntax check passed, and all 24 candidate records passed the structural/source-link/unapproved-state checks.
- The backend source is now deployed to a separate preview Worker, but no Firebase secret or 800 approved questions have been installed. No production site, production Worker, or main-app integration was changed.


### IQ backend hardening — 2026-12-25

- Refactored ranked state to per-user `IQCore` Durable Objects; isolated global question allocation into one `IQAllocator` per difficulty. This removes the initial single-global-actor scoring bottleneck.
- Global allocator now prevents cross-account question-concept repeats until a level's entire approved bank is exhausted. It returns a clear 409 when fewer than 20 unseen concepts remain instead of repeating.
- Added per-account active-attempt locks, opaque random option IDs, validation that each submitted option was actually issued for that question, stricter Firebase token claim checks, and XP that cannot be farmed by submitting zero correct answers.
- Implemented Global and Weekly leaderboard reads from verified Firestore score collections and Friends from the existing `publicProfiles/{uid}/following/{targetUid}` graph, returning only public profile fields.
- Restricted API CORS to the isolated IQ preview origin. Added a Firestore rules fragment for private IQ score collections, with an explicit warning to audit broad wildcard rules before merging.
- The launch gate is now 200 independently approved question concepts per level (800 total), enough for ten complete 20-question rounds per difficulty without cross-account repeats.
- Added Node unit tests for level timers, rank thresholds, approved-question validation, option uniqueness, HTTPS sources and editorial review metadata. CI now runs these tests and checks all 24 candidates.
- The separate preview Worker is deployed but is not connected to the browser IQ preview. No service-account secret or approved question bank has been configured. Real Cloudflare/Firebase staging tests remain outstanding; live WALLORA remains untouched.


### Private IQ question-bank storage — 2026-12-25

- Cloudflare R2 bucket **`wallora-iq-preview-bank`** was created in the account's WEUR location for the isolated preview only. It has no public domain configured.
- Added the `IQ_BANK` R2 binding and `approved-bank.json` object key to the isolated Worker config. The backend now loads the reviewed bank from private R2 rather than a Worker secret/environment variable; Cloudflare documents a 5 KB per-variable/secret limit, so a large 800-question JSON bank should not be stored in a Worker variable ([Workers limits](https://developers.cloudflare.com/workers/platform/limits/)).
- The bucket is currently empty. No candidate questions were uploaded as production-approved content. The API will fail closed until a valid, reviewed bank is uploaded.
- No Firebase service-account secret has been configured. The preview Worker is deployed separately; the production Worker/domain remains untouched.


### Latest validation and R2 privacy check — 2026-12-25

- GitHub Actions run **51831762530** completed successfully: Worker module syntax, backend unit tests and all 24 editorial-candidate checks passed.
- The R2 bucket was checked through the Cloudflare API: `wallora-iq-preview-bank` is in WEUR, its managed `r2.dev` public domain is disabled, and the only object is a 2-byte empty JSON array at `approved-bank.json`. This is a deliberate fail-closed placeholder, not an approved question bank.
- The preview Worker is deployed separately. No service-account secret exists on it, no reviewed question bank has been uploaded, and the browser IQ prototype is not yet connected. Production remains untouched.


### Isolated IQ API preview deployed — 2026-12-25

- Worker: `wallora-iq-ranked-api-preview`
- Preview endpoint: https://wallora-iq-ranked-api-preview.walloraapp.workers.dev
- Latest Cloudflare deployment ID: `41aa8ae8-7eca-4003-8df6-0051a2bea2b5`
- Latest version ID: `7ef24f18-9d6a-4995-972d-6c532c889bcc`
- Cloudflare confirmed the per-user and per-difficulty Durable Object namespaces, private R2 binding and workers.dev subdomain. No custom domain or production route is attached.
- Added public `GET /health` readiness reporting. It reports Firebase service-account configuration and approved question counts per level; ranked challenge creation is explicitly blocked until Firebase persistence is configured.
- Cloudflare confirms the preview Worker currently has **no secrets configured**. The R2 bucket's `r2.dev` public domain is disabled and its `approved-bank.json` object contains only `[]`. This is a deliberate fail-closed placeholder, not playable or approved content.
- GitHub Actions run **51832098262** completed successfully: Worker syntax, backend unit tests and all editorial-candidate structural checks passed.
- Browser-to-Worker-to-Firebase end-to-end tests are not yet possible: the service-account secret and 800 approved questions are missing, and the existing browser IQ prototype has not yet been connected. Do not present the preview API as production-ready.


## WALLORA IQ ranked API — isolated backend preview update — 2026-12-27

- The separate Cloudflare Worker `wallora-iq-ranked-api-preview` now includes Firebase token verification, server-held answer maps, server-side scoring, the continuous 80/120/160/200-second challenge timers, Durable Object attempt state, and Firestore mirrors.
- Global question allocation now uses temporary reservations. A round consumes its 20 concepts only when the first question starts; abandoned/expired pre-start reservations are released, and concurrent users cannot reserve overlapping concepts.
- Firestore retry recovery now uses one immutable completion timestamp per attempt and prevents delayed snapshots from reducing lifetime XP, weekly XP, attempts, correct answers, total answers or personal bests.
- Cloudflare preview deployment version: `7954f2e5-03c6-4ae2-bfe4-55014d646b00`, at 100% preview traffic. The existing Durable Object, R2, origin, bank-version and Firebase secret bindings were verified after upload.
- GitHub Actions run #181 passed Worker syntax, all 15 backend unit tests and the consolidated 800-candidate bank/review-queue validation.
- The backend remains deliberately separate from the existing `wallora-iq-preview` browser prototype and from the live WALLORA website. No production Worker, route, domain, main-app code or native app was changed.
- The R2 bank still contains 800 candidates (200 per level), all `approved: false` with `reviewedAt: null`. Ranked readiness therefore remains blocked and the API must serve no ranked questions.
- Still outstanding before a real end-to-end test: independent human editorial approval of the 800 concepts, proof that the Firebase service-account credential actually authenticates and writes to Firestore, Firestore rules/IAM audit, two-account challenge/timer/replay/persistence/leaderboard staging, and connection of the finished API to the separate IQ frontend preview.
- The preview health endpoint could not be independently retrieved through the available external browser path. Cloudflare deployment and binding metadata are verified; runtime health and real Firestore connectivity are not claimed.


## WALLORA IQ ranked integration update — 2026-12-27

- The old browser-only question bank and local scoring prototype has been replaced in the isolated IQ preview by a Firebase-authenticated ranked interface.
- The preview Worker forwards same-origin `/api/iq/*` routes through Cloudflare service bindings to the ranked API Worker. It also proxies `/api/iq/health` so the page can report backend readiness without inventing question counts.
- The browser sends Firebase ID tokens with requests, obtains server-issued questions/options, stores only selected opaque option IDs and active attempt ID in session storage, and submits answers for server-side scoring.
- The ranked API now supports refresh recovery via `GET /api/iq/resume`, original deadline recovery, idempotent start, and duplicate-submit/completed-result recovery. The server timer does not reset on question changes or refresh.
- A separate synthetic test Worker, R2 bucket and Durable Object namespaces are deployed. Open `https://wallora-iq-preview.walloraapp.workers.dev/?test=1` to use the fake 20-question-per-level fixture. Test scores are isolated and do not write to Firestore.
- The default preview uses the real ranked API. It will refuse to start while the real 800-question bank remains unapproved; no editorial approval flags were changed.
- Cloudflare deployment versions currently serving 100% traffic:
  - IQ UI Worker `wallora-iq-preview`: `e99e5388-ae16-4b05-bce9-fd54be9fa1c0`.
  - Ranked API preview `wallora-iq-ranked-api-preview`: `4b4ce3fe-92b7-4f06-ac04-eb0077f4663a`.
  - Synthetic test API `wallora-iq-ranked-test-preview`: `20d8c2ea-56ca-4bf3-9302-feb1e0811d52`.
- The test Worker uses private bucket `wallora-iq-test-bank` and separate Durable Object namespaces. The 800 real editorial candidates remain in `wallora-iq-preview-bank`, all unapproved.
- Remaining manual verification: add/confirm `wallora-iq-preview.walloraapp.workers.dev` in Firebase Authentication → Settings → Authorized domains; complete email/Google sign-in on the preview; verify `/api/iq/health` and challenge flow through the Cloudflare service bindings; simulate expired token, duplicate submit, refresh and network interruption; and verify real Firestore mirror writes using the actual service-account secret.
- External browser access to the Workers.dev endpoints was unavailable during this run. Cloudflare accepted the deployments and settings were re-read, but browser execution and actual Firestore connectivity are not claimed as verified.
- No live WALLORA website route, production Worker, main-app source or production database was changed.


### Verified leaderboard UI pass — 2026-12-27

- The ranked IQ preview now includes Global, Weekly and Friends tabs backed by `GET /api/iq/leaderboard?scope=...`.
- Rows are rendered only from server-returned verified entries. Empty states are shown when no verified scores exist; no placeholder players or fabricated scores are added.
- Leaderboards are hidden during a challenge/result and restored on return to the IQ home screen.
- Latest UI Worker version: `8bd95d26-5b9a-4e5c-9177-ce70e1de59e9`, 100% of preview traffic.


### Firebase read-only diagnostic — 2026-12-27

- After Firebase sign-in, the preview now checks the service-account-backed Firestore connection with a read-only lookup of the signed-in user's `iqProfiles/{uid}` document.
- A successful read (including a 404 for a profile not yet created) confirms token creation and read access. This does not prove write access or that completed-round mirrors will succeed.
- Synthetic test mode explicitly reports that Firestore writes are disabled and does not run the real Firestore diagnostic.
- Latest deployed versions: UI `edafd682-f99f-4824-9a60-f33cc9653a4a`; real API `4b4ce3fe-92b7-4f06-ac04-eb0077f4663a`; synthetic test API `20d8c2ea-56ca-4bf3-9302-feb1e0811d52`. Each deployment is at 100% traffic on its isolated preview Worker.


### Synthetic flow diagnostics — 2026-12-27

- The `?test=1` preview now offers a **Run flow diagnostics** action after Firebase sign-in.
- It checks expired-token rejection, active challenge resume with the same deadline, a simulated network interruption followed by retry, duplicate-submit idempotency, and single profile-attempt accounting.
- All tests use the separate synthetic Worker and fake question bank; no real question approvals or Firestore writes are involved.
- Latest deployed UI Worker version: `ee5e7667-dcc3-4425-bee7-bff6ef79f946`, 100% preview traffic.


- The preview Worker explicitly sets the allowed preview `Origin` header on its service-binding requests. This covers browsers that omit Origin on same-origin GETs while keeping the API's exact-origin allowlist intact.


- Firebase sign-in errors now identify the exact authorized-domain setting needed for the isolated preview host.
