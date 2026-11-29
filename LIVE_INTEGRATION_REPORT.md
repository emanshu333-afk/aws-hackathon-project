# FairShare: final-round live integration report

**Run date:** 29 November 2026 (IST). All figures below come from live runs on this date. Synthetic citizens only. No real applications or payments were made.

## Summary

| Measure | Result |
|---|---|
| Schemes discovered from official sources | **934** distinct schemes from 1,743 register rows in 9 official datasets (data.gov.in OGD API, authorised key) |
| Citizen-facing discovered schemes | **708**. The other 226 are budget programmes such as aid to other countries and defence works. They are labelled *administrative* and hidden unless the user asks. |
| Publicly browsable schemes | **948** = 934 discovered + 14 curated |
| Schemes with verified executable eligibility rules | **14**, unchanged. Discovered schemes never enter the rules engine. |
| Last successful live sync | **2026-11-29 05:47:47 UTC** (11:17 IST): status SUCCEEDED, 9.3 s, incremental |
| Scheme-specific application URLs checked | **38** URLs across 21 curated schemes, through the SSRF-safe official-domain fetcher |
| Working application entries | **16 of 21**. 1 direct online application (PMAY-U 2.0), 1 scheme-specific registration entry (PM SVANidhi), 6 official-instruction pages (PMUY's links to the oil companies' online forms), 8 offline routes. 5 are unknown because the Punjab portal is unreachable. |
| Alerts from real sync differences | 1 digest per user per run. The latest run notified **23 users** about **15 newly discovered** schemes. A failed run notified no one. |
| Gemini | Configured models confirmed available (HTTP 200). Genuine grounded answer from `gemini-3.1-flash-lite` in **2.44 s** with 9 citations. The configured primary `gemini-4-hydrogen` returns **429 RESOURCE_EXHAUSTED** (model quota) on our key. |
| Groq (`openai/gpt-oss-20b`) | Model confirmed available. Genuine grounded answer in **1.09 s** with 9 citations. |
| Gemini → Groq failover | Verified live: Gemini error or 429, then Groq, with one credit charge and no double billing |
| Deterministic fallback | Verified live: both providers failing gives a cited verified answer in **0.2 s** |
| Fractional credits | 0.5 credit for greetings and acknowledgements, 1 for AI answers, 0 for verified answers, off-topic refusals and failed requests. Exact integer half-units; tested for concurrency. |
| Automated tests | Backend **345/345**, lint clean. Frontend **43/43**, production build OK. |

## 1. Live government scheme discovery

### What we investigated and why we did not use it

| Source | Result | Decision |
|---|---|---|
| myScheme API (`api.myscheme.gov.in`) | HTTP 401 without an `x-api-key`. We have not been issued a key. The key embedded in myScheme's own web bundle is not ours to use. | Not used. Requesting a key from myScheme / API Setu is the next step. |
| API Setu myScheme collection | Needs an approved API Setu partner account | Not used (no credentials) |
| National Portal (`india.gov.in/my-government/schemes`) | Its browser calls an unauthenticated `dataservices/getschemes` endpoint, but the Akamai edge returns *Access Denied* to an automated client that identifies itself | Not used. We did not spoof browser headers. |
| myScheme public sitemap | Contains no scheme pages; scheme pages render on the client | Not usable |
| **data.gov.in OGD API** | Works with our authorised `DATA_GOV_API_KEY` | **Used** |

### What is implemented

- **Service:** [backend/src/services/catalog.js](backend/src/services/catalog.js). It synchronises 9 official registers.
  - 3 Union Budget scheme registers: Central Sector 2021-24 and 2019-22, Centrally Sponsored 2020-23.
  - 2 Union Budget subsidy statements.
  - 4 Tamil Nadu State registers.
- **Requests:** paginated at 100 rows per page and serialised with a 1.1 s gap. A 429 response honours Retry-After. The API key is never logged or returned.
- **Incremental sync:** a register is skipped when the publisher's `updated_date` and record count are unchanged, so it costs one metadata call. Verified live: the second run re-fetched only the new or changed registers.
- **Deduplication:** names are Unicode-normalised, case- and punctuation-insensitive, with abbreviations in parentheses removed, and scoped by jurisdiction. Example: PM-Kisan appears in two registers and is stored once with both as provenance.
- **Stored fields:** official dataset ID, name, ministry, level, State, inferred categories, a provenance-only description, source URL, publisher update date, FairShare discovery date, first/last seen, status, and the link to curated verified rules if one exists.
- **What is never stored:** the application URL stays empty unless an official source supplies one. The registers contain no benefits or eligibility, and the description says so.
- **Schedule:** cron `20 */6 * * *` (Asia/Kolkata), plus one bootstrap run on first start. The authorised manual refresh is `POST /api/v1/admin/catalog/sync`; it is admin-only and audit-logged. Page loads read only the database.
- **Failure handling:** a FAILED or PARTIAL run is recorded with per-register errors. The existing catalogue is kept and no notifications are sent.
- **Data model:** migration `0007_live_catalog_credits` is additive. It adds `CatalogScheme` and `CatalogSyncRun`, plus new columns on `Scheme`, `Notification` and `UsageCounter`.
- **API:**
  - `GET /api/v1/catalog`: search, level, State, category, pagination, new, all
  - `GET /api/v1/catalog/status`: last successful sync, last attempt, refreshing, served from database cache, counts, per-register status, unconnected sources with reasons
  - `GET /api/v1/catalog/facets`
  - `GET /api/v1/catalog/{id}`

**Safeguards preserved:** the curated rules, the Punjab corroboration gate, human review and citation checks are untouched. A test asserts that discovered schemes never appear in `store.activeSchemes()`.

## 2. Personalised scheme organisation

[frontend/src/components/PersonalizedSchemeGroups.tsx](frontend/src/components/PersonalizedSchemeGroups.tsx) appears on the dashboard. All data comes from the deterministic engine's `/me/dashboard` and the document checklist. There are six groups:

1. **Eligible based on modelled rules.** Schemes with documents READY are listed first.
2. **Eligible: confirm additional official conditions.** Covers rules with known gaps, a changed official source, or closed applications.
3. **More information required.** Shows the exact questions, with a link to the profile.
4. **Missing or expired documents.** Shown separately from eligibility, with accepted alternatives, the first step to obtain each paper, and the official link.
5. **Newly discovered: eligibility not yet verified.** Comes from the live catalogue, with the user's State first.
6. **Currently not eligible.** A collapsible section with reasons.

Browser test with a synthetic Tamil Nadu profile: after the profile update the engine reported 3 eligible, 1 to confirm, 7 needing information and 3 not eligible. After documents were declared, all three eligible schemes switched to *Documents ready*.

Self-declared documents are not treated as government-authenticated. This behaviour existed before and is unchanged.

## 3. Direct official application links

- Every curated application and source URL was fetched through `safeFetch`. That means HTTPS only, the gov.in/nic.in allowlist checked on every redirect hop, private addresses refused, and fail-closed TLS. `safeFetch` gained an optional redirect trace.
- Report: [LINK_AUDIT.md](LINK_AUDIT.md) and [LINK_AUDIT.json](LINK_AUDIT.json). Re-run with `npm run links:audit`.
- Human classification with evidence: [backend/src/data/application-links.js](backend/src/data/application-links.js). Modes are ONLINE_DIRECT, REGISTRATION_ENTRY, OFFICIAL_INSTRUCTIONS, OFFLINE, CLOSED and UNKNOWN.
- The API exposes `application {mode, url, note, linkStatus}`. A link that the latest check found broken is withheld (`url: null`). No generic homepage is labelled as an application page.

Notable findings:

- **`jansuraksha.gov.in` fails TLS certificate verification.** It is no longer offered as the PMSBY/PMJJBY link; the offline bank route is shown instead.
- **PMAY-U 2.0:** the direct entry is `pmaymis.gov.in/PMAYMIS2_2024/PMAY_SURVEY/EligiblityCheck.aspx`.
- **PMUY:** `pmuy.gov.in/ujjwala2.html` is the scheme's own apply page, linking to the IOCL, BPCL and HPCL online forms.
- **PM Vishwakarma:** "Apply Now" opens the CSC operator login, so FairShare says to register at a CSC.
- **PMMVY:** the citizen login redirects in a loop without a session, so it is not presented as a direct link.
- **Punjab department site:** unreachable through the verified fetcher (network error), so marked UNKNOWN.
- **Frontend:** Apply buttons open in a new tab with `rel="noopener noreferrer"`. Their label follows the mode: *Apply online*, *Register / log in to apply* or *Read official instructions*, with the official note.

## 4. Live alerts

- New type `CATALOG_DISCOVERY`. Users can turn it off, and the existing daily cap applies.
- One digest per user per sync run, deduplicated by run ID. Each digest carries the official source URL and metadata that separates FairShare's discovery time from the publisher's dataset date ("neither is a scheme announcement date").
- Existing alerts are unchanged: newly eligible, rule changes, verified deadlines, document expiry, application reminders.
- Browser test: the Alerts badge showed 1, the card showed the source link and both dates, and *Mark as read* cleared the badge.

## 5–7. Saathi AI

- **Small talk** is answered locally with no provider call:
  - "Hi" → *Hello! I'm Saathi, your government scheme assistant. How can I help you today?*
  - "kya haal hai" → *Main badhiya hoon! Batayiye, aapko kisi government scheme ya document ke baare mein madad chahiye?*
  - Punjabi and Hindi greetings are answered in those languages.
- **"What is X" or a bare scheme name** gives an overview: the scheme's purpose, a cited benefit, "Who can apply" (AND/OR structure preserved), the user's status, the audited application route and the official source. This works for typos ("ujwala yojna kya hai"), Devanagari and Gurmukhi.
- **PMAY:** asks Urban or Gramin, or uses the profile's area when known, and follows up on "city" or "village".
- **How-to-apply** gives the full guide:
  - scheme name and cited benefit
  - the user's status and the questions still needed
  - documents (have / missing), with how to get missing ones
  - numbered official steps
  - the audited link with its mode
  - a verified deadline, or an explicit "no verified deadline"
  - the official source
- **Off-topic** requests get the requested refusal and no charge. Plurals and mid-conversation cases are covered by a regression test.
- **Welfare questions with ambiguous words** ("benefits after marriage") search the live catalogue. Saathi lists the official Tamil Nadu marriage-assistance schemes with their source, asks for the user's State, and filters on the reply.
- **Unknown schemes:** "kisan samman nidhi" names the official register entry and says eligibility is unverified. Nothing found means *"I won't guess"*.
- **Aliases** were extended: Suraksha Bima, Jeevan Jyoti, Atal Pension, Awas Yojana, Matru Vandna.
- **Transcript:** [SAATHI_LIVE_TRANSCRIPT.md](SAATHI_LIVE_TRANSCRIPT.md), 20 turns in English, Hindi, Hinglish and Punjabi, with follow-ups.

## 8. Gemini and Groq

Results are in [AI_LIVE_VERIFICATION.json](AI_LIVE_VERIFICATION.json). Re-run with `node --env-file=.env scripts/verify-ai-live.js`. Only model names, outcomes and latencies are printed; never keys or prompts.

| Check | Outcome |
|---|---|
| `gemini-4-hydrogen`, `3.8-flash`, `3.5-flash`, `3.1-flash-lite` available to our project | HTTP 200, all four |
| `openai/gpt-oss-20b` on Groq | HTTP 200 |
| Gemini primary (`gemini-4-hydrogen`) | **429 RESOURCE_EXHAUSTED** (model-scoped quota), then automatic failover to Groq |
| Genuine Gemini answer (`gemini-3.1-flash-lite`) | `mode: ai`, 9 citations, 2.44 s |
| Genuine Groq answer | `mode: ai`, 9 citations, 1.09 s |
| Failover Gemini → Groq (Gemini error) | Groq reached in 1.79 s. Groq's answer included a number not in the evidence, so the validator rejected it and a verified template was served. |
| Both providers fail | Deterministic cited fallback, 0.2 s |

- Groq sometimes adds facts from its own knowledge, for example PMJDY's launch date "28.08.2014". The evidence validator rejects those answers by design.
- The advisor instruction now explicitly forbids numbers that are not in the cited quotes.
- Only public scheme evidence is sent to providers. Profile facts, Aadhaar numbers and documents are never sent.

**Operator action:** while `gemini-4-hydrogen` is quota-exhausted, every primary call fails over to Groq. To keep Gemini primary, set `GEMINI_CHAT_MODEL=gemini-3.1-flash-lite` in `backend/.env`. That model was verified working; I did not edit `.env` myself.

## 9. Fractional usage credits

- **Units:** accounting is in exact integer **half-credit units** (`UsageCounter.usedUnits`). The migration backfills `usedUnits = used × 2`, so historical usage keeps its value, and the `used` request count keeps its meaning.
- **Costs:** configurable through `CREDIT_UNITS_SMALL_TALK=1` (0.5 credit) and `CREDIT_UNITS_STANDARD=2` (1 credit). Existing premium features keep their configured cost.
- **Atomicity:** a reservation is one conditional `INSERT … ON CONFLICT DO UPDATE … WHERE usedUnits + cost <= limit`.
  - Test: 30 parallel 0.5-credit requests against 4.5 remaining credits; exactly 9 succeeded and the counter ended at exactly 10 units.
  - Release is idempotent.
- **Failover is charged once.** The quota is reserved before the provider chain, and cache hits and failures release it.
- **Zero balance:** a greeting is still answered, with nothing charged.
- **Frontend:** the chat shows "Credits: 0.5/5 used (4.5 left) · 0.5 credit charged".

## 10–11. Frontend and testing

**New and changed screens:**
- live catalogue panel on Explore: sync status, search, filters, pagination, verification badges
- personalised groups on the dashboard
- audited Apply buttons
- alerts with source links
- bullet and numbered formatting in chat
- fractional credit display

Sparsh's design tokens and components are reused, and layouts were checked at mobile width (390 px).

**Automated tests (backend):** [tests/catalog-credits.test.js](backend/tests/catalog-credits.test.js) covers sync, deduplication, incremental runs, failure, notifications, routes, admin-only refresh, catalogue-backed Saathi, fractional credits, concurrency and the backfill. New Saathi regression tests are in [tests/assistant.test.js](backend/tests/assistant.test.js).

**Browser tests:** run against the integrated application (Vite on 5174, API on 5188) with a synthetic citizen:
- registration
- profile update and group recalculation
- document confirmation updating readiness
- live catalogue search and State filter
- Saathi greeting, Hinglish and PMAY guide
- alert badge, read state and source link
- Apply links for PMUY (instructions) and PMSBY (offline, broken TLS portal suppressed)

## Remaining limitations

1. **No myScheme or API Setu access.** The catalogue therefore covers scheme registers from data.gov.in: Union Budget, subsidy statements and some Tamil Nadu registers. These give names and ministries, not benefits, eligibility or application links, and the budget registers date from 2019-24.
2. **Eligibility rules are verified for only 14 schemes.** Every other scheme is browse-only and labelled *eligibility verification pending*.
3. **`gemini-4-hydrogen` is quota-exhausted** (see the operator action above).
4. **Groq answers are often rejected** by the evidence validator when the model adds outside facts. Users then get a verified template answer rather than a wrong one.
5. **Missing official sites:** the Punjab department site is unreachable and `jansuraksha.gov.in` fails TLS verification.
6. **One State only.** State coverage comes from Tamil Nadu registers. Other States' welfare schemes depend on myScheme access.
7. **Old server process.** The process on port 5187 (PID 27076) predates this work; stopping it was not permitted from this session. The new server ran on 5188 for testing.

## How to run the complete application

From `backend/` (PowerShell for tests):

```powershell
npm ci
npm run db:migrate            # applies 0007 (additive)
npm run db:test:migrate
npm test                      # 345 tests
npm run lint
npm run catalog:sync          # one live sync now (add -- --force to re-fetch everything)
npm run links:audit           # live link audit -> LINK_AUDIT.md / .json
node --env-file=.env scripts/verify-ai-live.js   # live Gemini/Groq/failover check
npm start                     # API on PORT (default 5000); schedules the 6-hourly catalogue sync
```

Frontend (`frontend/`):

```powershell
npm ci
$env:VITE_API_ORIGIN="http://localhost:5000"; npm run dev   # http://localhost:5173
npm test; npm run build
```

`CORS_ORIGINS` in `backend/.env` must include the frontend origin (currently `http://localhost:5173`).

**Key URLs (port 5000 shown):**
- `http://localhost:5173`: application
- `http://localhost:5000/api/v1/catalog/status`: live sync status
- `http://localhost:5000/api/v1/catalog?search=kisan`: live catalogue search
- `http://localhost:5000/docs`: Swagger (development)

## Update: enrichment pipeline and AI status (later on 2026-11-29)

- **Enrichment pipeline** (`npm run enrich`): a resumable, checkpointed batch run over `src/data/enrichment-targets.js`. It reuses the existing ingestion path: verified official fetch, then extraction, then verbatim-quote validation, then a `PENDING_REVIEW` version. Nothing is auto-approved.
- **First live batch:** Janani Suraksha Yojana was enriched from nhm.gov.in. Eight official portals render on the client and returned no server-side text, so they produced nothing; this is recorded honestly, with no fallback content.
- **Trust levels now:** 934 discovered (708 citizen-facing) · 5 enriched, pending review · 14 executable · 0 human-reviewed · 0 confirmed open.
- **Saathi** explains enriched schemes from their validated official quotes and says their eligibility rules are under review.
- **AI:** `GEMINI_CHAT_MODEL` now defaults to `GEMINI_MODEL` (`gemini-3.1-flash-lite`).
  - Gemini primary gives genuine answers (2.9 s).
  - Groq gives genuine answers (1.1 s).
  - Failover gives a genuine Groq answer.
  - The deterministic fallback takes 0.2 s.
- **Tests:** backend 349/349, frontend 43/43, build OK.
- **Next steps:** see [CODEX_FINAL_HANDOFF.md](CODEX_FINAL_HANDOFF.md).
