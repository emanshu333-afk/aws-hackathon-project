# FairShare backend implementation report

## Finishing checkpoint - 2026-12-03

**WHAT:** Document extraction is now local-only; legacy `consentToAi` is accepted but never enables provider calls. Searchable PDFs continue to work. Images/scanned PDFs without readable text fail closed until local OCR is implemented. Frontend guidance was updated. Confirmation rejects switching document type and preserves an existing proof when a rejected replacement is confirmed. File previews/downloads deny expired retention; cleanup removes expired originals and retains references on cleanup failures for retry.

**WHY:** Prevent identity-document disclosure to external AI, prevent wrong-slot confirmations and avoid losing valid proofs. Removed S3's one-day pending-prefix lifecycle rule: confirmed files retain the same object key and would otherwise be deleted. AWS sync now runs database-aware cleanup and UK/India refresh. Demo defaults disable AI and automatic schedules, cap concurrency, and use seven-day file retention. Schedule must be enabled (or cleanup invoked manually) before keeping files hosted unattended.

**HOW VERIFIED:** 364/364 backend tests across 19 files; 44/44 frontend tests across 4 files; backend lint and frontend build passed. Live `schemes:verify`: 14 schemes, 98 quoted passages, zero missing, zero unreachable. Three NSAP pages changed while cited rules remained intact; this is not human sign-off. No new migration. Existing local baseline before these edits was 363/44.

**NOT VERIFIED / REMAINING:** AWS account sign-in, hosted PostgreSQL, SAM/Docker/CLI tooling, real deployment, S3 live operations, fresh live AI availability, full product browser acceptance, large-scale load, independent security review and broader orphan-file reconciliation. Current DB is laptop-local. AWS console opened to sign-in; no AWS resources created. Frontend build still warns about a ~1 MB minified main chunk. No new APIs are needed for the core demo. No secret values were read into output or changed.

**DELIVERABLES:** `output/pdf/FairShare-Judge-and-Deployment-Guide.pdf` (12 pages), reproducible builder `scripts/build-judge-guide.py`, and `FRONTEND_HANDOFF/INTERACTION_PROMPT.txt`. The PDF and handoff distinguish implemented, tested and externally blocked work. Freeze feature expansion; complete cloud setup and end-to-end acceptance next.


## Frontend integration verification · 2026-11-29

Release source `749a1f7` is retained. Latest regression 224 passed, 0 failed/skipped across 14 files. ESLint clean. Six migrations current in both development and test databases. Actual startup seeded no new versions. The reviewed API is running on localhost:5187 because old instances on 5000 and 5001 returned stale routes. API entry, metadata, readiness and 14 published schemes returned HTTP 200 on 5187.

Separate uncached live checks passed for Gemini Hydrogen (`gemini-4-hydrogen`, 4,068 ms, one call, inventory HTTP 200) and Groq (`openai/gpt-oss-20b`, 535 ms, one call). Each answer passed the existing citation gate.

Chrome exercised a temporary real localhost:5173 page against localhost:5187, covering registration, authenticated dashboard, cited deterministic assistant answer, HttpOnly refresh cookie rotation and logout. Synthetic data was removed. Sparsh's actual frontend source and startup script remain outside this checkout, so screen-level acceptance remains pending. The handoff documents both API-root conventions, exact origins, local launch commands and credentials boundaries. Backend source contracts and weighted completion criteria are preserved.

## Release candidate · 2026-11-29

### Live provider verification · 2026-11-29

Groq authenticated successfully (HTTP 200). With AI enabled and the key present, the missing setting was `GROQ_MODEL`. The local environment now selects `openai/gpt-oss-20b`. Running servers need to reload their environment. FairShare uses Groq JSON object mode and independently checks output shape, citation index and verbatim public passage. The selected model also supports strict JSON Schema. [Groq structured-output documentation](https://console.groq.com/docs/structured-outputs)

| PMSBY overview probe | Observed behavior | Citizen quota delta |
|---|---|---:|
| Inject Gemini HTTP 503, leave Groq live | Two simulated primary attempts followed by one real Groq completion in 889 ms. End-to-end 1,068 ms. Returned citation URL and full quote matched the catalogue and answer. | +1 |
| Repeat through cache | Grounded response in 6 ms, zero outbound attempts. The current analytics event labels cache hits as Gemini even when the original model was Groq. | 0 |
| Simulate complete outage | Local cited fallback in 784 ms. | 0 |
| Simulate unsupported Groq answer | Citation check rejected it and returned the local cited benefit in 206 ms. | 0 |
| Live Gemini only, preferring the previously successful flash-lite model | Two ~9 s timeouts and one quota response. Grounded deterministic fallback in 18,335 ms. Prior run produced a genuine Gemini answer in 19,460 ms. | 0 |
| Both providers live, normal configured routing | Uncached smoke exited zero. Groq returned a grounded answer in 1,261 ms end to end after two provider attempts. | Unmetered smoke |

Quota deltas were read from the real billing service against a disposable PostgreSQL test account, deleted afterwards. The model list also returned `openai/gpt-oss-120b`, `openai/gpt-oss-safeguard-20b`, `qwen/qwen3.8-27b`, `allam-2-7b`, `canopylabs/orpheus-arabic-saudi`, `canopylabs/orpheus-v1-english`, both `meta-llama/llama-prompt-guard-2-{22m,86m}` variants, `whisper-large-v3` and `whisper-large-v3-turbo`. Listing establishes visibility. Only the selected Groq model was generation-tested. Full regressions passed 224/224 across 14 files, zero skipped, ESLint clean. The API, dependency versions, production code and completion weights are unchanged.

This section supersedes the historical assessments below. Baseline `2d2ff0b` reproduced at 215 passing tests. The resumed workspace reproduced 223 passing tests. The release candidate reached **224 passing across 14 files, zero failed or skipped**, including PostgreSQL, concurrent requests and frontend route contracts. No schema migration was needed. Use [the technology guide](FAIRSHARE_TECHNOLOGY_GUIDE.md) for the pinned stack, security parameters and algorithm variants.

| Release check | Observed result |
|---|---|
| System Lab | 73 existing + 4 new scenarios. Playwright drove Chrome 158.0.8127.37 through login, a single scenario and Run All. 77 passed, 0 failed, 0 blocked, 4.083 s in Run All and 4.565 s on repeat. After recovery, all 77 passed again in 4.307 s. |
| Isolated local HTTP | 160 cached scheme requests, 8 workers, 0 errors. Median 6.35 ms, p95 16.59 ms, maximum 32.36 ms, 1,013 requests/s. Four workers made 8 authenticated requests to each of dashboard and offline chat. Median/max 27.85/74.05 ms and 14.04/23.08 ms respectively. On the final repeat, discovery p95 was 24.61 ms at 500 requests/s, and dashboard/chat medians were 40.14/19.50 ms, again with zero errors. Recovery run: 880 cached requests/s, 17.64 ms p95, dashboard/chat medians 28.32/15.63 ms and zero errors. Small loopback samples give no production capacity estimate. |
| Optimizers | On 300 seeded synthetic instances, exact/deduplicated/independent mean costs ₹126.77/₹144.47/₹203.00 and visits 3.53/3.94/7.85. Equal ready counts in all 300. Exact document search p95 0.22 ms. At 24 vertices greedy lost on 30/50 graphs, exact p95 1.48 ms. Costs and conflicts are benchmark assumptions. |
| Engineering checks | ESLint clean, npm audit 0 known vulnerabilities, six migrations current, offline demo finished. Browser and load jobs ran locally. Hosted workflow execution is unverified. |
| Official citations | 98 quotes across 14 published schemes, 0 missing or unreachable. Eleven unchanged pages, three changed with rule quotes intact (IGNDPS, IGNOAPS, IGNWPS). Human review is still pending. |
| Provider smoke | Authenticated Gemini model inventory returned HTTP 200. Original assistant exhausted its ~3 s budget. A direct generation attempt returned HTTP 503 high demand. Uncached assistant probes with revised timing still returned deterministic fallback after provider errors/timeouts. On resumption the model returned unsupported wording, which the evidence gate rejected. The Gemini schema now limits its answer to the supplied quotes. One fresh PMSBY overview returned mode ai, grounded true, gemini-3.1-flash-lite, 19,460 ms and four provider calls. Unavailable or rejected overview requests now return the cited local benefit passage. Subsequent live secondary verification is recorded above. |

**What changed.** Four cross-field contradictions now prompt clarification and mask the affected facts during evaluation. Known-expired documents are excluded across the citizen profile and planner. An expiring document carries a renewal step, issuer and links. Only approved cited prerequisites can produce a schedulable renewal. Explicit ISO application deadline claims are compared against cited windows, with missing evidence or invalid dates left unverified. Closed windows suppress current opportunities independently of underlying policy eligibility. Unknown scheme combinations retain uncertainty. Chat permits 9 s per provider attempt within a 22 s assistant budget by default. Retries share one citizen reservation while actual provider calls consume the operating budget individually.

### Weighted release assessment

| Subsystem | Weight | Baseline units | RC units | Evidence for change or remaining gap |
|---|---:|---:|---:|---|
| Eligibility | 15 | 5/6 | 6/6 | Cross-field clarifications, missing-data and API tests |
| AI assistant | 12 | 8/9 | 9/9 | Second adapter implemented and fault-tested. Both adapters produced live grounded answers. Current Gemini availability is intermittent. |
| Scam detector | 8 | 6/7 | 7/7 | Cited deadline matches, mismatches and uncertainty |
| Conflict | 10 | 6/7 | 6/7 | Additional official compatibility evidence outstanding |
| Document planner | 8 | 4/5 | 5/5 | Expiry boundary and evidence-gated renewal planning |
| Portfolio | 10 | 5/7 | 5/7 | Missing real scheme renewal data and independently verified benefit receipt |
| Family | 8 | 6/6 | 6/6 | Existing tests |
| Ingestion and verification | 7 | 5/6 | 6/6 | Re-audited expired-scheme handling in evaluation, discovery and planning |
| Notifications | 6 | 8/8 | 8/8 | Existing tests |
| Plans and metering | 8 | 6/6 | 6/6 | Existing concurrency/refund tests |
| Payments | 5 | 3/4 | 3/4 | Signed sandbox only |
| AI economics | 3 | 3/3 | 3/3 | Existing usage accounting |

Overall = sum of weight × completed fraction = **94.46/100**, previously 86.7. The earlier report documents the weights but omits the denominator for the supplied 89.1% unblocked baseline. Our explicit reconstruction excludes live payments (5/4 points) and externally verified receipt (10/7 points). That reproduces 89.1% at baseline and gives **94.4643/97.3214 = 97.1% unblocked** now. Compatibility and scheme renewal evidence still count against both scores. These percentages measure checklist coverage. They do not measure accuracy on real applicants.

### Decisions on outstanding scheme evidence

- NFBS has stronger evidence for the revised 18–59 age band and ₹20,000 grant. A government order explicitly revises the older thresholds, and a later ministry summary corroborates it. Leave publication and exact boundary wording to the reviewer, retaining both source versions. [Revision order](https://sje.rajasthan.gov.in/Schemes/Central%20Pension3.pdf) · [Ministry summary](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2210378) · [Older FAQ](https://rural.gov.in/sites/default/files/NSAP_FAQ.pdf)
- PMAY-G continuation through FY 2028–29 supports programme duration. Revised exclusions require rule-by-rule review. The programme end year supplies no individual application deadline. [Cabinet continuation](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2043921) · [Eligibility revisions](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2080091)
- Five Punjab entries stay withheld. The official service directory corroborates services but does not independently establish every eligibility rule. [Punjab service directory](https://punjab.gov.in/wp-content/uploads/2020/04/Services-provided-womenchild-1.pdf)

**Freeze decision.** Freeze the backend contract for frontend integration and the offline judging path. Keep sustained provider reliability, human evidence approvals, real payments/benefit receipts, deployment operations and Sparsh’s product UI acceptance open. The latter UI is outside this checkout. The older dated reports below are historical.


Audience: the FairShare team (presenting to judges) and whoever continues the backend.
All people in tests, demos and benchmarks are synthetic. No real payment, government application or external AI call was made while producing this report. (The live citation check below fetched public government pages only.)

---

# Part A — Continuation session (System Lab, remaining gaps, monetization UX)

**Starting point:** `cdcc400`, clean tree, 195 tests. **End:** `d1bf922` + docs commit, clean tree, **211/211 tests (11 files), lint clean**, migrations through **0006** on both databases.

## A1. What changed (simple language)

| Area | What was done | Evidence |
|---|---|---|
| Baseline defect | Suite was red under load: 1 timeout in the concurrent-dashboard test. Root cause: `Intl.DateTimeFormat` constructed ~thousands of times per dashboard (113 µs each). One shared formatter: **barrierReport 110 → 13.6 ms, evaluateAll 8.2 → 1.4 ms**. | `ce7e241`; suite green |
| Fraud protection gap | "PM Ujjwala: pay ₹500 *processing fee*…" was **not flagged**. Fee rule now covers processing/activation/service fees and "pay/transfer ₹N" (genuine premiums excluded). | `scam.test.js` +4 cases |
| Yearly plan | ₹499 / 365 days from config; interval stored on orders and subscriptions; client cannot send a price (strict schema → 400). | `fairshare.test.js` |
| Shared AI budget | Daily provider ceiling now shared by all server instances (`ProviderBudget`, one conditional upsert); per-process fallback if the DB is unreachable. 12 parallel takers vs limit 4 → exactly 4. | test |
| Family alerts & rechecks | Members re-evaluated on create/update and nightly; owner notified of genuine transitions by *relationship* ("Your parent may now qualify…"), never the member's name; idempotent. | test |
| Key rotation tool | `npm run keys:reencrypt [-- --dry-run]`: re-encrypts every encrypted column under the current key with compare-and-set; optional owner scoping. | test rotates and restores |
| Assistant | `memberId` questions use that member's facts (404 across accounts); `Idempotency-Key` replays without re-charging. | test |
| Plus report | `GET /me/portfolio/report` (Markdown download, no profile facts), `reportExport` entitlement. | test |
| Portfolio honesty | Same-kind cash benefits split across status groups are listed in `totals.crossGroupOverlaps` so groups never look additive. | test |
| **System Lab** | 73 one-click scenarios + browser console (see A3). | `lab.test.js`; browser run 73/73 |
| Live verification | `npm run schemes:verify`: **14 schemes, 98 quotes, 0 missing, 0 unreachable**; IGNOAPS/IGNWPS/IGNDPS pages changed but all quotes intact (`CHANGED_RULES_INTACT`, flagged, nothing auto-published). Withheld Punjab entries untouched. | run log |

Migration **0006** (additive): `Subscription.interval`, `PaymentOrder.interval` (default `monthly`), `ProviderBudget`, `MemberEligibilitySnapshot`.

## A2. How the main new pieces work

**System Lab — WHAT:** an admin-only page (`/lab/`) where judges click buttons that run real backend code. **WHY:** judges can see failure handling, security and paywall enforcement instead of trusting slides. **HOW (simple):** each button feeds a synthetic input — a fake "Gemini is down" response, a forged payment message, a scam text — into the same code citizens use, then checks the result. **HOW (technical):** `src/services/lab.js` builds a real `makeAi()` with a fault-injecting HTTP transport and a real assistant; billing scenarios go through checkout and the HMAC webhook path; fixture schemes live in memory (`lab_fixture_*`, labelled "LAB FIXTURE"); HTTP-level scenarios start a temporary listener on the same Express app and use normal session tokens; pass/fail = all checks true. **TECHNOLOGY:** dependency injection, controlled fault simulation, scoped side effects. **PROOF:** `tests/lab.test.js` runs all 73 through the API; Playwright run in a real browser: 73 pass, 0 fail, 6.4 s. **LIMITATIONS:** proves our handling of simulated provider responses, not Google's real behaviour; a lab run is not a load test. **JUDGE ANSWER:** "Only the outside world is faked; retries, cooldowns, validation, quotas and webhooks are the production code."

**Shared AI budget — WHY:** with two server instances each previously allowed the full daily budget. **HOW:** key `gemini:<IST date>`; `INSERT … ON CONFLICT DO UPDATE SET used = used + 1 WHERE used < limit RETURNING used`.

**Family rechecks — HOW:** `MemberEligibilitySnapshot` stores each member's last status per scheme; the same "genuine transition" rule as for account holders (first evaluation never notifies).

**Key rotation — HOW:** set the new key as `FIELD_ENCRYPTION_KEY`, the old one in `FIELD_ENCRYPTION_KEYS_PREVIOUS`, dry-run, run, then retire the old key when `remainingOnPreviousKeys` is 0.

## A3. System Lab inventory (73 scenarios)

| Category | # | Simulated input | Real logic executed |
|---|---|---|---|
| AI Intelligence | 4 | Provider replies (hallucination, wrong-scheme sentence, injection text) | makeAi, assistant routing, verbatim evidence validation, untrusted wrapping |
| Reliability and Failure Handling | 5 | 429 + Retry-After, 503, timeout, recovery; in-process clock for Retry-After | retry/backoff, cooldowns, deadlines, deterministic fallback |
| Scam Detection | 9 | Synthetic messages | offline scam checker, redaction |
| Eligibility and Conflicts | 10 | Synthetic profiles; one in-memory CLOSED-window copy of Ujjwala | eligibility engine, conflict engine, family effective profiles |
| Document Optimization | 7 | Synthetic document problems (assumed costs) | optimizer, baseline checklists, cycle detection, dependency graph |
| Benefit Optimization | 7 | Synthetic profiles; one labelled synthetic conflict graph | portfolio, exact vs greedy optimizer, totals |
| Monetization | 15 | Sandbox provider; forged webhook | entitlements, atomic quotas, checkout, signed webhooks, expiry/cancel/downgrade, HTTP 402s |
| Security and Encryption | 9 | Synthetic sample data; random throwaway key | vault (seal/open/tamper/wrong key), HTTP 401/404/400, real limiter factory on an isolated route |
| Notifications | 7 | In-memory fixture schemes | citizen re-evaluation, RULES_CHANGED, scoped reminder runner, DB dedupe, review queue (fixture row deleted immediately) |

**Isolation and safety:** off unless `DEMO_LAB_ENABLED=true`; `settings()` throws if that flag is set with `NODE_ENV=production`; routes require ADMIN; only two synthetic accounts on the reserved `.invalid` domain are modified; reminders, rotation and budgets are scoped; tokens are redacted from responses; same-origin browser requests are accepted only in lab mode. Tests assert 404 when disabled or in production, 401/403 for non-admins, no fixture published, no lab rows on other accounts, and no JWTs in responses.

**Console** (`backend/public/lab/`, no build step, textContent-only rendering): System Lab dashboard (run all, reset, expected vs actual, checks, WHAT/WHY/HOW/TECHNOLOGY/RESULT/LIMITATION, sanitized details, dependency graphs); **Citizen experience** (plan & AI-usage meter, assistant with mode labels and quota, scam checker, portfolio with locked Plus preview, family, notifications, document plan); **Pricing & subscription** (Free vs Plus from the API, monthly/yearly, sandbox checkout with success/failure/retry, subscription settings with cancel/resume and history). Verified in a browser: yearly upgrade free → Plus changed the AI meter 5/5 → 5/100.

## A4. Completion — before vs after (same checklist as Part B, weights disclosed)

| Subsystem (weight) | Before | After | Change |
|---|---|---|---|
| Eligibility (15) | 5/6 | 5/6 | contradictory-input detection still open |
| AI assistant (12) | 7/9 | 8/9 | + family-member questions; multi-provider adapter still open |
| Scam detector (8) | 6/7 | 6/7 | fee-wording gap fixed (quality); deadline-claim verification still open |
| Conflict engine (10) | 6/7 | 6/7 | catalogue coverage limited by data |
| Document planner (8) | 4/5 | 4/5 | document validity inside plans still open |
| Portfolio (10) | 5/7 | 5/7 | renewal data & verified receipt need external data |
| Family (8) | 5/6 | **6/6** | member notifications/rechecks |
| Ingestion & verification (7) | 5/6 | 5/6 | live verification re-run passed |
| Notifications (6) | 7/8 | **8/8** | member-level alerts |
| Plans & metering (8) | 6/6 | 6/6 | + yearly plan, shared budget |
| Payments (5) | 3/4 | 3/4 | live provider externally blocked |
| AI economics (3) | 3/3 | 3/3 | |
| **Backend feature completion** | **83.3%** | **86.7%** | 12.50+10.67+6.86+8.57+6.40+7.14+8.00+5.83+6.00+8.00+3.75+3.00 |

Separate scores (each criterion equally weighted; criteria listed so they can be challenged):

| Score | Criteria met | Result |
|---|---|---|
| Backend correctness & testing | full suite green and re-run ✓; lint ✓; additive migrations applied to both DBs ✓; concurrency tests ✓; negative-authorisation tests ✓; live citation verification ✓; automated browser E2E in CI ✗ (manual Playwright run only); load testing ✗ | **6/8 = 75%** |
| Frontend integration | Lab console covers 10 of the 14 required experiences (assistant, scam, document plan, conflicts, portfolio, family, notifications, pricing, checkout, subscription); missing: onboarding/profile editing, main dashboard, scheme discovery/filtering, scheme detail. The **product frontend is not in this repository** (teammates), so its integration is unmeasured. | **demo console 71%; product frontend: unknown/0% verifiable here** |
| Monetization readiness | configurable plans ✓; monthly+yearly ✓; backend-enforced entitlements ✓; atomic metering ✓; quota UX ✓; sandbox lifecycle ✓; pricing UI ✓; checkout UI ✓; subscription settings UI ✓; cost analytics ✓; live payment provider ✗ (external); validated pricing ✗ | **10/12 = 83%** (sandbox, not revenue) |
| Hackathon demo readiness | offline scripted demo ✓; System Lab 73/73 ✓; judge guide ✓; works with AI off ✓; one-click reset ✓; browser-verified ✓; real Gemini path verified on this machine ✗ (dev server's live AI call fell back) | **6/7 = 86%** |
| Production readiness | shared AI budget ✓; key-rotation tooling ✓; rate limits ✓; security review ✓; live payments ✗; deployment hardening (TLS, secrets manager, backups) ✗; monitoring/alerting ✗; legal review of family/minor data ✗; load testing ✗; production frontend ✗ | **4/10 = 40%** |

## A5. Evidence-based answers

- **Backend complete before this mission:** 83.3% (feature checklist). **Now:** 86.7%. **Remaining backend work:** ~13% of the checklist — multi-provider AI adapter, contradictory-input detection, deadline-claim verification in the scam checker, document validity inside plans, more curated compatibility data, renewal data, live payment adapter (blocked).
- **Frontend remaining:** the product frontend's four missing experiences above plus wiring all screens to the API per `API.md`; the lab console proves every API it uses works.
- **Can we demonstrate monetization?** Yes, end to end in sandbox mode (and say so): quota exhaustion, 402s, pricing, checkout, signed webhook activation, higher limits, cancel/expiry.
- **Can we demonstrate all core intelligent features?** Yes, via the System Lab and the citizen console.
- **Before judging:** create your own admin (`npm run admin:create`), run `npm run lab`, click Reset, rehearse `JUDGE_GUIDE.md`; optionally verify the real Gemini key on the demo machine.
- **Before real users:** live payment provider, deployment hardening and monitoring, legal review (consent, minors, retention), production frontend, pricing validation, load testing, and human sign-off on the three changed NSAP sources.

## A6. Continuation checklist (exact)

1. Product frontend: implement onboarding/profile, dashboard, discovery/filters, scheme detail; reuse API calls from `backend/public/lab/app.js` as reference.
2. Review the three `CHANGED_RULES_INTACT` NSAP sources in the admin review tasks; record human verification.
3. Live payments: provider adapter in `services/billing.js` (`checkout` creates provider order; `handleWebhook` verifies the provider's signature and maps events); set `PAYMENTS_PROVIDER`, `PAYMENT_WEBHOOK_SECRET`; run `fairshare.test.js` webhook tests against provider sandbox payloads.
4. Add Playwright E2E for the lab console to CI (the manual run is documented above).
5. Scam checker: verify deadline claims against cited windows; engine: flag contradictory profile answers generally.
6. Provider-independent AI interface (second adapter) if a second provider is approved.
7. Deployment: TLS termination, secrets manager, DB backups, structured log shipping and alerting; load test dashboard and chat paths.

Test commands: `npm test` (PowerShell), `npm run lint`, `npm run schemes:verify`, `npm run benchmark`, `npm run demo:fairshare`, `npm run lab`.

---

# Part B — First session report (unchanged below)

## 1. Executive summary (plain language)

FairShare already had a strong core: a rules engine that decides eligibility from official sentences, a cautious AI assistant, an offline scam checker and a document planner. This session added the parts that turn it into a product someone could actually run:

- **Conflict engine** – tells a citizen when a scheme they (or someone in their household) already hold blocks another one, quoting the official rule. It never guesses from "similar-looking" schemes and never tells anyone to leave a scheme.
- **Benefit portfolio + optimizer** – one place that lists what you hold, what you applied for, and what you could get; picks the best compatible combination; and refuses to add up things that are not cash (insurance cover, loans, overdrafts).
- **Family profiles** – manage parents, children and siblings with consent, each evaluated on their *own* facts.
- **Notifications** – preferences, no duplicates, a daily cap, reminders only from verified deadlines.
- **Freemium business model** – Free and Plus plans, a per-day AI allowance that cannot be bypassed by parallel requests, a sandbox payment flow with signed webhooks, and an AI cost dashboard with a unit-economics model.
- **Security fixes** – encryption tag-length enforcement, key rotation support, a documented AI budget that was never enforced, retry/backoff, and rate limits.

Result: **195 automated tests pass (was 156)**, lint clean, two additive database migrations applied to both databases, and an 11-step end-to-end demo runs offline.

---

## 2. Repository state

| | Before (start of session) | After |
|---|---|---|
| Branch / HEAD | `backend/foundation` @ `99bb798` + 14 uncommitted files from the previous agent | `backend/foundation` @ latest commit below; working tree clean |
| Tests | 156/156 (with uncommitted work) | **195/195**, run twice (no flakes) |
| Lint | clean | clean |
| Migrations | 0001–0003 | 0001–**0005** (both DBs) |
| OpenAPI paths | 64 | **87** (contract test: every mounted route is documented) |
| `npm audit --omit=dev` | — | 0 vulnerabilities |

The uncommitted previous work was reviewed, verified (156/156) and committed as its own checkpoint (`09b69c2`) before any change.

Historical claims that were re-verified: unknown application windows are not treated as open (re-confirmed in code and a new portfolio test); the AI path only accepts a verbatim official passage, so "a number appears somewhere in the evidence" can no longer validate a claim; the document benchmark reproduces exactly (exact 3 visits/₹40, independent 7/₹80, deduplicated 3/₹40). The five Punjab legacy entries were not touched.

---

## 3–4. Features improved and new features

### 4.1 Scheme Conflict Engine — `backend/src/engine/conflicts.js`

**WHAT.** Reports confirmed conflicts, potential conflicts, conditional pairs, documented-compatible pairs and unknown pairs, plus contradictions in the citizen's own answers.

**WHY.** Applying for a scheme you are excluded from wastes a trip and can look like misrepresentation. Telling people to leave a scheme they hold, on a guess, could cost them real money.

**HOW (simple).** If you already have an Ujjwala gas connection, your household "has an LPG connection". FairShare re-reads the other scheme's official rules with that fact switched on. If an official rule now fails, that rule — with its exact government sentence — is the conflict.

**HOW (technical).** `ENROLMENT_IMPLIES` maps a held scheme to the facts it establishes (structural, not policy: PMUY ⇒ `householdHasLpgConnection`, PMJDY ⇒ `hasBankAccount`, MUDRA/SVANidhi ⇒ loan in last 5 years, PM Vishwakarma ⇒ family member registered). Each candidate scheme is evaluated twice by the existing pure engine: on the profile, and on the profile overlaid with implied facts. A hard block (→ NOT_ELIGIBLE) with certainty CERTAIN is `CONFIRMED_CONFLICT`; time-dependent facts or an ELIGIBLE→NEEDS_INFO shift (an exception such as "unless fully repaid" is unanswered) are `POTENTIAL_CONFLICT` with the questions that resolve it. Scope: PERSON facts come only from your own holdings; HOUSEHOLD facts from anyone in the household; OTHER_MEMBERS (one-per-family) only from *other* members. Documented pairwise statements reuse `compatibilityOf`.

**EXAMPLE.** Sita's sister has an Ujjwala connection. Sita's conflicts show `CONFIRMED_CONFLICT` for PMUY, quoting "There should not be any other LPG connections in the same household.", with the advice not to cancel anything without asking the office.

**TECHNOLOGY.** Three-valued (Kleene) logic engine reused; overlay evaluation (a counterfactual check); no AI.

**PROOF.** `tests/portfolio.test.js` (household LPG, self-holding is not a conflict, MUDRA → potential that the repayment exception clears, one-per-family scope, contradictions, similar pensions stay UNKNOWN); `tests/fairshare.test.js` (through the API with a real household member).

**LIMITATIONS.** Only as good as the cited rules: just 2 schemes declare pairwise compatibility in the catalogue, so most pairs are honestly UNKNOWN. The loan-date check is POTENTIAL because loan dates are not collected.

**JUDGE'S PERSPECTIVE.** "We never infer conflicts from similarity. Every confirmed conflict is a government sentence; everything else is labelled potential or unknown." Innovative part: deriving conflicts by counterfactual re-evaluation of the *other* scheme's own rules, including household scope.

### 4.2 Benefit portfolio and compatible-combination optimizer — `backend/src/engine/portfolio.js`, `backend/src/data/benefit-profiles.js`

**WHAT.** Per person: held / applied / blocked / potential schemes, the *type* of each benefit, missing requirements, next actions, a recommended combination, and honest totals.

**WHY.** Adding "₹2 lakh insurance + ₹10,000 overdraft + ₹10 lakh loan" into a headline figure is the classic misleading welfare app. Citizens also need a single "what do I do next" list.

**HOW (simple).** Every scheme is labelled as cash, insurance, loan, in-kind, etc. Only cash is added up, and only within the same status (what you reported you get vs what you might get). When two cash pensions might not be combinable, FairShare shows a range, not a sum.

**HOW (technical).** `BENEFIT_PROFILES` classifies each scheme and points at an existing cited benefit; a test asserts every amount appears in that verbatim quote. Age-tiered amounts (e.g. IGNOAPS ₹200/month at 60–79, ₹500 at 80+) use the person's own age. Totals use union-find over CONDITIONAL pairs and UNKNOWN same-category pairs → `[largest single, sum]`. The optimizer is an exact **maximum-weight independent set** search (branch and bound, bound = current + remaining weights) over the documented-conflict graph, with held/applied schemes fixed and enrolment-blocked schemes removed. The weight is lexicographic: confirmed-eligible ≫ needs-confirmation ≫ annual cash. Above 24 candidates it falls back to greedy and says so.

**EXAMPLE.** A 70-year-old Punjab widow (BPL): IGNOAPS ₹2,400 + IGNWPS ₹3,600 + Punjab pension ₹18,000. FairShare shows **₹18,000–₹24,000 per year** because no official rule states whether central and State pensions stack. PMSBY is listed but not added ("cover is paid only if the insured event happens").

**TECHNOLOGY.** Graph optimisation (MWIS, branch and bound), union-find, deterministic tie-breaks.

**PROOF.** Exact search equals brute force on 400 seeded random graphs; greedy was worse in some of them (`tests/portfolio.test.js`). Synthetic benchmark below.

**LIMITATIONS.** FairShare cannot verify money received (no government payment integration) — "user-reported" is the strongest status. Renewal rules are not in the cited sources, so the next action says to confirm with the office. State top-ups are not modelled.

**JUDGE'S PERSPECTIVE.** "We'd rather show a range than a wrong number." The exact optimizer matters once real exclusions are added; today's catalogue has few documented mutual exclusions, and we say so.

### 4.3 Family profiles — `backend/src/services/family.js`, `backend/src/modules/family/routes.js`

**WHAT.** Account holders manage household members; each member gets eligibility, conflicts and a portfolio; Plus adds a household plan.

**WHY.** Welfare is usually sought by one person for a whole family (elderly parents, children).

**HOW.** Consent is mandatory: guardian confirmation for minors, attested consent for adults (recorded method + timestamp). Minors may only hold child-relevant fields. Household facts (state, BPL, ration card, LPG…) can be inherited from the account holder and are listed back as `inheritedFields`. Everything personal is encrypted with AAD `member:<owner>:<id>`. Every query is owner-scoped; a foreign id returns 404. Member creation locks the owner's row before counting, so parallel requests cannot exceed the plan limit.

**EXAMPLE.** Sita (31) adds her mother (75). The mother is ELIGIBLE for the old-age pension using her own age and the inherited BPL status; Sita remains NOT_ELIGIBLE.

**PROOF.** `tests/fairshare.test.js`: consent errors, minor field rejection, encrypted row contains neither name nor DOB, five parallel creations → exactly one succeeds on Free, cross-account GET/PATCH/DELETE/portfolio → 404, erasure deletes members.

**LIMITATIONS.** Members do not have their own logins; nightly re-evaluation and NEWLY_ELIGIBLE notifications run for account holders only.

### 4.4 Notifications — `backend/src/services/notifications.js`

Preferences (opt-out per type; transactional SUBSCRIPTION notices cannot be disabled), database-level deduplication (unique `(userId, dedupeKey)`), a per-IST-day cap, read/unread and unread-count APIs. The nightly job adds deadline reminders (only reviewer-set deadlines or OPEN windows with a cited end date — UNKNOWN windows never trigger "closing soon"), document-expiry reminders, and stale-application reminders. Eligibility alerts now pass through the same preferences and cap. Proof: dedupe/opt-out/cap and verified-deadline tests in `fairshare.test.js`. Limitation: the current catalogue has no verified deadlines, so deadline reminders are proven with a synthetic scheme.

### 4.5 Freemium plans, metering, sandbox payments — `backend/src/services/billing.js`

**WHAT.** Free and Plus plans from configuration; daily AI allowance; Plus-only optimizer and household plan; subscription lifecycle with a clearly labelled sandbox provider.

**WHY.** AI calls cost money. FairShare charges for extra intelligent help and convenience — never for access to schemes, eligibility, scam protection or official links.

**HOW (simple).** Verified answers are free and unlimited. Each AI explanation uses one unit of today's allowance — but only if the AI actually answered and the answer was not served from cache. Paying is simulated; Plus turns on only when a signed message from the "payment provider" arrives.

**HOW (technical).** Quota: `INSERT … ON CONFLICT DO UPDATE SET used = used + 1 WHERE used < limit RETURNING used` — one statement, so concurrent requests cannot overshoot; `release()` (idempotent) refunds cache hits, failures, timeouts and rejected AI answers. Payments: idempotent checkout (`(userId, idempotencyKey)` unique), HMAC-SHA256 over the raw body with constant-time comparison, webhook event id as primary key (processed once, in a transaction with a row lock on the order), guarded transitions (PENDING|FAILED → SUCCEEDED, PENDING → FAILED, SUCCEEDED → REFUNDED), renewal extends from the current period end, refund removes exactly the refunded period (REVOKED if nothing remains), lazy expiry on read plus a nightly sweep, cancel-at-period-end and resume. The sandbox is refused when `NODE_ENV=production`.

**EXAMPLE.** Sita uses 5/5 AI explanations; the 6th question still gets a verified, cited answer with "You have used today's AI explanations…". She checks out (₹49, PENDING — still Free), the sandbox webhook arrives, and her limit becomes 100/day.

**PROOF.** `fairshare.test.js`: charging rules (deterministic free, cache hit not charged, provider failure not charged), 20 parallel reservations → exactly 3, bad/missing/tampered signatures → 401, duplicate event → `duplicate:true` with the period not extended twice, malformed order id → handled, failure/renewal/refund/cancel/resume/expiry, production refusal.

**LIMITATIONS.** No live provider adapter (needs merchant account and credentials). ₹49/month and the limits are unvalidated hypotheses.

**JUDGE'S PERSPECTIVE.** "Nothing a citizen needs to access welfare is behind the paywall; the paywall can't be bypassed by double-clicking; and the frontend can never grant itself Plus."

### 4.6 AI economics — `backend/src/services/economics.js`, `backend/src/lib/ai.js`

Every provider attempt and cache hit records feature, model, outcome, plan, tokens (from Gemini `usageMetadata`, thinking tokens counted as output), latency and a cost estimate **only if the operator configured prices** (`AI_MODEL_PRICING`; never invented). Deterministic answers are recorded as `provider: local`. `GET /admin/economics` aggregates requests, failures, rate limits, retries, cache hits, deterministic answers, plan-limited answers, tokens, cost, per-user average and active subscriptions. `POST /admin/economics/unit` computes net revenue per paying user (after an assumed GST share and payment fee), cost per free and paying user, break-even conversion and users needed to cover fixed costs. Every input is echoed as PROVIDED or ILLUSTRATIVE_ASSUMPTION, and the result is INCOMPLETE if AI cost is unknown. No message text is stored (asserted in tests).

### 4.7 AI client resilience — `backend/src/lib/ai.js`

Bounded exponential backoff with equal jitter for transient 500/502/503/504 and network errors (`AI_MAX_RETRIES`, deadline-aware); 429 is never retried in place (Retry-After → cooldown, model-only vs account-wide); `AI_DAILY_REQUEST_BUDGET` enforced; queue deadline and bounded concurrency kept from the previous work.

### 4.8 Scam checker improvement — `backend/src/engine/scam-check.js`

WhatsApp-style messages that begin with the scheme name without a colon ("PMSBY annual premium is ₹20 per year") are now parsed as claims; supported, contradicted and internally inconsistent variants are tested. The rest of the checker (existence vs claims, lookalike domains, OTP/credential detection, no fetching, no storage) was already in place and verified.

---

## 5. Bugs fixed

1. Encryption accepted truncated GCM authentication tags (forgery-resistance weakness).
2. `AI_DAILY_REQUEST_BUDGET` was configured and documented but never enforced.
3. Scam checker missed premium claims phrased without a colon.
4. Erasure (`DELETE /me/profile`) did not cover the new member, preference, usage-counter or analytics data (now covered or detached).
5. Portfolio initially presented an age unlock decades away as an opportunity with a document to-do; conflict-blocked schemes were labelled "POTENTIAL" (both fixed during demo review).
6. Webhook order-id validation accepted non-UUID strings (would have caused 500s).

## 6. Security vulnerabilities addressed

See the new section in `SECURITY.md`. Critical/high: truncated-tag acceptance (fixed), unenforced AI budget (fixed), payment entitlement integrity (designed and tested: webhook-only activation). Medium: missing per-user limits on checkout/family/household (added), malformed webhook ids (fixed). Key-rotation readiness added.

## 7. Algorithms

| Algorithm | Where | Purpose |
|---|---|---|
| Kleene three-valued rule evaluation (existing) | `engine/eligibility.js` | Missing info → UNKNOWN, never NOT_ELIGIBLE |
| Counterfactual overlay re-evaluation | `engine/conflicts.js` | Enrolment-derived, cited conflicts |
| Exact maximum-weight independent set (branch and bound) + greedy baseline | `engine/portfolio.js` | Compatible scheme combination |
| Union-find overlap grouping | `engine/portfolio.js` | Ranges instead of misleading sums |
| Exact document-plan search with cycle detection (existing) | `engine/optimizer.js` | Fewest visits / lowest cost |
| Atomic conditional upsert | `services/billing.js` | Race-free quotas |
| HMAC-SHA256 + constant-time compare; PK-based idempotency | `services/billing.js` | Webhook integrity, exactly-once processing |
| Equal-jitter exponential backoff | `lib/ai.js` | Safe retries |

## 8. Database (additive migrations, applied to dev and test DBs)

- `0004_family_notifications`: `HouseholdMember`, `NotificationPreference`.
- `0005_billing_metering`: `Subscription`, `PaymentOrder`, `PaymentEvent`, `UsageCounter`, `AiUsageEvent`.
Only CREATE TABLE / INDEX and foreign keys on the new tables; no existing column changed.

## 9. API endpoints added

23 new paths (87 total, all in `backend/docs/openapi.json`; request/response notes in `API.md`):
`GET /me/conflicts`, `GET /me/portfolio`, `/me/family` (list/create/get/patch/delete + eligibility/conflicts/portfolio), `GET /me/household/plan`, `GET /me/notifications/unread-count`, `GET|PUT /me/notification-preferences`, `GET /billing/plans`, `POST /billing/webhooks/{provider}`, `/me/billing` (status, usage, history, checkout, cancel, resume, sandbox completion), `GET /admin/economics`, `POST /admin/economics/unit`, `POST /admin/users/{id}/subscription`, `POST /admin/notifications/run-reminders`. Modified: `GET /me/notifications` (filters), `POST /me/assistant/chat` (quota fields, plan-limit mode), `GET /meta` (billing).

## 10. Monetisation and payment readiness

Implemented: plan catalogue from env, entitlements, gating, atomic metering, graceful exhaustion, upgrade (checkout → webhook), downgrade (cancel at period end), renewal, refund, expiry, history, admin test grants (audit-logged), clear separation of FairShare fees from government fees. **Blocked on external dependency:** a live provider adapter. Remaining steps: (1) obtain merchant account and API/webhook credentials; (2) implement a provider adapter that creates provider orders in `checkout` and maps provider events to `payment.succeeded|failed|refunded`; (3) verify the provider's own signature scheme in `handleWebhook`; (4) set `PAYMENT_WEBHOOK_SECRET`, switch `PAYMENTS_PROVIDER`; (5) run the existing webhook tests against provider sandbox payloads.

## 11. Test results (exact)

`npm test`: **10 files, 195 passed, 0 failed, 0 skipped** (run twice). New/changed: `tests/portfolio.test.js` (17), `tests/fairshare.test.js` (11), `tests/lib.test.js` (+6), `tests/scam.test.js` (+5 cases), `tests/core.test.js` (route registry/path count 64 → 87). `npm run lint`: clean. `npm run schemes:verify` was **not** run (no scheme data changed; it requires live access to government sites).

## 12. Benchmarks (SYNTHETIC — seeded, reproducible with `npm run benchmark`)

Document plans, 300 random instances (costs are assumptions, not official fees):

| Metric | Exact joint plan | Deduplicated checklist | Independent checklists |
|---|---|---|---|
| Mean cost | ₹126.77 | ₹144.47 | ₹203.00 |
| Mean visits | 3.53 | 3.94 | 7.85 |

Exact was strictly cheaper than the deduplicated checklist in 36.7% of instances, had fewer visits in 35.3%, and was never more expensive. Ready-application counts matched in all 300. Redundant steps eliminated vs independent checklists: 1,295 in total. Exact solve time: median 0.04 ms, p95 0.26 ms, max 1.21 ms. The fixed 3-application scenario ties the deduplicated checklist (3 visits/₹40) — FairShare does not claim superiority there.

Conflict graphs (50 cases each, edge probability 0.2): greedy was suboptimal in 4/15/22/37/30 cases at n = 5/10/15/20/24 (mean objective gap 2.0–7.3%). Exact p95 solve time was ≤ 1.51 ms at n = 24.

Real catalogue, synthetic personas: portfolio construction median 1.3–2.6 ms. In the demo (in-process, simulated AI transport) assistant replies took 11–26 ms.

## 13. Commits (this session, oldest first)

`09b69c2` checkpoint of previous agent's work · `5482413` GCM tag/rotation/backoff/budget/token accounting · `38dd688` conflict engine + portfolio optimizer · `a548eb0` family, notifications, metering, payments, economics · `80281a3` scam phrasing + erasure · `543a8e6` demo + benchmarks + portfolio honesty · `4f0b34b` webhook/limits hardening · plus the documentation commit that adds this report.

## 14. Important files

New: `backend/src/engine/{conflicts,portfolio}.js`, `backend/src/data/benefit-profiles.js`, `backend/src/services/{family,notifications,billing,economics}.js`, `backend/src/modules/{family,billing}/routes.js`, `backend/scripts/{demo-fairshare,benchmark-portfolio}.js`, `backend/tests/{portfolio,fairshare}.test.js`, migrations 0004/0005. Changed: `lib/{ai,crypto}.js`, `config.js`, `app.js`, `server.js`, `services/{assistant,citizen}.js`, `modules/{citizen,admin}/routes.js`, `engine/scam-check.js`, docs.

## 15. Known limitations and remaining risks

- AI daily budget is per process (multiple instances each get the full budget). A shared counter is a small follow-up.
- No real payment provider; sandbox secret derives from `JWT_SECRET` unless configured.
- Household members have no own login and no nightly notifications.
- Benefit amounts are central rates; State top-ups are not modelled. Renewal rules are not in the sources.
- Only 2 schemes declare pairwise compatibility, so most pairs are UNKNOWN by design.
- Field encryption is server-side at rest, not end-to-end. A bulk re-encryption job for key rotation is not written.
- `AiUsageEvent` keeps `userId` (no content) until citizen-data erasure.
- No idempotency key on chat requests (duplicate requests are not charged twice only when served from cache).

## 16. External dependencies and blockers

Payment provider account and credentials (live payments); Gemini API key and model prices (`AI_MODEL_PRICING`, `USD_INR_RATE`) for real cost figures; independent official corroboration for the five withheld Punjab entries; verified deadline data for deadline reminders.

## 17. Still to implement

Live payment adapter; member-level nightly re-evaluation and notifications; shared (DB) AI budget; key-rotation re-encryption job; chat idempotency keys; exportable reports (listed as a possible Plus feature, not built); provider-independent AI adapter interface beyond Gemini; family-member-aware assistant questions.

## 18. Frontend integration requirements

Use `API.md` (new section) and OpenAPI. In particular: show `totals` ranges when `certain:false` and never sum groups; show `quota` and `verified_template_plan_limit` messages without implying the citizen lost access; show `withdrawalAdvice` with every conflict; send an `idempotencyKey` on checkout and never treat client-side success as activation (poll `GET /me/billing`); show the sandbox label in non-production; ask for consent (adult vs guardian) in the add-member form; badge from `GET /me/notifications/unread-count`; settings page from `/me/notification-preferences`.

## 19. Reproducing the demo

```powershell
cd backend
npm run db:migrate          # applies 0004 and 0005 if not yet applied
npm run demo:fairshare      # 11 steps, offline (simulated AI), synthetic users deleted at the end
npm run benchmark           # synthetic benchmarks
npm test                    # 195 tests (needs .env.test)
```
`node --env-file=.env scripts/demo-fairshare.js --real-ai` uses the configured Gemini key instead of the simulated transport. The original narrative demo (`npm run demo [baseUrl]`) still works against a running server.

## 20. Recommended next tasks

1. Live payment adapter (sandbox of a real provider) using the existing webhook path and tests.
2. Member-level re-evaluation and notifications in the nightly job.
3. Move the AI daily budget to the database (`UsageCounter` with a global key).
4. Curate more documented compatibility statements (with citations) — this directly strengthens the optimizer.
5. Key-rotation re-encryption script using `vault.reseal()`.
6. Frontend: portfolio, family and billing screens per section 18.

---

## Backend completion matrix

Status per subsystem. Completion uses a **weighted checklist**: each subsystem has a weight (sums to 100) and acceptance criteria; the score is weight × criteria met ÷ criteria total.

| Subsystem | Weight | Criteria met | Status |
|---|---|---|---|
| Eligibility engine (tri-state, citations, window separate, explanations/next steps, boundary tests, contradictory-input handling ✗) | 15 | 5/6 | Implemented and tested |
| AI assistant (intents, verbatim evidence, fallback, minimisation, timeout/retry/429/backoff, token+cost tracking, step-by-step guidance; family-member questions ✗, multi-provider adapter ✗) | 12 | 7/9 | Implemented and tested (partial scope) |
| Scam detector (messages, URLs/lookalikes, OTP/credentials, claim support/contradiction, existence vs claim, no fetch; deadline-claim verification ✗) | 8 | 6/7 | Implemented and tested |
| Conflict engine (pairwise, enrolment-derived, household, confirmed vs potential, contradictions, no-withdrawal; catalogue coverage ✗) | 10 | 6/7 | Implemented and tested |
| Document planner (optimizer, cycles, baselines benchmark, API; document validity in plans ✗) | 8 | 4/5 | Implemented and tested |
| Benefit portfolio & optimizer (statuses, benefit kinds, honest totals, exact optimizer, explanations; renewal data ✗, verified receipt ✗ — external) | 10 | 5/7 | Implemented and tested |
| Family profiles (CRUD+consent, isolation, minor minimisation, per-member evaluation, household plan; member notifications ✗) | 8 | 5/6 | Implemented and tested |
| Ingestion & verification (pre-existing: versioning, review queue, freshness flags, audit, controlled publication; expired-scheme handling not re-audited ✗) | 7 | 5/6 | Implemented and tested (pre-existing, not re-audited this session) |
| Notifications (prefs, dedupe, cap, read/unread, verified deadlines, document expiry, eligibility changes; member-level ✗) | 6 | 7/8 | Implemented and tested |
| Plans, entitlements, metering | 8 | 6/6 | Implemented and tested |
| Payments (sandbox lifecycle, verified idempotent webhooks, refund/expiry/renewal; live provider ✗) | 5 | 3/4 | Sandbox implemented and tested; live provider blocked by an external dependency |
| AI economics (events, report, unit model) | 3 | 3/3 | Implemented and tested |

**Weighted backend feature completion: 83.3%** (12.50 + 9.33 + 6.86 + 8.57 + 6.40 + 7.14 + 6.67 + 5.83 + 5.25 + 8.00 + 3.75 + 3.00). This measures backend features against the checklist above, not frontend integration or deployment.

### Readiness

- **Hackathon demonstration readiness: high.** The 11-step demo runs offline in seconds, with clearly labelled simulated AI and sandbox payments; all API paths are documented; 195 tests pass.
- **Feature completeness: ~83%** by the checklist above; gaps are listed in section 17.
- **Production readiness: low to moderate.** Missing: live payments, shared AI budget across instances, key-rotation job, deployment hardening (TLS termination, secrets manager, backups, monitoring), legal review of data handling for family/minor data, and validated pricing. The backend is not yet integrated with a frontend.
