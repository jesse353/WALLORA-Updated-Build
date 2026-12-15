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
- Firebase Storage SDK is loaded alongside Firebase app/auth/Firestore.
- Member profile editor supports unique username, display name, bio, avatar and banner uploads.
- Public-safe profile records are stored separately from existing account sync.
- Member search, public profile views, follower/following counts and authenticated follow/unfollow are implemented.
- Creator Mode now opens publishing controls and exposes a private dashboard, portfolio manager and feature/unpublish controls.
- Creator publishing accepts PNG/JPEG/WebP originals up to 15 MB. The trusted API verifies the Firebase ID token, Creator Mode status, upload ownership/path, object existence, MIME type and size before publishing metadata.
- Public creator portfolios show only published work. Creators can feature up to three works, unpublish work without deleting it, and republish it later.
- Private analytics API verifies the Firebase ID token and derives the creator UID from that token; callers cannot request another creator's dashboard.
- Profile views, wallpaper views, completed file-fetch download attempts, follows and unfollows are recorded server-side with 30-minute event deduplication and daily unique-viewer deduplication.
- Likes and saves are toggled through the trusted API. Dashboard current like/save totals are derived from the actual engagement edge documents.
- Private analytics aggregates are stored under users/{uid}/privateAnalytics. Raw event and deduplication records are server-only. The client cannot write these records.
- Dashboard includes follower counts, profile and wallpaper views, unique views, downloads, likes, saves, follows/unfollows, daily view/audience trends and per-wallpaper performance.
- Creator Spotlight status is explicitly "not yet assessed" until eligibility criteria are defined; the UI does not invent a qualification.
- A Node syntax-check script and a GitHub Actions workflow were added for the server endpoint and inline app JavaScript.

Not yet verified:
- The Firestore and Storage rule fragments remain review-only and have not been deployed. They must be merged with the actual live rules without replacing existing WALLORA sync/favorites/collections permissions.
- The latest Vercel preview deployment is being prepared; no production deployment was made.
- Two-account end-to-end testing, cross-account privacy testing, real Storage upload/download testing, and actual analytics event verification still need to pass before this is considered production-ready.
- The analytics event pipeline is server-validated and deduplicated, but it is not a substitute for bot/fraud detection. Counts should be treated as basic product analytics, not audited billing data.
- "Completed download" currently means the server recorded the event after the browser successfully fetched the full image blob and initiated the save action; the browser cannot confirm the user retained the file.

Security and rollout:
- Never deploy these fragments as complete rules files. Review and merge them into the existing Firebase rules.
- Do not expose service-account credentials in browser code or the repository.
- Keep production and wallet authentication unchanged until the preview passes the full test plan.
- Private dashboard data must never be added to publicProfiles or returned by publicWorks.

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
