# Firebase and R2 rules for WALLORA Studio creation sync

WALLORA stores each signed-in user's Studio design metadata in Firestore at
`users/{uid}/designs/{designId}`. User-uploaded creation artwork, including the original full-resolution photo when available, is uploaded
to the existing Cloudflare R2 bucket through the authenticated
`/api/profile-media` signer and referenced by its public URL.

This deliberately reuses WALLORA's existing R2 media path instead of requiring
Firebase Storage or a Firebase billing-plan change.

## Firestore

Add this match block inside the existing
`match /databases/{database}/documents` block:

```rules
match /users/{userId}/designs/{designId} {
  allow read, create, update, delete:
    if request.auth != null && request.auth.uid == userId;
}
```

Do not replace the current rules. WALLORA also uses `users/{uid}`,
`favorites`, `collections`, collection `items`, `publicProfiles`, and
`usernames`.

## Cloudflare R2

No new R2 bucket or secret is required. The code reuses the existing
`R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`,
`R2_SECRET_ACCESS_KEY`, and `R2_PUBLIC_BASE_URL` Vercel environment
variables already used for profile media. Creation uploads are limited to
60 MB and are placed under the user's `creationMedia/{uid}/` prefix.

The existing R2 CORS policy must allow the WALLORA production origin, GET and PUT methods, and the
Content-Type request header. GET is required so full-resolution artwork can be
loaded into the editor canvas without tainting it; PUT is required for uploads.

## Before enabling this in production

1. Add the Firestore match block to the existing rules and publish it.
2. Confirm the R2 CORS policy includes the production WALLORA origin and PUT.
3. Sign in to the same WALLORA account on two devices. Create a Studio design
   with an uploaded image on device A, then confirm the design and artwork load
   on device B. Edit it on B and confirm the newer version returns to A.

This first pass syncs additions and edits. It intentionally does not propagate
deletions yet, so an offline or empty local library cannot accidentally erase
cloud creations.
