# WALLORA IQ dynamic question engine — preview

## Product direction

WALLORA IQ is no longer designed around a fixed 800-question ceiling. The question library is an expanding, source-grounded pool. The existing 20-question challenge format, four levels, continuous level timers, scoring, XP, resume behavior, and server-side answer secrecy remain unchanged.

## Generation pipeline

1. When a player's unseen supply is below 20, the per-level `IQAllocator` Durable Object serializes generation for that difficulty.
2. The Worker rotates through a small, version-controlled catalogue of public institutional source pages (NASA, NOAA, Smithsonian, museums, national archives, universities, and public reference collections). It fetches those pages directly; no Web Search provider, Exa account, API key, or paid search credits are used.
3. Only HTTPS pages on trusted public institutional, educational, government, museum, and reference domains are fetched. Redirects are handled manually; each destination is validated against the trusted HTTPS host policy before the next request, preventing a trusted page from redirecting the Worker to a private or untrusted host. Page scripts, navigation, and other executable markup are removed before the text is used as evidence.
4. When both external secrets are configured, Gemini 3 Flash Preview generates a candidate batch using only those source excerpts. If Gemini is unavailable or rate-limited, Groq GPT-OSS 120B takes over generation. Each item must carry a source ID, an exact evidence quote, a concept key, four distinct options, one answer index, and an explanation.
5. The other provider independently reviews every candidate against its supplied excerpt for factual support, one defensible answer, distractor quality, duplicate concepts, clarity, and difficulty fit, and derives all correct option indexes without seeing the generator's answer key. This combines editorial review and blind-answer verification in one independent call to conserve free-tier quota. Groq validation requests and Gemini generation requests are serialized with provider-specific spacing to avoid concurrent rate-limit bursts. If independent external validation is unavailable, the separate Cloudflare Llama validator is used; it never falls back to the generator model. If all free providers are unavailable, the batch fails closed without starting the timer.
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

With both external secrets configured, the preview generator creates one buffered wave of thirty candidates from four source articles, then independently validates the wave in one call. This reduces provider request bursts and leaves room for quality rejections while still targeting twenty usable questions. It uses:
- Gemini `gemini-3-flash-preview` for candidate generation, with Groq `openai/gpt-oss-120b` as generation fallback.
- The provider that did not generate the batch performs both independent review and blind-answer validation.
- If Gemini is unavailable, Groq generates and Gemini validates. If either provider cannot perform its assigned role, the batch fails closed rather than allowing self-validation.
- If the external secrets are not both configured, the existing Workers AI models remain the fallback path.

The preview secrets are `GEMINI_API_KEY` and `GROQ_API_KEY`; they must remain encrypted Worker secrets and must never be committed or logged. External provider rate limits and free-tier quotas still apply. There is no paid upgrade or billing fallback. Unit tests use deterministic mocked provider responses and do not call live inference.

## Quality and limitations

- The two-model check is an automated quality gate, not a guarantee of truth and not a human editorial review. Evidence quotes and trusted sources improve auditability, but model judgments can still fail.
- A generated question is not marked `approved:true` or given a human `reviewedAt`.
- Generation requires readable curated source pages, AI model availability, and remaining eligible Workers AI free allocation. A source outage or exhausted free AI allocation pauses new challenge issuance rather than lowering standards.
- Concept deduplication combines canonical concept keys, lexical similarity, and the validator's duplicate-concept review. It is intentionally conservative, but semantic duplicates remain a test focus.
- No static count or maximum bank size is imposed. Storage, model/search quotas, and cost remain practical service limits and must be monitored.
- This branch and its Worker configuration are preview-only. Do not bind it to the production WALLORA Worker, merge it, or change the production R2 bank without explicit user approval.

## Preparation pipeline

- Gemma 4 runs with `chat_template_kwargs.enable_thinking=false`. With thinking on, hidden reasoning used most of the time and token budget.
- One step generates thirty candidate questions from four article excerpts. The independent reviewer receives compact source windows around the exact evidence quotes and returns both editorial decisions and blind-solved correct options without seeing the generator's answer key. Verified items are saved to R2, with the reserve supplying twenty-question challenges.
- `POST /api/iq/challenge` returns `202 {status:"preparing", ready, required}` until the player has 20 unseen verified questions. Nothing is reserved while preparing. `POST /api/iq/cancel` releases an unstarted challenge.
- Checks: shape and exact quote match, editorial review, then a blind answer pass that must find exactly one correct option.
- Diagnostics are logged as `wallora_iq_generation` (counts, rejection codes, timings; no question text).

## Verification

Run `npm test`. Live checks are opt-in by commit message so they do not spend the free allowance on every push: `[live-model]`, `[live-sources]`, and `[live-generate] [advanced]` (or another level). Mocked tests do not prove live generation.


## Gemini and Groq preview routing

- Add `GEMINI_API_KEY` and `GROQ_API_KEY` as encrypted secrets on the isolated preview Worker.
- With both secrets present, actual question generation routes through Gemini, falls back to Groq when Gemini is unavailable, and uses the other provider for independent review plus blind-answer validation.
- The provider routing is part of `runGenerationWave`, not just the diagnostic endpoint. Generated questions still pass the same source quote, structure, duplicate, editorial and blind-answer checks before they are persisted.
- The protected `GET /diagnostics/smoke/providers` route remains an opt-in connectivity check. Trigger the workflow with `[live-providers]`; it reports only safe status metadata and never returns credentials or generated content. The protected smoke endpoints are machine-only and do not relax authentication or CORS for player-facing routes.
- Trigger a full live generation test with `[live-generate] [advanced]` (or another level). The workflow must fail unless all 20 questions pass generation and independent validation. This is separate from the small connectivity smoke test; allocator-backed challenge tests are still required to verify R2 persistence.
- Routine CI uses mocked provider responses and does not spend live provider quotas.


A fresh live Gemini/Groq connectivity check is being run after the latest provider fallback and response-parsing changes.


Live preview verification note: the Gemini and Groq provider connectivity smoke test completed successfully on 2026-12-28. The separate Insane-level generation check is being run independently.

Live Insane generation diagnostic requested to verify the full Gemini/Groq generation and independent-review path, not just provider connectivity.


The live INSANE diagnostic now exercises Gemini generation with Groq Llama 3.3 independent review, using the Groq Chat Completions token parameter supported by that model.


The Groq reviewer is pinned to the model confirmed by the provider catalogue smoke test and uses max_completion_tokens for GPT-OSS compatibility.
