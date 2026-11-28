# Test report — 2026-11-28

Environment: Windows 11, Node 24.19.0, PostgreSQL 18.6, Vitest 4.1.12. Command: `npm test`, run from **PowerShell** in `backend/`.

> ⚠️ Run tests from PowerShell or cmd. In Git Bash the drive letter appears as `c:`, so Vitest loads two module copies and every suite fails with `Cannot read properties of undefined (reading 'config')`.

## Automated results

**89 passed, 0 failed, 0 skipped** across 5 files (about 4.2 s). Repeated runs were identical.

| File | Tests | Scope |
|---|---|---|
| tests/core.test.js | 14 | Foundation HTTP infrastructure (DB stub). The OpenAPI test was *strengthened*: it now asserts the original 9 paths still exist **and** the platform paths are present. |
| tests/postgres.test.js | 14 | Foundation auth against real PostgreSQL (unchanged, passing) |
| tests/engine.test.js | 24 | Pure engine: data integrity, three-valued logic, boundaries, nested OR/exceptions, documents, simulation guard, compatibility, barriers, ranking |
| tests/lib.test.js | 19 | Gemini resilience, data.gov.in, SSRF guard, encryption, config, ingestion cross-checks, document helpers |
| tests/platform.test.js | 18 | API + PostgreSQL integration with fake AI, government sites and data.gov.in |

### Required scenarios → where they are tested

| Scenario | Test |
|---|---|
| Fully eligible citizen | engine: "fully eligible citizen" |
| Completely ineligible citizen | engine: "completely ineligible citizen gets no eligible schemes" |
| Incomplete profile | engine: "missing information never means ineligible" |
| Income boundary | engine: PMMVY ₹7,99,999 eligible / ₹8,00,000 not |
| Age boundary | engine: 18/50 inclusive, 51 fails, one day short of 18 + exact unlock date, leap-day birthday |
| State/category/gender-specific | engine: Stand-Up India (SC/ST or woman); PMUY |
| Multiple matching schemes | platform: dashboard; engine: ranking |
| Conflicting / conditional benefits | engine + platform: PM Vishwakarma × MUDRA = CONDITIONAL; uncited pairs = UNKNOWN |
| Missing / alternative documents | engine: PMUY ration card alternatives; platform: checklist |
| Shared eligibility blockers | engine + platform: bank account blocks PMSBY + PMJJBY, resolution via PMJDY, counterfactual unlock |
| Newly eligible notification | platform: popup after resolving blocker; time-based unlock on the 18th birthday |
| Changed government rules | platform freshness: UNCHANGED → CHANGED_RULES_INTACT → REVIEW_REQUIRED (rules not overwritten) |
| Unverified rule extraction | platform ingestion: hallucinated quote dropped, PENDING_REVIEW, not served until admin approval; lib: buildProposal |
| Invalid API credentials | lib: Gemini INVALID_KEY stops immediately; data.gov.in missing key |
| Gemini quota exhaustion | lib: fallback model + cooldown, all-models exhausted; platform: chat fallback answer |
| Government API failure | platform: freshness UNREACHABLE; open-data available:false; lib: data.gov.in 429 |
| Missing BHASHINI credentials | lib: translator fallback; platform: tour via Gemini, BHASHINI reported unavailable |
| Invalid uploads | platform: non-PDF bytes 415, PDF with JavaScript 415, oversized 413 |
| Unauthorized access | platform: 401 without/forged token, 403 admin route for USER, IDOR 404 |
| Malicious inputs | platform: unknown fields, SQL-like strings, path traversal, script tags; lib: prompt-injection wrapper |
| Simultaneous requests | platform: 3 concurrent profile PATCHes merge; 25 parallel requests |
| Multilingual responses | platform: Hindi chat + tour (fake AI); live run below |
| Database failure | core: readiness 503 and generic errors with a DB stub |

## Live checks against real services (not mocked)

| Check | Result |
|---|---|
| PostgreSQL dev DB | Connected (PostgreSQL 18.6, UTF8). Migration 0002 applied to dev and test. |
| Gemini key + model | `gemini-3.8-flash` listed and working. Latency was 30–90 s with default thinking, about 1.7 s with `thinkingBudget: 0`. |
| data.gov.in key | HTTP 200; `lists` filtered by title returns scheme datasets (e.g. 8,837 matches for "Jan Dhan") |
| `npm run schemes:verify` | 13/13 active schemes reachable; **all cited quotes still present (0 missing)**. NSAP page reports CHANGED_RULES_INTACT (dynamic page content). |
| Live ingestion (`npm run ingest https://www.pmuy.gov.in/faq.html`) | 28 s. Proposal stored as `pmuy` v2, PENDING_REVIEW, confidence 0.90, flagged "DIFFERS FROM APPROVED RULES" (it missed the poor-household categories), so a reviewer would reject it. |
| End-to-end demo (`npm run demo`) | All 14 steps passed against a live server, including a Hindi tour, Hindi chat (5–9 citations, about 10–22 s), a live freshness check, time-travel unlock and the review queue. |
| Log privacy | Test-run logs searched for synthetic DOB, income, phone, email and password: 0 occurrences |
| Lint / audit | ESLint clean; `npm audit --omit=dev`: 0 vulnerabilities |

## Defects found and fixed during testing

1. The engine crashed on fields missing from the catalog. Fixed: it now degrades safely, and validation still rejects such fields.
2. "Coming soon" promised unlock dates while other rules were unknown, and showed a 2068 pension date. Fixed: a date is only shown if all rules pass on it, within a 1-year horizon. A regression test was added.
3. Ingestion created a duplicate scheme when Gemini named it "…2.0". Fixed: de-duplication by dedicated host, URL and name.
4. **The test database was WIN1252 and could not store "₹" or Hindi text.** Fixed without deleting anything: the old database was renamed to `tech4society_test_win1252_backup` and a UTF8 `tech4society_test` was created and migrated.
5. Freshness tests depended on snapshots left by earlier runs. Fixed: per-run cleanup.
6. Chat history could exceed the 16 KB body limit. Fixed: history is capped at 6 × 1,000 characters (the existing 413 test was kept).

## Not covered by automated tests

- Real Gemini vision on scanned images (path implemented; tests use local PDF extraction and a fake AI).
- Load testing beyond 25 parallel requests.
- Browser/UI tests (there is no frontend in the repository).
