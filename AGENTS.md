# AGENTS.md — guide for coding agents working on this repo

## What this is

The backend for an Intelligent Government Scheme Discovery and Eligibility Platform (hackathon). It lives in `backend/`. Read CODEX_HANDOFF.md for the current checkpoint, then PROJECT_STATUS.md and ARCHITECTURE.md for history.

## Non-negotiable rules

1. **AI never decides eligibility.** All decisions come from `backend/src/engine/` (pure functions). AI only explains, translates or *proposes* rules, which become `PENDING_REVIEW` versions.
2. **Never invent schemes, benefits, requirements, deadlines, citations or URLs.** Every rule leaf needs `citation:{url,quote}` with a verbatim quote from an allowlisted `.gov.in`/`.nic.in` page. After edits run `npm test` (data-integrity tests) and `npm run schemes:verify` (live quote check).
3. **Missing information → `UNKNOWN` / `NEEDS_MORE_INFORMATION`, never `NOT_ELIGIBLE`.**
4. **Only correctable facts** (marked `correctable` in `engine/fields.js`) may appear in simulations or resolution plans.
5. **Never overwrite approved rules automatically.** Freshness checks only flag. Approval goes through `store.approve()`.
6. **Personal data:** encrypted with `vault.seal(value, aad)`. Don't log it, don't put it in AiCache, and don't send DOB, income, name or email to Gemini.
7. **Never print, overwrite or commit** `.env` or `.env.test`, or `FIELD_ENCRYPTION_KEY`, `HASH_PEPPER`, `JWT_SECRET` and the API keys. Changing `FIELD_ENCRYPTION_KEY` makes existing data unreadable.
8. **Migrations must be additive.** Generate them with `npx prisma migrate diff --from-schema <old> --to-schema prisma/schema.prisma --script`, review them, and apply with `npm run db:migrate` + `npm run db:test:migrate`.
9. **Don't weaken tests.**
10. **Never activate a paid entitlement except through a verified webhook** (`services/billing.js`). The sandbox must stay refused in production.
12. **The System Lab must stay dev-only:** never mount it in production, never let it touch non-lab accounts or publish fixture schemes (`src/services/lab.js`).
13. **Live catalogue entries are browse-only.** Never feed `CatalogScheme` rows into the engine or invent their benefits, eligibility, deadlines or application URLs. Never use credentials we were not issued (for example the key inside myScheme's web bundle) or bypass a source's access controls.
14. **Credits are integer half-units** (`UsageCounter.usedUnits`, 1 credit = 2 units). Never introduce floating-point accounting.
11. **Never add benefit amounts that are not cash, and never sum across statuses** — see `engine/portfolio.js`.

## Commands (run from `backend/`; use PowerShell for tests)

| Command | Purpose |
|---|---|
| `npm run dev` / `npm start` | Server (seeds curated schemes at boot; schedules the nightly job) |
| `npm test` | Full suite (needs `.env.test` with a UTF8 `tech4society_test` DB) |
| `npm run lint` | ESLint |
| `npm run schemes:verify` | Live re-check of all citations |
| `npm run ingest [url…]` | AI ingestion → review queue |
| `npm run admin:create` | Needs `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the shell |
| `npm run reevaluate [YYYY-MM-DD]` | Re-evaluate everyone |
| `npm run demo [baseUrl]` | Scripted demo (synthetic users) |
| `npm run lab` | Server with the System Lab at http://127.0.0.1:5050/lab/ (dev only, admin login; LAB_PORT overrides) |
| `npm run keys:reencrypt` | Re-encrypt all fields under the current key (`-- --dry-run` first) |
| `npm run demo:fairshare` | In-process 11-step demo (simulated AI, sandbox payments, synthetic users deleted afterwards) |
| `npm run benchmark` | Document-optimizer scenario + seeded synthetic portfolio/conflict benchmarks |
| `node scripts/build-handoff.js` | Refresh FRONTEND_HANDOFF/ (OpenAPI copy, Postman, lab reference) and build FRONTEND_HANDOFF.zip; recapture examples with `CAPTURE_EXAMPLES=1 npm test -- tests/handoff-client.test.js` |
| `npm run catalog:sync [-- --force]` | One live catalogue sync from the data.gov.in registers (`src/services/catalog.js`). Discovered schemes are browse-only and never reach the engine |
| `npm run links:audit` | Live audit of curated application/source URLs → `LINK_AUDIT.md/.json`. Classifications live in `src/data/application-links.js` |
| `node --env-file=.env scripts/verify-ai-live.js` | Live Gemini/Groq availability, failover and fallback check → `AI_LIVE_VERIFICATION.json` (no keys printed) |
| `node --env-file=.env scripts/saathi-probe.js '["Hi","pmay kaise apply karu"]'` | Multi-turn Saathi conversation against the dev DB (set PROBE_AI=1 for live providers) |
| `npm run docs:openapi` | Regenerate the OpenAPI paths after adding endpoints (also update the path count in `tests/core.test.js`) |

## Where things are

- **Rules and fields:** `src/engine/fields.js` (profile catalog: add fields here), `src/engine/eligibility.js`, `src/engine/insights.js`
- **Data:** `src/data/schemes.js` (curated schemes), `src/data/documents.js` (document catalog + how to obtain)
- **Integrations:** `src/lib/` (fetcher, ai, translate, datagov, crypto)
- **Conflicts & portfolio:** `src/engine/conflicts.js`, `src/engine/portfolio.js`, `src/data/benefit-profiles.js` (every amount must appear in the cited quote)
- **Services:** `src/services/` (family, notifications, billing, economics are new)
- **Routes:** `src/modules/{auth,users,citizen,schemes,admin}/routes.js`
- **Service container:** `buildServices()` in `src/app.js`. Tests inject fakes via `createApp(db, config, { ai, fetcher, dataGov })`.

## Adding a scheme (manual, curated)

1. Fetch the official page through `safeFetch` (see `scripts/ops.js`) and copy exact sentences.
2. Add an entry to `SCHEMES` with rules, benefits, procedure and documents, each with a citation. Use `reviewStatus: "PENDING_REVIEW"` if anything is uncertain.
3. Run `npm test` (the data-integrity tests validate the tree and citations), then restart the server. Seeding creates a new version and never edits an approved one in place.

## Gotchas

- In Git Bash, Vitest fails with `reading 'config'` because of drive-letter casing. Use PowerShell.
- Official evidence retrieval requires verified HTTPS. Preserve fail-closed TLS and the independent corroboration gate for the five legacy Punjab entries.
- Gemini latency is high when thinking is on. Keep `thinkingBudget: 0` for interactive calls.
- An old server process may hold port 5000 (see PROJECT_STATUS.md).
