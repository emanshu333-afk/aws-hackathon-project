# Project status — 2026-11-28

Intelligent Government Scheme Discovery and Eligibility Platform ("Scheme Saathi"). This file describes the backend only; there is no frontend in this repository yet.

## Completed (implemented and tested)

| Feature | Notes |
|---|---|
| Deterministic eligibility engine | PASS/FAIL/UNKNOWN leaves; ELIGIBLE / NOT_ELIGIBLE / NEEDS_MORE_INFORMATION; nested AND/OR/NOT, min/max, exceptions; per-rule explanation and citation; policy eligibility kept separate from document readiness and final approval |
| Verified scheme database | 15 curated central schemes, 114 verbatim citations: **13 approved and active**, 2 held for review (source conflicts). Categories: insurance, pension, banking, women, maternity, housing (pending), entrepreneurship, employment/skills, disability, family support |
| Version history and review | SchemeRuleVersion with statuses and origins; admin approve/reject; audit log |
| Ingestion pipeline | Fetch → text → hash → Gemini extraction → schema validation → verbatim-quote cross-check → diff → PENDING_REVIEW. Nightly cron plus on-demand. Verified live |
| Freshness verification | Live re-fetch with cache, quote check, warnings, never overwrites rules, outage fallback |
| Personalised discovery | Dashboard sections, relevance ranking (not an approval probability), re-evaluation on every update, newly-eligible popup, time-based unlocks (daily job) |
| Compatibility | COMPATIBLE / CONFLICTING / CONDITIONAL / UNKNOWN from cited rules only; dependencies; recommended combination |
| Barrier resolution | Correctable blockers, missing documents with alternatives, shared blockers, cited/general resolution plans, counterfactual unlocks, prioritised actions, guarded simulation |
| Document pathfinder | Checklist, self-declaration, PDF/JPEG/PNG upload, local PDF text extraction and classification, optional consented Gemini vision, expiry and inconsistency detection, confirmation before saving, encrypted storage, no raw file persistence |
| Assistant | Grounded multilingual chat with citation validation, navigation and ask-field hints, deterministic fallback; translated onboarding tour |
| Translation | Gemini provider; BHASHINI adapter slot (blank credentials handled) |
| data.gov.in | Open-data datasets per scheme, cached, rate-limit safe |
| Security | See SECURITY.md |
| Docs | API.md, ARCHITECTURE.md, SECURITY.md, TEST_REPORT.md, FRONTEND_HANDOFF.md, DEMO_GUIDE.md, AGENTS.md, OpenAPI (51 paths) |

## Partially completed

- **Scheme coverage:** 13 active schemes, below the 20–50 target. Quality was prioritised: every rule is cited and was live-verified. The pipeline can add more, each needing human review.
- **PMAY-U and PM SVANidhi:** stored but held for review because official sources conflict (details are in each scheme's reviewNotes).
- **Scheme-specific document lists:** documents are listed only where the source states them. PMMVY's document list is marked as general guidance (citation `null`).
- **BHASHINI:** the adapter exists but the API call is deliberately not implemented until credentials are issued.
- **Gemini vision:** the path for scanned images is implemented and has typed error handling, but it was not exercised with a real scanned document.
- **State schemes:** the data model supports `level: STATE` and `state`, but there are no state schemes yet.

## Remaining

- Frontend (see FRONTEND_HANDOFF.md).
- More schemes: PM-KISAN (its source TLS chain is untrusted; needs an alternative official source), Ayushman Bharat PM-JAY (pmjay.gov.in timed out from this network), scholarships (NSP guideline PDFs were fetched but not encoded), PMAY-G (guidelines PDF available).
- Push/SMS notifications (only in-app notifications exist now).
- Shared rate-limit store and encryption key rotation for multi-instance production.

## Integration status (verified 2026-11-28)

| Integration | Status |
|---|---|
| PostgreSQL | ✅ Dev DB UTF8; migrations 0001+0002 applied to dev and test |
| Gemini (`gemini-3.8-flash`, fallbacks `gemini-3.5-flash`, `gemini-2.5-flash`) | ✅ Key valid; structured output working; `thinkingBudget:0` for interactive calls |
| data.gov.in | ✅ Key valid (HTTP 200) |
| Official sites | ✅ 13/13 active scheme sources reachable, 0 missing quotes · ❌ pmkisan.gov.in (untrusted TLS root) · ⏱ pmjay.gov.in (timeout) · JS-only pages (jansuraksha.gov.in, myscheme.gov.in) have no static text |
| BHASHINI | ⚪ Blank by design; Gemini translates |

## Database and migrations

- `0001_foundation` (existing) and `0002_scheme_intelligence` (new, additive: 11 tables, 5 enums, one nullable `User.phoneHash` column; no drops).
- The test database was recreated as UTF8. The original WIN1252 copy was kept as `tech4society_test_win1252_backup`; drop it manually when no longer needed.

## Git

Branch `backend/foundation` (not pushed):
- `b073607` engine + data
- `b2e588f` platform API
- `17bae33` scripts/hardening
- docs commit (this file)

## Known blockers and notes

- An **older backend process** (started 13:42 on 2026-11-28, before this work) was still listening on port 5000 with the old code. It was left untouched. Stop it before `npm run dev`, or use `PORT=5001`.
- Run tests from PowerShell (see TEST_REPORT.md).
- Gemini latency varies (2–22 s for chat). The UI should show a typing indicator.

## Recommended next phase

1. Build the frontend against FRONTEND_HANDOFF.md, starting with the dashboard, scheme detail with citations, popup and action plan.
2. Add 10–15 more schemes through `npm run ingest <official url>` plus human review: NSP scholarships, PMAY-G, PM-JAY, e-Shram-linked schemes, and 2–3 schemes from one state.
3. Resolve the PMAY-U 2.0 and PM SVANidhi conflicts with current guideline PDFs, then approve them.
