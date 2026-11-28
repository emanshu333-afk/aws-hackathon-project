# Proposed Backend API Contracts (DG-02 Yojana Saathi)

The frontend service layer (`src/services/yojanaApi.ts`) expects the following JSON endpoints under `VITE_API_BASE_URL` (default `http://localhost:8000/api/v1`) when operating in `api` mode.

## 1. `POST /auth/session`
- **Request:** `{ "identifier": string, "passcode": string }`
- **Response (`200 OK`):**
  ```json
  {
    "authenticated": true,
    "isDemoSession": false,
    "accountId": "usr_...",
    "displayName": "Aarav Sharma",
    "authLabel": { "en": "Verified Citizen Session", "hi": "सत्यापित नागरिक सत्र" }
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
- **Response (`200 OK`):** `RecommendationsResponse` (`src/types/yojana.ts`):
  - `matches`: Only schemes with `eligible === true && recommendable === true`.
  - `nonRecommendableSchemes`: Schemes returned for direct lookup / exclusion explanation (`eligible === false || recommendable === false`).
  - `coverage`: `{ totalReviewedSchemes, coveredCategories, lastCatalogueAudit }`.
  - `unansweredFieldHint` (optional): `{ fieldKey, prompt, potentialSchemesCount }`.
  - **Freshness fields per scheme:**
    - `lastVerifiedByReviewer`: ISO date string or `null` (must never be synthesized as `today` by client).
    - `lastChecked`: ISO date string or `null`.
    - `sourceChangeDetected`: boolean.
    - `latestCheckUnavailable`: boolean.
    - `reviewStatus`: `"verified" | "review_pending" | "suspended"`.
  - **Match events per scheme (`matchEvent`):**
    - Birthday transition events must ONLY be emitted by the backend when the scheme's official age reference date AND every other required condition pass.

## 3. `POST /documents/ocr-extract` (Optional OCR endpoint)
- **Response (`200 OK`):** `{ "fieldLabel": LocalizedText, "extractedValue": string, "parsedNumericValue": number, "targetProfileField": string }`
- Frontend holds extracted fields in memory until confirmed by the user (`extracted_confirmed`) and never persists uploaded documents in `localStorage` or `sessionStorage`.
