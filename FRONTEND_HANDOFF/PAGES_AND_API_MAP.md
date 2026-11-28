# Frontend pages → backend endpoints

Client method names refer to `examples/fairshare-api.js`. "Free"/"Plus" = plan requirement (backend-enforced). Example responses: `examples/responses/`.

| # | Page | What it does | Endpoints (client method) | Plan |
|---|---|---|---|---|
| 1 | Landing / scheme browser | List & filter published schemes (works signed out) | `GET /schemes?category=&search=` (`schemes.list`) | Public |
| 2 | Scheme detail | Benefits, rules with official quotes, documents, how to apply, verification date, live freshness check | `GET /schemes/{id}` (`schemes.get`), `POST /schemes/{id}/freshness` (`schemes.checkFreshness`), signed in: `GET /me/eligibility/{id}` | Public / Free |
| 3 | Check for someone else | Anonymous eligibility without an account | `POST /eligibility/check` (`checkEligibilityAnonymously`) | Public |
| 4 | Scam checker | Paste a WhatsApp forward / link | `POST /tools/scam-check` (`scamCheck`) | Public, always free |
| 5 | Register / Login | Account, session refresh on load, logout | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout` (`auth.*`) | Public |
| 6 | Onboarding | First-login tour, language | `GET /me/onboarding`, `POST /me/onboarding/complete|skip|restart`, `GET /meta` | Free |
| 7 | Profile editor | Questions from the field catalog; next best questions; delete my data | `GET /meta`, `GET/PATCH/PUT/DELETE /me/profile`, `GET /me/profile/questions` (`me.profile.*`) | Free |
| 8 | Dashboard | Eligible, to-confirm, needs info, coming soon, top actions, saved, applications, unread count | `GET /me/dashboard`, `GET /me/notifications/popup`, `GET /me/notifications/unread-count` | Free |
| 9 | Eligibility detail | Rule-by-rule reasons with citations, window status, documents, simulation (hypothetical), receipt | `GET /me/eligibility/{id}`, `POST /me/eligibility/{id}/simulate`, `POST /me/eligibility/{id}/receipt`, `GET /me/receipts[/{id}]` | Free |
| 10 | Action plan / barriers | What blocks you and how to fix it | `GET /me/barriers` | Free |
| 11 | Documents | Checklist, declare held docs, upload + confirm extraction, discrepancies | `GET /me/documents`, `GET /me/documents/checklist`, `POST /me/documents/declare`, `POST /me/documents/upload`, `POST/DELETE /me/documents/extractions/{id}[/confirm]`, `GET /me/documents/discrepancies` | Free |
| 12 | Document plan | Ordered steps, visits, cost, dependency graph | `GET/POST /me/pathfinder` (`me.documentPlan`) | Free |
| 13 | Conflicts & compatibility | Conflicts with schemes you/your household hold; pairwise compatibility | `GET /me/conflicts`, `GET /me/compatibility?schemes=` | Free |
| 14 | Benefit portfolio (premium dashboard) | Held/applied/potential schemes, honest totals, next actions; optimizer + report on Plus | `GET /me/portfolio`, `GET /me/portfolio/report` (Plus) | Free / Plus |
| 15 | Family | Add members with consent, per-member eligibility/conflicts/portfolio, household plan | `GET/POST /me/family`, `GET/PATCH/DELETE /me/family/{id}`, `GET /me/family/{id}/eligibility|conflicts|portfolio`, `GET /me/household/plan` (Plus) | Free (1 member) / Plus (6) |
| 16 | Applications & saved | Track applications; save schemes | `GET/POST /me/applications`, `PATCH /me/applications/{id}`, `GET /me/saved`, `PUT/DELETE /me/saved/{id}` | Free |
| 17 | Notifications | Bell badge, panel, mark read, settings | `GET /me/notifications`, `GET /me/notifications/unread-count`, `POST /me/notifications/{id}/read`, `POST /me/notifications/read-all`, `GET/PUT /me/notification-preferences` | Free |
| 18 | Assistant | Chat with citations, quota meter, ask about a family member | `POST /me/assistant/chat` (`me.assistant.chat`), `GET /me/billing/usage` | Free (5 AI/day; verified answers unlimited) / Plus (100) |
| 19 | Pricing | Free vs Plus, monthly/yearly, current plan | `GET /billing/plans`, `GET /me/billing` | Public |
| 20 | Checkout | Sandbox order, simulated payment, success/failure/retry | `POST /me/billing/checkout`, `POST /me/billing/sandbox/orders/{id}/complete` (sandbox), `GET /me/billing` | — |
| 21 | Subscription settings | Status, interval, renewal/end date, usage, cancel/resume, history | `GET /me/billing`, `POST /me/billing/cancel`, `POST /me/billing/resume`, `GET /me/billing/history` | — |
| 22 | Account settings | Name, password | `GET/PATCH /users/me`, `PATCH /users/me/password` | Free |
| 23 | Admin panel (optional, admins only) | Rule review, source changes, economics | `/admin/*` (see API.md) | Admin |

## Feature → endpoints

| Feature | Endpoints |
|---|---|
| Eligibility | `/me/dashboard`, `/me/eligibility`, `/me/eligibility/{id}`, `/eligibility/check`, `/me/eligibility/{id}/simulate` |
| Application window | `application.windowStatus` in `/me/eligibility/{id}`; `applicationWindow` in `/schemes/{id}` |
| Scam detection | `/tools/scam-check` |
| Conflicts | `/me/conflicts`, `/me/compatibility`, `/me/family/{id}/conflicts` |
| Document optimisation | `/me/pathfinder`, `/me/documents/checklist`, `/me/barriers` |
| Benefit portfolio & optimizer | `/me/portfolio`, `/me/portfolio/report`, `/me/family/{id}/portfolio`, `/me/household/plan` |
| Family | `/me/family*`, `memberId` on `/me/assistant/chat` |
| Notifications | `/me/notifications*`, `/me/notification-preferences` |
| Subscription & quota | `/billing/plans`, `/me/billing*` |
| AI assistant | `/me/assistant/chat`, `/me/assistant/tour`, `/me/translate` |

## Endpoints that exist for each page the product still needs

All five areas flagged earlier already have backend support: onboarding (`/me/onboarding*`), profile editing (`/me/profile*` + `/meta` field catalog), main dashboard (`/me/dashboard`), scheme browsing/filtering (`/schemes?category=&search=`), scheme details (`/schemes/{id}`). No missing endpoint is known; if the UI needs data not listed here, ask before working around it.
