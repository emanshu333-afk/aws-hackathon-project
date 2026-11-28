# Tech4Society backend

> Scheme platform docs: [AGENTS](../AGENTS.md) · [Status](../PROJECT_STATUS.md) · [API](../API.md) · [Architecture](../ARCHITECTURE.md) · [Security](../SECURITY.md) · [Tests](../TEST_REPORT.md) · [Frontend](../FRONTEND_HANDOFF.md) · [Demo](../DEMO_GUIDE.md). New required env vars: FIELD_ENCRYPTION_KEY, HASH_PEPPER (see API.md).

Express 5 modular monolith for a frontend team working in parallel. Start with the [frontend contract](docs/FRONTEND_HANDOFF.md) or the [implementation report](docs/PROJECT_STATUS.md).

## Start on Windows

From a fresh clone, install Node 24 and PostgreSQL 18. Run the following in PowerShell. Create a dedicated PostgreSQL login and empty databases first using pgAdmin or createdb. The login must own its databases. Use separate credentials for production and tests.

```powershell
cd backend
npm.cmd ci
Copy-Item .env.example .env
Copy-Item .env.test.example .env.test
```

Set DATABASE_URL in each file to its corresponding database. The test suite requires a loopback database named tech4society_test. Generate a separate random JWT_SECRET for each file with the command below and store its output privately. Never paste a secret into a frontend variable.

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
npm.cmd run db:generate
npm.cmd run db:migrate
npm.cmd run db:test:migrate
npm.cmd test
npm.cmd run dev
```

Open http://127.0.0.1:5000/ready and http://localhost:5000/docs/. Use localhost consistently in the browser. HOST defaults to 127.0.0.1 and PORT to 5000. CORS_ORIGINS is a comma-separated list of exact frontend origins. NODE_ENV accepts development (default), test or production. Production needs HTTPS at the ingress and HTTPS frontend origins. npm install is also supported. npm ci reproduces the lockfile.

## Commands from backend

| Command | Purpose |
|---|---|
| npm start | Start the configured server |
| npm run dev | Start with file watching |
| npm run db:generate | Generate the local Prisma client after installation or schema edits |
| npm run db:migrate | Deploy committed migrations to DATABASE_URL |
| npm run db:test:migrate | Apply committed migrations to the guarded test URL |
| npm run db:seed | Create demo@example.test once in local development. Set SEED_PASSWORD to at least 12 characters in the shell. Existing accounts are preserved |
| npm run db:studio | Inspect the selected development database with Prisma Studio |
| npm test | Run Vitest. With the test environment configured the suite exercises PostgreSQL |
| npm run lint / npm run format | Check JavaScript / format implementation, tests and docs |

## Database lifecycle

Use `npx prisma migrate dev --name change_name` only on the dedicated development database when authoring a schema change. Prisma needs permission for a shadow database. Review the generated SQL before applying it elsewhere. For a clean test reset, provision a fresh disposable local cluster with an empty tech4society_test, update .env.test and run db:test:migrate. This reset procedure preserves the previous database. See the [extension guide](docs/DOMAIN_EXTENSION_GUIDE.md).
