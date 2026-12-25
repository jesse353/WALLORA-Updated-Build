# WALLORA IQ — Production Data and Competition Contract

**Purpose:** Replace all fictional standings with verified results from authenticated WALLORA users. The current isolated preview must never submit results to production.

## User-facing rules

- The leaderboard contains only real, authenticated WALLORA accounts with at least one server-verified completed challenge.
- Never seed, fabricate, or display sample players, fake scores, demo accounts or placeholder rankings as if they were live.
- Global = lifetime verified IQ XP.
- Weekly = verified IQ XP earned within the current UTC week. Week boundary: Monday 00:00 UTC. Lifetime XP and personal bests do not reset.
- Friends = verified accounts connected through WALLORA's existing follow/friend relationship; do not create a parallel social graph.
- Show rank, display name, avatar only when publicly available, verified XP, and rank movement. Never expose email, UID, or private profile fields.
- Empty states must say that no verified results are available yet, rather than inventing competitors.

## Challenge integrity

1. Require a valid Firebase ID token before creating a ranked attempt.
2. Server creates a unique attempt ID and selects 20 unseen eligible question IDs for the chosen level.
3. Server randomises question order and option order. Client receives question text/media and opaque option IDs, never correct-answer keys.
4. Server retains the answer map, challenge version, question-bank version, allowed time per question, and issue/expiry timestamps.
5. Client submits selected option IDs and elapsed times. Server validates the attempt, question membership, timers, answer count, duplicate IDs, expiry and score bounds.
6. Server computes score, XP, speed bonus and weekly points. Ignore any client-supplied score, XP, rank, correctness or leaderboard position.
7. Make submission idempotent by attempt ID. Reject replay, altered question sets, impossible timing, duplicate completion and stale attempts.
8. Keep a tamper-evident attempt record and rate-limit account/IP challenge creation. Do not ban solely on a single suspicious signal; flag for review.

## Proposed API contract

- `POST /api/iq/challenge`: Firebase bearer token + level; returns attempt ID, challenge expiry, question payload and timing limits.
- `POST /api/iq/submit`: Firebase bearer token + attempt ID + selected option IDs + measured elapsed times; returns server-computed result and updated personal stats.
- `GET /api/iq/leaderboard?scope=global|weekly|friends&cursor=...`: authenticated request; returns only public leaderboard fields and paging metadata.
- `GET /api/iq/profile`: authenticated user's lifetime XP, rank, attempts, accuracy, personal bests and recent attempts.
- `GET /api/iq/question-bank/status`: internal/admin-only health and approved bank version; never expose answer keys publicly.

All routes must return explicit signed-out, rate-limit, unavailable and stale-attempt states. Do not silently fall back to client-calculated rankings.

## Suggested storage model

- `iqAttempts/{attemptId}`: uid, level, issuedAt, expiresAt, questionBankVersion, selected option IDs, server result, XP awarded, completion status. Restrict reads to owner/admin.
- `iqProfiles/{uid}`: lifetime XP, rank, attempts, accuracy aggregates, personal best by level, last completed timestamp.
- `iqWeekly/{weekStartUtc}/entries/{uid}`: weekly XP and completed challenge count. A new week naturally starts a new document path.
- `iqLeaderboardSnapshots/{scope}/{period}`: optional cached, server-generated ordered snapshot. Cache is never authoritative.
- Reuse `publicProfiles` for display name/avatar/follow relationships; never copy private user documents into a public leaderboard.

## Question bank

- The isolated preview now contains 120 source question concepts (30 per level) and 960 distinct wording variants (8 per source concept). These are prototype content, not a fact-checked production bank; the 40 newly authored additions still require editorial/source review.
- The preview uses a dedicated Cloudflare Durable Object allocator to issue 20 variants per challenge, with one variant per source concept and globally unique question IDs across visitors until the level's preview pool is exhausted. It does not make the factual content literally infinite: 240 variants are currently available per level. The allocator is isolated from the production Worker and domain.
- Correct answers remain in the preview HTML and preview progress remains local to the device. This allocator is not the production ranked-attempt API and must not be used as a substitute for server-held answer keys, Firebase-authenticated attempt records or secure scoring.
- Production gate: at least 500 fact-checked, editorially reviewed questions, with source notes, answer rationale, difficulty calibration, duplicate detection, media rights and versioning.
- Maintain distinct question pools for Advanced, Expert, Master and Insane. The production anti-repeat policy must select unseen questions per user until the eligible pool is exhausted, then clearly disclose when a reset/new bank version is needed.
- Image identification questions must use WALLORA-owned or properly licensed media. Record source/licence metadata for every image.

## Release acceptance

- No sample players or hard-coded leaderboard arrays remain.
- Two authenticated test accounts can complete challenges and see each other in Global and Weekly rankings.
- Weekly boundary is tested across UTC midnight and daylight-saving changes in user locales.
- Friends view contains only actual connected accounts.
- Client score tampering, answer-key inspection, duplicate submissions, replay, expired attempts and altered timers are rejected.
- Personal history syncs across refresh and devices.
- Signed-out users can inspect the feature preview but cannot submit ranked attempts.
- Production leaderboard is not enabled until the bank, API, Firebase rules, privacy and load tests pass.


## Result-card export and profile identity

- Offer two PNG formats for each completed attempt: portrait/normal 1080 × 1350 and landscape/banner 1600 × 900.
- Read display name and profile photo from the existing authenticated WALLORA profile context (existing public profile fields where permitted); do not create an IQ-specific profile or new profile collection.
- Use the WALLORA default avatar if no profile photo is available or image loading fails. Use “WALLORA Member” only if no display name is available.
- Cards may contain only server-verified result fields: level, score, accuracy, awarded XP, and current rank. Never trust editable client-side scores for ranked/production cards.
- Keep visual styling within the WALLORA identity: matte black/AMOLED, restrained burnt-orange/amber, warm off-white and muted grey, premium editorial typography and subtle lighting.
- Generate the image on-device, with Save PNG and native share-sheet actions. If Web Share file support is unavailable, provide a PNG download fallback.
- Do not include email, Firebase UID, private profile fields, or hidden challenge answer data. Exporting must not upload the profile image or result to a server.
- Acceptance: verify both aspect ratios and image dimensions; profile photo and fallback avatar; long display names; all four difficulty labels; each rank; native sharing on supported iOS/Android browsers; and save fallback when file sharing is unsupported.


## Secure API implementation foundation — isolated source only

- Backend source now exists at `previews/iq-backend/worker.js` with a dedicated SQLite Durable Object, Firebase Secure Token verification, server-held answer maps, per-user anti-repeat allocation, opaque option IDs, server-side scoring and XP/rank calculation, and replay/expiry checks.
- Challenge allocation and timer start are separate calls. The server-issued continuous timer begins only after the client confirms that the first question is ready to display. Durations remain 80/120/160/200 seconds for Advanced/Expert/Master/Insane.
- Verified attempts and aggregates are mirrored to Firestore collections `iqAttempts`, `iqProfiles` and `iqWeekly`. Failed mirrors are queued in Durable Object storage and retried by an alarm. This implementation still requires staging tests for Firestore create/update semantics, IAM and retry recovery.
- Global and Weekly leaderboard reads now use verified Firestore score aggregates. Friends uses mutual follows from the existing `publicProfiles/{uid}/following/{targetUid}` and `publicProfiles/{uid}/followers/{followerUid}` graph and resolves only public `displayName`, `username` and `avatarUrl` fields; raw UIDs are not returned.
- The source package requires a Firebase service-account secret and a reviewed question bank stored as a private R2 object in the isolated `wallora-iq-preview-bank` bucket. It fails closed unless there are at least 200 approved unique question concepts per level (800 total), loaded from the private R2 bucket. The R2 bucket and binding are configured, and the separate preview Worker is deployed. The R2 bank currently contains only an empty-array placeholder, no Firebase service-account secret is configured, and ranked attempts are fail-closed until both dependencies are ready.
- Editorial batch 001 contains 12 source-backed candidate questions (3 per level). All remain unapproved pending independent editorial review and do not count toward the 500-question release gate.
- The current browser preview still uses its original client-side prototype question bank and local-only profile. It is not connected to this API. Do not present the backend foundation as a completed or live secure service.


### Editorial batch count update

Two source-linked candidate batches are now present under `previews/iq-backend/question-bank/`: 24 total candidates, six per difficulty. They remain unapproved pending editorial review and are not part of the runtime bank. The 500-question release threshold remains unmet.


## Backend hardening update — 2026-12-25

The isolated API source has since been hardened beyond the initial foundation:

- Per-user `IQCore` Durable Objects now isolate attempt/scoring state by Firebase UID. Global question allocation is handled by separate `IQAllocator` Durable Objects, one per difficulty, rather than forcing all players' submissions through one global actor.
- The allocator reserves question IDs globally across accounts. It will not repeat concepts while unseen approved questions remain. If fewer than 20 unseen questions remain, it returns a 409 rather than silently repeating; it cycles only after the level's approved pool is fully exhausted.
- Challenge option IDs are cryptographically random and unrelated to the correct answer's original option index. The server validates each submitted option against the option IDs issued for that exact question.
- One live attempt per user prevents challenge-abandonment from rapidly consuming the global pool. Zero correct answers award zero XP; speed bonus scales with both remaining time and accuracy.
- Firebase token validation now checks signature, issuer, audience, subject, expiry, issue time and authentication time.
- Firestore Global/Weekly leaderboards now read verified IQ aggregates and resolve only public profile fields. Friends reads the existing `publicProfiles/{uid}/following/{targetUid}` collection already used by WALLORA. No parallel social graph and no raw UID in leaderboard responses.
- Firestore mirror writes now distinguish document create/update, and failed writes remain queued in per-user Durable Object storage for alarm retries.
- CORS is limited to the isolated preview origin; the production domain is not on the API allowlist.
- The runtime gate is now **200 approved unique concepts per difficulty (800 total)** to guarantee ten complete 20-question rounds at one difficulty without cross-account repeats. The existing 24 candidates remain unapproved and do not count.

The separate backend preview Worker is deployed, but the 800-question reviewed bank and Firebase service-account secret are not ready. The browser IQ preview remains a separate prototype and has not been wired to this API; real Firebase/Firestore staging tests have not yet run.


### Isolated preview deployment

The dedicated Worker `wallora-iq-ranked-api-preview` is deployed at https://wallora-iq-ranked-api-preview.walloraapp.workers.dev. It has no custom domain or production route. The public `/health` endpoint reports readiness blockers; ranked challenges are rejected until Firebase Admin persistence and the complete reviewed bank are configured. This deployment is for preview validation only and does not modify the production WALLORA Worker or website.
