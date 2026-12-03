# FairShare: learn it and demonstrate it

## Your 30-second introduction

FairShare helps people find government support, understand why they may qualify and prepare the required documents. Official-source rules make eligibility decisions; AI explains supported information. Missing facts remain unknown. Our planner organizes document prerequisites and known scheme conflicts. India has the main experience; the UK pilot is browse-only.

## Learn these eight answers

1. **What is the backend?** The server receives requests, checks permissions, reads PostgreSQL and runs the rules. Express is the HTTP framework; Prisma handles database access.
2. **Does AI decide who qualifies?** No. A deterministic rule tree returns pass, fail or unknown. AND/OR/NOT combine conditions. The same facts and rule version produce the same result.
3. **Which encryption?** AES-256-GCM for selected sensitive fields and local files, using a random 12-byte IV and 16-byte authentication tag. Owner-bound AAD detects misplaced or altered ciphertext. Some account fields, including email, remain ordinary database columns.
4. **How are passwords stored?** scrypt hashes: N=32768, r=8, p=1, random 16-byte salt and 64-byte derived key. Hashing is one-way; encryption can be reversed with a key.
5. **How does login work?** FairShare JWT access tokens use HS256 and expire after 15 minutes. Refresh sessions last seven days, rotate tokens and use HttpOnly cookies. Google sign-in verifies Google's ID token before issuing the same FairShare session. Google token verification uses Google's public keys; it is different from our HS256 session signing.
6. **What makes it global?** Country-specific official-source adapters and cached catalogues. The UK pilot is browsing, not UK eligibility. More countries need reviewed rules, dates, currency and localization work.
7. **What is innovative?** Combining cited rules, uncertainty, shared document preparation and compatible-benefit planning. Branch-and-bound searches smaller cases exactly; larger cases use a labelled greedy approximation. The algorithms and cryptographic primitives themselves are established techniques.
8. **What if AI fails?** Bounded retries, provider failover and deterministic cited responses keep the core useful. Document processing is local-only; scans without readable text are currently unsupported for confirmation.

## Five-minute demonstration

- 0:00: Explain the citizen's problem and the discovery-to-preparation journey.
- 0:30: Use a synthetic profile with one missing fact. Show UNKNOWN rather than invented eligibility.
- 1:15: Fill the fact and show the relevant source quote and resulting match.
- 2:00: Reject a wrong document; confirm and preview a searchable synthetic PDF. Explain that content matching is not government authentication.
- 3:00: Show a UK browse-only page and an honest application-status message.
- 3:30: Show Saathi's local fallback and explain why AI cannot approve benefits.
- 4:15: Show passing tests and state the remaining limitations.

## Practice questions

Ask yourself: Why PostgreSQL? What does a foreign key protect? Why distinguish UNKNOWN from FAIL? What does GCM detect? Why salt passwords? Why not link accounts solely by email? What happens when document storage fails? What is genuinely deployed?

Answer each in two sentences: first the user problem, then the mechanism. If something was only simulated, say so. Never claim worldwide eligibility, official document authentication, live bank partnerships or AWS deployment. AWS is optional and deferred. Google live sign-in needs an owner-configured OAuth client and frontend integration.

## Where to look

- backend/src/engine/eligibility.js: decisions.
- backend/src/engine/optimizer.js and portfolio.js: planning.
- backend/src/modules/auth/: passwords, Google verification and sessions.
- backend/src/lib/crypto.js: encryption.
- backend/src/services/documents.js: local extraction and confirmation.
- backend/prisma/schema.prisma: database models and constraints.
- FRONTEND_HANDOFF/GOOGLE_LOGIN.md: Google configuration and frontend steps.

Keep using the existing 12-page judge PDF for the architecture. This note adds the Google login explanation; Google is implemented but not yet verified live.
