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
- Current standalone preview contains 80 sample questions (20 per level), local-device progress, rank progression and sample leaderboard UI. It remains a prototype: no Firebase-backed attempt history, no 500+ reviewed question bank, no authoritative scoring or real global leaderboard yet.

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
1. Remove fictional IQ standings; implement authenticated, server-authoritative challenge attempts, Global/Weekly/Friends rankings and a 500+ reviewed question bank.
2. Connect Atmosphere to the selected production wallpaper using palette extraction, contrast-safe theme adaptation and reduced-motion-aware transitions.
3. Connect Mood recommendations to the existing wallpaper catalogue and existing save/download flows; remove all illustrative preview assets from production.
4. Build Seasons on a versioned, rights-cleared event manifest with verified regional dates, archive states and curated drops.
5. Implement real Android Widgets and Smart Wallpaper Rotation on the separate native branch, preserving the existing Solana Calendar widget and app release setup.
6. Complete cross-feature, privacy, security, accessibility and physical-device regression tests. Present final previews/builds for review; only after explicit approval proceed to website production release, then native-app integration/release.


## Overnight execution notes (2026-12-24)
- WALLORA IQ identity: header and hero now explicitly display “WALLORA IQ”; change is isolated to `previews/discovery/index.html`.
- The IQ preview remains separate from the live website. Its Cloudflare preview must be refreshed and verified before review.
- Atmosphere, Mood and Seasons are the next web preview builds. They must use isolated preview paths/Workers and must not alter the production app shell or existing feature code.
- Widgets and Smart Wallpaper Rotation require inspection of the current native Android project and its permission/background-work architecture before implementation. No native files should be changed until that inspection is complete.
- “Before morning” is a target, not a reason to skip testing, licensing checks, device validation or the explicit approval gate. Production deployment is not authorised by this schedule.


## Current implementation evidence
- WALLORA IQ preview no longer contains fictional player rows or hard-coded sample rankings. It displays honest Global/Weekly/Friends empty states. The 80-question prototype bank is not the production question bank.
- Atmosphere/Mood/Seasons preview suite is deployed separately. Atmosphere includes client-side sample-image palette extraction with a fallback. Mood includes sample preview/download controls. Seasons has six illustrative seasonal/cultural concepts.
- The production contracts are documented in `IQ-PRODUCTION-CONTRACT.md` and `ATMOSPHERE-MOOD-SEASONS-REQUIREMENTS.md`.
- Native architecture inspection is documented on `feat/wallora-native-widgets-rotation`; no native source code has been modified.


## WALLORA IQ result sharing

- Every completed challenge offers two export layouts: portrait/normal PNG (1080 × 1350) and landscape/banner PNG (1600 × 900).
- Both layouts use the WALLORA design system: matte black/AMOLED surfaces, restrained ember/amber accents, warm off-white type, muted grey detail, editorial typography and subtle cinematic lighting. No generic arcade styling, neon overload or unrelated colour system.
- Show the user's existing WALLORA display name and profile image. If the profile photo is absent or cannot be loaded safely, render the WALLORA default avatar. If no display name exists, use the neutral fallback label “WALLORA Member”. Do not create a separate IQ profile.
- Include verified completed challenge score, accuracy, difficulty, earned XP and current rank. The preview uses local prototype results; production cards must use server-verified attempt results and rank data.
- Provide PNG save/export and the device's native share sheet when supported. If file sharing is unavailable, offer a direct PNG save fallback.
- When embedded, receive profile context from the authenticated WALLORA host through a narrowly scoped same-origin message bridge. Never request or expose email, UID or private profile fields. Preview-only query parameters may be used for QA but must not be used in production.
- Result images are generated locally; no profile image or result is uploaded by the export flow.


## Isolated preview additions

- The feature-suite preview includes visual concept panels for native WALLORA Widgets (wallpaper glance, Daily Line, SOL glance) and Smart Wallpaper Rotation (collection + schedule + pause/enable). These are presentation prototypes only, not native Android functionality.
- Keep the native Android implementation on its isolated branch and do not modify native source until the web feature set is reviewed and the agreed website release sequence reaches native integration.


## Feature-suite interaction requirements

- The isolated preview must not contain inert visible controls. Atmosphere sample selection and Apply action, all Mood filters with Preview/Download, every Seasons collection action with detail/preview/download/close, each Widgets tab, and Rotation collection/time/enable/pause/manual override must perform their documented preview behavior.
- Preview-only timers must identify themselves as simulations, run only while the page is open, and never claim to set a real device wallpaper.
- Any market data shown in a widget must be sourced from the verified SOL feed; never insert a fabricated price. If no verified feed is connected, show a clear unavailable/not-connected state.
- Mood and Seasons preview artwork must be labelled as illustrative until it is replaced by licensed WALLORA catalogue assets.
- Native Android widgets and scheduled wallpaper changes remain a separate implementation workstream and must be validated on devices before being described as working native functionality.
