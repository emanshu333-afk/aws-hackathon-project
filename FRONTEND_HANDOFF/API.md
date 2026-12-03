# FairShare API reference (for the product frontend)

## Current document/privacy behavior (2026-12-03)

Document processing is local-only. The legacy `consentToAi` field cannot enable outbound document processing. Searchable PDFs work; unreadable scans/images require a searchable PDF until local OCR exists. Confirmation cannot change the checked type; rejected replacements preserve existing proofs. Retention is enforced on new preview/file access and database-aware cleanup. Local encryption is AES-256-GCM; S3 uses server-side AES256. Existing S3 signed URLs remain bearer links until their short TTL ends. This supersedes historical descriptions of Gemini document vision below. Current checks: backend 364, frontend 44, lint/build pass; 14 live citation sources and 98 quotes checked with none missing. AWS/S3 deployment and live provider availability remain unverified in this pass.


## RC contract additions · 2026-11-29

Paths here are relative to /api/v1. Existing routes, authentication and response envelopes are preserved.

| Surface | Display behavior |
|---|---|
| GET, PUT and PATCH /me/profile, dashboard and individual evaluations | Optional `clarifications[]` entries carry `code`, `fields[]` and a citizen-facing `question`. Link the question to those inputs. The stored conflicting answers remain editable. |
| GET /me/profile | `documentValidity[]` contains `docType`, nullable `expiresOn` and `daysRemaining`, and `status` (VALID, EXPIRING_SOON, EXPIRED, UNKNOWN). The effective profile excludes known-expired proof. Self-declared documents without confirmed expiry can have no row. |
| GET or POST /me/pathfinder | Render `renewals[]` with issuer, officialLinks, statusDetail, missingPrerequisites and evidence. A null prerequisite list means confirmation is required. An empty list on an approved rule means all cited prerequisites are satisfied. Actual renewal is an issuer operation. |
| Scam analysis and eligibility | Deadline claims carry the existing supported/contradicted/unverified outcomes. Treat a closed application window independently from policy eligibility. Unknown compatibility calls for confirmation. |
| Assistant | Keep reading mode, fallbackReason and timings.model. A secondary model identifier can start with `groq/`. Allow the server’s configured chat deadline plus transport overhead. Reuse the same Idempotency-Key for retries of the same submitted message. Concurrent retries share a response on one server. A fallback can contain cited benefit text. Lab provider results are simulations. |


Base URL (local): `http://localhost:5000/api/v1` · Version: v1 · Format: JSON (UTF-8).
Every endpoint below is verified against the running backend by `backend/tests/handoff-docs.test.js`; real example responses (synthetic data) are in `examples/responses/`.

## Conventions

**Success envelope** (all JSON endpoints): `{ "success": true, "message": "OK", "data": … }` — the client returns `data`.
**Error envelope**: `{ "success": false, "message": "…", "code": "VALIDATION_ERROR", "errors": [{ "field": "facts.dateOfBirth", "message": "…" }], "requestId": "uuid" }` (see `examples/responses/error-validation.json`).

**Headers**
| Header | When |
|---|---|
| `Content-Type: application/json` | Every request with a JSON body |
| `Authorization: Bearer <accessToken>` | Every **Bearer** endpoint |
| `X-Requested-With: tech4society` | **Required** on every `POST /auth/*` (CSRF guard); harmless elsewhere — send it always |
| `Idempotency-Key: <8–80 chars [A-Za-z0-9_-]>` | Optional on `POST /me/assistant/chat` (replays the first answer, never charges twice) |
| Cookie `t4s_refresh` | Set by the server (httpOnly, `SameSite=Strict`, path `/api/v1/auth`); send with `credentials: "include"` |

**Auth levels:** Public · Bearer (any signed-in user; data is always the caller's own) · Admin (role ADMIN) · Lab (ADMIN **and** demo mode; never in production).

**Ownership:** `/me/*` always means the signed-in user. Another account's ids (family members, applications, notifications, orders, receipts) return **404**, never 403, so existence is not revealed.

**Common error codes**
| HTTP | code | Meaning / frontend action |
|---|---|---|
| 400 | `VALIDATION_ERROR`, `INVALID_JSON` | Show `errors[]` next to fields |
| 401 | `UNAUTHORIZED` | Call `POST /auth/refresh` once, then redirect to login |
| 402 | `PLUS_REQUIRED`, `PLAN_LIMIT` | Show an optional upgrade prompt; free features keep working |
| 403 | `FORBIDDEN` | Missing CSRF header / wrong origin / not admin |
| 404 | `NOT_FOUND` | Missing or not yours |
| 409 | `CONFLICT`, `IDEMPOTENCY_CONFLICT`, `NO_ACTIVE_SUBSCRIPTION`, `NOT_CANCELED` | Explain state conflict |
| 413 / 415 | `BODY_TOO_LARGE`, `FILE_TOO_LARGE`, `UNSUPPORTED_FILE`, `UNSAFE_FILE` | Upload problems |
| 422 | `NOT_CORRECTABLE`, `CONSENT_REQUIRED`, `MINOR_FIELD_NOT_ALLOWED` | Explain the rule |
| 429 | `RATE_LIMITED` | Back off; `RateLimit` header (draft-8) shows the reset |
| 503 | `DATABASE_UNAVAILABLE`, `BILLING_DISABLED`, `BILLING_PROVIDER_NOT_CONFIGURED`, `FEATURE_DISABLED` | Show a temporary-problem message |

**Rate limits** (per user unless noted): global 600/min/IP · auth 20 per 10 min/IP · scam check 30/min/IP · anonymous eligibility check 30/min/IP · freshness 10/min/IP · open data 20/min/IP · chat 15/min · profile PATCH/PUT 60/min · uploads 15 per 10 min · translate 20/min · tour 20/min · onboarding GET 30/min · document plan 30/min · receipts 20/min · checkout 10/min · sandbox completion 20/min · add family member 20/min · household plan 30/min · report 10/min · notification preferences 20/min.

**Lists:** `GET /schemes` returns all published schemes in one response (`items`, `total`, `categories`) — there are 14 today, so no paging. `GET /me/notifications` takes `limit` (1–100, default 50). Other `/me` lists are small and unpaged.

---

## Public

- `GET /api/v1` — API entry: name, version, health/meta links, docs links (development), System Lab link (demo mode only). Example: `root.json`.
- `GET /api/v1/health` — liveness `{status:"up"}`. Also `GET /health` and `GET /ready` (database check, 503 if down) at the server root.
- `GET /api/v1/meta` — languages, profile **field catalog** (type, label, question, enum values, correctable), covered `countries` (only countries with actual coverage), participating `institutions` (banks for bank-enrolled schemes), `states`, feature flags, integrations, `billing {provider, sandbox}`. Build profile forms and location/bank selectors from this. Example: `meta.json`.
- `GET /api/v1/schemes?category=&search=` — published schemes with verification info, application window, benefits, `bankEnrolled`, `worthCheckingReason`, and `worthCheckingNow[]` (omitted/empty when no scheme has a verified closing date or open window). Example: `schemes-list.json`.
- `GET /api/v1/schemes/{id}` — detail: rules with official citations, documents (alternatives, how to get), procedure, compatibility, caveats. Example: `scheme-detail.json`.
- `POST /api/v1/schemes/{id}/freshness` — live re-check of the official page (cached; never changes rules). Body: none.
- `GET /api/v1/schemes/{id}/open-data` — related data.gov.in datasets (may be unavailable without a key).
- `POST /api/v1/eligibility/check` — anonymous check for someone else; nothing stored; ineligible schemes hidden. Body `{ "facts": { …profile fields… } }`. Example: `eligibility-check-anonymous.json`.
- `POST /api/v1/tools/scam-check` — offline fake-scheme/scam analysis, always free. Body `{ "message": "…≤4000 chars", "language": "en|hi|pa", "schemeId"?: "pmsby" }`. Returns `result` (`CHECKED_CLAIMS_SUPPORTED|UNVERIFIED|SUSPICIOUS|CONTRADICTED`), `schemeMatch`, `claims[]`, `links[]`, `riskIndicators[]`, `safeActions[]`, `stored:false`. Example: `scam-check.json`.
- `GET /api/v1/catalog?country=IN|GB&search=&level=CENTRAL|STATE&state=TN&need=&bank=&category=&page=1&pageSize=24&new=true&all=true` — **live government catalogue** synchronised from official registers (`IN`: data.gov.in OGD API, default; `GB`: GOV.UK Content API browse-only pilot). Served from the database (never a live call per page). Returns `items[]` (`eligibility: "VERIFICATION_PENDING"|"VERIFIED_RULES_AVAILABLE"|"BROWSE_ONLY"`, `country`, `sourceUrl`, `sourcePublishedAt`, `discoveredAt`, `application.mode`), `verified[]` (`IN` page 1 only; always `[]` for `GB`), `browseOnly`, `total`, `pages`. India-only `state`/`bank` filters return `400` on `GB`.
- `GET /api/v1/catalog/status` — last successful sync time, last attempt (status/error), `refreshing`, `servedFrom:"DATABASE_CACHE"`, schedule, counts, per-register source status, unconnected sources, and `pilots.GB` health.
- `GET /api/v1/catalog/facets?country=IN|GB` — counts by level, state, category, supported needs, bank channels (`IN` only), and official source notices.
- `GET /api/v1/catalog/{id}` — one discovered entry (`dg_…` or `uk_…`).
- `GET /api/v1/billing/plans` — plans (`free`, `plus` with `prices[]` monthly/yearly), entitlements, `alwaysFree[]`, `pricingNote`. Example: `billing-plans.json`.
- `POST /api/v1/billing/webhooks/{provider}` — **payment provider only** (not called by the frontend). Requires `X-FairShare-Signature`.

## Auth & account

- `POST /api/v1/auth/register` — `{ "name", "email", "password" (12–128) }` → 201 `{ user, accessToken, expiresIn: 900 }` + refresh cookie. Example: `auth-register.json`.
- `POST /api/v1/auth/login` — `{ "email", "password" }` → `{ user, accessToken, expiresIn }` + refresh cookie. 401 on bad credentials.
- `POST /api/v1/auth/refresh` — no body; uses the cookie (rotates it) → `{ accessToken, expiresIn }`.
- `POST /api/v1/auth/logout` — deletes the session and clears the cookie.
- `GET /api/v1/users/me` — `{ id, name, email, role, isActive, createdAt, updatedAt }`. Example: `account.json`.
- `PATCH /api/v1/users/me` — `{ "name" }`.
- `PATCH /api/v1/users/me/password` — `{ "currentPassword", "newPassword" }`; signs out every session.

## Profile & onboarding (Bearer)

- `GET /api/v1/me/profile` — `{ profile, language, onboardingCompletedAt, exists, fields }` (decrypted facts + field catalog).
- `PATCH /api/v1/me/profile` — merge: `{ "facts": {…}, "language"?, "onboardingCompleted"?, "phone"? }`; `null` clears a fact. Returns `{ profile, newlyEligible[], popup }` (show a popup when `popup` is true). Examples: `profile-update.json`, `profile-update-newly-eligible.json`.
- `PUT /api/v1/me/profile` — replace all facts (same body).
- `DELETE /api/v1/me/profile` — erase all citizen data (profile, family, documents, applications, notifications, receipts…); the login account remains.
- `GET /api/v1/me/profile/questions` — next questions ranked by how many schemes they decide. Example: `profile-questions.json`.
- `GET /api/v1/me/onboarding?lang=` — `{ show, completedAt, steps[] }`. Example: `onboarding.json`.
- `POST /api/v1/me/onboarding/complete` · `POST /api/v1/me/onboarding/skip` · `POST /api/v1/me/onboarding/restart` — body `{ "language"? }`.
- `GET /api/v1/me/assistant/tour?lang=` — tour steps (translated when available).
- `POST /api/v1/me/translate` — `{ "texts": ["…"], "language": "hi" }` for UI strings.

## Dashboard, eligibility, barriers (Bearer)

- `GET /api/v1/me/dashboard` — `summary`, `eligible[]` (confirmed), `eligibleToConfirm[]`, `needsMoreInformation[]`, `windowClosed[]`, `staleReview[]`, `notEligible[]`, `correctableBlockers[]`, `comingSoon[]`, `recentlyUnlocked[]`, `saved[]`, `applications[]`, `topActions[]`, `nextQuestions[]`, `disclaimer`. Example: `dashboard.json`.
- `GET /api/v1/me/eligibility` — status for every published scheme. Example: `eligibility-list.json`.
- `GET /api/v1/me/eligibility/{schemeId}` — rule-by-rule result (`rules[]` with `result PASS|FAIL|UNKNOWN`, `reason`, `citation`), `missingInformation[]`, `documentReadiness`, `application {windowStatus OPEN|CLOSED|UNKNOWN, windowOpen true|false|null}`, `assurance`, `disclaimer`. Example: `eligibility-detail.json`.
- `POST /api/v1/me/eligibility/{schemeId}/simulate` — `{ "changes": { "hasBankAccount": true, "documents": ["bank_account_details"] } }`; only correctable facts (else 422 `NOT_CORRECTABLE`). Label as hypothetical. Example: `eligibility-simulate.json`.
- `POST /api/v1/me/eligibility/{schemeId}/receipt` — `{ "referenceDate"?: "2026-11-28", "includeAnswers"?: false }` → decision receipt (201).
- `GET /api/v1/me/receipts` · `GET /api/v1/me/receipts/{id}?includeAnswers=true` — list / reproduce receipts.
- `GET /api/v1/me/barriers` — prioritised action plan, shared blockers, counterfactual unlocks. Example: `barriers.json`.
- `GET /api/v1/me/compatibility?schemes=pmjdy,pmsby` — documented pairwise compatibility (2–15 ids; omit for all eligible). Example: `compatibility.json`.

## Conflicts & portfolio (Bearer)

- `GET /api/v1/me/conflicts` — `enrolmentConflicts[]` (`CONFIRMED_CONFLICT|POTENTIAL_CONFLICT`, official `restriction.citation`, `withdrawalAdvice`), `pairwise[]` (`COMPATIBLE|CONDITIONAL|CONFIRMED_CONFLICT|UNKNOWN`), `prerequisites[]`, `contradictions[]`, `summary`. Example: `conflicts.json`.
- `GET /api/v1/me/portfolio` — `entries[]` (participation, eligibility, `benefitStatus`, `benefit.kind`, next actions), `totals` (ranges `{minInr,maxInr,certain}`; groups never added), `recommendation` (Plus; `{locked:true}` on Free), `conflicts`. Examples: `portfolio-free.json`, `portfolio-plus.json`.
- `POST /api/v1/me/portfolio/compare` — `{ "schemeIds": ["id1","id2"], "existingBenefits"?: [...], "language"?: "en|hi|pa" }` — compare 2–6 schemes using deterministic engine verdicts (`GO_FOR_ONE` / `GO_FOR_ALL` / `GO_FOR_NEITHER` / `CONDITIONAL`) and Gemini explanation backed by official citations.
- `GET /api/v1/me/portfolio/report` — **Plus**: Markdown download (`Content-Disposition: attachment`); 402 on Free.
- `GET /api/v1/me/household/plan` — **Plus**: one plan per household person (never a merged total); 402 `PLUS_REQUIRED` on Free. Example: `household-plan.json`.

## Family (Bearer, owner-scoped)

- `GET /api/v1/me/family` — `{ members[], limit, planId }`. Example: `family-list.json`.
- `POST /api/v1/me/family` — `{ "relationship": "SPOUSE|CHILD|PARENT|GRANDPARENT|SIBLING|GRANDCHILD|OTHER_RELATIVE", "displayName"?, "facts": {…}, "enrolments": [{ "schemeId", "status": "ENROLLED|APPLIED|PLANNING|REJECTED|WITHDRAWN" }], "inheritHousehold": true, "consent": { "memberConsented": true } }` — children need `{ "guardianConfirmed": true }` and accept only child-relevant facts. 201; 402 `PLAN_LIMIT`; 422 `CONSENT_REQUIRED`/`MINOR_FIELD_NOT_ALLOWED`. Example: `family-add.json`.
- `GET /api/v1/me/family/{id}` · `PATCH /api/v1/me/family/{id}` (`{ displayName?, facts?, enrolments?, inheritHousehold? }` → includes `newlyEligible[]`) · `DELETE /api/v1/me/family/{id}`.
- `GET /api/v1/me/family/{id}/eligibility` — results on the member's own facts; `subject.inheritedFields` lists household facts used. Example: `family-member-eligibility.json`.
- `GET /api/v1/me/family/{id}/conflicts` · `GET /api/v1/me/family/{id}/portfolio`.

## Documents & document plan (Bearer)

- `GET /api/v1/me/documents` — held (self-declared), confirmed uploads (`rawFileStored`, `authenticityStatus: "NOT_GOVERNMENT_VERIFIED"`, `fileUnavailableReason`), catalog with how-to-get guidance.
- `GET /api/v1/me/documents/checklist` — documents needed across relevant schemes, alternatives, missing count, `requirementsKnown`, `statusNote` (`"Document requirements unavailable..."` when empty/unknown). Example: `documents-checklist.json`.
- `POST /api/v1/me/documents/declare` — `{ "docType": "ration_card", "held": true }`. Example: `document-declare.json`.
- `POST /api/v1/me/documents/upload` — `multipart/form-data`: `file` (PDF/JPEG/PNG ≤ `uploadMaxMb` from /meta; validates magic bytes, PNG dimensions, `/Encrypt`, active PDF content, slot mismatch), `consentToAi` (`true|false`), `storeFile` (`true|false` for private encrypted storage), `docType`?. Returns extraction + `contentMatchStatus` + `authenticityStatus: "NOT_GOVERNMENT_VERIFIED"`.
- `GET /api/v1/me/documents/{docType}/view` — authenticated owner signed preview lookup (`{ available, url, expiresAt, expiresInSeconds, provider, reason }`).
- `GET /api/v1/me/documents/{docType}/file` — authenticated owner binary stream with `nosniff`, `no-store`, `sandbox` CSP headers.
- `GET /api/v1/documents/content/{docType}?token=...` — short-lived signed view stream for inline previews (`local` storage provider).
- `DELETE /api/v1/me/documents/{docType}` — delete document record and stored file, updating document readiness without removing unrelated profile facts.
- `POST /api/v1/me/documents/extractions/{id}/confirm` — `{ "docType"?, "applyFields": ["annualFamilyIncome"] }`.
- `DELETE /api/v1/me/documents/extractions/{id}` — discard pending extraction and any temp uploaded file.
- `GET /api/v1/me/documents/discrepancies` — possible differences between confirmed documents and profile.
- `GET /api/v1/me/pathfinder` — document plan with default constraints · `POST /api/v1/me/pathfinder` `{ "budgetInr"?, "allowUnknownCostWithBudget"?, "weights"?, "costEstimates"? }`. Returns `plan[]` (ordered steps with reasons), `totals` (actions, visits, known cost), `remaining[]`, `cycles[]`, `graph {nodes, edges}`. Example: `document-plan.json`.

## Saved schemes & applications (Bearer)

- `GET /api/v1/me/saved` · `PUT /api/v1/me/saved/{schemeId}` · `DELETE /api/v1/me/saved/{schemeId}`.
- `GET /api/v1/me/applications` · `POST /api/v1/me/applications` (`{ "schemeId", "status": "PLANNING|DOCUMENTS_READY|SUBMITTED|APPROVED|REJECTED|WITHDRAWN", "notes"? }`, 409 if already tracked) · `PATCH /api/v1/me/applications/{id}` (`{ status?, notes? }`). An `APPROVED` application counts as a user-reported enrolment in conflicts/portfolio.

## Notifications (Bearer)

- `GET /api/v1/me/notifications?unread=true&type=DEADLINE_APPROACHING&limit=20` — newest first. Example: `notifications.json`.
- `GET /api/v1/me/notifications/unread-count` — `{ unread }` for badges.
- `GET /api/v1/me/notifications/popup` — unread NEWLY_ELIGIBLE items for the popup `{ show, items[] }`.
- `POST /api/v1/me/notifications/{id}/read` · `POST /api/v1/me/notifications/read-all`.
- `GET /api/v1/me/notification-preferences` · `PUT /api/v1/me/notification-preferences` `{ "disabledTypes": ["APPLICATION_REMINDER"] }`. Types: NEWLY_ELIGIBLE, RULES_CHANGED, DEADLINE_APPROACHING, DOCUMENT_EXPIRING, APPLICATION_REMINDER, SUBSCRIPTION (cannot be disabled). Example: `notification-preferences.json`.

## Assistant (Bearer)

- `POST /api/v1/me/assistant/chat` — `{ "message": "≤1000 chars", "language"?: "en", "history"?: [{ "role": "user|assistant", "text" }] (≤6), "memberId"?: "<family member id>" }`. Returns `answer`, `citations[]` (`{n,url,quote}`), `mode` (`verified_template` = FairShare engine, unlimited · `ai` · `verified_template_plan_limit` · `verified_template_after_rejection` · `fallback`), `quota {used, limit, remaining, resetsAt, charged}` (AI path only), `navigateTo`, `subject`, `note`. Examples: `assistant-verified-template.json`, `assistant-ai.json`, `assistant-plan-limit.json`.

## Billing (Bearer; sandbox provider)

- `GET /api/v1/me/billing` — `{ planId, planName, entitlements, subscription, usage, plans }`. Example: `billing-status-plus.json`.
- `GET /api/v1/me/billing/usage` — `features.aiAssistant {used, limit, remaining, unit, note}`, `resetsAt`. Example: `billing-usage.json`.
- `GET /api/v1/me/billing/history` — payment orders. Example: `billing-history.json`.
- `POST /api/v1/me/billing/checkout` — `{ "planId": "plus", "interval": "monthly|yearly", "idempotencyKey": "…" }` → 201 PENDING order + `sandbox.label` + `governmentFeesNote`. **Does not activate anything.** Example: `billing-checkout.json`.
- `POST /api/v1/me/billing/sandbox/orders/{id}/complete` — **sandbox only** `{ "outcome": "success|failure|refund" }`; simulates the provider's signed webhook. Example: `billing-sandbox-complete.json`.
- `POST /api/v1/me/billing/cancel` (Plus stays until period end) · `POST /api/v1/me/billing/resume`. Example: `billing-cancel.json`.

## Admin (Admin role — for an admin panel, not citizen pages)

`GET /api/v1/admin/review-queue` · `GET /api/v1/admin/rule-versions/{id}` · `POST /api/v1/admin/rule-versions/{id}/approve` · `POST /api/v1/admin/rule-versions/{id}/reject` · `POST /api/v1/admin/rule-versions/{id}/human-verify` · `GET /api/v1/admin/human-review-queue` · `GET /api/v1/admin/source-review-tasks` · `GET /api/v1/admin/schemes` · `GET /api/v1/admin/schemes/{id}/versions` · `POST /api/v1/admin/ingestion/run` · `GET /api/v1/admin/ingestion/runs` · `POST /api/v1/admin/reevaluate` · `GET /api/v1/admin/health` · `GET /api/v1/admin/audit-log` · `GET /api/v1/admin/economics` · `POST /api/v1/admin/economics/unit` · `POST /api/v1/admin/users/{id}/subscription` · `POST /api/v1/admin/notifications/run-reminders` · `POST /api/v1/admin/catalog/sync` · `POST /api/v1/admin/links/audit` · `POST /api/v1/admin/documents/cleanup-expired`

Bodies: approve/reject/human-verify `{ "notes"? }`; ingestion `{ "urls"?: ["https://…gov.in/…"] }`; reevaluate & run-reminders `{ "asOf"?: "YYYY-MM-DD" }` (not in production); economics/unit `{ conversionRatePct?, aiCostPerRequestInr?, … }`; subscription grant `{ "planId": "plus", "days": 7, "reason": "…" }`; catalog sync `{ "force"?: false, "wait"?: false }` (authorised manual refresh; audit-logged); links audit: no body (live check of every curated application URL).

## System Lab (Lab — development/demo only, never in production)

`GET /api/v1/lab/scenarios` · `POST /api/v1/lab/scenarios/{id}/run` · `POST /api/v1/lab/run-all` · `POST /api/v1/lab/reset` · `POST /api/v1/lab/session` — plus the static UI at `/lab/`. See `FRONTEND_INTEGRATION.md` § System Lab. The product frontend should **not** depend on these.

## Google sign-in

- `GET /api/v1/auth/google/config`: public `{enabled, clientId}` within the normal response envelope.
- `POST /api/v1/auth/google`: JSON `{credential}` from Google Identity Services JavaScript callback. Requires an explicitly allowed Origin and `X-Requested-With: tech4society`. Send cookies with credentials include. Returns the existing login `{user, accessToken, expiresIn}` shape and rotating refresh-cookie session. This is not Google's direct form-post redirect endpoint.
- Missing GOOGLE_CLIENT_ID: 503 GOOGLE_NOT_CONFIGURED. Invalid Google token: 401. Existing email with another identity: 409 ACCOUNT_LINK_REQUIRED; use the original login method. No automatic account linking.

Community comments

- `GET /api/v1/schemes/{id}/comments` reads the latest 50 comments.
- `POST /api/v1/schemes/{id}/comments` posts a signed-in user's comment (2 to 800 characters).
- `DELETE /api/v1/schemes/{id}/comments/{commentId}` removes a comment owned by the signed-in user.
