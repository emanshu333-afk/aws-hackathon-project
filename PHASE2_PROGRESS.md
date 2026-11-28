# Phase 2 progress (resume file)

Server for testing: **port 5001** (an older pre-session `npm start` still holds 5000 with old code; not ours to kill).
Run tests from **PowerShell**: `cd backend; npm test`.

## Done
- [x] P0 stabilise: 89/89 baseline tests passing; port 5000 investigated (stale `cmd /c node src/server.js`, started 13:42).
- [x] Accuracy audit:
  - NSAP corrected to Guidelines Oct 2014 (IGNWPS 40+ ₹300; IGNDPS 18+, 80% or dwarfism ₹300). NFBS → PENDING (age range unresolved).
  - PMUY gained the missing category pathway; PMMVY gained its exclusion + ASHA/AWW pathway.
  - PM Vishwakarma trade wording corrected; criterion (v) unreadable → PARTIAL.
  - Known gaps / completeness recorded per scheme.
- [x] PMAY-U → 2.0 guidelines (income ≤ ₹9 lakh, 20-year rule); PM SVANidhi → current guidelines (lending to 31-03-2030). Both activated.
- [x] Punjab: 5 State schemes (old age, widow/destitute, dependent children, disabled, acid victims). Fetched via scoped `LEGACY_TLS_RENEGOTIATION_HOSTS=punjab.gov.in` (certs still verified).
- [x] PMAY-G → PENDING (operational period unconfirmed). PM-KISAN (untrusted TLS root) and PM-JAY (JS-only pages) unresolved.
- [x] 196 citation quotes verified verbatim against fetched official text.
- [x] Migration 0003 (assurance, human verification, etag, notification dedupe, receipts).
- [x] Optimizer (`src/engine/optimizer.js`) + pathfinder bridge + action catalog. Exact DFS matches an independent oracle on 392 random cases.
- [x] Seeder withdraws curated versions that the audit moved to PENDING.

## Next
- [ ] Wire: pathfinder endpoint, dashboard sections (classify), receipts, notification dedupe, re-evaluation on rule change, non-blocking freshness + conditional GET, human-verify + review queue export.
- [ ] Chat: timings, deterministic intents (en/hi/pa), claim validation.
- [ ] Onboarding contract (stable target ids, skip/restart, offline hi/pa, speech text).
- [ ] Discrepancy detection (Levenshtein), SSRF/AI backoff tests, key versioning.
- [ ] Benchmark script + JSON; docs, OpenAPI, Postman, contract tests; demo (in-process offline mode).
