# Security Specification — Vinoth 3D Portfolio (Firebase Backend)

## 1. Data & Access Invariants

1. **Public Read Scope**: Unauthenticated visitors may read ONLY `/portfolio_public/published` (single document `get`). Listing collections, reading private drafts (`/portfolio_private/*`), or reading `/portfolio_config/*` or other users' `/admins/*` docs is strictly denied.
2. **Owner-Only Mutations**: Only an authenticated, verified portfolio owner may create, update, or delete `/portfolio_public/published` and `/portfolio_private/draft`. Identity is verified via Firebase Auth UID in `/admins/{uid}`, `/portfolio_config/owner.ownerUid`, or the bootstrapped verified owner email (`request.auth.token.email_verified == true`).
3. **Zero Privilege Escalation**: Clients can NEVER create, update, or delete `/admins/{userId}` or `/portfolio_config/{configId}`. Client-supplied fields like `isAdmin: true` or `role: "owner"` are rejected by strict `keys().hasOnly(...)` schema validation.
4. **Schema & Size Integrity**: Every write to `/portfolio_public/*` and `/portfolio_private/*` must pass `isValidPortfolioDoc(incoming())` checking exact allowed keys, valid `schemaVersion` (`1`), non-negative integer `revision`, bounded maps/lists (`skills <= 60`, `education <= 30`, `projects <= 50`, `services <= 30`), `updatedByUid == request.auth.uid`, and server-enforced `updatedAt == request.time`.
5. **Monotonic Revision Integrity**: Updates to `/portfolio_public/published` must increment `revision` (`incoming().revision == existing().revision + 1`) to prevent blind overwrites and enforce optimistic concurrency.
6. **Path Variable Hardening**: Every single-document match rule enforces `isValidId(docId)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars) and restricts allowed document IDs (`docId == 'published'` or `docId == 'draft'`).
7. **Storage Asset Integrity**: Public visitors may read published assets under `/portfolio/**`. Only the authenticated owner may upload, replace, or delete media, strictly bounded to `<= 10 MB` and safe content types (`image/jpeg`, `image/png`, `image/webp`, `image/gif`, `application/pdf`).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)

1. **Unauthenticated Publish Attack**: Unauthenticated client writes a valid `PortfolioDocument` to `/portfolio_public/published`.
2. **Signed-In Non-Owner Publish Attack**: Authenticated non-owner (`uid: "attacker-1"`, `email_verified: true`) writes a valid `PortfolioDocument` to `/portfolio_public/published`.
3. **Unverified Owner Email Spoof Attack**: Authenticated user with owner email string but `email_verified: false` writes to `/portfolio_public/published`.
4. **Shadow Field / Privilege Injection Attack**: Authenticated owner writes `/portfolio_public/published` with an extra ghost field `{ ..., isAdmin: true }` or `{ ..., role: "superadmin" }`.
5. **Self-Assigned Admin Escalation Attack**: Signed-in non-owner attempts `setDoc(/admins/attacker-1, { role: "owner" })`.
6. **Owner Config Tampering Attack**: Signed-in non-owner (or even owner from client SDK) attempts `setDoc(/portfolio_config/owner, { ownerUid: "attacker-1" })`.
7. **Private Draft Leak Attack**: Unauthenticated visitor or signed-in non-owner attempts `getDoc(/portfolio_private/draft)`.
8. **Identity Spoofing in Audit Field**: Authenticated owner writes `/portfolio_public/published` with `updatedByUid: "someone-else"`.
9. **Client Timestamp Forgery Attack**: Authenticated owner writes `/portfolio_public/published` with a client-supplied `updatedAt` instead of `serverTimestamp()` (`request.time`).
10. **Invalid Schema / Value Poisoning Attack**: Authenticated owner writes `/portfolio_public/published` with `profile.displayName` as a number or exceeding `80` chars, or `projects` exceeding `50` entries.
11. **Path ID Poisoning Attack**: Authenticated owner writes to `/portfolio_public/malicious-arbitrary-doc` instead of the allowlisted `published` document ID.
12. **Stale Revision Overwrite Attack**: Authenticated owner updates `/portfolio_public/published` with `revision: 1` when `existing().revision == 3` (skipping concurrency check).

## 3. Storage Adversarial Cases (Must Return `PERMISSION_DENIED`)

13. **Non-Owner Image Upload**: Signed-in non-owner attempts to upload a valid PNG to `/portfolio/profile/avatar.png`.
14. **Executable / SVG Upload by Owner**: Authenticated owner attempts to upload `text/html`, `image/svg+xml`, or `application/javascript` to `/portfolio/projects/p1/evil.svg`.
15. **Oversized Upload by Owner**: Authenticated owner attempts to upload a `12 MB` JPEG (> `10 MB` limit).
