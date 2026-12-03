# FairShare backend

Government scheme discovery, rule-based eligibility checks, document preparation and Saathi assistance.

## Included

- Express API, PostgreSQL schema and additive Prisma migrations.
- Deterministic eligibility rules with official citations and explicit unknown results.
- Gemini/Groq assistance, failover, quota controls and deterministic fallback.
- Local document extraction, private storage and expiring previews.
- India discovery and a UK browse-only catalogue.
- Automated tests, OpenAPI specification, client examples and an optional AWS deployment template.

The product frontend and previous development history are not included. The dev-only System Lab remains in backend/public as an API test console.

## Setup

Use PowerShell on Windows. Install Node.js and PostgreSQL, then run:

```powershell
cd backend
npm ci
Copy-Item .env.example .env
Copy-Item .env.test.example .env.test
```

Fill in database URLs and generate separate random JWT_SECRET, FIELD_ENCRYPTION_KEY and HASH_PEPPER values locally. FIELD_ENCRYPTION_KEY must be a base64-encoded 32-byte key. Never change an existing encryption key without the rotation procedure. Use a separate loopback database named tech4society_test for tests. Provider keys are optional; local fallback remains available.

```powershell
npm run db:generate
npm run db:migrate
npm run db:test:migrate
npm test
npm run lint
npm run dev
```

The API defaults to http://localhost:5000/api/v1 and Swagger to http://localhost:5000/docs/. Set CORS_ORIGINS to the frontend's exact origin. Production requires HTTPS. See backend/docs/openapi.json and FRONTEND_HANDOFF/API.md for the contract; backend/aws/README.md describes optional cloud setup.

## Current limits

UK entries are browse-only. Document format matching does not establish government authenticity. Searchable PDFs are processed locally; image OCR is not available. No document bytes are sent to AI. AWS deployment, live payments and bank partnerships are not complete. Source evidence still needs human review where flagged.

## Verification

The backend export passed all 374 tests across 20 files and ESLint before publication. The product frontend is maintained separately. Provider tests use simulated transports unless explicitly labelled live. No credentials, database files or document uploads are included.

## Google sign-in

Optional Google sign-in is implemented using google-auth-library 11.3.4. Configure GOOGLE_CLIENT_ID and follow FRONTEND_HANDOFF/GOOGLE_LOGIN.md. Apply migration 0009 before starting. Password login remains available. Live Google consent and frontend integration have not yet been verified.
