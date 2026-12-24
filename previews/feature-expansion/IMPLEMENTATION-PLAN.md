# WALLORA Feature Expansion — Isolated Development Plan

**Status:** Preview development only. Nothing in this branch is approved for production.
**Production safety:** Do not merge to `main`, change production Workers, attach routes to `wallorawall.com`, or alter the live app until the user explicitly approves.
**Platform:** Cloudflare for web previews and backend services; Firebase remains the identity/profile system. Native Android capabilities are developed in the Android app, not simulated as website features.

## Release gate

BUILD → CLOUDFLARE PREVIEW → USER REVIEW → APPROVAL → TESTING → PRODUCTION

Every workstream must have its own preview, acceptance checklist, and explicit production approval. No unrelated refactors.

## Workstreams

### 1. WALLORA IQ — web feature
- Four levels: Advanced (45s/question), Expert (60s), Master (75s), Insane (90s).
- Full challenge target: 20 questions per level.
- Question pool: launch target 500+ reviewed questions, separated by difficulty and topic; expand over time.
- Fresh attempt selection per user, avoid repeats until the eligible pool is exhausted, randomize option order.
- Question types: visual identification, art/style recognition, composition analysis, photography, architecture, digital art and visual culture.
- Explanations, score, accuracy, elapsed time, speed scoring, personal bests and optional leaderboards.
- Persist attempt history with Firebase; validate server-side scoring and prevent trivial answer manipulation.
- Current standalone preview is a design/interaction prototype only: 5 questions per run from a small sample bank. It is not the full question engine and does not yet persist history.

### 2. WALLORA Widgets — native capability
- Start with Android home-screen widgets in the native app.
- Candidate widgets: wallpaper preview/quick open, daily affirmation, SOL price, clock/date.
- Build native Android widget providers and update scheduling; do not present a web shortcut as a native widget.
- Investigate iOS widget support separately against platform constraints.
- Use only supported, appropriately cached data and clear stale-data states.

### 3. Smart Wallpaper Rotation — native capability
- Develop in the native Android app as an actual wallpaper-setting service.
- Custom schedules, selected collections, optional contextual rules, pause/skip/manual override.
- Respect Android background execution, permissions, battery restrictions and user consent.
- Keep the existing web scheduling UI untouched until a separate integration preview is approved.

### 4. WALLORA Atmosphere — web visual system
- Extract dominant/secondary colours from the active wallpaper.
- Derive accessible accent, surface and text treatments with contrast safeguards.
- Add restrained lighting, depth and transition effects; retain WALLORA's dark premium visual identity.
- Include reduced-motion and fallback behaviour; avoid oversaturated or generic effects.

### 5. WALLORA Mood — discovery/recommendation upgrade
- Improve mood-led discovery, curated pathways and saved-wallpaper-informed suggestions.
- Keep current browsing and collections intact; recommendations must be optional and explainable.
- Do not change existing navigation or user data semantics.

### 6. WALLORA SEASONS — content experience
- Curated seasonal/event collections for Christmas, New Year, Valentine's, Easter, Halloween, cultural and regional events, and seasonal weather periods.
- Time-bound drops, countdowns, archive and creator submissions where rights/licensing are verified.
- Manage content separately from the main app so each event does not require a risky production code edit.
- No unlicensed artwork or implied rights to creator submissions.

## Global constraints
- Preserve the existing five navigation destinations: Home, Explore, Create, Living, Profile.
- No new permanent navigation button.
- Do not touch authentication, profiles, collections, existing wallpaper IDs/registry, SOLANA PULSE, push notifications or unrelated infrastructure in this phase.
- Keep all previews separate from the live domain and production Worker.
- Any eventual entry-point integration into Explore or Home must first be shown in a preview and explicitly approved.

## Suggested build order
1. Finish WALLORA IQ preview identity and interaction review.
2. Build Atmosphere and Mood web previews.
3. Build Seasons content preview and its separate content schema.
4. Inspect the native Android app architecture, then implement Widgets and Smart Rotation in an isolated Android branch.
5. Integrate approved features only after acceptance tests and explicit approval.
