# Security & privacy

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
| Uploads | Memory-only (never written to disk/DB), size limit, magic-byte check (PDF/JPEG/PNG), PDFs with JavaScript/OpenAction/EmbeddedFile rejected, buffer zeroed after processing, extraction expires in 1 h, confirmation required before anything is saved | ✅ 413/415 tests |
| Document authenticity | Never claimed — every extraction carries a disclaimer | ✅ |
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
- ⚠️ **No antivirus scanning.** Files are memory-only and never served back, which limits the risk.
- ⚠️ **Data sent to Gemini is processed by Google** under its API terms. Document images go there only with explicit consent.
- ⚠️ **Some endpoints are protected only by the global per-IP limit:** `/me/translate` uses a per-user limit; dashboard and barriers rely on the global limit.
- ⚠️ **Demo time travel:** `POST /admin/reevaluate {asOf}` and `?force=true` on freshness are disabled when `NODE_ENV=production`.

The scam checker has no DB writer, fetcher or AI adapter. It compares text locally against the published catalog and returns catalog citations and reason codes. The five curated Punjab entries previously obtained using legacy transport require human corroboration through an independent official channel before public use. Version history is preserved. Authentication profile deletion and citizen-data deletion have different scope: the current citizen deletion endpoint retains login identity and sessions.
