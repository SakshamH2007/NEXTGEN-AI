# NEXTGEN AI — Engineering Plan

Status date: 2026-12-11
Mission: Make NEXTGEN AI a professional, honest, secure AI tool on a ₹0 budget where every feature either works for real or reports its exact true status.

---

## Phase 1: Audit and Security — DONE

### Completed in Phase 1
1. **Full Server Route Audit (`server.ts`, `WS /ws/live`)**:
   - Mapped every HTTP route (18 routes) and `WS /ws/live` for model invocation, auth enforcement, key exposure, request bounds, and error/log hygiene.
2. **Server-Side Firebase ID Token Verification (`server/middleware/firebaseAuth.ts`)**:
   - Implemented zero-dependency RS256 verification against Google `securetoken` public x509 certificates for project `gen-lang-client-0759607156`.
   - Protected every model-calling endpoint (`POST /api/chat`, `POST /api/chat/stream`, `POST /api/titles/generate`, `POST /api/canvas/assist`, `POST /api/study/generate`, `POST /api/models/verify`, `POST /api/media/image`, `POST /api/media/music`, `POST /api/media/video`, `POST /api/audio/transcribe`, and `POST /api/files/analyze`) with `requireFirebaseAuth` before resolving server keys.
   - Protected `WS /ws/live` with per-IP upgrade rate limiting and an initial 5-second JSON auth handshake verifying the Firebase ID token instead of passing tokens in URL query parameters.
   - Removed passive unauthenticated `generateContent` probing from `GET /api/models` (`geminiAdapter.ts`) and unauthenticated `ai.models.list()` probes from `GET /api/studio/health`.
3. **Request Validation, 32 KB Caps, 60s Timeouts & Safe Errors (`server/middleware/requestValidation.ts`)**:
   - Enforced `32 KB` JSON limit on text routes and a strict `32 KB` non-image text budget on `/api/chat` and `/api/chat/stream`.
   - Added `.strict()` schemas rejecting unknown fields, capped chat history to `24` messages (`<= 12,000` chars each) and `systemPrompt` (`<= 4,000` chars).
   - Attached `60s` `AbortController` timeouts with upstream abort and mapped timeouts/provider errors cleanly without stack traces or raw JSON.
4. **Demo Sign-In Isolation & Greeting Privacy (`AuthContext.tsx`, `guestMode.ts`, `SignInGate.tsx`, `ProfilePage.tsx`, `App.tsx`, `ChatPage.tsx`, `AppShell.tsx`, `HowToUsePage.tsx`)**:
   - Separated unverified local demo sign-in (`gateUser`) from real Firebase Google authentication (`user`) so demo sign-in never unlocks protected UI routes, cloud sync, or AI model calls.
   - Verified display names/initials/greetings never derive from email addresses anywhere.
   - Omitted email/displayName from `handleFirestoreError` logs in `src/lib/firebase.ts`.
5. **Server Rate & Daily Quota Tracking (`server/middleware/sessionAndRateLimit.ts`)**:
   - Added `trust proxy = 1` and per-UID/per-IP sliding-window and daily model quota limiting in server memory; preserved and labeled browser `guestMode.ts` limits as bypassable UI hints.

### Security & Console Items Requiring Manual Owner Action (Not Done on Cloud Console)
- **Google Maps Key (`VITE_GOOGLE_MAPS_API_KEY` / `/api/maps/config`)**: Apply HTTP referrer restrictions (`https://your-domain/*`, localhost preview origin) and API restrictions (`Maps JavaScript API`, `Places API`) in Google Cloud Console.
- **Firebase Authentication (`firebase-applet-config.json`)**: Verify Authorized Domains in Firebase Console -> Authentication -> Settings include only your production domain and preview origin; ensure Email/Password provider remains disabled if unused.
- **Firestore Security Rules (`firestore.rules`)**: Note `isValidTheme` in `firestore.rules` still lists legacy theme IDs (`midnight-aurora`, `pure-light`, etc.) rather than `sunrise` / `light`; update & deploy `firestore.rules` if signed-in theme writes hit permission errors.

---

## Upcoming Phases (Pending Approval — Wait for `"next phase."`)
- **Phase 2 — Verified Free Model Catalog & ₹0 Budget Guardrails**: Audit every model ID in `src/config/models.ts` against Google's current Gemini API pricing/rate-limit docs, confirm/replace `gemini-4-hydrogen` default if unverified, disable unverified/paid models cleanly.
- **Phase 3 — Original Logo Integrity, Honest Connection Status & Real Error States**: Audit every asset/SVG/component to replace any non-original triangle icon with the original NEXTGEN logo artwork unchanged; align connectivity & starting-page animations/visibility cleanly across devices.
- **Phase 4 — End-to-End Verification & Polish**: Final regression pass, screenshot verification, and release readiness review.
