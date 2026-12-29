# WALLORA IQ ranked API preview

This source mirrors the isolated Cloudflare Workers `wallora-iq-ranked-api-preview` and `wallora-iq-ranked-test-preview`. Both are preview-only and are not wired to the production WALLORA Worker; the test service uses its separate synthetic question bank.

## Question rotation

- The IQCore Durable Object stores per-Firebase-UID question history by difficulty, with a `seenAt` timestamp.
- The IQAllocator Durable Object serializes reservations by difficulty, preventing concurrent allocations from issuing the same question IDs at once.
- Each 20-question set is selected round-robin across available topics while preserving the unseen-first and least-recently-seen priority within each topic.
- Allocation prioritizes questions never seen by this user. Among those, questions not globally allocated before are preferred; globally used questions are ordered by oldest allocation.
- In legacy bank-only mode, least-recently-seen recycling remains available for compatibility. In dynamic mode, a user's seen questions are never recycled; the engine generates and verifies more questions instead, and fails closed if it cannot.
- Allocated IDs are recorded against the user when a challenge is issued, including an abandoned ready challenge, so refreshing or abandoning cannot immediately surface the same set again.
- The question set and shuffled option IDs remain stored in the attempt payload. Resume returns that exact set; it does not allocate again.
- Existing server-side answer mapping, scoring, one continuous timer, reservation commit/release, and fail-closed editorial readiness remain intact.

## Storage migration

The existing `seen(uid, level, qid)` table is upgraded in place by adding `seenAt` with a zero default for prior rows and an index on `(uid, level, seenAt)`. Existing history is retained.

## Safety

Do not deploy this source to production or merge it without explicit approval. The legacy static bank remains editorial-review-pending. Dynamic mode serves only newly generated items that pass source-evidence checks and a separate model review; those items remain explicitly marked as automated verification, not human approval. Production remains untouched pending preview validation and explicit approval.

## Automated integration tests

From this directory, run `npm install` and `npm test`. The Cloudflare Workers Vitest integration executes the real Durable Object classes against isolated local SQLite and R2 bindings. Coverage includes four full non-overlapping rounds followed by oldest-round recycling, distinct fresh combinations across players, same-user concurrency locking, cross-user reservation isolation, topic balance, exact resume/deadline recovery, hidden answer keys, server-side scoring, duplicate-submit protection, and persisted per-user timestamps. The GitHub Actions workflow runs this suite for changes to this preview backend. These tests use synthetic fixtures only and do not approve or open ranked play.


Preview verification note: the provider smoke route is protected by a per-deployment CI token, runs a single bounded batch, and reports provider stage counts without saving generated questions to the R2 bank.
