# Security policy

## Reporting a vulnerability

Do not publish exploitable details, credentials, personal data, or a working attack in a public issue. Contact the repository owner privately through GitHub's security reporting feature if it is enabled for this repository.

## Secret handling

- Keep API keys, Firebase Admin service-account credentials, tokens, and private keys in Vercel environment variables or local untracked environment files.
- Never add secrets to index.html, wallora-config.js, any other browser asset, or Git history.
- The Firebase web configuration is public client configuration. Protect data with Firebase Authentication, Firestore rules, and Storage rules.
- Rotate any credential that may have been committed or otherwise exposed. Removing a value from the latest commit does not remove it from Git history.
- Treat firebase/*.fragment as review-only snippets until merged into and tested against the complete live rules.

## Before a public release

Review the complete Git history for credentials and private material, verify deployed Firebase Firestore and Storage rules, check production and preview environment variables, and test account isolation with separate user accounts. A source-code keyword scan alone cannot certify a repository as secret-free.
