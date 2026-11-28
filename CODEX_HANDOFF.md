# Fairshare continuation

## A. Starting state
Started on backend/foundation at 197b0f0. No staged or frontend changes. Claude left edits to backend/src/{app,config,data/schemes,engine/optimizer,modules/{admin,citizen,schemes}/routes,services/{assistant,citizen,documents,scheme-store,sources}}.js and backend/tests/optimizer.test.js. New files were engine/discrepancy.js and services/{onboarding,receipts,review-queue}.js under backend/src. Prior 102 passes predate the latest assistant rewrite.

## B. Completed work
Recovered the working tree inventory. The current branch includes all six historical milestones.

## C. Current working state
Existing loopback listeners 5000 PID 2432 and 5001 PID 21564 belong to earlier sessions. Preserve both. No new server yet.

## D. Pending work
Repair the assistant lint failure, establish the current baseline, verify migrations and demo, then validate assistant privacy/evidence, implement offline scam checks, verify optimizer and update contracts.

## E. Known risks
Code approval differs from human verification. Check application-window defaults and legacy TLS opt-in. Avoid sending citizen text to providers.

## F. Claude continuation instructions
Check git status, latest milestones and this file before editing. Use PowerShell from backend for tests. Preserve both databases and all secrets.

Baseline after repairing the internal NUL translation slots: ESLint and Prisma validation passed. Both DBs have all three migrations. Full run 101 passed, one failed because the old AI-path test asked a newly deterministic question. Exercising the same AI contract using an open-ended scheme question preserves the regression test.

Recovery checkpoint: all 102 tests passed after fixture adjustment. Synthetic demo completed on loopback 5002, PID 15160, AI and ingestion disabled. No frontend files. Full staged paths are in the recovery commit.

Assistant milestone following ea8401c: backend/src/services/assistant.js routes local intents and selects exact official passages for open-ended explanations. Only public evidence goes to either adapter and its shared cache. Draft locale frames retain original scheme wording. backend/src/lib/ai.js scopes cooldown by explicit provider dimensions and respects Retry-After. backend/tests/{assistant,platform,lib}.test.js verify offline routing, privacy, claim rejection, quota and fallback. Lint clean; 114/114 passing. HTTP timing measurements follow in final checkpoint.

Assistant commit 60c7e9a. Scam checkpoint adds backend/src/engine/scam-check.js (analyzeMessage, inspectUrl, verify), mounts the public 30/minute POST /api/v1/tools/scam-check in backend/src/app.js, and exercises 34 cases in backend/tests/scam.test.js. Normalized whole aliases, full evidence passages, mandatory age ranges, same-period premiums and parsed URL boundaries are checked locally. No message, credentials or submitted link is returned, logged, fetched or written by the analyzer. Unrecognized fees, dates, benefit types, conditions and paraphrases remain unverified. Source wording or supported claims cannot authenticate the sender. Lint passed; 148/148 passing.
