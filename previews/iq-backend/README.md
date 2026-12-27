# WALLORA IQ ranked API — isolated preview source

This is an isolated Cloudflare Worker package. It is connected only to the isolated WALLORA IQ preview through Cloudflare service bindings; it is not connected to the live WALLORA Worker, public domain routes, or production app. The ranked UI calls same-origin `/api/iq/*` routes on the preview Worker, which forwards them to this API. The API CORS allowlist remains limited to the IQ preview origin.

## Architecture

- **Firebase authentication:** verifies Firebase ID tokens using Google's Secure Token JWKS and checks project audience, issuer, signature, subject, expiry, issue time and auth time.
- **Per-user Durable Object:** `IQCore` is addressed by Firebase UID. It stores that user's attempts, XP, accuracy, weekly score, rate limits and pending Firestore mirror jobs. One user's submissions do not serialize every other user's game.
- **Per-difficulty global allocator:** `IQAllocator` has one actor for each level. It creates short-lived question reservations so concurrent accounts cannot receive the same concepts. A reservation becomes globally consumed only when the user starts the round; expired or abandoned pre-start rounds release their reserved IDs.
- **Server-held answers:** the client receives prompts and answer text with cryptographically random opaque option IDs. Correctness mappings, explanations and source metadata remain server-side.
- **Server scoring:** the server calculates accuracy, XP and rank. No client-supplied score, XP, rank or correctness is accepted.
- **Replay/abuse controls:** one active attempt per account, rate-limited challenge creation, expiring unstarted attempts, one-time attempt submission, option/question membership validation, and no score for zero correct answers. Unstarted/abandoned challenges do not permanently burn globally allocated questions.
- **Leaderboards:** Global and Weekly read verified Firestore aggregates. Friends reads mutual follows from the existing `publicProfiles/{uid}/following/{targetUid}` and `publicProfiles/{uid}/followers/{followerUid}` subcollections. Display identity is limited to public `displayName`, `username` and `avatarUrl`; raw UIDs are never returned.
- **Firestore persistence:** verified attempts go to `iqAttempts/{attemptId}`, lifetime aggregates to `iqProfiles/{uid}`, and UTC-week aggregates to `iqWeekly/{weekStart}/entries/{uid}`. Failed mirrors remain queued in that user's Durable Object and are retried by alarms.

## Question-bank release gate

The runtime requires **at least 200 approved, unique question concepts per level (800 total)**. This is intentionally higher than a 500-question total: ten people can each receive a full 20-question round at the same difficulty without any question concept repeating between them.

- Each question ID must represent a distinct, fact-checked question concept; wording-only paraphrases do not count as new concepts.
- When every approved question for a level has been allocated, that level's global pool can cycle again.
- If fewer than 20 unseen questions remain, the API returns a clear 409 and does not repeat questions just to fill a round.
- A user's abandoned active attempt blocks a second attempt until it expires; this prevents rapidly burning through the shared pool.
- The current editorial candidate bank contains 800 source-linked candidates (200 per level). All 800 are marked `approved: false` with `reviewedAt: null`; none count toward the release gate. Each needs independent factual, ambiguity, distractor, difficulty, duplication and rights review before an editor sets `approved: true` and `reviewedAt`.

## Required secrets and configuration

- `FIREBASE_SERVICE_ACCOUNT_JSON`: service account for project `wallora-9c038`, with only the Firestore read/write access required for the three IQ collections and public profile/follow lookups.
- Private R2 binding `IQ_BANK` to the isolated bucket `wallora-iq-preview-bank`; upload the complete reviewed JSON object at `approved-bank.json`. The Worker reads it server-side and never exposes the bucket publicly.
- `IQ_BANK_OBJECT_KEY`: object key (currently `approved-bank.json`).
- `IQ_BANK_VERSION`: immutable editorial version string.
- `ALLOWED_ORIGINS`: exact isolated preview origin only.

Never put the service-account JSON or answer bank into browser code or commit either secret to Git. The question bank is stored as a private R2 object rather than a Worker variable because Cloudflare Worker variables/secrets are limited to 5 KB each.

## Firestore security

The accompanying `firestore-iq.rules.fragment` denies direct client SDK access to IQ score collections. Merge it into the existing ruleset only after checking all overlapping wildcard rules: Firestore allow statements are OR-combined, so a broad existing allow can override a narrow deny. The Worker service account bypasses Firestore client rules; restrict it with IAM and keep the secret server-side.

## Timer and scoring contract

- Advanced: 80 seconds
- Expert: 120 seconds
- Master: 160 seconds
- Insane: 200 seconds

The challenge is reserved first. The client calls `/api/iq/start` only when the first question is ready to appear; the allocator commits the reservation at that point, and that server timestamp starts one continuous countdown for all 20 questions. If the user never starts, the reservation expires or is released and its questions return to the pool. There are no per-question resets, pauses or bonus time. The API allows a small five-second network submission grace after the deadline, but speed bonus reaches zero at the actual level duration.

XP is awarded only for correct answers. Each correct answer earns the level's base XP; a speed bonus is scaled by both remaining time and accuracy. Zero correct answers earn zero XP.

## API

- `GET /health` — public preview readiness report (approved question counts per level and missing setup blockers).

All routes except `GET /health` require `Authorization: Bearer <Firebase ID token>`.

- `POST /api/iq/challenge` — `{ "level": "advanced" }`
- `POST /api/iq/start` — `{ "attemptId": "..." }`
- `POST /api/iq/submit` — `{ "attemptId": "...", "answers": [{ "questionId": "...", "optionId": "opaque-option-id" }] }`
- `GET /api/iq/resume` — recovers an active challenge and its original server deadline; pass `?attemptId=...` to recover a completed result after a lost submit response.
- `GET /api/iq/diagnostics/firestore` — authenticated, read-only check of service-account token creation and access to the current user's IQ profile document; it does not write data.
- `GET /api/iq/profile`
- `GET /api/iq/leaderboard?scope=global|weekly|friends`

## Remaining launch gates

1. Complete the 800-question editorial bank and independent review.
2. Configure the Worker secrets in an isolated Cloudflare preview; no secrets are committed here.
3. Merge and audit Firestore rules, and review the service account's least-privilege IAM.
4. Run real two-account staging tests for concurrent reservation collisions, abandoned-round release, timer boundaries, concurrent submissions, replay, Firestore retry recovery and all three leaderboard scopes.
5. The isolated IQ preview UI is now wired to Firebase Auth and the ranked API through Cloudflare service bindings. Complete browser/device verification of Firebase sign-in, authorized-domain status, API routing, two-account concurrency, refresh recovery and network interruption.
6. Verify the real Firebase service-account secret contents and Firestore writes from an authenticated staging round; secret-binding presence alone is not proof.
7. Add operational alerts for pending Firestore mirrors, abuse/rate limits and allocator exhaustion.


## Environment status — 2026-12-27

- Cloudflare confirms the isolated Preview Worker `wallora-iq-ranked-api-preview` is deployed at 100% on its preview workers.dev hostname, with `IQ_CORE`, `IQ_ALLOCATOR`, and private R2 binding `IQ_BANK`. It remains separate from the live WALLORA Worker and public routes.
- Cloudflare confirms the secret binding name `FIREBASE_SERVICE_ACCOUNT_JSON` is present. Secret values are write-only and were not retrieved. Binding presence does not prove the JSON parses correctly or that Firestore writes succeed.
- The private R2 bucket `wallora-iq-preview-bank` now contains the canonical 800-candidate editorial JSON at `approved-bank.json` (588,631 bytes). Every candidate remains `approved: false` and `reviewedAt: null`; the runtime's strict approval filter therefore serves zero questions. This is a preview-format/integration fixture, not an approved production bank.
- The consolidated candidate bank contains 800 candidates (200 per level); all are still `approved: false` and `reviewedAt: null`. No candidates count toward ranked readiness. The same unapproved object is now staged privately in preview R2 to exercise the real R2 loader path.
- No dedicated Production IQ Worker exists. The preview Worker is not connected to the current browser IQ prototype, live WALLORA Worker, or public domain routes.
- The isolated preview Worker source was updated on 2026-12-27 at 18:50 UTC (version `61f3fb59-5ca5-44b5-9fec-828a52373787`, 100% of preview traffic). This update fixes a bank-envelope mismatch: the loader now accepts the canonical editorial object’s `items` array (and retains bare-array compatibility). Existing `IQ_CORE`, `IQ_ALLOCATOR`, R2, origin, bank-version, and secret bindings were verified preserved. No production Worker or live WALLORA route was changed.
- The allocator reservation hardening was deployed to the same isolated preview Worker on 2026-12-27 at 19:00 UTC (version `ad1f2ffb-63a6-498c-8d1c-f3ca9206de91`, 100% of preview traffic). The content-only upload was used, then Cloudflare settings were re-read to confirm all existing bindings and compatibility settings were preserved. No production Worker or live WALLORA route was changed.
- Firestore mirror recovery was hardened on 2026-12-27 at 19:01 UTC (version `7954f2e5-03c6-4ae2-bfe4-55014d646b00`, 100% of preview traffic). Each completion now records one immutable timestamp used by immediate writes and retries. Profile and weekly mirrors reject older snapshots when their timestamps or monotonic score aggregates would roll back newer data. The original attempt completion timestamp is preserved during retries. Cloudflare bindings and compatibility settings were re-verified after this content-only upload.
- The preview health endpoint could not be independently fetched through the available external retrieval path during this check. Runtime readiness, actual Firebase credential parsing, Firestore persistence, and end-to-end challenge behavior remain unverified.
- The deployed Worker includes readiness checks for duplicate approved question IDs across difficulty levels and distinguishes an unavailable R2 object from an empty approved bank. It now accepts the actual canonical bank envelope. GitHub Actions run #180 passed Worker syntax, all 15 backend unit tests, and the 800-row candidate-bank/CSV validation. These checks do not establish live Firestore connectivity or editorial approval.

The preview is **not production-ready**. Do not connect it to production or upload the candidate bank as approved content until independent editorial sign-off, backend configuration, and staging tests are complete.


## CI validation

The GitHub Actions validation workflow checks the canonical `review-bank-consolidated.json` file and its matching `editorial-review-queue.csv`. It verifies 800 unique pending candidates (200 per level), source and answer-option structure, and row-for-row synchronization. Source batch JSON files and the consolidated bank are not combined into one count, because the consolidated bank intentionally repeats the same question IDs represented in the source batches. Passing CI validates data structure and synchronization only; it does not grant editorial approval or production readiness.


## Allocator reservation hardening — 2026-12-27

- Global question allocation now uses a two-phase reservation model: reserve on challenge creation, commit only when `/api/iq/start` begins the round, and release on abandoned/expired pre-start challenges or allocation failures.
- Concurrent reservations are excluded from each other as well as from already committed question IDs, preventing two users from receiving the same concept before either starts.
- Expired reservations are cleaned before new allocation. The pool only cycles after every approved concept has been committed and no active reservations remain.
- Added a behavioral unit test using a 200-question approved fixture. It verifies two concurrent reservations do not overlap, starting a round commits its 20 concepts, releasing an abandoned round returns its concepts to the pool, and later allocations do not repeat committed concepts.
- GitHub Actions run #172 passed Worker syntax, all 12 backend unit tests, and the consolidated 800-candidate editorial bank/review-queue validation.
- The reservation hardening was deployed to the isolated Cloudflare preview Worker `wallora-iq-ranked-api-preview` at 100% traffic (version `ad1f2ffb-63a6-498c-8d1c-f3ca9206de91`, deployment `fd2e0a6f-9151-4145-93e3-9fda90331259`). Cloudflare settings were re-read after upload and the existing `IQ_CORE`, `IQ_ALLOCATOR`, private R2, origin, bank-version and Firebase secret bindings remained intact. The live WALLORA Worker and production routes remain untouched.

- The delayed Firestore recovery test covers out-of-order retries, monotonic lifetime XP/weekly XP, attempt counts, and timestamp comparisons. Passing unit tests do not replace live Firestore staging verification.


## Ranked preview integration — 2026-12-27

- The old local question bank, eight-phrase variant generator, browser-side correctness key and local score calculation have been removed from `previews/discovery/index.html`.
- Firebase Web Auth signs in with email/password or Google. Each ranked API call obtains a Firebase ID token and sends it as `Authorization: Bearer ...`; a 401/403 triggers one forced token refresh and retry.
- The preview Worker now forwards same-origin `/api/iq/*` requests through Cloudflare service bindings to `wallora-iq-ranked-api-preview`. `/api/iq/health` is proxied to the backend health endpoint. The test-mode path `/__test-api/api/iq/*` forwards to a separate test Worker.
- The backend now stores the server-issued client question payload for recovery, exposes `GET /api/iq/resume`, returns the original server deadline, makes start retry-safe, and returns a stored result on duplicate submission. A completed result can be recovered after refresh using the saved attempt ID.
- The client stores only selected opaque option IDs and the active attempt ID in session storage. Correct answers, scoring, XP and rank remain server-side. The timer continues while the user navigates away from the challenge screen.
- A separate `wallora-iq-ranked-test-preview` Worker uses the separate `wallora-iq-test-bank` R2 bucket and separate Durable Object namespaces. It has 20 synthetic questions per level, skips Firestore writes, and labels results `test_fixture_only`. It cannot read or modify the 800 editorial candidates in `wallora-iq-preview-bank`.
- Open the preview with `?test=1` to use synthetic data. The default preview still points at the real ranked API, which correctly refuses to issue a challenge while the editorial bank remains unapproved.
- Cloudflare settings were re-read after deployment. The existing real API preview's Firebase secret binding, R2 binding, Durable Object namespaces, bank key/version and CORS origin were preserved. The legacy preview allocator binding was retained on the UI Worker, but the old `/api/allocate` route is no longer exposed by its fetch handler.
- Not yet verified from a real browser session: Firebase Authorized Domains for `wallora-iq-preview.walloraapp.workers.dev`, successful Firebase sign-in from that origin, browser-to-Worker service-binding invocation, actual Firestore writes, and the full simulated network interruption/two-account flow. Do not call the complete integration end-to-end tested until those checks pass.


## Firestore connectivity diagnostic

The authenticated preview UI calls `GET /api/iq/diagnostics/firestore` after sign-in. This endpoint uses the configured service account to obtain a Google access token and perform a read-only lookup of `iqProfiles/{uid}`. A 404 for the document is treated as a successful connection (the profile is created on the first completed ranked round); authentication or permission failures are reported without exposing credential details. This verifies read access only, not Firestore write permissions.


## Synthetic end-to-end checks

Open `https://wallora-iq-preview.walloraapp.workers.dev/?test=1`, sign in with a Firebase account, then choose **Run flow diagnostics**. The preview-only harness uses the isolated synthetic Worker and checks:
1. Expired-token rejection (401 `token_expired`).
2. Challenge start followed by resume, confirming the same attempt ID and original server deadline.
3. A deliberately interrupted submit request, followed by a retry.
4. Duplicate submit returning the stored result, plus a profile check confirming only one attempt was counted and no XP was awarded for an empty synthetic answer set.

This harness is not a substitute for a real expired, cryptographically valid Firebase token or physical browser network testing. It does exercise the deployed API route and synthetic Durable Object state. No Firestore writes occur in test mode.
