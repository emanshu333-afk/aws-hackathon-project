# Backend Requests & Open Contract Items (FairShare)

The frontend service layer (`frontend/src/services/yojanaApi.ts`, to be aligned with `frontend/src/api/contract.ts`) currently works against `Demo Mode` synthetic fixtures and supports `Live Backend API` mode via `VITE_API_BASE_URL`.

## Existing Endpoints Expected
- `POST /auth/session` (or `POST /auth/otp/request` + `POST /auth/otp/verify` once OTP auth is enabled)
- `POST /recommendations/evaluate` (returns `eligible` & `recommendable` matches separately from `nonRecommendableSchemes`)

## Newly Requested Endpoints from FairShare Master Prompt (§9)
1. **`GET /meta`**: Returns `{ totalVerifiedSchemes: number, lastSyncIso: string }` for the footer system status chip.
2. **`GET /review/queue` & `POST /review/:id/decision`**: Powers the `/review` Rule Review Console (`approve | edit | reject` with updated `lastVerified` date and reviewer audit trail).
3. **`POST /schemes/:id/freshness-check`**: On-demand check returning `{ officialPageChangedAt?: string, lastChecked: string, latestCheckUnavailable: boolean }`.
4. **`GET /profiles/:id/export` & `DELETE /profiles/:id`**: Server-side JSON export and full citizen data erasure for the Settings screen.
5. **`GET /events` (or SSE `eligibility.changed`)**: Real backend transition events (e.g., age-reference date satisfied) for the Newly Eligible dialog.
6. **Punjabi (`pa`) localized fields**: Backend scheme titles, rule labels, document guides, and Saathi answers should include `"pa"` keys in `LocalizedString` (`{ en, hi, pa }`), falling back cleanly to `"en"` with a visible indicator when `"pa"` is absent.
