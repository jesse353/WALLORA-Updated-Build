# WALLORA IQ ranked API — isolated preview

This is a separate Cloudflare Worker source package. It is not connected to the production Worker, public domain routes, or the current browser-only IQ preview.

## What it implements

- Firebase Secure Token RS256 verification against Google's published JWKS, with project audience and issuer checks.
- A singleton Durable Object serializes ranked attempt allocation and submission.
- 20-question attempts, continuous server-issued level timers (Advanced 80s, Expert 120s, Master 160s, Insane 200s), per-user anti-repeat allocation, and a clear reset only after that level's eligible pool is exhausted.
- Answer keys and explanations remain in the Worker/Durable Object; challenge responses contain opaque option IDs only.
- Server computes correctness, accuracy, XP and rank; client-supplied scores are ignored.
- Duplicate submissions, expired attempts, unknown questions/options and excessive challenge creation are rejected.
- Global and UTC-week leaderboard calculations use verified completed attempts only.
- Firebase Firestore mirror for `iqAttempts`, `iqProfiles` and `iqWeekly`.
- Friends leaderboard deliberately returns an explicit unavailable state until the existing WALLORA relationship schema is verified. It does not create a parallel social graph.

## Required secrets / configuration

- `FIREBASE_SERVICE_ACCOUNT_JSON`: service account for project `wallora-9c038`, with narrowly scoped Firestore write access.
- `IQ_BANK_JSON`: reviewed bank JSON. Each item must include `id`, `level`, `topic`, `prompt`, exactly four `options`, `correctIndex`, `explanation`, `source: {url,title}`, `license`, `reviewedAt`, and `approved: true`.
- `IQ_BANK_VERSION`: immutable editorial version.
- `ALLOWED_ORIGINS`: exact preview origins only.

The Worker refuses ranked challenge creation unless it has at least 125 approved questions for the selected level (500 total minimum). The first source-checked editorial batch currently contains 12 items (3 per level), all deliberately marked `approved: false` pending independent editorial review. Do not mark draft questions approved to bypass this gate.

## Important review gates before any deployment

1. The Firestore service account needs least-privilege rules/IAM review; never expose the JSON secret to browser code.
2. Confirm the existing public profile/follow schema before implementing Friends. The current code intentionally does not reveal raw UIDs in public display names; a profile lookup adapter is still required before enabling leaderboard display.
3. The Firestore mirror currently writes per-user aggregate documents and attempt documents, but the Durable Object is the serialization authority. Add reconciliation/retention monitoring and verify Firestore write semantics in a staging project before enabling ranked traffic.
4. Add cursor pagination, abuse monitoring, admin review and a tested retry/reconciliation job for pending Firestore mirrors before production. A 202 response currently signals that the Durable Object accepted the verified result but the Firestore mirror is pending; it must be monitored and reconciled before ranked launch.
5. Validate the Worker in Cloudflare preview with two real Firebase test accounts, replay/race tests and Firestore rules tests. No production route or release is authorized by this source commit.

## API

- `POST /api/iq/challenge` — authenticated JSON `{ "level": "advanced" }`
- `POST /api/iq/start` — authenticated JSON `{ "attemptId": "..." }`; starts the single continuous countdown only after the first question is ready to display.
- `POST /api/iq/submit` — authenticated JSON `{ "attemptId": "...", "answers": [{ "questionId": "...", "optionId": "o2" }] }`
- `GET /api/iq/profile`
- `GET /api/iq/leaderboard?scope=global|weekly|friends`

No client-side score, XP, rank, answer correctness, or leaderboard position is accepted.
