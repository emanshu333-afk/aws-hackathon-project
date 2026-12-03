# Fairshare continuation

## Final browser verification - 2026-12-03

See FINAL_RELEASE_STATUS.md. Full citizen flow now passes including private preview and document deletion; System Lab 77/77 and local concurrency check pass. Latest full backend regression is 374/374; final lint passed. Freeze feature expansion. Google client configuration and Sparsh's live button test remain pending. AWS remains optional/deferred.

## Google sign-in checkpoint - 2026-12-03

Optional Google Identity Services callback login added using google-auth-library 11.3.4. Google ID-token signature/audience/issuer/expiry and verified email are checked; accounts use unique googleSubject, never automatic email linking. Existing sessions, refresh cookies and password login preserved. New routes: GET /api/v1/auth/google/config and POST /api/v1/auth/google. Migration 0009 applied to both local databases. Full backend suite 374/374 (20 files), lint passed; dependency audit zero known vulnerabilities after cross-spawn update. GOOGLE_CLIENT_ID is not configured; live Google consent and frontend button remain pending. See FRONTEND_HANDOFF/GOOGLE_LOGIN.md and PROJECT_PREPARATION.md. AWS remains deferred.


## Finishing checkpoint - 2026-12-03

**WHAT:** Document extraction is now local-only; legacy `consentToAi` is accepted but never enables provider calls. Searchable PDFs continue to work. Images/scanned PDFs without readable text fail closed until local OCR is implemented. Frontend guidance was updated. Confirmation rejects switching document type and preserves an existing proof when a rejected replacement is confirmed. File previews/downloads deny expired retention; cleanup removes expired originals and retains references on cleanup failures for retry.

**WHY:** Prevent identity-document disclosure to external AI, prevent wrong-slot confirmations and avoid losing valid proofs. Removed S3's one-day pending-prefix lifecycle rule: confirmed files retain the same object key and would otherwise be deleted. AWS sync now runs database-aware cleanup and UK/India refresh. Demo defaults disable AI and automatic schedules, cap concurrency, and use seven-day file retention. Schedule must be enabled (or cleanup invoked manually) before keeping files hosted unattended.

**HOW VERIFIED:** 364/364 backend tests across 19 files; 44/44 frontend tests across 4 files; backend lint and frontend build passed. Live `schemes:verify`: 14 schemes, 98 quoted passages, zero missing, zero unreachable. Three NSAP pages changed while cited rules remained intact; this is not human sign-off. No new migration. Existing local baseline before these edits was 363/44.

**NOT VERIFIED / REMAINING:** AWS account sign-in, hosted PostgreSQL, SAM/Docker/CLI tooling, real deployment, S3 live operations, fresh live AI availability, full product browser acceptance, large-scale load, independent security review and broader orphan-file reconciliation. Current DB is laptop-local. AWS console opened to sign-in; no AWS resources created. Frontend build still warns about a ~1 MB minified main chunk. No new APIs are needed for the core demo. No secret values were read into output or changed.

**DELIVERABLES:** `output/pdf/FairShare-Judge-and-Deployment-Guide.pdf` (12 pages), reproducible builder `scripts/build-judge-guide.py`, and `FRONTEND_HANDOFF/INTERACTION_PROMPT.txt`. The PDF and handoff distinguish implemented, tested and externally blocked work. Freeze feature expansion; complete cloud setup and end-to-end acceptance next.


## Document integrity, private storage & UK browse-only pilot · 2026-12-03

- Verified commit `7ccb172` ("Add evidence-based discovery filters, match highlights and Lambda staging adapter") is already present at `HEAD` of `frontend/development`.
- **Priority 1 (Document validation & honest statuses):** Empty/unknown document checklists report `"Document requirements unavailable"` (never `"All documents ready"`). Separated self-declared vs uploaded vs content-matched vs `NOT_GOVERNMENT_VERIFIED` status. Backend validates magic bytes, PNG `IHDR` dimensions, `/Encrypt` password-protected PDFs (`415 ENCRYPTED_FILE`), active PDF content (`415 UNSAFE_FILE`), blank scans, and PAN/slot mismatches without modifying profile or readiness on failures.
- **Priority 2 (Private document storage & View/Replace/Delete):** Added additive migration `0008_private_doc_storage_uk_catalog` (applied to `tech4society` and `tech4society_test`). Added `src/lib/document-storage.js` supporting `local` (`AES-256-GCM` `vault.sealBytes` in `.local-vault/` + HMAC-SHA256 short-lived signed view URLs), `s3` (AWS SigV4 `PutObject`/`GetObject`/`DeleteObject` with `AES256` + presigned URLs), and `none`, plus `GET /api/v1/me/documents/{docType}/view`, `/file`, `/documents/content/{docType}`, `DELETE /api/v1/me/documents/{docType}`, and `POST /api/v1/admin/documents/cleanup-expired`. Old uploads (`rawFileStored: false`) show `"Original file unavailable"`. Added AWS SAM bucket resource and cost/deploy instructions in `backend/aws/template.yaml` and `backend/aws/README.md` (not deployed; awaits explicit user approval).
- **Priority 3 (UK GOV.UK browse-only pilot):** Added `src/services/uk-catalog.js` using official GOV.UK Content API (`https://www.gov.uk/api/content/<slug>`) with `UK_ALLOWED_SOURCE_DOMAINS`, cached in `CatalogScheme` (`country = "GB"`, strictly browse-only, `verified: []`). India `data.gov.in` flow preserved unchanged.
- **Priority 4 (Saathi & UI integration):** Wired Country/State/Need/Bank selectors in `LiveCatalogPanel` via `/catalog/facets`, rendered `worthCheckingNow` in `DashboardView`, updated `ProgressTracker` empty-checklist honesty, and marked UK GOV.UK entries clearly as browse-only in `assistant.js`.

## Final-round live integration checkpoint · 2026-11-29

Read [LIVE_INTEGRATION_REPORT.md](LIVE_INTEGRATION_REPORT.md) first. Added: the live catalogue from data.gov.in registers (934 discovered, 708 citizen-facing, 6-hourly incremental sync, admin manual refresh, `/api/v1/catalog*`), the audited application routes (`data/application-links.js`, `LINK_AUDIT.md`), `CATALOG_DISCOVERY` alerts, Saathi overview / PMAY clarification / catalogue-backed answers / Hinglish small talk, fractional credits in integer half-units, and additive migration 0007, applied to both DBs. Frontend: `LiveCatalogPanel`, `PersonalizedSchemeGroups`, audited Apply buttons, alert source links. Backend 345/345 tests, lint clean. Frontend 43/43 tests, build OK. myScheme and API Setu need credentials we do not have. `gemini-4-hydrogen` is quota-exhausted on this key, so primary calls fail over to Groq; set `GEMINI_CHAT_MODEL=gemini-3.1-flash-lite` to keep Gemini primary. Nothing has been committed yet.

## Frontend integration checkpoint · 2026-11-29

Stable backend source is `749a1f7`. Integration instructions and provider evidence are updated in the following documentation commit. All 224 regression tests and lint passed. Both local databases have six current migrations. The reviewed server is running on port 5187, because older processes on 5000 and 5001 served stale routes. Do not infer correctness from readiness alone. Check the API entry and published catalogue.

Live isolated Gemini Hydrogen and Groq checks passed in 4,068 ms and 535 ms respectively. A real browser origin on localhost:5173 completed registration, dashboard, deterministic grounded chat, cookie refresh and logout against localhost:5187. The probe page was temporary and the product frontend is outside this checkout. FRONTEND_HANDOFF/FRONTEND_INTEGRATION.md contains paired-terminal instructions and independent teammate setup. The previous Groq verification below is historical.

## Current release candidate · 2026-11-29

Resume from local branch `backend/foundation`, feature checkpoint `f645c3e` and the subsequent local verification and documentation commits. Sections below this update are historical. The core is ready to freeze for Sparsh. No API route was removed. For observed results, weighted criteria and source-review links, read [the current release report](FAIRSHARE_BACKEND_REPORT.md). For security parameters, algorithm variants and judge questions, read [the technology guide](FAIRSHARE_TECHNOLOGY_GUIDE.md).

- Reproduction from `backend/`: `npm ci`, `npm run db:generate`, `npm run db:test:migrate`, `npm test`, `npm run lint`, `npm run release:check`, `npm run benchmark`. The browser check requires an isolated local database named tech4society_test and a compatible browser. Windows uses installed Chrome, Linux uses `npx playwright-core install --with-deps chromium`. The live operations use the development environment separately.
- Verified baseline 215 tests/73 scenarios. Recovery baseline 223 tests. Final RC 224 tests/77 scenarios. Browser performed real login and Run All. Local HTTP measurements cover cached discovery, authenticated dashboard and deterministic chat. The complete offline demo passed.
- Live Gemini verified once in 19.46 s on gemini-3.1-flash-lite using four provider calls. On the demo machine use `npm run ai:smoke` once when provider availability changes. It exits nonzero on fallback. Earlier probes saw high demand, timeouts and a rejected quote. The final Gemini schema constrains answer choices to public passages, and the service checks the selected citation independently. Groq needs operator-supplied GROQ_API_KEY and GROQ_MODEL and one successful uncached grounded response. Keep provider keys out of handoff files. Lab failover is simulated.
- Reviewer tasks: confirm NFBS age boundaries and current PMAY-G exclusions against the linked source revisions, independently corroborate the five withheld Punjab entries, record sign-off on three NSAP page changes, and source per-issuer renewal prerequisites and scheme compatibility. Pending items stay unpublished or unknown as applicable.
- External acceptance: Sparsh to exercise product UI, CI owner to observe the first hosted job after authorized publication, billing owner to connect a real payment provider. Real benefit receipt, production operations, backups and privacy review remain outstanding. Continue feature development only for a verified regression or new evidence.


## A. Starting state
Started on backend/foundation at 197b0f0. No staged or frontend changes. Claude left edits to backend/src/{app,config,data/schemes,engine/optimizer,modules/{admin,citizen,schemes}/routes,services/{assistant,citizen,documents,scheme-store,sources}}.js and backend/tests/optimizer.test.js. New files were engine/discrepancy.js and services/{onboarding,receipts,review-queue}.js under backend/src. Prior 102 passes predate the latest assistant rewrite.

## B. Completed work
Recovered the working tree inventory. The current branch includes all six historical milestones.

## C. Current working state
Existing loopback listeners 5000 PID 2432 and 5001 PID 21564 belong to earlier sessions. Preserve both. No new server yet.

## D. Pending work
Repair the assistant lint failure, establish the current baseline, verify migrations and demo, then validate assistant privacy/evidence, implement offline scam checks, verify optimizer and update contracts.

## E. Known risks
Code approval differs from human verification. Check application-window defaults and legacy TLS opt-in. Avoid sending citizen text to providers.

## F. Claude continuation instructions
Check git status, latest milestones and this file before editing. Use PowerShell from backend for tests. Preserve both databases and all secrets.

Baseline after repairing the internal NUL translation slots: ESLint and Prisma validation passed. Both DBs have all three migrations. Full run 101 passed, one failed because the old AI-path test asked a newly deterministic question. Exercising the same AI contract using an open-ended scheme question preserves the regression test.

Recovery checkpoint: all 102 tests passed after fixture adjustment. Synthetic demo completed on loopback 5002, PID 15160, AI and ingestion disabled. No frontend files. Full staged paths are in the recovery commit.

Assistant milestone following ea8401c: backend/src/services/assistant.js routes local intents and selects exact official passages for open-ended explanations. Only public evidence goes to either adapter and its shared cache. Draft locale frames retain original scheme wording. backend/src/lib/ai.js scopes cooldown by explicit provider dimensions and respects Retry-After. backend/tests/{assistant,platform,lib}.test.js verify offline routing, privacy, claim rejection, quota and fallback. Lint clean; 114/114 passing. HTTP timing measurements follow in final checkpoint.

Assistant commit 60c7e9a. Scam checkpoint adds backend/src/engine/scam-check.js (analyzeMessage, inspectUrl, verify), mounts the public 30/minute POST /api/v1/tools/scam-check in backend/src/app.js, and exercises 34 cases in backend/tests/scam.test.js. Normalized whole aliases, full evidence passages, mandatory age ranges, same-period premiums and parsed URL boundaries are checked locally. No message, credentials or submitted link is returned, logged, fetched or written by the analyzer. Unrecognized fees, dates, benefit types, conditions and paraphrases remain unverified. Source wording or supported claims cannot authenticate the sender. Lint passed; 148/148 passing.

Assurance and optimizer checkpoint after 4fb1ecb. Corrected unknown windows (nullable windowOpen), the PM SVANidhi lending/application distinction, partial-match alerts, incomplete freshness checks, strict publication checks on direct lookup, and removed legacy TLS and automatic CA acquisition. The five original Punjab entries remain intact for independent corroboration. The admin human-review queue includes the evidence checklist. No human sign-off was performed. An OR prerequisite could break a potential dependency cycle; execution closure now decides reachability. Fixed conflict selection beyond 20 ready targets. 392 original acyclic + 208 additional cyclic oracle comparisons pass. Synthetic benchmark: all three applications ready; independent checklists 7 visits/₹80, deduplicated 3/₹40, exact 3/₹40 (1.24 ms). Lint and 156 tests pass. Public checked sources and final server details below when final verification finishes.

## Claude continuation checkpoint (2026-11-28)

Recovered and committed the previous uncommitted work (09b69c2, 156/156), then added the conflict engine, benefit portfolio/optimizer, family profiles, notification preferences/reminders, freemium metering, sandbox payments and AI economics, plus security fixes (GCM tag length, key rotation, enforced AI budget, backoff, rate limits). Migrations 0004/0005 are additive and applied to both DBs. 195/195 tests, lint clean, 87 OpenAPI paths. Full details, benchmarks, completion matrix and continuation checklist: FAIRSHARE_BACKEND_REPORT.md. Demo: `npm run demo:fairshare`.


## Claude continuation checkpoint 2 (2026-11-28)

Perf fix (formatter reuse), backend gaps closed (yearly plan, shared AI budget, member rechecks/alerts, key-rotation tool, chat idempotency + member questions, Plus report), fee-scam gap fixed, migration 0006 applied to both DBs, System Lab (73 scenarios) with browser console verified in Playwright. 211/211 tests, lint clean, live verification 98/98 quotes. See FAIRSHARE_BACKEND_REPORT.md Part A and JUDGE_GUIDE.md.
