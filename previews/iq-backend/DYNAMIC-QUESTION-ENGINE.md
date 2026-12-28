# WALLORA IQ dynamic question engine — preview

## Product direction

WALLORA IQ is no longer designed around a fixed 800-question ceiling. The question library is an expanding, source-grounded pool. The existing 20-question challenge format, four levels, continuous level timers, scoring, XP, resume behavior, and server-side answer secrecy remain unchanged.

## Generation pipeline

1. When a player's unseen supply is below 20, the per-level `IQAllocator` Durable Object serializes generation for that difficulty.
2. The Worker rotates through a small, version-controlled catalogue of public institutional source pages (NASA, NOAA, Smithsonian, museums, national archives, universities, and public reference collections). It fetches those pages directly; no Web Search provider, Exa account, API key, or paid search credits are used.
3. Only HTTPS pages on trusted public institutional, educational, government, museum, and reference domains are fetched. Redirects are handled manually; each destination is validated against the trusted HTTPS host policy before the next request, preventing a trusted page from redirecting the Worker to a private or untrusted host. Page scripts, navigation, and other executable markup are removed before the text is used as evidence.
4. Gemma 4 generates a candidate batch using only those source excerpts. Each item must carry a source ID, an exact evidence quote, a concept key, four distinct options, one answer index, and an explanation.
5. Llama 3.3 independently reviews every candidate against its supplied excerpt for factual support, one defensible answer, distractor quality, duplicate concepts, clarity, and difficulty fit.
6. Deterministic checks require the evidence quote to appear in the retrieved source, validate the structure, and reject repeated concepts/prompts against the existing library.
7. Exactly 20 passing questions are appended to a private R2 object dedicated to that difficulty (for example, `generated-bank-preview-advanced.json`). Separate per-level objects prevent concurrent generation for different levels from overwriting each other's additions. Generated questions remain `approved:false`; their separate `verification` record identifies the automated source-grounded checks. This is not represented as human editorial approval.
8. The allocator issues unseen questions only. If generation, retrieval, validation, or storage fails, the challenge fails closed instead of recycling a question.

## Storage and rotation

- Existing `approved-bank.json` is retained as an optional legacy source; the engine does not require 200 approved questions per level when dynamic mode is enabled.
- Generated items are appended to one private R2 object per difficulty in the bucket bound as `IQ_BANK`. The configured `IQ_DYNAMIC_BANK_OBJECT_KEY` is treated as a base name; the level suffix is added automatically.
- `IQCore` records every issued question ID against the Firebase UID and difficulty. The allocator avoids all IDs in that player's history.
- The Durable Object serializes generation and reservations so concurrent challenges cannot receive the same reserved IDs.
- Resume returns the exact stored 20-question set and original deadline. It never generates a replacement set.

## Preview configuration

Enable only on an isolated preview Worker. The current isolated preview configuration is `previews/iq-backend/wrangler.preview.jsonc`, deployed as `wallora-iq-ranked-api-preview` with the test R2 bucket `wallora-iq-test-bank`. Its generated object key prefix is `generated-bank-preview.json` (the Worker adds `-advanced`, `-expert`, `-master`, or `-insane` before the `.json` suffix), and its optional legacy object key is `approved-bank-preview.json`.

- `IQ_DYNAMIC_GENERATION=true`
- `IQ_DYNAMIC_BANK_OBJECT_KEY=generated-bank.json`
- Workers AI binding named `AI`
- No AI Gateway Web Search provider or search-provider credentials are required
- Existing private R2 `IQ_BANK` binding and `IQ_CORE` / `IQ_ALLOCATOR` Durable Object bindings

The generator uses:
- `@cf/google/gemma-4-26b-a4b-it` for question creation.
- `@cf/meta/llama-3.3-70b-instruct-fp8-fast` for independent candidate review.
- Curated HTTPS source catalogue in `dynamic-generator.js`; page redirects are revalidated against the trusted-source policy.

Workers Free includes 10,000 Workers AI Neurons per day; the allowance resets at 00:00 UTC and requests fail after the free limit is exceeded. The chosen models must remain eligible on the Free plan. There is no paid search-provider dependency or automatic paid fallback. If the free AI allocation is exhausted, generation fails closed. Unit tests use deterministic mocks and do not call inference.

## Quality and limitations

- The two-model check is an automated quality gate, not a guarantee of truth and not a human editorial review. Evidence quotes and trusted sources improve auditability, but model judgments can still fail.
- A generated question is not marked `approved:true` or given a human `reviewedAt`.
- Generation requires readable curated source pages, AI model availability, and remaining eligible Workers AI free allocation. A source outage or exhausted free AI allocation pauses new challenge issuance rather than lowering standards.
- Concept deduplication combines canonical concept keys, lexical similarity, and the validator's duplicate-concept review. It is intentionally conservative, but semantic duplicates remain a test focus.
- No static count or maximum bank size is imposed. Storage, model/search quotas, and cost remain practical service limits and must be monitored.
- This branch and its Worker configuration are preview-only. Do not bind it to the production WALLORA Worker, merge it, or change the production R2 bank without explicit user approval.

## Preparation pipeline

- Gemma 4 runs with `chat_template_kwargs.enable_thinking=false`. With thinking on, hidden reasoning used most of the time and token budget.
- One step runs four batches of five candidates in parallel, each on two article excerpts. Verified items are saved to R2 per batch.
- `POST /api/iq/challenge` returns `202 {status:"preparing", ready, required}` until the player has 20 unseen verified questions. Nothing is reserved while preparing. `POST /api/iq/cancel` releases an unstarted challenge.
- Checks: shape and exact quote match, editorial review, then a blind answer pass that must find exactly one correct option.
- Diagnostics are logged as `wallora_iq_generation` (counts, rejection codes, timings; no question text).

## Verification

Run `npm test`. Live checks are opt-in by commit message so they do not spend the free allowance on every push: `[live-model]`, `[live-sources]`, and `[live-generate] [advanced]` (or another level). Mocked tests do not prove live generation.


## Gemini and Groq preview connectivity

The preview Worker can perform an opt-in, authenticated smoke check of the two external provider secrets without generating or storing questions:

- Add `GEMINI_API_KEY` and `GROQ_API_KEY` as encrypted Worker secrets.
- The protected `GET /diagnostics/smoke/providers` route checks Gemini `gemini-2.5-flash` and Groq `openai/gpt-oss-20b`.
- It returns only provider name, configured/ok status, model, HTTP status, coarse error category, and elapsed time. It never returns response bodies or credentials.
- Trigger the preview workflow with `[live-providers]` in the commit message. This diagnostic is opt-in and does not consume Workers AI Neurons; the providers may apply their own request quotas.
- This check proves API authentication and a minimal model response only. It does not yet switch question generation or validation to these providers.
