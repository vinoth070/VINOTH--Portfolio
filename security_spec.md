# Security Specification — Vinoth 3D Portfolio (Firebase Backend)

## 1. Data & Access Invariants

1. **Public Read Scope**: Unauthenticated visitors may read ONLY `/portfolio_public/published` (single document `get`), and finalized (`status == 'ready'`) PDF resume documents/chunks referenced by `/portfolio_resumes/{resumeId}` (single document `get` only; `list` is forbidden). Listing collections, reading private drafts (`/portfolio_private/*`), reading in-progress (`status == 'uploading'`) resumes, or reading `/portfolio_config/*` or other users' `/admins/*` docs is strictly denied.
2. **Owner-Only Mutations**: Only an authenticated, verified portfolio owner may create, update, or delete `/portfolio_public/published`, `/portfolio_private/draft`, and `/portfolio_resumes/*`. Identity is verified via Firebase Auth UID in `/admins/{uid}`, `/portfolio_config/owner.ownerUid`, or the bootstrapped verified owner email (`request.auth.token.email_verified == true`).
3. **Zero Privilege Escalation**: Clients can NEVER create, update, or delete `/admins/{userId}` or `/portfolio_config/{configId}`. Client-supplied fields like `isAdmin: true` or `role: "owner"` are rejected by strict `keys().hasOnly(...)` schema validation.
4. **Schema & Size Integrity**: Every write to `/portfolio_public/*` and `/portfolio_private/*` must pass `isValidPortfolioDoc(incoming())` checking exact allowed keys, valid `schemaVersion` (`1`), non-negative integer `revision`, bounded maps/lists (`skills <= 60`, `education <= 30`, `projects <= 50`, `services <= 30`), `updatedByUid == request.auth.uid`, and server-enforced `updatedAt == request.time`.
5. **Monotonic Revision Integrity**: Updates to `/portfolio_public/published` must increment `revision` (`incoming().revision == existing().revision + 1`) to prevent blind overwrites and enforce optimistic concurrency.
6. **PDF Resume Integrity & Terminal State Locking**:
   - Resume uploads begin with `status: 'uploading'`, strict `contentType == 'application/pdf'`, `sizeBytes <= 10485760` (10 MB), `chunkCount <= 24`, valid 64-hex `sha256`, and `ownerUid == request.auth.uid`.
   - Chunks are immutable (`allow update: if false`), bounded to `<= 720000` base64 chars, and require the parent `/portfolio_resumes/{resumeId}` to exist with `ownerUid == request.auth.uid` and `status == 'uploading'`.
   - Once parent transitions `uploading -> ready`, metadata is terminally locked (`existing().status == 'uploading'` blocks further updates; only delete is allowed by owner).
7. **Path Variable Hardening**: Every single-document match rule enforces `isValidId(...)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
8. **Cloudinary Server-Side Resume API Security**: `/api/resume/sign` and `/api/resume/delete` verify the Firebase ID token using Firebase Admin SDK (`verifyIdToken`), enforce `email_verified === true`, enforce configured `OWNER_UID` and verified `OWNER_EMAIL`, validate `.pdf` extension / `application/pdf` MIME / `<= 10 MB` cap, restrict Cloudinary `public_id` values to `vinoth-portfolio/resumes/resume_<ts>_<hex>.pdf`, and keep `CLOUDINARY_API_SECRET` strictly server-side.
9. **Storage Asset Integrity**: When Firebase Storage is enabled, public visitors may read published assets under `/portfolio/**`. Only the authenticated owner may upload, replace, or delete media, strictly bounded to `<= 10 MB` and safe content types (`image/jpeg`, `image/png`, `image/webp`, `image/gif`, `application/pdf`).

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

## 3. Resume & Storage Adversarial Cases (Must Return `PERMISSION_DENIED`)

13. **Non-Owner Resume Upload / Delete**: Signed-in non-owner attempts to create or delete `/portfolio_resumes/res_evil`.
14. **Unfinished Resume Read Leak**: Public visitor attempts to read `/portfolio_resumes/res_in_progress` while `status == 'uploading'`.
15. **Resume Collection Scraping**: Public visitor attempts `list` (`getDocs`) on `/portfolio_resumes` or `/portfolio_resumes/{id}/chunks`.
16. **Orphan Chunk or Mutating Finalized Resume**: Owner attempts to write a chunk to a non-existent or already-`ready` resume, or modify a `ready` resume metadata record.
17. **Disallowed MIME / Oversized Resume**: Owner attempts to create `/portfolio_resumes/res_bad` with `contentType: 'text/html'` or `sizeBytes: 20000000`.
18. **Storage Non-Owner / Executable Upload**: Non-owner upload or owner uploading `text/html` / `image/svg+xml` / `> 10 MB` file to Firebase Storage.
