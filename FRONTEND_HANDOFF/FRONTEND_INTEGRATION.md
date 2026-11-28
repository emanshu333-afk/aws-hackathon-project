# Connecting the FairShare frontend to the backend

## Integration checkpoint · 2026-11-29

Backend source foundation is commit `749a1f7` on `backend/foundation`. This integration checkpoint updates instructions and provider evidence. Existing endpoints and response fields keep their contracts.

On Emanshu's machine, older servers occupy 5000 and 5001. The reviewed release is running at **http://localhost:5187**, API **http://localhost:5187/api/v1**, Swagger **http://localhost:5187/docs**. Use `/ready` and `/api/v1` to verify the listener before integration. The API entry should identify FairShare. The reviewed catalogue returned 14 published schemes.

### Two terminals on the same machine

Backend terminal, from the repository root in PowerShell:

```powershell
cd backend
npm ci
npm run db:generate
npm run db:migrate
$env:PORT = "5187"
npm start
```

An existing backend environment is required. For a fresh clone, create `.env` from the example only when it is absent, configure a local PostgreSQL database and generate independent local signing, hashing and encryption secrets. A teammate should use their own backend environment. Never replace an existing encryption key for an existing database.

Frontend terminal, from Sparsh's frontend project directory:

```powershell
npm ci
$env:VITE_API_BASE_URL = "http://localhost:5187/api/v1"
npm run dev -- --host localhost --port 5173 --strictPort
```

Those frontend flags assume a Vite project with a dev script and package-lock.json. With no lockfile, use npm install. The product frontend source is outside this backend checkout, so confirm the actual framework and script in its package.json. The frontend must read VITE_API_BASE_URL in its API client.

Open **http://localhost:5173**. Backend CORS_ORIGINS must contain exactly that origin. The current configured value is `http://localhost:5173`. Use localhost consistently in browser URLs so the Strict refresh cookie remains same-site. For the handoff helper use `createFairShareClient({baseUrl:"http://localhost:5187"})`, since that helper appends /api/v1 itself. Plain fetch uses the complete API base above and credentials: include.

On separate computers, localhost refers to each person's own machine. Sparsh can clone the backend and run it alongside the frontend with an independent local database. A shared hosted backend requires an agreed HTTPS URL, frontend origin and cookie-domain setup.

### Verified browser behavior and provider status

A real Chrome page served from localhost:5173 registered a disposable user, fetched the dashboard, received a grounded deterministic assistant answer, refreshed the HttpOnly cookie and logged out against localhost:5187. The synthetic account was removed. This exercises browser integration mechanics, while Sparsh's actual screens still require acceptance.

Gemini `gemini-4-hydrogen` was present in the authenticated model inventory and returned a grounded answer in 4,068 ms. Groq `openai/gpt-oss-20b` returned a grounded answer in 535 ms. Both checks used isolated uncached clients and one provider call each. Provider keys belong exclusively in the backend environment. Deterministic answers work through the same endpoint during provider outages.

Check login/refresh, profile editing, dashboard, a scheme detail and assistant response in the actual product frontend. Render the supplied source citations and uncertainty states. The full backend regression baseline is 224 passing tests and ESLint clean.

The remaining sections describe the default port 5000 setup. Substitute 5187 for this machine's integration listener.


Audience: the frontend developer building the FairShare product UI. Everything here matches the backend on branch `backend/foundation`; the client in `examples/fairshare-api.js` is tested against it on every `npm test`.

## 1. Run the backend locally

Requirements: Node.js 22.13+ or 24 (developed on 24.19), PostgreSQL (developed on 18), npm.

```powershell
git clone https://github.com/emanshu333-afk/tech4society.git
cd tech4society/backend
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env } # configure your own local database and secrets
npx prisma generate
npm run db:migrate              # applies migrations 0001–0006
npm run dev                     # http://localhost:5000  (Swagger UI: http://localhost:5000/docs in development)
```

Fill `.env` (placeholders shown; generate your own secrets locally):

| Variable | What to put |
|---|---|
| `DATABASE_URL` | `postgresql://app:<your local password>@127.0.0.1:5432/tech4society` |
| `JWT_SECRET`, `HASH_PEPPER` | any random string ≥ 32 characters |
| `FIELD_ENCRYPTION_KEY` | 32 random bytes, base64: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `CORS_ORIGINS` | **your frontend origin(s)**, exact, comma-separated, e.g. `http://localhost:5173` |
| `GEMINI_API_KEY` | optional — leave blank; everything works without AI (the assistant uses verified answers) |
| `PORT` | default 5000 |

Check it works: `GET http://localhost:5000/api/v1` → API entry JSON; `GET http://localhost:5000/ready` → `{status:"ready"}`.

Ports: main API **5000** (`npm run dev`); System Lab server **5050** (`npm run lab`, override with `LAB_PORT`). If 5000 is busy, set `PORT=5001` in `.env`.

Frontend env (Vite example, `backend/.env.frontend.example`): `VITE_API_BASE_URL=http://localhost:5000/api/v1`. The client takes the server root: `createFairShareClient({ baseUrl: "http://localhost:5000" })`.

## 2. CORS and cookies

- The backend accepts browser requests only from origins listed in `CORS_ORIGINS` (exact match, e.g. `http://localhost:5173` — no trailing slash). Others get 403.
- Allowed request headers: `Authorization`, `Content-Type`, `X-Requested-With`, `Idempotency-Key`. Exposed: `X-Request-Id`.
- Login/register/refresh set an **httpOnly** refresh cookie (`SameSite=Strict`, path `/api/v1/auth`, `Secure` in production). Send `credentials: "include"` on every request (the client does). `localhost:5173` → `localhost:5000` is same-site, so it works locally. **In production the frontend and API must share the same registrable domain** (e.g. `app.fairshare.in` and `api.fairshare.in`) and use HTTPS, or the refresh cookie will not be sent.

## 3. Authentication flow

1. `api.auth.register({name,email,password})` or `api.auth.login({email,password})` → the client stores the **access token in memory** (15 minutes). Do not put it in localStorage.
2. All `/me/*` calls send `Authorization: Bearer <token>`.
3. On a 401 the client calls `POST /auth/refresh` once (cookie) and retries. If refresh fails → show the login page.
4. On app start (page reload) call `api.auth.refresh()`; success = still signed in.
5. `api.auth.logout()` deletes the session and cookie.
6. Every `POST /auth/*` needs `X-Requested-With: tech4society` — the client always sends it.

## 4. Response handling

- Methods return the `data` field. Errors throw `FairShareApiError { status, code, message, errors[], requestId }`.
- Show `errors[].message` next to the matching `field` (e.g. `facts.dateOfBirth`).
- Show `requestId` in error toasts ("Reference: …") — it matches the server log.
- 402 = optional upgrade prompt (never block free features). 429 = "Please wait a moment".

## 5. Building the profile form

`GET /meta` returns `fields`: for each fact its `type` (`date|enum|boolean|number|string|list`), `label`, `question`, `values` (enum options) and `correctable`. Render questions from it — do not hardcode. Send only answered facts with `PATCH /me/profile { facts }`; send `null` to clear an answer ("I don't know"). Never require every field: missing answers produce **"needs more information"**, never "not eligible". Use `GET /me/profile/questions` to ask the most useful next questions first.

When `PATCH /me/profile` returns `popup: true`, show the newly eligible schemes in `newlyEligible[]` (also available from `GET /me/notifications/popup`).

## 6. Displaying each feature correctly

### Eligibility (`/me/dashboard`, `/me/eligibility/{id}`)
- Main list = `dashboard.eligible` (confirmed). Show `eligibleToConfirm` separately with its `note` ("some official conditions are not modelled — confirm with the office").
- Rule detail: one row per `rules[]` item — PASS ✓ / FAIL ✗ / UNKNOWN ? with `label`, and show `citation.quote` with a link to `citation.url` ("Official source").
- **Application window is separate from eligibility**: `application.windowStatus` `OPEN|CLOSED|UNKNOWN`. When `UNKNOWN`, say "We have no verified information that applications are open — check the official site". Never show UNKNOWN as open.
- Always show the `disclaimer` (final approval is the government office's decision). Show `lastVerifiedAt` and `sourceUrl`.

### Scam checker (`POST /tools/scam-check`, public, free)
- Badge from `result`: `CHECKED_CLAIMS_SUPPORTED` (green, "claims match official evidence"), `UNVERIFIED` (grey, "could not verify — use official channels"), `SUSPICIOUS` (red), `CONTRADICTED` (red, "contradicts official information").
- Show `schemeMatch` separately ("mentions a real scheme" ≠ "message is genuine"). `UNVERIFIED_SCHEME` means not in our catalogue — **never display it as "fake"**.
- List `riskIndicators` in plain language (CREDENTIAL_DISCLOSURE = asks for OTP/PIN; ADVANCE_PAYMENT = asks for a fee; SUSPICIOUS_LINK; URGENT_THREAT…), `links[].reasons`, and `safeActions`. The message is not stored (`stored:false`).

### Conflicts (`/me/conflicts`, free)
- `CONFIRMED_CONFLICT`: show the scheme, `explanation`, the official quote (`restriction.citation.quote`) and **always** `withdrawalAdvice`.
- `POTENTIAL_CONFLICT`: show `clarification` and any `questions` to answer.
- Pairwise `UNKNOWN` means "no official statement" — never show it as "compatible".

### Document plan (`/me/pathfinder`, `/me/documents/checklist`)
- Show `plan[]` as ordered steps (`title`, `reason`, `cost`, `visits`); totals from `totals` (use `costNote` text when some costs are unknown). `remaining[]` = applications that cannot be made ready and why. `cycles[]` = circular requirements (show a warning). `graph.nodes/edges` can be drawn as a layered graph (steps → documents → applications); `backend/public/lab/app.js` has a working SVG renderer (`graph()`).

### Portfolio (`/me/portfolio`)
- Table of `entries[]`: name, `benefitStatus` (USER_REPORTED_APPROVED / USER_REPORTED_HELD / APPLIED_PENDING / BLOCKED_BY_EXISTING_ENROLMENT / POTENTIAL / POTENTIAL_TO_CONFIRM / NOT_YET_DETERMINED), `benefit.kind`, first `nextActions[]` text.
- Totals: each group separately (`userReported`, `pendingApplications`, `potentialConfirmed`, `potentialToConfirm`). When `certain` is false show "₹min–₹max (combinability not stated officially)". **Never add groups together**; list `notAddedToTotals` (insurance cover, loans, in-kind) with their reason; mention `crossGroupOverlaps` if present.
- Free plan: `recommendation.locked === true` → show a preview card explaining the optimizer with an optional upgrade button. Plus: show `recommendation.selected` and `excluded[]` with reasons.
- Plus report: `api.me.downloadPortfolioReport()` returns a Blob → save as `fairshare-benefit-report.md`.

### Family (`/me/family/*`)
- Add-member form: relationship, optional nickname (no full name needed), date of birth, and a **consent checkbox** — adults send `consent:{memberConsented:true}`, children `consent:{guardianConfirmed:true}`. Children accept only child-relevant facts (422 `MINOR_FIELD_NOT_ALLOWED` lists the rejected fields).
- `limit` from `GET /me/family` (Free 1, Plus 6); 402 `PLAN_LIMIT` → upgrade prompt.
- Member eligibility shows `subject.inheritedFields` ("Using your household's state and BPL status").
- Assistant questions about a member: `api.me.assistant.chat({ message, memberId })`.

### Notifications
- Badge: `GET /me/notifications/unread-count` (poll every 60 s or on focus). Panel: `GET /me/notifications?limit=20`. Popup: `GET /me/notifications/popup` after login and after profile saves. Settings page: `GET/PUT /me/notification-preferences` (hide the toggle when `canDisable` is false).

### Assistant
- Render `answer` as plain text (it contains line breaks), then numbered `citations` with links.
- Label by `mode`: `verified_template` → "FairShare engine (no AI)"; `ai` → "AI explanation, checked against official text"; `verified_template_plan_limit` → show `note` ("today's AI explanations are used; verified answers stay free") plus an optional upgrade link; `fallback` → "AI unavailable — verified answer".
- Update the quota meter from `quota` when present. Reuse the same `idempotencyKey` if you retry a failed request.

## 7. Free vs Plus, quota and payments

- Plans and prices come from `GET /billing/plans` (`plans[].prices[]` for monthly/yearly). **Never hardcode prices.** Show `alwaysFree[]` and the `pricingNote` (prices are experimental).
- Current plan + usage: `GET /me/billing` (`planId`, `entitlements`, `subscription {status, interval, currentPeriodEnd, cancelAtPeriodEnd}`, `usage.features.aiAssistant {used, limit, remaining}`, `usage.resetsAt`).
- Gate UI with `entitlements` (`advancedPortfolio`, `householdPlanning`, `reportExport`, `familyMembers`, `aiAssistantDaily`) — but the backend enforces everything anyway (402).
- **Checkout flow (sandbox):**
  1. `const { order, sandbox, governmentFeesNote } = await api.me.billing.checkout({ planId: "plus", interval })` — order is `PENDING`; show `sandbox.label` and `governmentFeesNote`.
  2. Sandbox only: buttons "Simulate successful payment" / "Simulate failed payment" → `api.me.billing.sandboxComplete(order.id, "success"|"failure")`.
  3. Refresh `api.me.billing.status()`; show success only when `planId === "plus"`. On failure show "Payment failed — try again" (new checkout).
  4. **Never** switch the UI to Plus based on the checkout response or a redirect — only on `status()`.
  5. Hide the simulate buttons when `GET /meta` → `billing.sandbox` is false.
- Cancel/resume: `api.me.billing.cancel()` (Plus remains until `currentPeriodEnd`), `api.me.billing.resume()`. History: `api.me.billing.history()`.
- Wording: "FairShare Plus is optional. Government schemes, eligibility checks, official links and scam protection are free."

## 8. System Lab (demo / judging only)

`npm run lab` → `http://127.0.0.1:5050/lab/`. Needs an admin account: `$env:ADMIN_EMAIL="you@example.test"; $env:ADMIN_PASSWORD="<12+ chars>"; npm run admin:create` (in `backend/`). Features: 73 one-click backend scenarios, Run All, Reset, plus a citizen and pricing console. It is a reference client — the same API calls the product frontend needs live in `lab-console-reference/app.js`. Never link to it from the product UI and never rely on `/api/v1/lab/*` (they do not exist in production).

## 9. Step-by-step integration order (suggested)

1. Copy `examples/fairshare-api.js` into the frontend (`src/lib/`). Create one client instance.
2. Auth pages (register/login/logout, refresh on load).
3. Profile/onboarding from `/meta` fields; popup handling.
4. Dashboard + scheme browse/detail (public `/schemes` works signed out).
5. Eligibility detail with citations; document checklist and plan.
6. Scam checker (works signed out).
7. Conflicts + portfolio (+ locked Plus preview).
8. Family pages.
9. Notifications bell, panel, settings.
10. Assistant with quota meter.
11. Pricing → checkout → subscription settings.
Check each step against `examples/responses/*.json` (real responses) and `PAGES_AND_API_MAP.md`.

Postman/Insomnia: import `postman/FairShare.postman_collection.json` (variables `baseUrl`, `accessToken`) or `openapi/openapi.json`.
