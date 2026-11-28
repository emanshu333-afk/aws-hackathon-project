> Historical foundation report. Current status: [../../PROJECT_STATUS.md](../../PROJECT_STATUS.md).

# Foundation delivery report · 28 November 2026

The local backend is ready for the first domain module. Development and test databases were provisioned in a new isolated PostgreSQL cluster. Startup, readiness, migration, seeding and authenticated flows were exercised on Windows.

## Project layout

```text
backend/
  src/            app, server, config, database, HTTP middleware, list-query utilities
    modules/auth/ credentials and auth routes
    modules/users/ validation, profile and password routes
  prisma/         schema, initial SQL migration and development seed
  scripts/        guarded test-database migration
  tests/          core.test.js and postgres.test.js
  docs/           frontend handoff, OpenAPI, Postman, extension guide, this report
  README.md       setup, environment and commands
  .env*.example   development, test and frontend templates
  prisma.config.ts, eslint.config.js, package.json, package-lock.json
```

## Versions

Verified with Node.js 24.19.0, npm 11.17.0, PostgreSQL 18.6 and Git 2.55.0.windows.4. Application code uses JavaScript ES modules. The Prisma CLI configuration uses its TypeScript config format. OpenAPI 3.1.0 and Postman Collection 2.1 describe the HTTP interface.

| Direct packages | Locked versions |
|---|---|
| express, express-rate-limit, cors, helmet | 5.3.0, 8.7.5, 2.8.6, 8.3.0 |
| @prisma/client, @prisma/adapter-pg, prisma | 7.10.1 each |
| jsonwebtoken, zod, dotenv | 9.0.3, 4.6.7, 17.4.2 |
| pino, swagger-ui-express | 10.4.0, 5.0.1 |
| vitest, supertest | 4.1.12, 7.3.2 |
| eslint, @eslint/js, globals, prettier | 10.16.0, 10.0.1, 17.14.0, 3.10.1 |

## Architecture, database and algorithms

- The Express modular monolith has one process, one Prisma client and feature-local controllers. Express 5 forwards rejected async handlers to the common error middleware. App construction accepts a database client for isolated tests. Feature modules can add services when business rules appear.
- User uses a UUID primary key, unique email, bounded name, password hash, USER/ADMIN enum, active flag and millisecond timezone-aware timestamps. Prisma creates UUIDv4 IDs and maintains updatedAt. The API normalizes email before insertion. Direct SQL writers must enforce the same normalization.
- Session uses a UUID primary key, cascading user foreign key, unique SHA-256 token digest and absolute expiry. PostgreSQL B-tree indexes support lookup by email, token digest, user and expiry. Registration creates the user and session in one transaction. A parameterized SELECT FOR UPDATE in login serializes session creation with password changes.
- Node crypto.scrypt uses N=32768, r=8, p=1, a random 16-byte salt represented as hex, a 64-byte derived key and 64 MiB maxmem. The stored string includes the parameters and salt. Verification uses timingSafeEqual. Unknown emails also perform a hash comparison.
- Access JWTs use HS256 (HMAC-SHA-256), a 900-second lifetime, user ID in sub, session ID in sid, fixed issuer and audience. Each protected call checks the signature, algorithm, expiry, live session and current user. Logout and password changes therefore invalidate access before its nominal expiry.
- Refresh tokens use 32 cryptographically random bytes encoded as hex. The API stores only SHA-256(token), sends the raw value in an HttpOnly, SameSite=Strict cookie scoped to /api/v1/auth and sets Secure in production. Refresh conditionally replaces the current digest in a single database update. Only one concurrent request can consume it. The seven-day deadline stays fixed. Password changes conditionally update the old hash and remove every session in one transaction.
- Auth POSTs require a custom header. Browsers preflight cross-origin requests and only explicitly listed origins receive credentialed CORS access. The server also checks supplied origins. Protected profile writes require a Bearer token. Public registration and profile edits use strict field allowlists. RBAC reads the database role and the ownership helper permits the owner or ADMIN.
- A process-local fixed-window rate limit counts registration and login together, 20 attempts per direct IP per 10 minutes. Helmet sets response headers. Express caps JSON at 16 KiB. Errors expose stable codes and a request UUIDv4. Pino logs route, method, status, duration and request ID without credentials, cookies or bodies. Public user projections exclude credential and session data.
- List helpers implement offset pagination, a unique ID tie-breaker, allowlisted filters and ordering, and case-insensitive literal substring search. Health reports process liveness. Readiness issues SELECT 1. The server drains connections on shutdown with a ten-second deadline.

## Verification

| Executed check | Result |
|---|---|
| Vitest and Supertest, real PostgreSQL | 14 passed, 0 failed, 0 skipped |
| HTTP infrastructure with stubbed DB or unavailable DB | 10 passed, 0 failed, 0 skipped |
| Pure helper/unit cases | 4 passed, 0 failed, 0 skipped |
| Combined final run | 28 passed in 1.86 s, 0 failed, 0 skipped |
| Prisma generate, schema validation, deploy, test migration status | Passed. One initial migration, test schema up to date |
| Development seed | Ran twice successfully against the dedicated development database |
| ESLint and Prettier | Completed successfully |
| Actual server | npm start, HTTP 200 at /ready and /docs/, OpenAPI 3.1.0 served |
| Full npm audit | 0 known vulnerabilities in final lockfile. The preliminary trees reported high advisories. Updated Prisma and pinned its configuration package's transitive Effect to 3.22.5. Recheck the override on upgrades |

The database suite covers registration, duplicate/invalid data, login, inactive accounts, invalid/expired JWTs, profile editing, protected fields, password changes, concurrent refresh, expiry and logout. The helper suite exercises generic role and ownership enforcement. There is no business-specific admin endpoint.

## Handoff and remaining work

The [frontend handoff](FRONTEND_HANDOFF.md) lists all ten API operations, browser examples, status codes and Wi-Fi setup. The [README](../README.md) contains startup commands and required settings. Local development/test secrets are ignored by Git. Use the [domain guide](DOMAIN_EXTENSION_GUIDE.md) to agree on the first workflow, migrate one model, mount protected routes, update the contract and verify a full frontend action.

Immediate revocation costs one database read per protected request. Offset pagination slows at deep offsets. Expired sessions remain until cleaned. Replaying an old refresh token is rejected but does not revoke its successor. The limiter resets on restart and is shared by clients behind a proxy. Single-process deployment and same-site cookies are deliberate hackathon trade-offs.

The temporary local cluster is suitable for development only. Provision durable PostgreSQL and least-privileged application credentials before deployment. Production TLS, browser cookie behavior across two laptops, Postman desktop import, Studio UI, load performance and graceful shutdown under active traffic have not been exercised. Provider adapters are documented contracts only. Storage, AI, real-time, notifications, payments, jobs, Docker and a module generator remain optional.

Local Git branch is backend/foundation with the supplied HTTPS origin. No push or merge was performed.
