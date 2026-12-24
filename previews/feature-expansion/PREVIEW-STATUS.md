# WALLORA Feature Expansion — Preview Status

**Branch:** `feat/wallora-discovery`
**Production status:** Unchanged. No production deployment, route, domain attachment, or main-app integration has been made.

## Isolated previews

- **WALLORA IQ:** https://wallora-iq-preview.walloraapp.workers.dev
  - Cloudflare Worker: `wallora-iq-preview`
  - Includes explicit WALLORA IQ identity in the header and hero.
  - Four levels, 20 sample questions each, 80 total; local-only progress and sample leaderboard.
  - Theme selector removed. Accepts the existing WALLORA theme IDs through the preview query parameter and host message bridge.
  - Not the full production question bank or Firebase-backed release.

- **Atmosphere / Mood / Seasons suite:** https://wallora-feature-suite-preview.walloraapp.workers.dev
  - Cloudflare Worker: `wallora-feature-suite-preview`
  - Isolated interactive design preview for all three web workstreams.
  - Atmosphere switches sample wallpaper/colour treatments; Mood changes sample discovery pathways; Seasons previews event collection cards.
  - Content is illustrative, not connected to live WALLORA data or event feeds.

## Native Android

- Requirements and acceptance checklist: [NATIVE-ANDROID-WORKSTREAM.md](./NATIVE-ANDROID-WORKSTREAM.md)
- No native implementation has started. The current native project architecture must be inspected before code changes.

## Next gates

1. User reviews both Cloudflare previews.
2. Fix preview issues and test on mobile, including theme inheritance and accessibility.
3. Inspect native Android architecture, then implement widgets and rotation on a separate native branch.
4. Complete regression testing for every workstream.
5. Request explicit approval before any production integration or release.
