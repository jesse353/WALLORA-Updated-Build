# WALLORA IQ ranked API — isolated preview

This is a separate Cloudflare Worker source package. It is not connected to the production Worker, public domain routes, or the current browser-only IQ preview.

## What it implements

- Firebase Secure Token RS256 verification against Google's published JWKS, with project audience and issuer checks.
- A singleton Durable Object serializes ranked attempt allocation and submission.
- 20-question attempts, continuous server-issued level timers (Advanced 80s, Expert 120s, Master 160s, Insane 200s), global anti-repeat allocation across all accounts, and a clear reset only after that level's eligible pool is exhausted.
- Answer keys and explanations remain in the Worker/Durable Object; challenge responses contain opaque option IDs only.
- Server computes correctness, accuracy, XP and rank; client-supplied scores are ignored.
- Duplicate submissions, expired attempts, unknown questions/options and excessive challenge creation are rejected.
- Global and UTC-week leaderboard calculations use verified completed attempts only.
- Firebase Firestore mirror for `iqAttempts`, `iqProfiles` and `iqWeekly`.
- Global and Weekly leaderboards read verified score aggregates from Firestore and resolve display identity only through public `publicProfiles` fields (`displayName`, `username`, `avatarUrl`). Friends uses the existing `publicProfiles/{uid}/following` subcollection; it does not create a parallel social graph. Raw UIDs are never returned.

## Required secrets / configuration

- `FIREBASE_SERVICE_ACCOUNT_JSON`: service account for project `wallora-9c038`, with narrowly scoped Firestore write access.
- `IQ_BANK_JSON`: reviewed bank JSON. Each item must include `id`, `level`, `topic`, `prompt`, exactly four `options`, `correctIndex`, `explanation`, `source: {url,title}`, `license`, `reviewedAt`, and `approved: true`.
- `IQ_BANK_VERSION`: immutable editorial version.
- `ALLOWED_ORIGINS`: exact preview origins only.

The Worker refuses ranked challenge creation unless it has at least 200 approved questions for the selected level (800 total minimum across four levels). This supports ten complete 20-question rounds per difficulty without repeating a question concept across accounts. All 24 current source-linked candidates remain `approved: false`; they do not count toward the launch gate. Do not mark drafts approved to bypass this gate.

## Important review gates before any deployment

1. The Firestore service account needs least-privilege rules/IAM review; never expose the JSON secret to browser code.
2. The current WALLORA profile/follow fields were verified from the app source: `publicProfiles/{uid}` exposes `displayName`, `username`, and `avatarUrl`, and follows live at `publicProfiles/{uid}/following/{targetUid}`. The leaderboard returns only those public fields and score data.
3. The Durable Object is the attempt/scoring serialization authority. Firestore mirrors attempts, lifetime aggregates and UTC-week aggregates; failed mirrors are queued and retried by Durable Object alarms. The leaderboard reads Firestore and is capped at 10,000 score documents per request. Add monitoring/retention policies and verify Firestore rules and IAM in staging before ranked traffic.
4. Add abuse monitoring, editorial administration, pending-sync alerts and tested recovery before production. A completed score can return with `persistence: firebase_sync_pending`; the result is durably queued in the Durable Object and retried, but operations monitoring is still required.
5. Validate the Worker in Cloudflare preview with two real Firebase test accounts, replay/race tests and Firestore rules tests. No production route or release is authorized by this source commit.

## API

- `POST /api/iq/challenge` — authenticated JSON `{ "level": "advanced" }`
- `POST /api/iq/start` — authenticated JSON `{ "attemptId": "..." }`; starts the single continuous countdown only after the first question is ready to display.
- `POST /api/iq/submit` — authenticated JSON `{ "attemptId": "...", "answers": [{ "questionId": "...", "optionId": "o2" }] }`
- `GET /api/iq/profile`
- `GET /api/iq/leaderboard?scope=global|weekly|friends`

No client-side score, XP, rank, answer correctness, or leaderboard position is accepted. Each question option receives a cryptographically random opaque ID; the correct option is not inferable from its ID. Only one live attempt per user is allowed, and abandoned attempts cannot be used to consume the bank rapidly.
