# WALLORA Creator + Social + Analytics Implementation

Status: implementation specification for the isolated feature branch
Branch: feat/creator-social-analytics
Base: aacd42c54f33d2e779f2b65590a3ee57224f5a5d (known-good production commit)

## Product rules

1. Every authenticated WALLORA account is a community member by default.
2. Every member can follow/unfollow any other member, including creators. Creator Mode is never required to follow, browse, like, save, or participate in community features.
3. Every member has a public profile with display name, unique username, short bio, profile image, banner image, follower count, following count, and public published-work grid where applicable.
4. Creator Mode is an optional capability switch. It unlocks publishing, creator identity/profile fields, creator portfolio management, and a private creator analytics dashboard.
5. Turning Creator Mode off hides creator-only publishing controls but MUST NOT delete publications, follows, profile identity, or historical analytics. Re-enabling restores access.
6. Public profile pages may show public profile fields, follower/following counts, and published works. They must never expose private dashboard analytics.
7. Detailed analytics are visible only to the authenticated owner of the creator account.

## Data model proposal (Firestore)

Keep the existing `users/{uid}` profile and sync document intact for backwards compatibility. Add these isolated collections rather than placing social graph or event arrays in the existing sync document:

- `publicProfiles/{uid}`: public-safe fields only: displayName, username, bio, avatarUrl, bannerUrl, creatorEnabled, createdAt, updatedAt. Do not store private analytics or client-authoritative counters here.
- `publicProfiles/{uid}/followers/{followerUid}`: edge document, created/deleted by the follower account only; fields followedAt.
- `users/{uid}/following/{targetUid}`: reverse edge maintained by a trusted backend, or omit and derive from follower edges until a backend is available. Do not allow clients to forge both sides independently.
- `users/{uid}/privateAnalytics/{periodOrItemId}`: owner-readable analytics aggregates only. Client writes must be denied; trusted server functions should record and aggregate events.
- `publishedWallpapers/{workId}`: public published-work metadata, with ownerUid, title, description, asset URL, visibility, createdAt, updatedAt. Upload and publication ownership must be enforced.
- Raw events should be written through a trusted server endpoint/function with deduplication and rate limits, not accepted as arbitrary client increments.

## Analytics definitions

- Profile views: total valid views and unique viewers over a defined reporting window.
- Wallpaper views: total and unique valid views per published work.
- Downloads: confirmed completed download events, deduplicated per viewer/work/time window where feasible.
- Likes and saves: current counts derived from user-owned edge documents, not freely incremented counters.
- Followers: count of valid follower edge documents.
- Follower growth: daily snapshots or trusted event aggregation.
- Clearly label total events versus unique people. Exclude the creator's own views and apply basic bot/replay protection.

## Privacy and security requirements

- Public profile reads return only public-safe fields.
- Only the profile owner may edit their own public profile fields.
- A follower may create/delete only their own follower edge. A user cannot create an edge on behalf of another user.
- Private analytics reads require `request.auth.uid == uid`.
- Client writes to private analytics aggregates are denied.
- Public wallpaper reads are limited to published/visible work. Drafts remain owner-only.
- Profile/banner uploads are restricted to the authenticated owner's storage path, image MIME types, and a documented size limit.
- Never put service-account credentials in browser code or this repository.
- Existing `users/{uid}` sync and collection migration paths must remain compatible.

## Branch implementation status (2026-12-15)

Implemented in the isolated feature branch:
- Firebase Storage SDK is loaded alongside the existing Firebase app/auth/Firestore SDKs.
- Profile editor accepts a unique username, display name, short bio, avatar image and cover image. Client-side image validation is PNG/JPEG/WebP and max 5 MB per image.
- Public-safe profile records are stored separately at publicProfiles/{uid}; username reservations use usernames/{username}. Existing users/{uid} sync payload remains unchanged.
- Account discovery by username, public member profile sheet, public follower/following counts, and follow/unfollow edges are implemented in the branch.
- Creator Mode can be toggled; disabling it preserves profile and social records. Publishing tools are not implemented yet.
- Firestore and Storage rule fragments are review-only and have not been deployed. The actual deployed rules must be reconciled before testing cloud writes.

Not yet implemented or verified:
- Public wallpaper publishing, creator portfolio management and public published-work feeds.
- Trusted analytics event ingestion, aggregation and private analytics dashboard.
- Two-account end-to-end tests, Storage upload tests and direct cross-account security tests.
- Firebase rules deployment. Do not assume the branch UI can save cloud profile/social data until the review fragments are merged into the real deployed rules.

## Implementation sequence

### A. Profile and social foundation
- Add public profile model and migration that copies only safe existing profile fields from the signed-in user's current profile.
- Add editable username, display name, bio, avatar and banner.
- Add profile discovery and follow/unfollow for all accounts.
- Show public follower/following counts and published work.
- Persist media in Firebase Storage; do not rely on local object URLs for durable profile images.

### B. Creator Mode
- Add an opt-in/opt-out switch.
- Add creator identity and publishing controls.
- Preserve existing published content and followers when disabled.
- Keep Creator Mode separate from community membership.

### C. Private analytics
- Add a creator-only dashboard.
- Build trusted event ingestion and aggregation before showing authoritative totals.
- Keep private analytics in owner-only paths and enforce this in Firestore rules and server functions.
- Public profile UI must not read or render private analytics.

### D. Verification
- Test two separate accounts and confirm each can follow/unfollow the other.
- Confirm a normal account can follow creators and normal accounts.
- Confirm a normal account cannot publish.
- Confirm Creator Mode can be toggled without losing content or followers.
- Confirm profile images/banner survive sign-out and sign-in.
- Confirm user B cannot read user A's private analytics (including direct Firestore requests).
- Confirm public profiles expose only approved public fields.
- Regression-test wallet, email/Google auth, onboarding, guest-data migration, favorites and collections.

## Important deployment boundary

This branch is isolated from production. Do not deploy this work until code review, Firebase rules/functions are reconciled with the currently deployed rules, and the two-account privacy tests pass. Do not overwrite or simplify the existing Firebase sync implementation.
