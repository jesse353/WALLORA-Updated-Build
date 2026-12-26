# WALLORA IQ — Editorial review protocol

**Status:** review queue prepared; no candidate is approved by this document.  
**Source bank:** `review-bank-consolidated.json` (800 candidates; 200 per level).  
**Review queue:** `editorial-review-queue.csv`.

## Non-negotiable approval rule

A question may move to the approved bank only after a named human reviewer independently verifies it. Automated validation, source-link presence, or AI-generated commentary is not editorial approval. Do not set `approved: true` or populate `reviewedAt` merely to satisfy a readiness check.

## Per-question review procedure

For each row in the CSV:

1. Open and read the cited source. Confirm it directly supports the specific factual claim and the keyed answer; a plausible title or working URL is not enough.
2. Verify the keyed answer independently. Record a concise note if the source is incomplete, ambiguous, secondary, or conflicts with the explanation.
3. Confirm there is exactly one defensible best answer under the wording as written.
4. Check every distractor: plausible enough to test knowledge, clearly incorrect in context, not overlapping with another option, and not accidentally correct under a reasonable interpretation.
5. Check wording, terminology, dates, names, units, spelling and explanation. Rewrite unclear questions rather than approving them as-is.
6. Confirm the item tests a distinct concept, not merely a paraphrase of another item. Compare across all levels, not only within the same level.
7. Calibrate difficulty against the intended level. Difficulty should come from the knowledge or reasoning required, not obscure wording or trick phrasing.
8. Check source and rights suitability. Questions must be original wording; do not copy source prose or use unlicensed images.
9. Enter the reviewer’s real name/identifier, review timestamp in UTC, decision (`approved`, `revise`, or `rejected`) and notes.

## CSV field meanings

- `fact_accuracy`, `answer_unambiguous`, `single_best_answer`, `distractors_valid`, `difficulty_calibrated`, `distinct_concept`, `source_verified`, `rights_checked`: enter `pass` or `fail`; leave blank until checked.
- `reviewer_name` and `reviewer_reference`: identify the actual human reviewer. Do not invent identities.
- `reviewed_at_utc`: ISO 8601 UTC timestamp, e.g. `2026-12-26T18:00:00Z`.
- `decision`: initially `pending`; use only `approved`, `revise`, or `rejected` after review.
- `review_notes`: cite the exact source passage/page/section and explain any corrections or concerns.

## Approval gate

All eight checks must be `pass`; reviewer identity and timestamp must be present; decision must be `approved`; no unresolved duplicate or rights issue may remain. Any `fail`, missing evidence, or uncertainty means `revise` or `rejected`, never approval.

After review, export a separate approved bank from the candidate source. Preserve original IDs and provenance, and retain the review ledger as an audit trail. Run the backend validator again to confirm exactly 200 approved unique concepts per level before uploading anything to the private R2 preview bucket.

## Current state

All 800 candidate records remain `approved: false` and `reviewedAt: null`. The R2 object `approved-bank.json` remains an empty placeholder. This queue does not change either state and does not make the preview Worker ready.
