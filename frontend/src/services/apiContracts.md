# Proposed Backend API Contracts (FairShare)

The frontend service layer (`src/services/yojanaApi.ts`, aligned with `src/api/contract.ts`) expects the following JSON endpoints under `VITE_API_BASE_URL` (default `http://localhost:8000/api/v1`) when operating in `api` mode.

## 1. `POST /auth/session`
- **Request:** `{ "identifier": string, "passcode": string }`
- **Response (`200 OK`):**
  ```json
  {
    "authenticated": true,
    "isDemoSession": false,
    "accountId": "usr_...",
    "displayName": "Aarav Sharma",
    "authLabel": { "en": "Verified Citizen Session", "hi": "सत्यापित नागरिक सत्र", "pa": "ਪੁਸ਼ਟ ਨਾਗਰਿਕ ਸੈਸ਼ਨ" }
  }
  ```

## 2. `POST /recommendations/evaluate`
- **Request:**
  ```json
  {
    "profile": { "...CitizenProfile" },
    "readyDocumentIds": ["doc-class12-marksheet"],
    "acknowledgedEventIds": []
  }
  ```
- **Response (`200 OK`):** `RecommendationsResponse` (`src/types/yojana.ts`).

## 3. Additional FairShare Endpoints
See `docs/design/backend-requests.md` for `/meta`, `/review/queue`, `/review/:id/decision`, `/schemes/:id/freshness-check`, `/profiles/:id/export`, `DELETE /profiles/:id`, and `/events`.
