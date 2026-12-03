# FairShare local release checkpoint - 3 December 2026

## Decision

Freeze backend feature development for the local demonstration. The existing product flow has passed real-browser verification. This is not a claim of production readiness or live Google authentication.

## Verification

- Latest full backend regression: 374 tests passed across 20 files, including Google signature, audience, issuer, expiry, origin and account isolation checks.
- Final backend lint: passed.
- System Lab in Chrome: 77 scenarios passed, zero failed/blocked, 9.726 seconds. External provider behavior is simulated.
- Real citizen browser flow: registration, password login, live local-catalogue search, official closing notice, unknown requirements, searchable-PDF upload, explicit field confirmation, eligibility refresh, private preview, ordered matches, application link, notification read state, Saathi local response/half-credit display, document deletion and readiness refresh all passed. No browser exceptions observed during the assistant flow. Synthetic user and its stored files were cleaned up.
- Small isolated local load check: 160 scheme requests with eight workers, p50 10.21 ms, p95 28.30 ms; dashboard eight requests/four workers median 79.06 ms; local chat eight requests/four workers median 55.66 ms. These figures are laptop observations, not cloud capacity claims.
- Previously verified frontend: 44 tests and production build passed. No frontend source changed during this final verification.
- Previous live citation check: 98 passages across 14 schemes, none missing/unreachable. Some sources still require human review.

## Final changes

Updated the browser smoke test to wait for DOM readiness rather than all external assets, match current catalogue wording and document labels, exercise private preview/deletion, close Saathi before subsequent actions, and clean synthetic stored files. Initial runs exposed stale test assumptions, which were corrected without removing the underlying assertions.

## Remaining external steps

1. Account owner: configure Google Auth Platform and a Web OAuth client, add the exact frontend origins, set backend GOOGLE_CLIENT_ID and restart. No client secret is needed for this callback flow. Current configuration has no client ID.
2. Frontend Google Identity Services button (`SignInScreen.tsx` + `fairshareApi.auth`) is now integrated and unit-tested cleanly on top of Sparsh's sign-in redesign (`442c168`); live real-provider consent, popup cancellation, refresh, logout, and existing-email collision still need manual verification once `GOOGLE_CLIENT_ID` is configured.
3. AWS: optional and deferred at the owner's request. No deployment or hosted PostgreSQL is claimed.

No additional APIs are required for the local demo. Keep image OCR, additional countries, visa services and bank partnerships outside this release. Searchable PDFs work; uploaded documents are not government-authenticated. Recheck live Gemini/Groq only when needed for a provider demo; the final browser check used local fallback and made no paid AI calls.

The backend-only repository does not include the product frontend. Its browser-citizen script requires the sibling frontend/ checkout; run npm run release:check for its standalone System Lab test.
