# Frontend handoff

Written for the frontend developer(s). There is **no frontend in this repository yet**; everything below is ready to connect to. Full endpoint shapes are in [API.md](API.md); the auth/refresh client pattern is in [backend/docs/FRONTEND_HANDOFF.md](backend/docs/FRONTEND_HANDOFF.md) (unchanged and still valid).

## Setup

1. Start the backend: `cd backend && npm run dev` (http://localhost:5000). Swagger: http://localhost:5000/docs/
2. Set `VITE_API_BASE_URL=http://localhost:5000/api/v1` in the frontend's `.env.local`, and make sure the backend's `CORS_ORIGINS` contains the exact frontend origin (default `http://localhost:5173`).
3. Keep the access token in memory. Send `credentials: "include"`, and send `X-Requested-With: tech4society` on `/auth/*` POSTs.

## Screens → endpoints

| Screen / component | Calls | Notes |
|---|---|---|
| App boot | `GET /meta` | Languages, feature flags, integration status, profile field catalog (labels, questions, enum values) — build forms from it |
| Sign up / login | `/auth/register`, `/auth/login`, `/auth/refresh` | Foundation contract |
| First login: onboarding tour | `GET /me/assistant/tour?lang=xx` | Show when `show` is true. Each step has `target`/`route` to highlight. When finished, `PATCH /me/profile {facts:{},onboardingCompleted:true}` |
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
| Chatbot | `POST /me/assistant/chat` | Render `answer` as text (not HTML). Make `[n]` markers link to `citations[n].url`. If `navigateTo`, show a button to that route. If `askField`, show an inline input for that field. If `mode:"fallback"`, show the `note`. If `grounded:false`, show `groundingNote` |
| "Check for someone else" | `POST /eligibility/check` (no login) | Nothing stored; only eligible + needs-info schemes are returned |
| Notifications | `GET /me/notifications`, `POST /me/notifications/read-all` | |
| Admin console | `/admin/*` | Review queue → version detail (quote check, diff vs active) → approve/reject; run ingestion; health |
| Privacy settings | `DELETE /me/profile` | "Delete all my data" |

## UI rules that keep the product honest

- Never present eligibility as a guarantee. Show `disclaimer`.
- Every scheme view shows the **source link** and the **last verified** date.
- If a scheme's `sourceStatus` is `REVIEW_REQUIRED`, show a warning on the card.
- Label anything hypothetical clearly, and show data origin (LIVE/CACHED) where the API returns it.
- Render all API text as plain text (no `innerHTML`).
