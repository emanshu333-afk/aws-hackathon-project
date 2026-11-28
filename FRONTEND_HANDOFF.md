> **Superseded:** the complete frontend handoff now lives in [FRONTEND_HANDOFF/](FRONTEND_HANDOFF/README.md) (integration guide, API reference, tested client, example responses, Postman, OpenAPI).

The 2026-11-29 release adds clarification prompts, document validity, renewal guidance and secondary-provider model identifiers. Sparsh’s integration notes and null semantics are in [the handoff API reference](FRONTEND_HANDOFF/API.md). The existing API routes and envelope are compatible. The shipped browser test covers the System Lab.


# Frontend handoff

Written for the frontend developer(s). There is **no frontend in this repository yet**; everything below is ready to connect to. Full endpoint shapes are in [API.md](API.md); the auth/refresh client pattern is in [backend/docs/FRONTEND_HANDOFF.md](backend/docs/FRONTEND_HANDOFF.md) (unchanged and still valid).

## Setup

1. The verified local server is running at http://127.0.0.1:5002. Swagger is at http://127.0.0.1:5002/docs/. Ports 5000 and 5001 are earlier processes.
2. Set `VITE_API_BASE_URL=http://localhost:5002/api/v1` in the frontend's `.env.local`, and make sure the backend's `CORS_ORIGINS` contains the exact frontend origin (default `http://localhost:5173`).
3. Keep the access token in memory. Send `credentials: "include"`, and send `X-Requested-With: tech4society` on `/auth/*` POSTs.

## Screens → endpoints

| Screen / component | Calls | Notes |
|---|---|---|
| App boot | `GET /meta` | Languages, feature flags, integration status, profile field catalog (labels, questions, enum values) — build forms from it |
| Sign up / login | `/auth/register`, `/auth/login`, `/auth/refresh` | Foundation contract |
| First login: onboarding tour | `GET /me/onboarding?lang=hi` | Show when `show` is true. Each step has `target`/`route` to highlight. When finished, `POST /me/onboarding/complete {}` |
| Language picker | `PATCH /me/profile {facts:{},language:"hi"}` · `POST /me/translate` for UI strings | Translations fall back to English (`translated:false`) |
| Profile questionnaire | `GET /me/profile`, `GET /me/profile/questions`, `PATCH /me/profile` | Ask the questions in the order returned. `null` = "I don't know / clear". After each PATCH, check `popup` |
| **Dashboard** | `GET /me/dashboard` + `GET /me/notifications/popup` | Sections: `eligible` (main), `needsMoreInformation`, `correctableBlockers`, `comingSoon`, `recentlyUnlocked`, `saved`, `applications`, `topActions`, `nextQuestions`. Show `relevance.note`, never a "% chance" |
| **Eligibility popup** | `GET /me/notifications/popup` → `POST /me/notifications/{id}/read` | Triggered when `PATCH /me/profile` returns `popup:true` or on dashboard load. Text: title + body (includes the "final approval by office" note) |
| Scheme card → detail | `GET /schemes/{id}` + `GET /me/eligibility/{id}` | Show each rule with ✔/✘/? from `result`, the plain `label`, and an expandable **official quote + source link**. Show `lastVerifiedAt`, `verification.sourceStatus`, `disclaimer`, `caveats` |
| "Check for updates" button | `POST /schemes/{id}/freshness` | Show `message`; if `warn`, use a yellow banner ("Official page updated on [date]. Verify before applying."). Badge `dataOrigin` LIVE/CACHED |
| Action plan / barriers | `GET /me/barriers` | `actionPlan[]` ordered by priority: label, "blocks N schemes", resolution steps + official links, **HYPOTHETICAL** badge with `wouldBecomeEligible`. Show `nonCorrectableNote` |
| What-if | `POST /me/eligibility/{id}/simulate` | Always show the `label` ("HYPOTHETICAL…"). 422 `NOT_CORRECTABLE` means the change cannot be simulated |
| Combine benefits | `GET /me/compatibility[?schemes=a,b]` | Colour codes: COMPATIBLE green, CONDITIONAL amber (show `reason`), CONFLICTING red, UNKNOWN grey with "confirm with office". Show `recommendedCombination.note` |
| Documents | `GET /me/documents/checklist`, `POST /me/documents/declare`, `POST /me/documents/upload` (multipart), `POST /me/documents/extractions/{id}/confirm` | Upload flow: consent checkbox for AI reading → show extracted `fields`, `warnings`, `inconsistencies`, `disclaimer` → let the user tick which `suggestions` to apply → confirm |
| Applications tracker | `GET/POST /me/applications`, `PATCH /me/applications/{id}` | Statuses: PLANNING, DOCUMENTS_READY, SUBMITTED, APPROVED, REJECTED, WITHDRAWN |
| Saved | `PUT/DELETE /me/saved/{id}`, `GET /me/saved` | |
| Chatbot | `POST /me/assistant/chat` | Render `answer` as text (not HTML). Make `[n]` markers link to the URL of the citation whose `n` matches. If `navigateTo`, show a button to that route. If `askField`, show an inline input for that field. If `mode:"fallback"`, show the `note`. If `grounded:false`, show `groundingNote` |
| "Check for someone else" | `POST /eligibility/check` (no login) | Nothing stored; only eligible + needs-info schemes are returned |
| Notifications | `GET /me/notifications`, `POST /me/notifications/read-all` | |
| Admin console | `/admin/*` | Review queue → version detail (quote check, diff vs active) → approve/reject; run ingestion; health |
| Privacy settings | `DELETE /me/profile` | "Delete citizen profile and related records"; the sign-in account remains |

## UI rules that keep the product honest

- Never present eligibility as a guarantee. Show `disclaimer`.
- Every scheme view shows the **source link** and the **last verified** date.
- If a scheme's `sourceStatus` is `REVIEW_REQUIRED`, show a warning on the card.
- Label anything hypothetical clearly, and show data origin (LIVE/CACHED) where the API returns it.
- Render all API text as plain text (no `innerHTML`).

## Current integration details

Use the [continuation contracts and synthetic requests](API.md#continuation-contracts) for scam cards, decision receipts, documents, the optimizer and admin review. A public scam check needs only JSON and no token. An unrecognized message should lead to the independent-channel advice. Render citations as text and link only catalog evidence. Dates can be null.

Treat applicationOpen as a three-state field. Show “Availability unknown” for null. Keep eligibleToConfirm and staleReview separate from confirmed rule matches. Hindi and Punjabi frames are awaiting native review. Use /me/onboarding for the offline tour; /me/assistant/tour retains its earlier translation-provider behavior.

For a second laptop, keep the backend bound to loopback. Open an SSH tunnel over private Wi-Fi if SSH access is already authorized: `ssh -N -L 5002:127.0.0.1:5002 USER@BACKEND_PRIVATE_IP` from the frontend laptop. The backend then appears at localhost:5002 on that laptop and the browser can use localhost for both Vite and API. Allow the actual Vite origin in CORS_ORIGINS. An alternative for an explicitly authorized LAN demo is to bind HOST to the backend laptop's private Wi-Fi IP, allow port 5002 only on the private network and use Vite's /api proxy with that IP as the target. The checked server is loopback-only. A second physical laptop has not been tested.
