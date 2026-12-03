# Security & privacy

## Current document/privacy behavior (2026-12-03)

Document processing is local-only. The legacy `consentToAi` field cannot enable outbound document processing. Searchable PDFs work; unreadable scans/images require a searchable PDF until local OCR exists. Confirmation cannot change the checked type; rejected replacements preserve existing proofs. Retention is enforced on new preview/file access and database-aware cleanup. Local encryption is AES-256-GCM; S3 uses server-side AES256. Existing S3 signed URLs remain bearer links until their short TTL ends. This supersedes historical descriptions of Gemini document vision below. Current checks: backend 364, frontend 44, lint/build pass; 14 live citation sources and 98 quotes checked with none missing. AWS/S3 deployment and live provider availability remain unverified in this pass.


RC on 2026-11-29: optional Groq failover is restricted to the public-evidence assistant path. It receives its own Authorization header at the fixed Groq endpoint. Provider redirects are refused. Both adapters use the same assistant quote/citation gate. A failed or rejected answer refunds the user reservation. Separate provider budgets count dispatched attempts. Groq transport was tested with fixtures. Actual secondary generation is unverified. See [technology guide](FAIRSHARE_TECHNOLOGY_GUIDE.md) for active controls, including the key-rotation tool added after the original review.


Status: reviewed on 2026-11-28 against the implemented code. Items marked ✅ are verified by automated tests or direct execution; ⚠️ marks known limitations.

## Controls

| Area | Implementation | Verified |
|---|---|---|
| Authentication | Foundation JWT (HS256, 15 min, live session check) + rotating HttpOnly refresh cookie | ✅ postgres.test.js (14 tests) |
| Authorization | `/me/*` requires Bearer; `/admin/*` requires role ADMIN (DB role, not token claim). Admins only via `scripts/ops.js create-admin`; registration cannot set a role (strict schema) | ✅ 401/403 tests |
| Ownership / IDOR | Every citizen query includes `userId: req.user.id` in the WHERE clause; foreign IDs return 404 | ✅ platform "IDOR" test |
| Encryption at rest | Profile facts, extracted document data, pending extractions and application notes are encrypted with AES-256-GCM (random 96-bit IV, auth tag, AAD bound to owner + purpose). Key: `FIELD_ENCRYPTION_KEY` (32 bytes, validated at boot) | ✅ ciphertext checked in DB; tamper/wrong-owner tests |
| Phone/email lookup | `phoneHash` = HMAC-SHA256(`HASH_PEPPER`, normalized number); plaintext never stored | ✅ |
| Input validation | Strict Zod schemas on every body; unknown fields → 400; enums for all categorical facts; numeric bounds; path params regex/UUID-checked | ✅ malicious-input test |
| SQL injection | Prisma parameterized queries; the only raw SQL is a tagged-template `FOR UPDATE` lock (parameterized) | ✅ injection strings stored/searched harmlessly |
| XSS | JSON-only API, `Content-Type: application/json`, Helmet headers; frontend must render text, not HTML | ✅ |
| Rate limiting | Global 600/min/IP; per-user chat 15/min, uploads 15/10 min; per-IP freshness 10/min, anonymous check 30/min; auth 20/10 min (foundation) | ✅ configured |
| SSRF | Allowlist (gov.in, nic.in) on every hop, DNS vetting, IP pinning, port/protocol/credential restrictions, size limits; admin ingestion URLs also allowlisted | ✅ lib.test.js |
| TLS | Strict HTTPS using Node and system trust roots; dynamic CA acquisition and legacy renegotiation removed | Incomplete chains fail closed |
| Prompt injection | Web pages, documents and citizen messages wrapped in `<untrusted_content>`; system rule forbids following them; wrapper cannot be closed early; outputs schema-validated; citations validated against provided sources; extracted conditions must quote the source verbatim | ✅ tests |
| AI data minimisation | Chat overviews send public source passages only. Messages, history, profile and rule outcomes stay local. Document vision only with explicit consent and only for files without a text layer; model told never to return ID numbers | ✅ test asserts DOB not in prompt |
| Shared AI cache | Shared cache holds public overviews and public template translations. Caller-supplied UI text bypasses shared caching. | ✅ by design |
| Uploads & Private Storage | Size limit, magic-byte signature check (PDF/JPEG/PNG), PNG `IHDR` structural check, PDF `/Encrypt` and active-content (`/JavaScript`, `/OpenAction`, `/EmbeddedFile`) rejection, slot-mismatch detection (e.g. PAN card in Aadhaar slot), buffer zeroed in memory after check, extraction expires in 1 h. Raw bytes are stored **only** when `storeFile=true` and accepted: AES-256-GCM encrypted in `.local-vault/` (dev) or SSE-S3 `AES256` private bucket (prod) under random UUID keys with short-lived HMAC / presigned view URLs (`X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, `Content-Security-Policy: sandbox`), owner-only checks on View/Delete, and cleanup for abandoned extractions. | ✅ documents-uk-pilot.test.js |
| Document authenticity | Never claimed — `authenticityStatus: "NOT_GOVERNMENT_VERIFIED"` and explicit disclaimer on every upload, record, and View modal | ✅ |
| Logging | Pino logs method, route, status, duration and request ID only; errors log error type only | ✅ searched test logs: 0 occurrences of synthetic DOB, income, phone, email |
| Error leakage | Unknown errors → generic 500 with request ID | ✅ foundation tests |
| Secrets | `.env`, `.env.test` git-ignored (verified with `git check-ignore`); keys only in server-side headers/queries, never logged or returned; placeholder values treated as absent | ✅ no secrets in commits |
| Data deletion | `DELETE /me/profile` removes profile, snapshots, notifications, saved, applications, documents, extractions, decision receipts and phone hash | ✅ test |
| Audit trail | Rule approvals/rejections and detected source changes recorded in AuditLog | ✅ |
| Dependencies | `npm audit --omit=dev`: 0 vulnerabilities (2026-11-28) | ✅ |

## Known limitations

- ⚠️ **Rate limiting is per process (in memory).** Running several instances needs a shared store, such as Redis.
- ⚠️ **No key rotation tooling for `FIELD_ENCRYPTION_KEY`.** The ciphertext format is versioned (`v1.`), so rotation can be added later, but changing the key today makes existing data unreadable.
- ⚠️ **Image uploads are checked by magic bytes only.** They are not decoded or re-encoded before the optional AI vision call.
- ⚠️ **No antivirus scanning.** Active-content PDFs, encrypted PDFs, malformed PNG headers, and mismatched slots are rejected locally, and stored files are encrypted in private storage and served via sandboxed short-lived URLs, but AV signature scanning is not integrated.
- ⚠️ **Data sent to Gemini is processed by Google** under its API terms. Document images go there only with explicit consent.
- ⚠️ **Some endpoints are protected only by the global per-IP limit:** `/me/translate` uses a per-user limit; dashboard and barriers rely on the global limit.
- ⚠️ **Demo time travel:** `POST /admin/reevaluate {asOf}` and `?force=true` on freshness are disabled when `NODE_ENV=production`.

The scam checker has no DB writer, fetcher or AI adapter. It compares text locally against the published catalog and returns catalog citations and reason codes. The five curated Punjab entries previously obtained using legacy transport require human corroboration through an independent official channel before public use. Version history is preserved. Authentication profile deletion and citizen-data deletion have different scope: the current citizen deletion endpoint retains login identity and sessions.

## Review of 2026-11-28 (FairShare platform additions)

| Area | What the code actually does | Evidence |
|---|---|---|
| Field encryption | AES-256-GCM, random 96-bit IV per value, **128-bit tag now enforced on decrypt** (Node accepted truncated tags before), AAD binds value to owner/purpose (`profile:<user>`, `member:<owner>:<id>`, `doc:<user>`). This is server-side field-level encryption at rest — **not end-to-end**: the server holds the key and decrypts to evaluate rules. | `lib.test.js` truncated-tag and IV tests |
| Key rotation | `FIELD_ENCRYPTION_KEYS_PREVIOUS` decrypt-only keyring; `vault.reseal()` re-encrypts under the current key. A bulk re-encryption job is **not** written yet. | `lib.test.js` rotation test |
| Family data | Owner-scoped queries (foreign id = 404), recorded consent method, minors limited to a field whitelist, member creation serialised with a row lock so plan limits hold under concurrency, deleted with `DELETE /me/profile`. | `fairshare.test.js` |
| Payments | Sandbox only (refused in production). Entitlements change only through HMAC-SHA256-verified webhooks over the raw body (constant-time compare); events processed once (PK on event id) inside a transaction; guarded order transitions; idempotent checkout; no card data handled. | `fairshare.test.js` webhook tests |
| Quotas | Single-statement conditional upsert; 20 parallel reservations against a limit of 3 give exactly 3. Failed, cached or rejected AI answers are released (not charged). | `fairshare.test.js` |
| AI cost controls | `AI_DAILY_REQUEST_BUDGET` was configured but unenforced; it is now enforced per IST day (per process). Bounded jittered backoff for 5xx only; 429 honours Retry-After via cooldown. | `lib.test.js` |
| Analytics privacy | `AiUsageEvent` stores feature/model/outcome/tokens/cost/latency only — test asserts no message text. Events are detached from the user on citizen-data deletion. | `fairshare.test.js` |
| Rate limits | Per-user limits on checkout (10/min), sandbox completion (20/min), member creation (20/min), household plan (30/min), notification preferences (20/min). | code |

Remaining risks: per-process AI budget (multiple instances each get the full budget); no real payment provider adapter (blocked on credentials/account approval); usage analytics keep `userId` for per-user cost until erasure; sandbox webhook secret is derived from `JWT_SECRET` unless `PAYMENT_WEBHOOK_SECRET` is set.

## Continuation review (2026-11-28, later)

- **System Lab isolation:** opt-in flag, refused in production at startup, ADMIN-only, modifies only two synthetic `.invalid` accounts, fixture schemes in memory (the review-queue fixture row is deleted in the same scenario), scoped reminder runner, tokens redacted from responses, fault injection only through a fake provider transport (Google is never contacted). Same-origin browser requests are accepted only while the lab is enabled. Tests cover disabled/production/non-admin access and data isolation.
- **AI budget** is now shared across instances (`ProviderBudget`), closing the per-process risk listed earlier.
- **Key rotation:** `npm run keys:reencrypt` re-encrypts all encrypted columns with compare-and-set; the bulk-job gap listed earlier is closed.
- **Fraud protection:** fee-demand wording gap fixed in the offline scam checker.
- **Family notifications** never include member names (notification text is stored in plaintext).
- Still open: live payment provider, deployment hardening, legal review of family/minor data, analytics `userId` retained until erasure.

## Document storage, S3 & UK pilot update (2026-12-03)

- **Separated document trust states:** UI and API distinguish self-declared possession, uploaded file presence, local/AI content slot match (`MATCHED`/`MISMATCH`/`UNCERTAIN`), and official issuer authenticity (always `NOT_GOVERNMENT_VERIFIED`). Empty/unknown checklists never report `"All documents ready"`.
- **Private storage isolation:** `src/lib/document-storage.js` keeps bytes outside `public/`, Git, logs, analytics, and AI caches. Local dev encrypts files with `AES-256-GCM` (`FSB1` header via `vault.sealBytes`); production `s3` mode uses AWS SigV4 with `x-amz-server-side-encryption: AES256` and short-lived presigned GET URLs (`TTL 15–300 s`, template in `backend/aws/template.yaml`). Older rows (`rawFileStored: false`) remain unaffected and report `"Original file unavailable"`.
- **UK pilot isolation:** `src/services/uk-catalog.js` reads only curated slugs from allowlisted `www.gov.uk` / `content-api.publishing.service.gov.uk` endpoints, tags entries `country: "GB"` (`BROWSE_ONLY`), and is excluded from the eligibility engine (`verified: []`).
