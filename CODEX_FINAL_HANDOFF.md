# FairShare: final handoff for Codex (2026-11-29)

Start here, then read [LIVE_INTEGRATION_REPORT.md](LIVE_INTEGRATION_REPORT.md). Branch: `frontend/development`.

Commits:
- `cce491e`: live catalogue, link audit, Saathi upgrades, credits
- the commit after it: the enrichment pipeline

## Files changed in this session

**New files**
- `backend/src/services/enrichment.js`
- `backend/src/data/enrichment-targets.js`
- `backend/scripts/enrich.js`
- `backend/tests/enrichment.test.js`
- `backend/data/enrichment-state.json` (checkpoint; public data only)

**Modified files**
- `backend/src/config.js`: `GEMINI_CHAT_MODEL` now defaults to `GEMINI_MODEL`
- `backend/src/app.js`: wiring for the enrichment service
- `backend/src/services/assistant.js`: Saathi explains enriched schemes
- `backend/src/services/assistant-language.js`: removed the over-broad alias "suraksha yojana", which matched Janani Suraksha to PMSBY
- `backend/package.json`: new `enrich` script

The earlier work (catalogue, link audit, alerts, credits, frontend) is listed in commit `cce491e`.

## Enrichment pipeline

`enrich.js` (command line) runs `enrichment.run`. That function reads the batch and checkpoint, then calls the existing `ingestion.processSource` for each target, at most 4 at a time. `processSource` already does the work:
1. `sources.fetchSource`: HTTPS, gov.in/nic.in allowlist, verified TLS, page snapshot
2. Gemini extraction (`GEMINI_MODEL`)
3. `buildProposal`: every quote must appear verbatim on the page
4. a `SchemeRuleVersion` stored as **PENDING_REVIEW**, origin AI_EXTRACTED

The checkpoint is written after every item, so a stopped run resumes where it left off. Already-processed content is skipped by its source hash.

Nothing is ever approved automatically. Approval goes only through the admin review queue and `store.approve()`.

**How Saathi uses enriched schemes:** `enrichment.lookup` lets Saathi explain them with their validated quotes, and it always says the eligibility rules are under review.

**Trust levels** come from `enrichment.levels()`, read from the database:

| Level | Count now |
|---|---|
| 1. Discovered (data.gov.in registers) | 934 (708 citizen-facing) |
| 2. Enriched: official page plus validated proposal, pending review | 5 schemes (JSY added this session; 4 are older ingestion proposals) |
| 3. Executable approved rules | 14 |
| 4. Human-reviewed | 0 |
| 5. Confirmed open applications (cited OPEN window) | 0 |

### Commands (from `backend/`)

```
npm run enrich -- --status                      # counts + checkpoint
npm run enrich -- --batch 5 --concurrency 2     # next pending targets
npm run enrich -- --only jsy,pmfby --force      # re-run specific targets
npm run enrich -- --retry-failed                # retry failed/rejected
```

**To add a scheme:** probe the URL first. It must load through `checkUrl` in `src/services/link-audit.js` and return server-side text. Then append it to `src/data/enrichment-targets.js` and run `npm run enrich`.

### Latest live batch (10 targets)

- **JSY** (nhm.gov.in): PROPOSED_FOR_REVIEW, confidence 0.8.
- **NSP:** NOT_A_SCHEME_PAGE.
- **The other 8** (PMFBY, PM-JAY, Soil Health Card, PM Internship, NAPS, e-Shram, PM-SYM, PM Surya Ghar): FAILED with NO_CONTENT. Their official sites render on the client, so there is no server-side text to extract.

## Application links

`src/data/application-links.js` and `LINK_AUDIT.md` are unchanged from the previous checkpoint:

- 38 URLs checked
- 16 of 21 curated schemes have a working entry: 1 online application, 1 registration entry, 6 official instruction pages, 8 offline routes
- 5 are unknown (Punjab site unreachable)

Broken links are withheld. Enriched schemes have no classified application route yet.

## AI providers (live, 2026-11-29)

| Path | Result |
|---|---|
| Gemini primary `gemini-3.1-flash-lite` | `mode: ai`, 9 citations, 2.9 s |
| Groq `openai/gpt-oss-20b` | `mode: ai`, 9 citations, 1.1 s |
| Gemini error → Groq | `mode: ai`, 1.1 s |
| Both fail | deterministic cited fallback, 0.2 s |

`gemini-4-hydrogen` was out of quota earlier in the day. With `GEMINI_MODEL=gemini-3.1-flash-lite` set in `.env` and the new default, chat now uses flash-lite.

## Tests (final run)

- Backend: 349/349, lint clean
- Frontend: 43/43
- Production build: OK

**Browser journey:** registration, profile recalculation, document confirmation, catalogue, Saathi, alerts and Apply links were last browser-tested in the previous checkpoint. The changes in this session (enrichment, Saathi) were verified with in-process probes (`scripts/saathi-probe.js`) and the tests above, not in a browser.

## Remaining tasks, most important first

1. **Find enrichment sources that serve text.** Add server-rendered official pages or PDF guidelines (`extractPdfText` already exists) for PMFBY, PM-JAY, scholarships, PM-SYM and the others, then run `npm run enrich`. Do not add pages that render on the client.
2. **Review the enriched proposals by hand.** Proposals such as `janani_suraksha_yojana` sit in the admin review queue. Approve only after checking them against the official source; only then do they reach eligibility decisions.
3. **Classify application routes** for newly approved schemes in `application-links.js`, then run `npm run links:audit`.
4. **Request credentials.** Ask myScheme or API Setu for an API key. Do not retry the blocked endpoints without one.
5. **Punjab sources.** The sswcd site is unreachable from the verified fetcher; find a corroborating official source.
6. **Clean up port 5187.** Stop the stale server there (PID 27076; this session wasn't permitted to).

## Startup

From `backend/` (PowerShell for tests):

```
npm ci; npm run db:migrate; npm run db:test:migrate
npm test; npm run lint
npm start                 # API on PORT (.env: 5000), 6-hourly catalogue sync scheduled, no overlap
```

From `frontend/`:

```
npm ci; $env:VITE_API_ORIGIN="http://localhost:5000"; npm run dev
```

`CORS_ORIGINS` must include `http://localhost:5173`.

**URLs**
- Frontend: http://localhost:5173
- API: http://localhost:5000/api/v1
- Sync status: http://localhost:5000/api/v1/catalog/status
- Swagger: http://localhost:5000/docs

(The previous session tested on alternate ports, 5188 for the API and 5174 for Vite, because 5187 was occupied.)

## Release checkpoint (latest)

- Enrichment: 13 schemes / 15 versions PENDING_REVIEW (PMFBY, Soil Health Card, PM-JAY, PM Internship, e-Shram, PM-SYM, JSY, NMMSS, PM-KUSUM + older). Failed: NAPS, PM Surya Ghar (no static text); PM-Kisan EXTRACTION_REJECTED; NSP not a scheme page. Nothing approved.
- Review checklist regenerated: `node --env-file=.env scripts/pending-review.js` → PENDING_SCHEME_REVIEW.md. Approve only after human check (admin review queue).
- Counts: 934 discovered (708 citizen-facing) · 13 enriched pending · 14 executable · 0 human-reviewed · 0 confirmed open.
- AI: Gemini primary (gemini-3.1-flash-lite) `ai`, Groq `ai`, failover `ai`, deterministic fallback OK. Direct per-model Gemini checks fell back right after the batch (likely per-minute limit).
- Browser journey `node --env-file=.env scripts/browser-citizen.js`: 7/7 PASS.
- Tests: backend 355/355, lint clean, frontend 43/43, build OK.
- Not done: headless-browser rendering fallback for client-rendered portals (needs an isolated, allowlisted Playwright fetch with SSRF/TLS limits); application-route classification for newly approved schemes.
- Parliament photo attribution shown in the app footer (GODL-India).
