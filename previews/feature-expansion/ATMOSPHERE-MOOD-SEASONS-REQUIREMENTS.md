# WALLORA Atmosphere, Mood and Seasons — Production Requirements

## WALLORA Atmosphere

### Experience
- Sample dominant and supporting colours from the actual selected wallpaper, not a fixed preset.
- Derive a restrained accent, supporting surface, ambient glow and overlay treatment.
- Apply changes through the existing WALLORA theme system. The user's selected theme remains the source of truth; Atmosphere does not introduce a second theme selector or overwrite their preference.
- Keep contrast accessible. Apply contrast checks to text, icons, buttons, cards and overlays. If the wallpaper is too bright/dark or extraction fails, fall back to a safe theme palette.
- Use a short, reduced-motion-aware transition. Never animate large areas continuously or add effects that reduce scrolling performance.
- Cache palette output by wallpaper asset/version to avoid repeated image processing. Recompute only when wallpaper changes or asset version changes.
- Handle cross-origin image restrictions and failed image loads without breaking the page.
- Add an optional user control to disable adaptive atmosphere only if it can live within existing settings and does not create a new navigation destination. Default behaviour must be explicitly reviewed.

### Acceptance
- Test all seven existing themes: dark, amoled, dusk, midnight, orange, light and warm.
- Test high-contrast, low-light, bright, monochrome and saturated wallpapers.
- Verify text contrast, image readability, scroll performance and reduced-motion behaviour on iOS Safari and Android Chrome.
- No changes to the five existing navigation buttons or global theme preferences.

## WALLORA Mood

### Experience
- Mood discovery is an additional way to browse the existing wallpaper catalogue, not a separate library.
- Mood filters include calm, bold, dreamlike, nature, minimal and energy, with tags mapped to existing wallpaper records.
- Recommendations should use existing scene IDs and approved published works. Do not duplicate image files or replace the existing 43 wallpaper IDs/registry.
- Cards support full preview, existing save/collection action, and direct download.
- Built-in catalogue wallpapers must use the existing `downloadWallpaper(id)` pipeline. Creator/published works must use the existing authenticated creator download flow. Do not create a second download implementation for production.
- Show image dimensions/quality when known, download progress, unavailable states and clear completion feedback.
- Downloads are user-initiated. No bulk download or background download without a separate explicit action.
- Preserve account privacy; personal recommendations may use the signed-in user's own saved/created data only when permitted by existing rules.

### Preview note
- Unsplash photographs in the isolated preview are illustrative only. They must not be promoted as WALLORA catalogue content.
- Production recommendations must reference approved WALLORA assets or properly licensed creator submissions, with provenance and rights metadata.

### Acceptance
- Download each card on iOS Safari and Android Chrome.
- Confirm filenames, file type, image quality and fallback behaviour.
- Confirm existing save, collections, creator download and wallpaper detail flows remain unchanged.
- Verify no duplicate or unknown scene IDs are introduced.

## WALLORA Seasons

- Maintain a separate, versioned event-content manifest. Each event includes canonical ID, title, region/audience, start/end date with timezone, artwork IDs, licensing/source, publication state and optional collection destination.
- Support global dates and region-specific observances without assuming every event applies to every user.
- Seasonal cards must never claim a live countdown unless the date and timezone are verified.
- Event drops should be curated, quality-controlled and rights-cleared. Creator submissions require review before publication.
- Keep the entry points inside existing Home and Explore surfaces; do not add a permanent navigation button.
- Expired events move to an archive rather than disappearing unexpectedly.
- Acceptance includes date-boundary tests, timezone tests, expired/archive state, missing artwork and offline fallback.
