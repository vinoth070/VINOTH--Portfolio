# Vinoth 3D Portfolio — Firebase Backend & Vercel Deployment Guide

This project is a Vite + React + TypeScript + Tailwind CSS portfolio featuring:
- Interactive 59-frame Living Portrait, Services, and Project showcases
- Persistent Color Palette Switcher (`Studio Light`, `Dark Mode`, `Ocean Blue`, `Warm Sunset`) saved in `localStorage`
- Secure Owner Edit Mode (on-page click-to-edit + responsive drag/resize visual layout editor + `/admin` Full Studio)
- Shared **Cloud Firestore** source of truth for global publishing without Vercel redeployments
- **Firebase Authentication** (Google & Email/Password — single owner, zero public registration, zero hardcoded passwords)
- **Firebase Storage** uploads for profile photos, project galleries, 59-frame living portrait assets, and downloadable resume PDFs

---

## 1. Architecture Overview

| Layer | Implementation |
| --- | --- |
| Public Read Path | Real-time Firestore listener (`onSnapshot`) on `/portfolio_public/published` with safe fallback to built-in defaults |
| Owner Authentication | Firebase Authentication (`signInWithPopup` Google + `signInWithEmailAndPassword`), verified server-side against `firestore.rules` |
| Private Cloud Drafts | `/portfolio_private/draft` — owner-only read/write, never readable by visitors |
| Global Publishing | Transactional commit to `/portfolio_public/published` with optimistic concurrency (`revision`) + conflict UI |
| Media Hosting | Firebase Storage under `/portfolio/{profile,projects,portrait,resume}/...` with MIME & 10 MB rules |
| Theme Switcher | `Studio Light`, `Dark Mode`, `Ocean Blue`, `Warm Sunset` persisted in `localStorage` (`vinoth_portfolio_theme_v1`) |

---

## 2. Firebase Console Setup (Your Private Configuration)

Never hardcode secrets or paste credentials into source code. Configure your Firebase project privately:

### A. Authentication
1. Open **Firebase Console -> Authentication -> Sign-in method**.
2. Enable **Google** and/or **Email/Password** (do **not** enable public registration UI; only create your own owner account under **Users -> Add user**).
3. Ensure your owner account email is verified (`email_verified == true` is required by both `firestore.rules` and `storage.rules`).
4. Under **Authentication -> Settings -> Authorized domains**, add:
   - `localhost`
   - `YOUR_APP.vercel.app`
   - Your custom domain (if any)

### B. Owner Identity Authorization
Owner-only writes are enforced server-side in `firestore.rules` and `storage.rules` (client `isAdmin` flags are never trusted). You can bind your owner account using any of these three server-side mechanisms:
1. **Recommended (UID allowlist document)**: In Firestore Console, create `/admins/YOUR_OWNER_UID` with `{ "role": "owner" }` (client writes to `/admins` are permanently blocked).
2. **Owner Config document**: In Firestore Console, create `/portfolio_config/owner` with `{ "ownerUid": "YOUR_OWNER_UID" }` (client reads and writes are permanently blocked).
3. **Verified owner email**: Update the verified owner email in `firestore.rules` and `storage.rules` and redeploy rules.

> Note for `storage.rules`: If you use a named Firestore database instead of `(default)`, update the `firestore.exists(...)` path in `storage.rules` or rely on the verified email / UID rule before running `firebase deploy --only storage`.

### C. Deploy Security Rules
```bash
firebase login
firebase use YOUR_FIREBASE_PROJECT_ID
firebase deploy --only firestore:rules,storage
```

### D. Optional Firebase App Check
If you want extra abuse protection on public reads and uploads, register a reCAPTCHA v3 / Enterprise site key in **Firebase Console -> App Check**, integrate `initializeAppCheck` once ready, and keep enforcement in **Monitor** mode until verified on your Vercel domain.

---

## 3. Vercel Deployment & Environment Variables

### Variable Classification
- **Public client-side variables** (prefixed with `VITE_`, safe in browser bundle — enforced by Firebase Rules):
  - `VITE_FIREBASE_API_KEY`
  - `VITE_FIREBASE_AUTH_DOMAIN`
  - `VITE_FIREBASE_PROJECT_ID`
  - `VITE_FIREBASE_STORAGE_BUCKET`
  - `VITE_FIREBASE_MESSAGING_SENDER_ID`
  - `VITE_FIREBASE_APP_ID`
  - `VITE_FIREBASE_DATABASE_ID` *(optional — set only if using a named Firestore database)*
  - `VITE_OWNER_UID` *(optional UI-level guard; real authorization is enforced by Firebase rules)*
- **Server-only secrets**: None required for this client-SDK + Firebase Security Rules architecture. Never put Firebase Admin SDK JSON or private keys in `VITE_*` variables.

### Steps in Vercel Dashboard
1. Import the repository in Vercel (Framework Preset: **Vite**, Build Command: `npm run build`, Output Directory: `dist`).
2. Add the `VITE_FIREBASE_*` environment variables under **Project Settings -> Environment Variables** for **Production**, **Preview**, and **Development** (use a separate dev Firebase project for Preview/Development if desired).
3. Deploy. `vercel.json` handles SPA routing for `/` and `/admin` plus security headers.
4. Once deployed, ordinary portfolio content, layout, and media edits published from **Owner Edit** or `/admin` go live globally in Firestore without triggering a new Vercel deployment.

---

## 4. Verification & Testing

```bash
# Type check & production bundle
npm run lint
npm run build

# Static ESLint check on Firestore security rules
npm run lint:rules

# Unit & static security tests
npm test

# Full Firebase Emulator security rules tests (requires Java 17+ & Firebase CLI)
firebase emulators:exec --only firestore,storage "npm run test:rules"
```
