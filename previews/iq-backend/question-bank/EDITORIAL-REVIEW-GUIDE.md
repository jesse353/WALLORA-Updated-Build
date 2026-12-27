# WALLORA IQ — Independent Editorial Review Guide

This guide governs the human review of the 800-question candidate bank. Passing automated checks is not editorial approval.

## Review one question at a time

For every row in `editorial-review-queue.csv`, an independent reviewer must verify all eight criteria against the cited source and the exact question:

1. **fact_accuracy** — the keyed answer and explanation are factually supported by the cited source.
2. **answer_unambiguous** — the prompt has one clear interpretation and no hidden assumptions.
3. **single_best_answer** — exactly one option is defensibly correct.
4. **distractors_valid** — all three incorrect options are plausible but demonstrably incorrect in context.
5. **difficulty_calibrated** — the question genuinely fits its assigned level, not merely its wording.
6. **distinct_concept** — it tests a distinct knowledge objective, not a paraphrase or near-duplicate of another item.
7. **source_verified** — the source URL resolves and directly supports the factual claim.
8. **rights_checked** — the question is original wording; any source imagery or third-party material has documented rights/permission.

Use only `pass` or `fail` in each checklist column. Do not approve a question based only on another question's review or on automated similarity checks.

## Recording a decision

- **pending** — review is incomplete. Leave `approved: false` and `reviewedAt: null` in the JSON bank. Partial checklist values may be recorded.
- **approved** — all eight checks must be `pass`. Fill `reviewer_name`, `reviewer_reference` (a verifiable institutional/work reference or review record ID), and `reviewed_at_utc` (ISO-8601 UTC). Set the matching JSON item's `approved: true` and `reviewedAt` to the exact same timestamp.
- **rejected** — at least one check must be `fail`. Fill reviewer name, reference, UTC timestamp, and concise `review_notes`. Keep JSON `approved: false` and `reviewedAt: null`.

The GitHub Actions validator enforces these rules and keeps the JSON bank synchronized with the CSV. A question cannot enter the runtime-approved bank merely because it has been edited or source-linked.

## Important release rule

The ranked API requires at least 200 approved, unique questions at each of the four levels. That means 800 individually reviewed approvals. Do not bulk-mark questions approved, invent reviewer identities, backdate reviews, or treat AI-assisted review as independent human sign-off.

After editorial review, the approved runtime payload must be exported as a plain JSON array of approved question objects and uploaded to the private Cloudflare R2 object `approved-bank.json` in `wallora-iq-preview-bank`. Keep the candidate bank and review queue in GitHub; never expose answer keys or the approved bank to browser code.
