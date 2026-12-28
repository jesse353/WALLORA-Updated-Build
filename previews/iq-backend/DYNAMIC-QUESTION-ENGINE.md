# WALLORA IQ dynamic question engine — preview

## Product direction

WALLORA IQ uses an expanding source-grounded question reserve, not a fixed 800-question ceiling. The existing 20-question format, four difficulty levels, continuous timers, scoring, XP, resume behavior and server-side answer secrecy remain unchanged.

## Question pipeline

1. The per-level `IQAllocator` Durable Object serializes preparation when a player's unseen supply falls below 20.
2. The Worker retrieves article content from its curated institutional source catalogue. Only trusted HTTPS sources and validated redirects are accepted; executable markup and navigation are removed before use.
3. OpenRouter is the sole production AI gateway. The backend uses the encrypted `OPENROUTER_API_KEY` secret and the OpenAI-compatible Chat Completions endpoint documented by OpenRouter.
4. `google/gemma-4-26b-a4b-it:free` generates candidate questions from the supplied evidence excerpts. `z-ai/glm-5.3:free` independently reviews every candidate and blind-solves the correct options without seeing the generator's answer key. Both are explicitly free model variants.
5. The pipeline checks exact evidence-quote matches, question structure, four distinct options, one defensible answer, difficulty fit, and duplicate concepts/prompts. Only passing questions are appended to the private per-level R2 bank.
6. Generated items remain `approved:false`; automated verification is not represented as human editorial approval.
7. If OpenRouter credentials, credits, either model, trusted evidence or storage are unavailable, generation fails closed. The challenge timer does not start until a complete set of 20 questions is ready.

## Provider and credit safeguards

- Gemini and Groq are not part of the active generation or validation route. Any old secrets left in Cloudflare are ignored.
- There is no Workers AI, Gemini or Groq fallback in the preview's player-facing generation path.
- Generator and validator are separate models behind the same OpenRouter gateway; both model IDs must end in `:free`.
- The code rejects any configured model without the `:free` suffix. The readiness probe also checks the live model catalogue and verifies that both input and output prices are zero before reporting ready.
- No paid model fallback, paid router, web-search add-on, or automatic top-up is enabled.
- A failed or ambiguous OpenRouter request is not automatically retried, to avoid duplicate prepaid usage.
- HTTP 402 / insufficient-credit responses stop generation. No automatic top-up or alternate paid provider is configured.
- Billable provider smoke-generation endpoints have been removed. Routine preview deployment does not call a paid model.

## Storage and rotation

- Each difficulty has its own private R2 bank object in the preview bucket `wallora-iq-test-bank`.
- `IQCore` records issued question IDs by Firebase UID and difficulty; the allocator avoids questions already seen by that player.
- The Durable Object serializes generation and reservations to prevent concurrent challenges receiving the same reserved IDs.
- Resume returns the original 20-question set and deadline; it does not generate a replacement set.

## Preview configuration

The isolated backend Worker is `wallora-iq-ranked-api-preview`, configured by `previews/iq-backend/wrangler.preview.jsonc`. The integrated preview Worker `wallora-iq-integrated-preview` calls it through the `WALLORA_IQ_API` service binding.

Required encrypted secret on the backend Worker:

- `OPENROUTER_API_KEY`

OpenRouter's published integration guide documents the OpenAI-compatible base URL as `https://openrouter.ai/api/v1`; the backend sends non-streaming Chat Completions requests to `/chat/completions`. The pinned free model variants are `google/gemma-4-26b-a4b-it:free` (generation) and `z-ai/glm-5.3:free` (independent validation). The readiness probe verifies their catalogue presence and zero input/output pricing before enabling generation.

## Release boundary

This branch and its Workers remain preview-only. Production WALLORA routes, production Firestore IQ collections and production R2 objects are untouched. Do not merge or promote without explicit user approval.
