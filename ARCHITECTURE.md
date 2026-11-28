# Architecture — Scheme Saathi

The core principle is that **rules decide and AI explains.** Eligibility is computed by a deterministic, unit-tested rules engine. Its inputs are structured rules, and every rule condition carries the exact sentence from an official `.gov.in`/`.nic.in` source. Gemini is used for only three things: explaining results in simple language, translating, and *proposing* rules extracted from official pages. A proposal is never used until a human approves it.

## Stack

Node 24 · Express 5 modular monolith · PostgreSQL 18 via Prisma 7 · Zod validation · Pino logging · Vitest/Supertest. Added dependencies: `unpdf` (local PDF text), `multer` (in-memory uploads), `node-cron` (nightly job). There is no frontend in this repository yet.

```text
backend/src/
  engine/            PURE logic (no I/O): fields.js, eligibility.js, insights.js
  data/              schemes.js (curated, cited rules), documents.js (document catalog)
  lib/               fetcher.js (SSRF-safe official fetcher), ai.js (Gemini), translate.js,
                     datagov.js (data.gov.in), crypto.js (AES-GCM + blind index)
  services/          scheme-store, citizen, sources (freshness), ingestion, documents, assistant
  modules/           auth, users (foundation) + citizen, schemes, admin routes
  app.js / server.js service container, routing, boot seeding, cron
```

## Request flow

```text
Browser ──> /api/v1/me/dashboard ──> citizen.dashboard()
              │                         ├─ decrypt profile (AES-256-GCM, AAD = user id)
              │                         ├─ store.activeSchemes()  ← APPROVED rule versions only (60 s cache)
              │                         ├─ engine.evaluateAll()   ← deterministic
              │                         └─ insights.rankEligible / barrierReport
              └─ /me/assistant/chat ──> engine results → numbered citations → Gemini (explain only)
                                         └─ on any AI failure → deterministic template answer
```

## Eligibility engine (`engine/eligibility.js`)

- **Rule tree:** `{all:[…]}`, `{any:[…]}`, `{not:…}`, or a leaf `{id, field, op, value, label, citation:{url,quote}}`. Operators: `eq, neq, in, notIn, gte, lte, gt, lt, between, isTrue, isFalse, includes, excludes, exists`.
- **Kleene three-valued logic:** a missing fact gives `UNKNOWN`, which rolls up to `NEEDS_MORE_INFORMATION`. Missing information is never treated as `NOT_ELIGIBLE`.
- **Output per scheme:**
  - status
  - every leaf with its reason and citation
  - the *decisive* failing or unknown leaves
  - the questions to ask
  - correctable blockers
  - `becomesEligibleOn` (age only, and only if *all* rules pass on that date)
  - separate **document readiness**, which includes alternative documents
  - application window
  - a disclaimer that policy eligibility is not final approval
- **`simulate()`:** hypothetical evaluation that only accepts *correctable* facts: documents, bank account, registrations and repayment. It throws `NOT_CORRECTABLE` for age, income, category and similar facts, so the system can never suggest misrepresenting them.
- **Derived facts:** `age` (in the Asia/Kolkata calendar; leap-day birthdays handled) and `today`.

## Insights (`engine/insights.js`)

- **Compatibility:** pairwise, built only from reviewed `compatibility` entries with citations. If there's no entry, the result is `UNKNOWN`, never `COMPATIBLE`. Dependencies are detected when one scheme provides a fact that clears another scheme's blocker; for example, a PMJDY account enables PMSBY and PMJJBY. The greedy recommended combination excludes `CONFLICTING` pairs.
- **Barrier report:** groups correctable failing leaves and missing documents across all schemes into blockers with an `affects[]` list. Each blocker gets a resolution from the document catalog (official links, steps, a cited/general guidance flag). For each one, the engine runs a **counterfactual re-evaluation** of every scheme (labelled `HYPOTHETICAL`). The plan is prioritised by how many schemes the blocker affects or unlocks and their benefit value.
- **Ranking:** a relevance score from document readiness, benefit value, deadline and saved status. It is explicitly labelled as *not* a probability of approval.

## Data model (Prisma, migration `0002_scheme_intelligence`, additive only)

| Table | Contents |
|---|---|
| Scheme | Public metadata; `activeVersionId`; verification fields (`lastVerifiedAt`, `sourceHash`, `sourceStatus`, `sourceCheckedAt`, `sourceChangedAt`) |
| SchemeRuleVersion | Versioned rules, documents, benefits, procedure, compatibility and caveats (JSON); `status` (PENDING_REVIEW / APPROVED / REJECTED / SUPERSEDED); `origin` (CURATED / AI_EXTRACTED / MANUAL); confidence; extraction notes (dropped conditions, diff); reviewer |
| SourceSnapshot | Fetched official text + SHA-256 content hash (history of changes) |
| IngestionRun, AuditLog | Operations trail |
| AiCache | Non-personal AI outputs only (translations of identical text) |
| CitizenProfile | `dataEnc` = AES-256-GCM ciphertext of all facts; language; onboarding |
| EligibilitySnapshot | Per user and scheme: status only + `firstEligibleAt` (drives "recently unlocked" and the popup) |
| Notification, SavedScheme, Application (`notesEnc`), UserDocument (`dataEnc`), DocumentExtraction (`resultEnc`, 1 h expiry) | Citizen features |
| User.phoneHash | HMAC-SHA256 blind index (phone lookup without storing the plaintext number) |

## Scheme intelligence pipeline

1. **Curated data:** `data/schemes.js` holds 15 central schemes with 114 citations, all verified verbatim against pages fetched on 2026-11-28. At boot, `seedCurated()` syncs them idempotently. A changed payload creates a **new version**; approved versions are never edited in place.
2. **Ingestion** (`services/ingestion.js`, nightly via `INGEST_CRON` or `POST /admin/ingestion/run`):
   1. Fetch through the safe fetcher (concurrency is `FETCH_MAX_CONCURRENCY`).
   2. Extract text from HTML or from PDFs via unpdf.
   3. Detect changes with SHA-256. If the content is unchanged, skip AI to save quota.
   4. Gemini extracts conditions in a CNF schema with field and operator enums. The page is wrapped as untrusted content.
   5. Validate with Zod and the rule-tree validator.
   6. Cross-check: a condition whose quote is not found verbatim in the source is **dropped** (hallucination guard).
   7. Compute confidence: the weakest condition, minus penalties for dropped and unmapped criteria.
   8. Diff against the active approved version.
   9. Store as `PENDING_REVIEW`. De-duplication works by source URL, a dedicated host, or normalized name.
3. **Review:** an admin compares the proposal with the source (a quote check against the latest snapshot) and approves or rejects it. Approval supersedes the previous version, sets `activeVersionId`, writes an audit entry and invalidates the cache.
4. **Freshness** (`services/sources.js`, citizen-triggered and cached): re-fetch, then check that every cited quote is still present.
   - `UNCHANGED` or `CHANGED_RULES_INTACT`: `lastVerifiedAt` is refreshed.
   - `REVIEW_REQUIRED`: the citizen sees a warning and an audit entry is written. **Rules are not modified.**
   - `UNREACHABLE`: falls back to the last verified date.
   - Concurrent checks for one scheme share a single fetch.

## Safe fetcher (`lib/fetcher.js`)

- **Allowlist:** suffix match with label boundaries, checked on every redirect (max 5).
- **Request restrictions:** http(s) only, no credentials in the URL, ports 80/443 only, no IP literals.
- **DNS:** resolved once, and private, loopback, link-local, CGNAT and mapped addresses are rejected. The socket is **pinned** to the vetted IP to prevent DNS rebinding.
- **TLS is always verified.** Several government servers omit intermediate certificates. The fetcher reads the presented chain on a probe connection that sends no data, downloads the missing intermediates from AIA URLs (recursively, max 4, 64 KB each, public IPs only), and retries with them added. The chain must still end in a trusted root. pmkisan.gov.in chains to a root not trusted by Node or Windows (GoDaddy TLS Root CA R1), so it is treated as unreachable rather than trusted.
- **Size limits and decompression:** bodies are capped at 8–20 MB, and gzip, deflate and brotli are decoded.

## AI layer (`lib/ai.js`)

- **Model chain:** `GEMINI_MODEL` → `GEMINI_FALLBACK_MODELS`.
- **Rate limits:** a `429` puts that model in a 60 s cooldown and the next model is tried. An invalid key stops immediately.
- **Concurrency:** at most 4 simultaneous calls.
- **Timeouts and validation:** hard timeouts; JSON-schema output validated with Zod.
- **Typed errors:** `NOT_CONFIGURED, DISABLED, QUOTA_EXHAUSTED, INVALID_KEY, TIMEOUT, PROVIDER_ERROR, INVALID_OUTPUT`.
- **Thinking budget:** `0` for chat, translation and explanations (~2–10 s; with thinking enabled, the first measurements took 30–90 s). Extraction uses `thinkingBudget: 2048`, offline.
- **Translation:** a provider chain of `[bhashini, gemini]`. BHASHINI reports itself unavailable when its credentials are blank, and the final fallback is the original English.

## Resilience matrix

| Failure | Behaviour |
|---|---|
| Gemini down, quota exhausted or invalid key | Engine, dashboard, barriers, compatibility and documents (local extraction) all work. Chat returns `mode:"fallback"` with engine-built answers; the tour falls back to English. |
| Government site down | Freshness → `UNREACHABLE` + last verified date. Ingestion records `FAILED` for that source; other sources continue. |
| data.gov.in down or rate-limited | `open-data` → `available:false` (HTTP 200); stale cache is served if present. |
| Database down | `/ready` → 503; errors are generic (`INTERNAL_ERROR` with a request ID). |
| BHASHINI blank | Gemini translates; no errors. |
