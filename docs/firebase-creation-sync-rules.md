# Firebase rules for WALLORA Studio creation sync

The web app stores each signed-in user's Studio design records in Firestore at
`users/{uid}/designs/{designId}`. User-uploaded artwork is stored in Firebase
Storage at `users/{uid}/creations/{fileName}`.

Add these match blocks to the existing rules. Do not replace the current rules:
WALLORA also uses `users/{uid}`, `favorites`, `collections`, collection
`items`, `publicProfiles`, and `usernames`.

## Firestore

Inside the existing `match /databases/{database}/documents` block:

```rules
match /users/{userId}/designs/{designId} {
  allow read, create, update, delete:
    if request.auth != null && request.auth.uid == userId;
}
```

## Firebase Storage

Inside `service firebase.storage { match /b/{bucket}/o { ... } }`:

```rules
match /users/{userId}/creations/{fileName} {
  allow read, write:
    if request.auth != null && request.auth.uid == userId;
}
```

These rules scope access to the owning Firebase account. Do not make this path
public. The app resolves Storage download URLs only after the owner is signed in.

## Before enabling this in production

1. Merge the code change.
2. Add the two match blocks to the existing Firestore and Storage rules in the
   Firebase console, preserving all current rules.
3. Publish both rule sets.
4. Sign in to the same WALLORA account on two devices. Create a Studio design
   with an uploaded image on device A, then confirm the design and artwork load
   on device B. Edit it on B and confirm the newer version returns to A.

This first pass syncs additions and edits. It intentionally does not propagate
deletions yet, so an offline or empty local library cannot accidentally erase
cloud creations.
