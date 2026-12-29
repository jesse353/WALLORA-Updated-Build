# WALLORA IQ dynamic question engine — preview

## Product direction

WALLORA IQ uses an expanding source-grounded question reserve, not a fixed 800-question ceiling. The existing 20-question format, four difficulty levels, continuous timers, scoring, XP, resume behavior and server-side answer secrecy remain unchanged.

## Question pipeline

1. The per-level `IQAllocator` Durable Object serializes preparation when a player's unseen supply falls below 20.
2. The Worker retrieves article content from its curated institutional source catalogue. Only trusted HTTPS sources and validated redirects are accepted; executable markup and navigation are removed before use.
3. **Gemini generates** candidate questions from supplied evidence excerpts. The preview uses the Gemini API model `gemini-3.5-flash-lite`.
4. **Groq independently reviews and blind-solves** candidates in one request using `openai/gpt-oss-20b`. The request contains the source windows and candidate question/options but omits the generator's answer key and explanation. Groq returns editorial decisions and its independently solved answer; the server compares that answer with Gemini's hidden key. This avoids sending the same source/question material twice.
5. The pipeline checks exact evidence-quote matches, question structure, four distinct options, one defensible answer, difficulty fit, and duplicate concepts/prompts. Only passing questions are appended to the private per-level R2 bank.
6. Generated items remain `approved:false`; automated verification is not represented as human editorial approval.
7. If either provider credential, free quota, model, trusted evidence or storage is unavailable, generation fails closed. The challenge timer does not start until a complete set of 20 questions is ready.

## Provider and cost safeguards

- Gemini is used only for generation. Groq is used only for independent review and blind solving.
- Cloudflare Workers AI, OpenRouter and AgentRouter are not in the player-facing provider route. There is no provider fallback.
- The backend calls Gemini's `generateContent` endpoint and Groq's OpenAI-compatible `/chat/completions` endpoint from the Worker. API keys are read only from encrypted Worker secrets and are never sent to the browser or written to logs.
- Gemini model: `gemini-3.5-flash-lite`. Groq model: `openai/gpt-oss-20b`.
- Keep the Google AI Studio project on its free tier and do not link Cloud Billing. Keep the Groq account on its Free plan and do not upgrade to Developer. The API key itself does not enforce account billing tier.
- HTTP 429, quota exhaustion and free-tier access errors stop the current preparation. Provider-limit errors are not retried. No paid fallback, automatic top-up or automatic upgrade is configured.
- Automated unit tests use a mocked Workers AI adapter only in explicit `IQ_TEST_MODE`; the preview runtime does not require or bind Workers AI.

## Storage and rotation

- Each difficulty has its own private R2 bank object in the preview bucket `wallora-iq-test-bank`.
- `IQCore` records issued question IDs by Firebase UID and difficulty; the allocator avoids questions already seen by that player.
- The Durable Object serializes generation and reservations to prevent concurrent challenges receiving the same reserved IDs.
- Resume returns the original 20-question set and deadline; it does not generate a replacement set.

## Preview configuration

The isolated backend Worker is `wallora-iq-ranked-api-preview`, configured by `previews/iq-backend/wrangler.preview.jsonc`. The integrated preview Worker `wallora-iq-integrated-preview` calls it through the `WALLORA_IQ_API` service binding.

Required encrypted secrets on the **preview backend Worker only**:

- `GEMINI_API_KEY`
- `GROQ_API_KEY`

The `/health` response reports only whether each secret is configured; it never returns secret values. Add both secrets in Cloudflare Worker settings. Do not put keys in GitHub source, Wrangler vars, client code or chat messages.

## Production deployment preparation

- The production backend has a separate Wrangler config at `wrangler.production.jsonc`, a private R2 bucket named `wallora-iq-production-bank`, and SQLite Durable Object classes provisioned by migration `v1`.
- The production backend has `workers_dev:false`; the live WALLORA Worker calls it only through the `WALLORA_IQ_API` service binding. It does not share preview question-bank objects or Durable Object namespaces.
- The existing `wallora` Worker config retains its production media bucket `wallora-storage`; the IQ question bank is a separate binding on the backend only.
- The guarded manual release is `.github/workflows/wallora-iq-production-release.yml`. It only runs when dispatched from `cloudflare/mainline-migration`, deploys the backend first, installs encrypted provider/Firebase secrets, deploys the main Worker, and checks IQ readiness plus existing site/media health.
- Before release, configure the GitHub Actions environment `wallora-production` with `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `GEMINI_API_KEY`, `GROQ_API_KEY`, and `FIREBASE_SERVICE_ACCOUNT_JSON`. Secret values must never be committed or pasted into chat.
- The workflow's health gate confirms credentials are present and correctly shaped; a separate signed-in end-to-end test is still required to verify a complete 20-question challenge and existing WALLORA behavior before treating IQ as production-ready.
- Creating the isolated R2 bucket is the only production resource provisioned during preparation. The production Worker and Durable Object namespaces have not been deployed or activated.

## Release boundary

PR #83 remains draft and unmerged. The live WALLORA Worker, custom domain, media bucket contents and user-facing routes have not been changed by this preparation. The production question-bank bucket exists but is empty. Production release remains a separate manual action after the GitHub environment secrets are configured and all gates pass.

## Production provider verification

- Gemini generates the candidate question batch from retrieved source excerpts.
- One Groq request performs editorial/source-support review and a blind solve. It receives compact source windows, question prompts, options and explanations, but not Gemini's answer key.
- A question is accepted only when the editorial checks pass and Groq's independently solved answer agrees with Gemini's server-held answer key.
- Combining both checks avoids a second Groq request containing repeated source/question context, reducing tokens-per-minute pressure without removing either validation gate.
- The preview smoke route runs one bounded 20-question batch and does not persist its output. It must never be exposed as a public player route.

- Gemini generation uses a constrained JSON response schema and retries an empty array once; empty provider output is never treated as successful verification.

- If Gemini 3.5 Flash-Lite is temporarily unavailable or returns unusable structured output, generation may try Gemini 3.1 Flash-Lite once; both are explicitly listed as free-tier models. Actual quota/rate-limit exhaustion stops without fallback.

- Groq blind-solve JSON receives a 1,024-token completion budget so its independent answer list can finish cleanly; quota/rate-limit errors still stop the batch.

- Free Gemini generation chain: Gemini 3.8 Flash, then 3.5 Flash-Lite, then 3.1 Flash-Lite for temporary model errors/timeouts only. Actual quota/rate-limit exhaustion never triggers a fallback. Production requests are capped at eight candidates per wave and assemble the 20-question round across bounded waves.

- Each Gemini generation attempt has a 20-second cap; the free-model chain advances only for temporary model errors, malformed output, or timeouts. Quota/rate-limit exhaustion stops immediately.
