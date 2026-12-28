# WALLORA IQ dynamic question engine — preview

## Product direction

WALLORA IQ is no longer designed around a fixed 800-question ceiling. The question library is an expanding, source-grounded pool. The existing 20-question challenge format, four levels, continuous level timers, scoring, XP, resume behavior, and server-side answer secrecy remain unchanged.

## Generation pipeline

1. When a player's unseen supply is below 20, the per-level `IQAllocator` Durable Object serializes generation for that difficulty.
2. Cloudflare Web Search queries a rotating set of subjects and returns candidate source pages.
3. Only HTTPS pages on trusted public institutional, educational, government, museum, and reference domains are fetched. Redirect destinations are checked again. Page scripts, navigation, and other executable markup are removed before the text is used as evidence.
4. Gemma 4 generates a candidate batch using only those source excerpts. Each item must carry a source ID, an exact evidence quote, a concept key, four distinct options, one answer index, and an explanation.
5. Llama 3.3 independently reviews every candidate against its supplied excerpt for factual support, one defensible answer, distractor quality, duplicate concepts, clarity, and difficulty fit.
6. Deterministic checks require the evidence quote to appear in the retrieved source, validate the structure, and reject repeated concepts/prompts against the existing library.
7. Exactly 20 passing questions are appended to the private R2 `generated-bank.json`. Generated questions remain `approved:false`; their separate `verification` record identifies the automated source-grounded checks. This is not represented as human editorial approval.
8. The allocator issues unseen questions only. If generation, retrieval, validation, or storage fails, the challenge fails closed instead of recycling a question.

## Storage and rotation

- Existing `approved-bank.json` is retained as an optional legacy source; the engine does not require 200 approved questions per level when dynamic mode is enabled.
- Generated items are appended to `generated-bank.json` in the private R2 bucket bound as `IQ_BANK`.
- `IQCore` records every issued question ID against the Firebase UID and difficulty. The allocator avoids all IDs in that player's history.
- The Durable Object serializes generation and reservations so concurrent challenges cannot receive the same reserved IDs.
- Resume returns the exact stored 20-question set and original deadline. It never generates a replacement set.

## Preview configuration

Enable only on an isolated preview Worker:

- `IQ_DYNAMIC_GENERATION=true`
- `IQ_DYNAMIC_BANK_OBJECT_KEY=generated-bank.json`
- Workers AI binding named `AI`
- AI Gateway `default` with Web Search provider access/credits (or configured provider credentials)
- Existing private R2 `IQ_BANK` binding and `IQ_CORE` / `IQ_ALLOCATOR` Durable Object bindings

The generator uses:
- `@cf/google/gemma-4-26b-a4b-it` for question creation.
- `@cf/meta/llama-3.3-70b-instruct-fp8-fast` for independent candidate review.
- Cloudflare Web Search via `env.AI.websearch()` using Exa.

Workers AI and Web Search are usage-billed services. Preview smoke tests that invoke real model/search calls should be run only after confirming the account's AI Gateway billing/credits. Unit tests use deterministic mocks and do not call paid inference.

## Quality and limitations

- The two-model check is an automated quality gate, not a guarantee of truth and not a human editorial review. Evidence quotes and trusted sources improve auditability, but model judgments can still fail.
- A generated question is not marked `approved:true` or given a human `reviewedAt`.
- Generation requires usable search results, readable trusted source pages, AI model availability, and sufficient AI Gateway credits. A provider outage or exhausted credits pauses new challenge issuance rather than lowering standards.
- Concept deduplication combines canonical concept keys, lexical similarity, and the validator's duplicate-concept review. It is intentionally conservative, but semantic duplicates remain a test focus.
- No static count or maximum bank size is imposed. Storage, model/search quotas, and cost remain practical service limits and must be monitored.
- This branch and its Worker configuration are preview-only. Do not bind it to the production WALLORA Worker, merge it, or change the production R2 bank without explicit user approval.

## Verification

The automated test suite covers extraction safety, exact evidence matching, independent validator gating, structural validation, concept deduplication, and fail-closed behavior. A separate preview integration test is still required to confirm real Workers AI/Web Search access, R2 append behavior, repeated challenge uniqueness, and resume/timer invariants.
