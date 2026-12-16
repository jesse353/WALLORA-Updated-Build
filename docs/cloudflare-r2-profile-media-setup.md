# Cloudflare R2 profile media setup

This change moves **profile avatars and cover images only** to Cloudflare R2. WALLORA remains hosted on Vercel; Firebase Authentication and Firestore remain in place. Existing saved wallpapers, creations, and published wallpaper storage are not migrated or deleted.

## 1. Create the R2 bucket

In Cloudflare Dashboard, open **R2 Object Storage** and create a private bucket (for example, `wallora-profile-media`). Keep the bucket private for writes; uploads are authorised by short-lived presigned URLs issued by the Vercel API.

For public profile images, connect a public custom domain to this bucket (recommended), or enable the R2 public development URL for initial testing. Set that public base URL as `R2_PUBLIC_BASE_URL` without a trailing slash. The browser must be able to fetch the image URLs.

## 2. Create R2 API credentials

Create an R2 token scoped to this bucket with **Object Read & Write** permissions. Keep the access key ID and secret access key private. Never put either value in `index.html`, `wallora-config.js`, or any client-side environment variable.

## 3. Configure bucket CORS

Add this CORS rule to the bucket. For production testing, the origin must exactly match the Vercel production domain. Add any preview origin explicitly when testing previews.

```json
[
  {
    "AllowedOrigins": ["https://wallora-pink.vercel.app"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

If WALLORA's production domain changes, update this origin. Do not use an unrestricted wildcard for production.

## 4. Add Vercel environment variables

Add these to the WALLORA Vercel project. Set them for **Production** and **Preview** only if you intend to test previews.

- `R2_ACCOUNT_ID`: Cloudflare account ID (32-character account identifier).
- `R2_BUCKET_NAME`: exact bucket name.
- `R2_ACCESS_KEY_ID`: R2 access key ID.
- `R2_SECRET_ACCESS_KEY`: R2 secret access key.
- `R2_PUBLIC_BASE_URL`: public bucket custom-domain base URL, with no trailing slash.

The existing `FIREBASE_SERVICE_ACCOUNT_JSON` is still required by the API to verify Firebase ID tokens. Keep the existing `WALLORA_ALLOWED_ORIGINS` allowlist and make sure it includes `https://wallora-pink.vercel.app`; do not replace other currently authorised origins.

After adding or changing environment variables, redeploy the Vercel deployment so the serverless function receives them.

## 5. Test before relying on it

1. Open the Vercel production site and sign in.
2. Upload an avatar, save, and confirm it displays after a page refresh.
3. Repeat with a cover image.
4. Confirm the Firestore `publicProfiles/{uid}` document contains the resulting `avatarUrl` and/or `bannerUrl`.
5. Confirm the new objects appear under `profileMedia/{uid}/` in the R2 bucket.

The Vercel endpoint verifies the Firebase ID token and only issues a five-minute PUT URL for the signed-in user's own avatar or banner. It accepts PNG, JPEG, or WebP up to 5 MB. The bucket's public URL is read-only from the app; uploads are performed using the temporary signed URL.

## Rollback

The existing Firebase profile fields and Firestore profile records remain unchanged. If R2 is not configured or an upload fails, the profile save reports an error; the previous stored image URLs are retained. Do not delete the existing Firebase Storage bucket or its objects as part of this change.
