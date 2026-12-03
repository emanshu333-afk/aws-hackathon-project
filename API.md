# API reference — Fairshare backend

## RC contract additions · 2026-11-29

Paths here are relative to /api/v1. Existing routes, authentication and response envelopes are preserved.

| Surface | Display behavior |
|---|---|
| GET, PUT and PATCH /me/profile, dashboard and individual evaluations | Optional `clarifications[]` entries carry `code`, `fields[]` and a citizen-facing `question`. Link the question to those inputs. The stored conflicting answers remain editable. |
| GET /me/profile | `documentValidity[]` contains `docType`, nullable `expiresOn` and `daysRemaining`, and `status` (VALID, EXPIRING_SOON, EXPIRED, UNKNOWN). The effective profile excludes known-expired proof. Self-declared documents without confirmed expiry can have no row. |
| GET or POST /me/pathfinder | Render `renewals[]` with issuer, officialLinks, statusDetail, missingPrerequisites and evidence. A null prerequisite list means confirmation is required. An empty list on an approved rule means all cited prerequisites are satisfied. Actual renewal is an issuer operation. |
| Scam analysis and eligibility | Deadline claims carry the existing supported/contradicted/unverified outcomes. Treat a closed application window independently from policy eligibility. Unknown compatibility calls for confirmation. |
| Assistant | Keep reading mode, fallbackReason and timings.model. A secondary model identifier can start with `groq/`. Allow the server’s configured chat deadline plus transport overhead. Reuse the same Idempotency-Key for retries of the same submitted message. Concurrent retries share a response on one server. A fallback can contain cited benefit text. Lab provider results are simulations. |


> **Frontend developers: use [FRONTEND_HANDOFF/API.md](FRONTEND_HANDOFF/API.md)** — the complete, test-verified endpoint reference, with the client library and real example responses in [FRONTEND_HANDOFF/](FRONTEND_HANDOFF/README.md). This file is the cumulative backend history.

Base URL (local): `http://127.0.0.1:5002/api/v1` · Swagger UI (development only): `http://127.0.0.1:5002/docs/` · Machine-readable: `backend/docs/openapi.json` (64 paths).

## Conventions

| Topic | Rule |
|---|---|
| Success envelope | `{"success":true,"message":"OK","data":…}` |
| Error envelope | `{"success":false,"message":"…","code":"VALIDATION_ERROR","errors":[{"field","message"}],"requestId":"uuid"}` |
| Auth | `Authorization: Bearer <accessToken>` (15-minute JWT). Refresh via HttpOnly cookie, see `backend/docs/FRONTEND_HANDOFF.md`. |
| Auth POSTs | `/auth/*` POSTs need header `X-Requested-With: tech4society` |
| Body limit | JSON ≤ 16 KB; uploads ≤ `UPLOAD_MAX_MB` (5 MB) |
| Validation | All bodies are strict: unknown fields → `400 VALIDATION_ERROR` |
| Rate limits | 600 req/min/IP overall; chat 15/min/user; uploads 15/10 min/user; freshness 10/min/IP; anonymous check 30/min/IP → `429 RATE_LIMITED` |
| Ownership | Everything under `/me` is scoped to the signed-in user. Other users' IDs return `404`. |

Common error codes: `UNAUTHORIZED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `CONFLICT` 409, `FILE_TOO_LARGE` 413, `UNSUPPORTED_FILE`/`UNSAFE_FILE`/`UNREADABLE_FILE` 415, `NOT_CORRECTABLE` 422, `INVALID_RULES` 422, `RATE_LIMITED` 429, `INTERNAL_ERROR` 500, `DATABASE_UNAVAILABLE` 503.

Status vocabularies:
- Rule result: `PASS` · `FAIL` · `UNKNOWN`
- Scheme status: `ELIGIBLE` · `NOT_ELIGIBLE` · `NEEDS_MORE_INFORMATION` (missing data never means not eligible)
- Document readiness: `READY` · `MISSING_DOCUMENTS` · `UNKNOWN`
- Compatibility: `COMPATIBLE` · `CONFLICTING` · `CONDITIONAL` · `UNKNOWN` (UNKNOWN = no official statement, **not** "allowed")
- Source freshness: `UNCHECKED` · `UNCHANGED` · `CHANGED_RULES_INTACT` · `REVIEW_REQUIRED` · `UNREACHABLE`
- Application: `PLANNING` · `DOCUMENTS_READY` · `SUBMITTED` · `APPROVED` · `REJECTED` · `WITHDRAWN`

---

## Existing foundation endpoints (unchanged)

`POST /auth/register {name,email,password}` → 201 `{user,accessToken,expiresIn}` · `POST /auth/login {email,password}` · `POST /auth/refresh` · `POST /auth/logout` · `GET/PATCH /users/me` · `PATCH /users/me/password`. Full details in `backend/docs/FRONTEND_HANDOFF.md`.

## Public

### GET /meta
Languages, feature flags, integration status, states and the profile **field catalog** (build forms from it).
```json
{"languages":[{"code":"en","name":"English"},{"code":"hi","name":"Hindi"}],"defaultLanguage":"en",
 "features":{"onboardingTour":true,"eligibilityPopup":true,"freshnessCheck":true,"documentPathfinder":true},
 "integrations":{"ai":true,"governmentData":true,"translation":[{"name":"bhashini","available":false},{"name":"gemini","available":true}]},
 "uploadMaxMb":5,"states":{"UP":"Uttar Pradesh"},
 "fields":{"dateOfBirth":{"type":"date","label":"Date of birth","question":"What is your date of birth?","correctable":false},
           "hasBankAccount":{"type":"boolean","label":"Has a bank account","question":"…","correctable":true}}}
```

### GET /schemes?category=&search=
Approved schemes only. Each item: `id,name,description,ministry,level,state,categories,sourceUrl,applicationUrl,status,deadline,benefits[{text,citation{url,quote}}],verification{reviewStatus,ruleVersion,origin,reviewedAt,lastVerifiedAt,sourceStatus,sourceCheckedAt,sourceChangedAt,reviewRequired}`. Also returns `total`, `categories`.

### GET /schemes/{id}
Adds `eligibilityRules` (rule tree, every leaf has `citation{url,quote}`), `documents[{docType,name,required,alternatives[{docType,name}],purpose,citation,howToGet[],officialLinks[],citationStatus:"OFFICIAL_SOURCE"|"GENERAL_GUIDANCE"}]`, `procedure[{step,citation}]`, `compatibility[]`, `caveats[]`, `disclaimer`. Pending or unknown scheme → 404.

### POST /schemes/{id}/freshness
Re-fetches the official page(s) unless checked within `FRESHNESS_CACHE_MINUTES`. Checks every cited sentence is still present. **Never modifies approved rules.**
```json
{"schemeId":"pmuy","status":"UNCHANGED","message":"Official page checked: no changes since the rules were verified.","warn":false,
 "lastVerifiedAt":"2026-11-28T…","checkedAt":"…","sourceChangedAt":null,"sourceUrl":"https://www.pmuy.gov.in/about.html","dataOrigin":"LIVE",
 "sources":[{"url":"…","reachable":true,"changedSinceLastSnapshot":false,"quotesChecked":7,"missingQuotes":[]}]}
```
`dataOrigin` is `LIVE` or `CACHED`. Show the `message`; if `warn` is true, highlight it (REVIEW_REQUIRED: "Official page updated on [date]. Verify before applying.").

### GET /schemes/{id}/open-data
Related official datasets from data.gov.in (cached 24 h): `{source:"data.gov.in",total,items[{id,title,organisation[],orgType,updated,fields[],url}]}`. On outage: `{available:false,reason,items:[]}` with HTTP 200.

### POST /eligibility/check — "check for someone else"
Nothing is stored. Not-eligible schemes are **not listed** (only counted).
```json
// request
{"facts":{"dateOfBirth":"1958-03-01","isBpl":true,"gender":"female"},"includeNeedsInfo":true}
// response
{"stored":false,"eligible":[{"id":"ignoaps","name":"…","documentReadiness":"UNKNOWN","missingDocuments":[],"reasons":[{"label":"60 years of age or above","citation":{"url":"…","quote":"…"}}],"relevance":{"score":12,"reasons":[],"note":"Relevance for sorting only — not a chance of approval."}}],
 "needsMoreInformation":[{"id":"ignwps","name":"…","questions":[{"field":"maritalStatus","question":"What is your marital status?","neededFor":"Applicant is a widow"}]}],
 "notEligibleCount":6,"disclaimer":"…"}
```

## Citizen (`/me`, Bearer required)

### Profile
- `GET /me/profile` → `{profile:{…facts},language,onboardingCompletedAt,exists,fields:{…catalog}}`
- `PATCH /me/profile` (merge) / `PUT /me/profile` (replace):
```json
{"facts":{"dateOfBirth":"1994-05-10","gender":"female","state":"UP","hasBankAccount":true,"documents":["aadhaar"],"district":null},
 "language":"hi","onboardingCompleted":true,"phone":"9876543210"}
```
`null` clears a fact. Response: `{profile, newlyEligible:[{schemeId,name}], popup:boolean}` — when `popup` is true, show the eligibility popup. Phone is stored only as a keyed hash (409 if linked to another account).
- `DELETE /me/profile` → deletes all citizen data (profile, snapshots, notifications, saved, applications, documents). The login remains.
- `GET /me/profile/questions` → `{questions:[{field,question,schemes[],type,values}]}` ranked by how many undecided schemes each answer settles.

Profile facts (see `/meta.fields` for labels/questions/enums): `dateOfBirth, gender, maritalStatus, state, district, areaType, annualFamilyIncome, annualPersonalIncome, socialCategory, isBpl, poorHouseholdDeclaration, rationCardType, educationLevel, isStudent, employmentStatus, occupation, engagedInTraditionalTrade, hasDisability, disabilityPercent, severeOrMultipleDisability, isPregnantOrLactating, childOrder, childIsGirl, ownsPuccaHouse, hasBankAccount, householdHasLpgConnection, isGovtEmployeeFamily, isRegularGovtOrPsuEmployee, hadPmegpLoanLast5Years, hadMudraOrSvanidhiLoanLast5Years, mudraOrSvanidhiLoanFullyRepaid, familyMemberRegisteredVishwakarma, breadwinnerDied, breadwinnerAgeAtDeath, plansGreenfieldEnterprise, plansMicroEnterprise, existingBenefits[], documents[]`.

### GET /me/dashboard
```json
{"profileStatus":{"exists":true,"completeness":32,"onboardingCompleted":false,"language":"hi"},
 "summary":{"eligible":3,"needsMoreInformation":6,"correctable":2,"savedCount":0,"unreadNotifications":0,"schemesEvaluated":13},
 "eligible":[{"id":"pmuy","name":"…","description":"…","categories":["women"],"status":"ELIGIBLE","documentReadiness":"MISSING_DOCUMENTS","missingDocuments":["ration_card"],"applicationOpen":true,"deadline":null,"lastVerifiedAt":"…","sourceUrl":"…","sourceStatus":"UNCHANGED","benefits":["…"],"relevance":{"score":40,"reasons":["Benefit value"],"note":"Relevance for sorting only — not a chance of approval."}}],
 "needsMoreInformation":[{"…card":"…","questions":[{"field","question","neededFor"}]}],
 "correctableBlockers":[{"…card":"…","blockers":[{"label":"Has a bank account","field":"hasBankAccount"}]}],
 "comingSoon":[{"…card":"…","becomesEligibleOn":"2026-11-29"}],
 "recentlyUnlocked":[{"…card":"…","unlockedAt":"…"}],
 "saved":[], "applications":[{"id","schemeId","schemeName","status","updatedAt","submittedAt"}],
 "topActions":[{"priority":1,"label":"Has a bank account","sharedAcross":2,"wouldBecomeEligible":["pmjjby","pmsby"]}],
 "nextQuestions":[{"field","question","schemes":[]}],
 "disclaimer":"…"}
```

### Eligibility
- `GET /me/eligibility` → `[{schemeId,name,status,documentReadiness,becomesEligibleOn}]`
- `GET /me/eligibility/{schemeId}` → full explanation: `status, rules[{id,field,label,result,reason,actual,citation{url,quote},correctable,negated?}], failed[], missingInformation[{field,question,neededFor}], correctableBlockers[], becomesEligibleOn, documentReadiness{status,items[{docType,required,alternatives,purpose,citation,satisfiedBy,status}],missing[]}, application{windowOpen,deadline}, disclaimer, caveats, scheme{id,name,sourceUrl,lastVerifiedAt,ruleVersion}`
- `POST /me/eligibility/{schemeId}/simulate {changes:{hasBankAccount:true}}` → `{hypothetical:true,label:"HYPOTHETICAL RESULT — not your current eligibility",changes,actualStatus,hypotheticalStatus,result{status,failed,documentReadiness}}`. Only correctable facts (`hasBankAccount, mudraOrSvanidhiLoanFullyRepaid, existingBenefits, documents`) — others → `422 NOT_CORRECTABLE`.

### GET /me/barriers — welfare barrier resolution
```json
{"actionPlan":[{"priority":1,"key":"field:hasBankAccount=true","type":"ELIGIBILITY_REQUIREMENT","field":"hasBankAccount","label":"Has a bank account",
   "citation":{"url":"…","quote":"…"},"affects":[{"schemeId":"pmsby","schemeName":"…","blocks":"ELIGIBILITY"}],"sharedAcross":2,
   "resolution":{"kind":"DOCUMENT","docType":"bank_account_details","title":"Get your Bank account (…)","issuer":"…","steps":["…"],"officialLinks":["https://pmjdy.gov.in/scheme"],"guidanceType":"cited","citation":{…},"viaScheme":{"id":"pmjdy","name":"…"}},
   "hypothetical":{"label":"HYPOTHETICAL — what would change if you legitimately obtain this","change":{"hasBankAccount":true},"wouldBecomeEligible":["pmjjby","pmsby"],"wouldBecomeApplicationReady":[]},
   "priorityScore":75}],
 "sharedBlockers":[…same shape, sharedAcross>1…],
 "questionsToAnswer":[{"field","question","schemes":[]}],
 "nonCorrectableNote":"Some requirements (such as age, income…) cannot be changed and are never suggested…"}
```
`type` is `ELIGIBILITY_REQUIREMENT` or `MISSING_DOCUMENT` (with `alternatives[{docType,name}]`). `guidanceType`: `cited` (official quote) or `general`.

### GET /me/compatibility?schemes=pmjdy,pmsby,pmjjby
Without `schemes`, uses the citizen's eligible schemes. Response: `pairs[{schemes:[a,b],status,reason,citations[]}]`, `dependencies[{from,to,type:"ENABLES",reason}]`, `recommendedCombination{schemes[],excluded[],verifiedCompatiblePairs,pairsNeedingConfirmation[],note}`.

### Saved & applications
- `GET /me/saved`, `PUT /me/saved/{schemeId}`, `DELETE /me/saved/{schemeId}`
- `GET /me/applications` → `[{id,schemeId,status,notes,submittedAt,createdAt,updatedAt}]` (notes encrypted at rest)
- `POST /me/applications {schemeId,status?,notes?}` → 201 (409 if already tracked) · `PATCH /me/applications/{id} {status?,notes?}`

### Notifications & popup
- `GET /me/notifications` → latest 50 `{id,type,schemeId,title,body,readAt,createdAt}`
- `GET /me/notifications/popup` → `{show:boolean,items:[…NEWLY_ELIGIBLE unread]}` — poll on dashboard load
- `POST /me/notifications/{id}/read`, `POST /me/notifications/read-all` → `{updated:n}`

### Documents (pathfinder & private storage)
- `GET /me/documents` → `{held[],uploaded[{docType,name,source,expiresOn,expired,rawFileStored,mimeType,sizeBytes,storedAt,retentionUntil,authenticityStatus:"NOT_GOVERNMENT_VERIFIED",fileUnavailableReason}],catalog[{id,name,issuer,officialLinks,howToGet,guidanceType}]}`
- `GET /me/documents/checklist` → `{checklist[{docType,name,status:"MISSING"|"AVAILABLE"|"OPTIONAL_MISSING",alternatives,satisfiedBy,neededFor[{schemeId,name,eligibility,purpose,citation}],howToGet,officialLinks,guidanceType}],missingCount,requirementsKnown,statusNote}` (when empty/unknown, UI must show "Document requirements unavailable", never "All documents ready")
- `POST /me/documents/declare {docType,held}` — self-declaration, re-evaluates
- `POST /me/documents/upload` multipart: `file` (PDF/JPEG/PNG; validated by magic bytes, image structure, `/Encrypt` & active-content rejection), `consentToAi` (`"true"` allows Gemini vision for scans), `storeFile` (`"true"` stores encrypted original privately via configured provider), `docType` (slot hint). Response includes `contentMatchStatus` (`MATCHED|MISMATCH|UNCERTAIN|REJECTED`), `authenticityStatus: "NOT_GOVERNMENT_VERIFIED"`, `rawFileStored`, `storageStatus`, `statusSummary`, `reuploadRequired`.
- `GET /me/documents/{docType}/view` → `{found,available,url?,expiresAt?,expiresInSeconds?,provider?,reason?}` — short-lived signed view URL (authenticated owner only; returns honest unavailable reason for old uploads saved with `rawFileStored: false`)
- `GET /me/documents/{docType}/file` — authenticated owner binary stream (`X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, `Content-Security-Policy: sandbox`)
- `GET /documents/content/{docType}?token=...` — signed-token stream for inline preview (`provider=local`)
- `DELETE /me/documents/{docType}` — delete document record and stored file, update checklist readiness without clearing unrelated profile facts
- `POST /me/documents/extractions/{id}/confirm {docType?,applyFields:["annualFamilyIncome"]}` → `{docType,appliedFields,addedToDocuments,newlyEligible}` (once; expires after 1 h)
- `DELETE /me/documents/extractions/{id}` — discard pending extraction and any temp uploaded file

### Assistant
- `POST /me/assistant/chat {message, language?, history?:[{role:"user"|"assistant",text}] (max 6)}`:
```json
{"answer":"…[1]…","citations":[{"n":1,"url":"https://www.pmuy.gov.in/faq.html","quote":"…"}],"grounded":true,"groundingNote":null,
 "navigateTo":{"route":"documents","description":"…"},"askField":{"field":"rationCardType","question":"…"},
 "schemesDiscussed":[{"id":"pmuy","status":"ELIGIBLE"}],"mode":"verified_template","language":"hi"}
```
`mode:"fallback"` (+`fallbackReason`, `note`) when Gemini is unavailable — answer is built from engine results. Routes for `navigateTo`: `dashboard, schemes, profile, documents, barriers, compatibility, applications, notifications, assistant`.
- `GET /me/assistant/tour?lang=hi` → `{show,language,translated,provider,steps[{id,target,route,routeDescription,text}]}` — `show` is false once onboarding is completed.
- `POST /me/translate {texts[],language}` → `{texts[],provider,translated}` (UI strings; falls back to English)

## Admin (`/admin`, Bearer + role ADMIN)

| Method & path | Purpose |
|---|---|
| GET /admin/review-queue | Pending rule versions `{id,schemeId,version,origin,confidence,reviewNotes,sourceUrl,createdAt,scheme{name}}` |
| GET /admin/rule-versions/{id} | Full version + `quoteCheck[{url,quote,foundInLatestSnapshot,snapshotAt}]` + `activeVersion` for diff |
| POST /admin/rule-versions/{id}/approve `{notes?}` | Activate (supersedes previous); 409 if not pending; 422 if invalid |
| POST /admin/rule-versions/{id}/reject `{notes?}` | Reject |
| GET /admin/schemes, GET /admin/schemes/{id}/versions | Inventory and version history |
| POST /admin/ingestion/run `{urls?}` | 202; runs pipeline in background (official domains only) |
| GET /admin/ingestion/runs | Recent runs with per-source outcomes |
| POST /admin/reevaluate `{asOf?}` | Re-evaluate all citizens; `asOf` (YYYY-MM-DD) is demo time travel, disabled in production |
| GET /admin/health | AI stats (models, cooldowns, failures), data.gov.in stats, translation providers, queue size |
| GET /admin/audit-log | Approvals, rejections, detected source changes |

## Environment variables

| Variable | Required | Default | Purpose |
|---|---|---|---|
| DATABASE_URL, JWT_SECRET, CORS_ORIGINS | yes | — | Foundation |
| FIELD_ENCRYPTION_KEY | yes | — | 32 random bytes base64 (AES-256-GCM). Never change after data exists |
| HASH_PEPPER | yes | — | ≥32 chars, HMAC key for phone lookup |
| GEMINI_API_KEY | no | — | Without it AI features fall back gracefully |
| GEMINI_MODEL / GEMINI_FALLBACK_MODELS | no | gemini-3.8-flash / gemini-3.5-flash,gemini-2.5-flash | Model chain |
| AI_ENABLED, AI_TIMEOUT_MS, AI_CACHE_TTL_HOURS, EXTRACTION_MIN_CONFIDENCE | no | true, 20000, 24, 0.85 | |
| DATA_GOV_API_KEY, GOVERNMENT_API_ENABLED | no | —, true | data.gov.in + live official fetches |
| ALLOWED_SOURCE_DOMAINS | no | gov.in,nic.in | Fetch allowlist |
| FETCH_TIMEOUT_MS, FETCH_MAX_CONCURRENCY, FRESHNESS_CACHE_MINUTES | no | 15000, 2, 360 | |
| INGEST_CRON, INGEST_ENABLED | no | `0 3 * * *` (IST), true | Nightly ingestion + re-evaluation |
| BHASHINI_USER_ID / BHASHINI_API_KEY | no | blank | Blank = Gemini translates |
| DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES | no | en, en,hi,bn,ta,te,mr,gu,kn,ml,pa | |
| UPLOAD_MAX_MB, DELETE_UPLOADS_AFTER_EXTRACTION | no | 5, true | Raw files are never persisted in any case |
| FEATURE_ONBOARDING_TOUR, FEATURE_ELIGIBILITY_POPUP, FEATURE_FRESHNESS_CHECK, FEATURE_DOCUMENT_PATHFINDER | no | true | Feature flags |

## Continuation contracts

Paths below are relative to /api/v1. Examples show the data inside the success envelope. The shared error envelope and common status codes above apply. All /me routes require Bearer authentication. Use GET without a body. All POST examples use JSON.

| Operation | Synthetic input | Response fields used by the frontend |
|---|---|---|
| Public POST /tools/scam-check | `{"message":"PMSBY: annual premium INR 20","language":"en"}` | `result,schemeMatch,matchedSchemes,claims,links,riskIndicators,safeActions,ruleVersion,lastVerifiedAt,coverage,stored` |
| GET /me/pathfinder or POST /me/pathfinder | POST `{"budgetInr":100,"allowUnknownCostWithBudget":false}`. Optional weights by scheme ID and costEstimates by action ID | `hypothetical,method,complete,plan,readyBefore,readyAfter,remaining,totals,comparison,alternatives,sharedBlockers,deadlineUnknown,assumptions`. Method EXACT or HEURISTIC. Unknown fees are counted separately |
| POST /me/eligibility/{schemeId}/receipt | `{"referenceDate":"2026-11-28","includeAnswers":false}` | 201. `receiptId,scheme,ruleVersion,referenceDate,outcome,rules,documentReadiness,compatibility,sourceFreshness,limitations`. Each rule may have evidence |
| GET /me/receipts | — | Array of up to 50 summaries with id, schemeId, ruleVersionId, referenceDate, status and createdAt |
| GET /me/receipts/{id} | Optional query includeAnswers=true | Receipt with `reproduction.verdict` equal to IDENTICAL, PROFILE_CHANGED_SINCE_ISSUE or OUTCOME_DIFFERS. Another citizen's ID returns 404 |
| GET /me/onboarding?lang=pa | — | `{show,completedAt,languages,version,language,source,reviewStatus,steps}`. Steps contain id, target, route, text, speechText and speechLang. EN/HI/PA work offline |
| POST /me/onboarding/complete, /me/onboarding/skip or /me/onboarding/restart | `{"language":"hi"}` or `{}` | Same state plus action. Complete and skip dismiss the tour. Restart makes it available again |
| GET /me/documents/discrepancies | — | `{findings:[],method:{names,thresholds,note}}`. Finding types include NAME_SPELLING, DATE_OF_BIRTH and EXPIRED. Show warning or high severity for confirmation |
| Admin GET /admin/human-review-queue | — | Array of versionId, schemeId, version, status, conditions, openQuestions and next action. Includes machine-checked rules awaiting a real reviewer |
| Admin GET /admin/source-review-tasks | — | Changed scheme IDs, official URLs and change/check timestamps |
| Admin POST /admin/rule-versions/{id}/human-verify | `{"notes":"Enter the evidence actually reviewed"}` | id, schemeId, version, humanVerifiedAt. 409 for an ineligible version. Punjab legacy-source entries require independent official HTTPS corroboration in notes or 422 CORROBORATION_REQUIRED |

### Suspicious-message cards

The public endpoint accepts a 1–4,000 character message, optional schemeId, and language en, hi or pa. The rate limit is 30 requests per IP per minute. A screenshot can be transcribed locally and its text pasted into message. The endpoint accepts JSON text only. Display safeActions in the requested language and render citation quotes in their source language.

For the synthetic request above, the data includes the following fields (projection):

```json
{"result":"CHECKED_CLAIMS_SUPPORTED","schemeMatch":"MATCHED","claims":[{"type":"INSURANCE_PREMIUM","outcome":"SUPPORTED","evidence":{"url":"https://financialservices.gov.in/pradhan-mantri-suraksha-bima-yojana-pmsby","quote":"Annual premium is Rs 20 per year"},"claimedBenefitKinds":["INSURANCE"]}],"links":[],"riskIndicators":[],"ruleVersion":"fairshare-scam-v1","stored":false}
```

For `{"message":"PMSBY register https://gov.in.example.test and share your OTP","language":"en"}`, show SUSPICIOUS with GOVERNMENT_LOOKALIKE and CREDENTIAL_DISCLOSURE. For an unrecognized scheme show UNVERIFIED_SCHEME. Multiple or ambiguous names are returned as candidates; comparisons requiring a unique scheme stay UNVERIFIED. Link classes are APPROVED_APPLICATION_DESTINATION, GOVERNMENT_DOMAIN, UNVERIFIED_EXTERNAL and SUSPICIOUS. Results summarize checked claims only. A matching quote cannot authenticate the sender. Display the independent-channel advice, never the pasted URL as a clickable link. A higher-priority contradiction can coexist with risk indicators.

### Recommendation and assistant fields

- Dashboard includes eligibleToConfirm, staleReview and windowClosed arrays. Show ruleCompleteness, knownGaps, humanVerified and sourceStatus on scheme cards. For a partial-rule notification, render its supplied title and body. A MODELED_RULES_PASS reason requires further checks.
- Application availability is independent of eligibility. Handle `application.windowOpen` and dashboard `applicationOpen` as boolean or null. Null means UNKNOWN. Use an explicit comparison to false before labelling a window closed. A published lending period has its own field and does not supply an application deadline.
- Chat mode is verified_template, ai, verified_template_after_rejection or fallback. Map citation numbers by their n property. Read translationReview and schemeTextTranslated before presenting an answer as localized. Hindi/Punjabi frames are drafts; official passages keep their original wording. Unrelated questions receive local help. Public overviews can select an exact cited passage. Profile, message and conversation history stay local to chat processing.
- Freshness may return cached review data with refreshing=true while a check continues. A failed source prevents lastVerifiedAt from advancing. Only an actual verification timestamp belongs on a verification badge.

## FairShare platform additions (conflicts, portfolio, family, notifications, billing)

All responses use the standard envelope. New error codes: `402 PLAN_LIMIT` (family member limit), `402 PLUS_REQUIRED` (Plus-only view), `422 CONSENT_REQUIRED`, `422 MINOR_FIELD_NOT_ALLOWED`, `401 INVALID_SIGNATURE` (webhook), `409 IDEMPOTENCY_CONFLICT`, `409 NO_ACTIVE_SUBSCRIPTION`, `503 BILLING_PROVIDER_NOT_CONFIGURED`.

### Conflicts — `GET /me/conflicts` (free)
```json
{ "enrolmentConflicts": [{ "schemeId": "pmuy", "status": "CONFIRMED_CONFLICT",
    "causedBy": { "schemeId": "pmuy", "holder": "HOUSEHOLD_MEMBER", "memberRef": "<memberId>" },
    "restriction": { "ruleId": "pmuy-no-lpg", "label": "No other LPG connection in the same household",
                     "citation": { "url": "https://www.pmuy.gov.in/about.html", "quote": "There should not be any other LPG connections in the same household." } },
    "explanation": "…", "certainty": "CERTAIN", "needsClarification": false, "withdrawalAdvice": "Do not leave or cancel an existing scheme…" }],
  "pairwise": [{ "schemes": ["pmjdy","pmsby"], "status": "COMPATIBLE|CONFIRMED_CONFLICT|CONDITIONAL|UNKNOWN", "citations": [] }],
  "prerequisites": [], "contradictions": [], "summary": { "confirmedConflicts": 1, "potentialConflicts": 0, "unknownPairs": 43 } }
```
`POTENTIAL_CONFLICT` means "depends on a fact we don't have" (e.g. loan date or repayment) and carries `questions`. `UNKNOWN` never means allowed.

### Portfolio — `GET /me/portfolio`
`entries[]`: `participation` (ENROLLED/APPLIED/PLANNING/NOT_TRACKED/…), `eligibility` (dashboard category), `benefitStatus` (USER_REPORTED_APPROVED, USER_REPORTED_HELD, APPLIED_PENDING, BLOCKED_BY_EXISTING_ENROLMENT, POTENTIAL, POTENTIAL_TO_CONFIRM, NOT_YET_DETERMINED), `benefit` ({kind: RECURRING_CASH|ONE_TIME_CASH|INSURANCE_COVER|LOAN|FUTURE_PENSION|FINANCIAL_ACCESS|IN_KIND|SUBSIDY, summable, monthlyInr?, annualInr?, amountInr?, citation}), `missingRequirements`, `nextActions[]` ({type: APPLY|ANSWER|GET_DOCUMENT|CONFIRM_CONDITIONS|CHECK_WINDOW|WAIT|TRACK|KEEP_RECORDS|CLARIFY, text, url?}).
`totals.{userReported,pendingApplications,potentialConfirmed,potentialToConfirm}.recurringCashPerYear = {minInr,maxInr,certain}` — **show a range when `certain` is false**; never add groups together. `notAddedToTotals` lists cover/loans/in-kind.
`recommendation` (Plus): `selected`, `excluded[]` (reason + citations), `method`. On Free: `{ locked: true, reason: "PLUS_FEATURE" }` and only `userReported`/`pendingApplications` totals.

### Family — `/me/family`
- `GET /me/family` → `{ members: [{id, relationship, isMinor, displayName, consentMethod, …}], limit, planId }`
- `POST /me/family` `{ relationship: SPOUSE|CHILD|PARENT|GRANDPARENT|SIBLING|GRANDCHILD|OTHER_RELATIVE, displayName?, facts, enrolments: [{schemeId, status: ENROLLED|APPLIED|PLANNING|REJECTED|WITHDRAWN}], inheritHousehold: true, consent: { memberConsented: true } | { guardianConfirmed: true } }` → 201. Children (under 18, or CHILD/GRANDCHILD without DOB) need `guardianConfirmed` and accept only child-relevant fields.
- `GET|PATCH|DELETE /me/family/{id}`; `GET /me/family/{id}/eligibility|conflicts|portfolio` (subject + `inheritedFields` shown).
- `GET /me/household/plan` (Plus) → one plan per person; never one merged total.

### Notifications
- `GET /me/notifications?unread=true&type=DEADLINE_APPROACHING&limit=20`, `GET /me/notifications/unread-count`
- `GET|PUT /me/notification-preferences` `{ disabledTypes: ["APPLICATION_REMINDER"] }`. Types: NEWLY_ELIGIBLE, RULES_CHANGED, DEADLINE_APPROACHING, DOCUMENT_EXPIRING, APPLICATION_REMINDER, SUBSCRIPTION (cannot be disabled).

### Billing (sandbox provider)
- `GET /billing/plans` (public) → plans with `entitlements`, `alwaysFree[]`, `pricingNote`.
- `GET /me/billing` → `{ planId, entitlements, subscription, usage, plans }`; `GET /me/billing/usage` → `features.aiAssistant {used, limit, remaining, resetsAt}`.
- `POST /me/billing/checkout {planId:"plus", idempotencyKey}` → PENDING order (activates nothing) + `sandbox.label` + `governmentFeesNote`.
- `POST /me/billing/sandbox/orders/{id}/complete {outcome: success|failure|refund}` — SANDBOX ONLY, refused in production. Plus activates only after the signed webhook path runs.
- `POST /me/billing/cancel` / `resume`; `GET /me/billing/history`.
- `POST /billing/webhooks/sandbox` with header `X-FairShare-Signature: hex(HMAC-SHA256(secret, rawBody))`; idempotent by event `id`.
- Assistant replies on the AI path include `quota {used, limit, remaining, resetsAt, charged}`; `mode: "verified_template_plan_limit"` when the daily AI limit is reached (answer is still a verified, cited reply).

### Admin
| `GET /admin/economics?days=30`, `POST /admin/economics/unit {…assumptions}`, `POST /admin/users/{id}/subscription {planId, days, reason}` (audit-logged test grant), `POST /admin/notifications/run-reminders {asOf?}`, `POST /admin/catalog/sync {force?,wait?,country?:"IN"|"GB"|"ALL"}`, `POST /admin/documents/cleanup-expired`. |

### New environment variables
`PLAN_FREE_AI_DAILY` (5), `PLAN_PLUS_AI_DAILY` (100), `PLAN_FREE_FAMILY_MEMBERS` (1), `PLAN_PLUS_FAMILY_MEMBERS` (6), `PLAN_PLUS_PRICE_INR` (49), `PLAN_PLUS_PERIOD_DAYS` (30), `PAYMENTS_PROVIDER` (sandbox|none), `PAYMENT_WEBHOOK_SECRET` (optional; sandbox derives one outside production), `AI_MAX_RETRIES` (1), `AI_MODEL_PRICING` (JSON, optional — never defaulted), `USD_INR_RATE` (optional), `FIELD_ENCRYPTION_KEYS_PREVIOUS` (comma-separated old keys for rotation), `NOTIFICATION_DAILY_CAP` (10), `DEADLINE_REMINDER_DAYS` ("14,3"), `DOCUMENT_STORAGE_PROVIDER` (`local`\|`s3`\|`none`), `DOCUMENT_STORAGE_LOCAL_DIR`, `DOCUMENT_S3_BUCKET`, `DOCUMENT_S3_REGION`, `DOCUMENT_S3_PREFIX`, `DOCUMENT_RETENTION_DAYS` (365), `DOCUMENT_SIGNED_URL_TTL_SECONDS` (60), `UK_CATALOG_ENABLED` (true), `UK_ALLOWED_SOURCE_DOMAINS` (`www.gov.uk,content-api.publishing.service.gov.uk`).

### Catalogue country & UK browse-only pilot
- `GET /catalog?country=IN|GB&search=...&state=...&need=...&bank=...` — `IN` (default) preserves India data.gov.in OGD registers + `verified[]` curated schemes. `GB` / `UK` returns strictly browse-only GOV.UK Content API guides (`browseOnly: true`, `verified: []`) and never enters the eligibility engine. India-only `state`/`bank` filters return `400` on `GB`.
- `GET /catalog/facets?country=IN|GB` — country-scoped facets, supported needs, bank channels (`IN` only), and official source notices.
- `GET /catalog/status` — includes `pilots.GB` with last sync run, counts, and browse-only provenance.

## System Lab API (development/demo only — not in openapi.json)

Mounted only when `DEMO_LAB_ENABLED=true` and `NODE_ENV` is not `production` (startup fails if both are set). All routes require an ADMIN bearer token. UI: `GET /lab/` (static).

| Method & path | Purpose |
|---|---|
| `GET /api/v1/lab/scenarios` | 73 scenarios with category, expected behaviour, declared simulated input and WHAT/WHY/HOW/TECHNOLOGY/LIMITATION |
| `POST /api/v1/lab/scenarios/{id}/run` | Run one scenario → `{status: PASS|FAIL|BLOCKED, checks[], actual, details (sanitized), ms}` |
| `POST /api/v1/lab/run-all` | Run every scenario sequentially → `{summary, results[]}` (5/min) |
| `POST /api/v1/lab/reset` | Delete and recreate only the two synthetic lab accounts |
| `POST /api/v1/lab/session` | Short-lived normal citizen token for the synthetic lab citizen (used by the console's citizen and pricing tabs) |

Also new for clients: `POST /me/billing/checkout` accepts `interval: "monthly" | "yearly"`; `GET /billing/plans` returns `prices[]` per plan; `POST /me/assistant/chat` accepts `memberId` and an `Idempotency-Key` header (replays return `replayed: true`); `GET /me/portfolio/report` (Plus). Portfolio `totals.crossGroupOverlaps` lists same-kind benefits split across groups.
