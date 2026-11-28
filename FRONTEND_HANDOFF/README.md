# FairShare — frontend handoff

For: the FairShare frontend developer. Everything needed to build and connect the product UI to the backend without reading backend code.

**Branch:** `backend/foundation` on https://github.com/emanshu333-afk/tech4society — `git pull` to get updates.

## Contents

| File | What it is |
|---|---|
| `FRONTEND_INTEGRATION.md` | Start here: local setup, ports, CORS, auth flow, how to display each feature, Free/Plus, quota, sandbox checkout, System Lab |
| `API.md` | Every implemented endpoint: auth level, body, response, errors, rate limits (checked against the live route table by a test) |
| `PAGES_AND_API_MAP.md` | Every frontend page and the endpoints it needs; feature → endpoint map |
| `KNOWN_LIMITATIONS.md` | Incomplete features and external blockers (payments, AI, data coverage) |
| `examples/fairshare-api.js` | Working API client (no dependencies) — copy into the frontend. Tested against the real backend in `npm test` |
| `examples/usage-examples.js` | Page-level helpers: session restore, errors, quota meter, assistant labels, portfolio ranges, scam badge, checkout, family consent, notification polling |
| `examples/responses/*.json` | 42 **real** responses captured from the backend with synthetic data |
| `openapi/openapi.json` | OpenAPI 3 spec (citizen/admin API; lab endpoints are dev-only and documented in API.md) |
| `postman/FairShare.postman_collection.json` | Postman collection (variables `baseUrl`, `accessToken`) |
| `lab-console-reference/` | The System Lab console source — a working vanilla-JS client of the same APIs |

## 5-minute quick start

```powershell
cd backend; npm install; copy .env.example .env   # fill DATABASE_URL, secrets, CORS_ORIGINS=http://localhost:5173
npx prisma generate; npm run db:migrate; npm run dev
```
```js
import { createFairShareClient } from "./fairshare-api.js";
const api = createFairShareClient({ baseUrl: "http://localhost:5000" });
await api.auth.register({ name: "Test User", email: "test@example.test", password: "a-long-password" });
await api.me.profile.update({ facts: { dateOfBirth: "1995-03-10", gender: "female", state: "UP" } });
const dashboard = await api.me.dashboard();
```

## Rules the UI must keep

1. Never show "not eligible" for missing answers — the API returns "needs more information".
2. Never show an UNKNOWN application window as open.
3. Never add benefit groups together; show ranges when `certain` is false.
4. Never show UNKNOWN compatibility as "compatible", and always show `withdrawalAdvice` with conflicts.
5. Never switch to Plus from a checkout response — only from `GET /me/billing`.
6. Government information, eligibility, official links and scam checks are free — upgrade prompts are optional.
7. Keep the access token in memory, not localStorage.

No credentials, keys or real personal data are included in this folder (a test scans it).
