# Discovery API for Sparsh

1. Load `GET /api/v1/catalog/facets`. Use `countries[].code`, `regions[].code` inside each country, `needs[]` and `banks[].id` for the selectors. India is the first supported country. Regions describe where someone lives. The existing state counts describe register coverage.
2. Call `GET /api/v1/catalog?country=IN&state=PB&need=banking&bank=sbi`. Every selector is optional. Unsupported country, state, need or bank returns HTTP 400. Existing search, category and pagination parameters still work. The state filter includes national schemes.
3. Show the existing `verified` list on page one and paginate `items` normally. A PMJDY result can carry `bankChannel.role = APPLICATION_CHANNEL` and `basis = ANY_BANK_BRANCH`. Display “Ask your branch about this scheme” with its citation. The source describes a general branch route. Branch availability and commercial partnerships are unverified. A null channel leaves the scheme visible under other government help.
4. For personal results, use the existing authenticated `GET /api/v1/me/dashboard` groups. Match by scheme ID. Only the engine decides eligibility. A catalogue record without verified rules stays unverified.
5. Render `worthCheckingNow[]` from that dashboard. `DEADLINE_APPROACHING` includes the cited date and days left (0 means today in India). `NEWLY_MATCHED` includes the first match date within the last 30 days. An empty array hides the section. A new match does not establish that applications are open.

Example reason shape (illustrative): `{"schemeId":"pmjdy","reason":"NEWLY_MATCHED","date":"2026-12-03T06:00:00.000Z","sourceUrl":"https://pmjdy.gov.in/scheme"}`.
