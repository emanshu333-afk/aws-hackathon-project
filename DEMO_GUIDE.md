# Demo guide

This walks through a repeatable 5–7 minute demo with **synthetic** citizens. It works online, and it also works with AI or government sites switched off (offline fallback).

## Before the demo (once)

Run these in PowerShell:
```powershell
cd backend
npm install
npm run db:migrate
npm run schemes:verify        # live re-check of every cited quote; refreshes "last verified"
$env:ADMIN_EMAIL="admin@example.test"; $env:ADMIN_PASSWORD="<choose 12+ chars>"; npm run admin:create
npm run dev                   # http://localhost:5000
```
In a second terminal:
```powershell
cd backend
$env:DEMO_ADMIN_EMAIL="admin@example.test"; $env:DEMO_ADMIN_PASSWORD="<same password>"
npm run demo                  # or: node scripts/demo.js http://127.0.0.1:5000
```
> If port 5000 is busy (an older server instance was already running on this machine), run `$env:PORT=5001; npm run dev` and pass the URL to the demo script.

## What the script shows (and what to say)

| # | Step | Talking point |
|---|---|---|
| 1 | Register Sita (31, SC, rural UP, no bank account) | Synthetic data; profile encrypted with AES-256-GCM |
| 2 | Hindi onboarding tour | Gemini translation, cached; BHASHINI slot ready |
| 3 | Dashboard: eligible / needs info / correctable | **A deterministic rules engine decides, not AI.** Missing info → "needs more information", never "not eligible" |
| 4 | Why eligible for Ujjwala | Every rule shows the exact sentence from pmuy.gov.in plus the link and last-verified date |
| 5 | Missing documents | Alternatives (ration card → State family certificate → migrant self-declaration) |
| 6 | Shared blocker | No bank account blocks PMSBY and PMJJBY; fix via a Jan Dhan account, with a cited official step |
| 7 | Hypothetical simulation | Labelled HYPOTHETICAL. Trying to "lower income" is **refused**: we never help misrepresent facts |
| 8 | Bank account opened → popup | "You are now eligible for PMSBY, PMJJBY" |
| 9 | Combine benefits | PMJDY+PMSBY COMPATIBLE (cited); PMSBY+PMJJBY **UNKNOWN**, so we don't assume; Vishwakarma+MUDRA CONDITIONAL (repaid-loan clause) |
| 10 | Hindi chatbot | Answers only from official citations `[n]`; falls back to verified results if AI is down |
| 11 | Freshness check | Re-fetches the live government page and checks every cited sentence |
| 12 | Check for someone else | Grandmother, 66, BPL widow → old-age pension; nothing stored; ineligible schemes hidden |
| 13 | Ramesh turns 18 tomorrow | "Coming soon" → daily re-evaluation (demo time travel) → popup |
| 14 | Admin review queue | Two schemes held for **source conflicts** (PMAY-U, PM SVANidhi) and one AI proposal that missed conditions: AI never publishes rules |

## Live vs cached vs demo data

The script labels each result:

| Label | Meaning |
|---|---|
| `[LIVE]` | A fresh call to Gemini or a government site |
| `[CACHED]` | Served within the cache window |
| `[ENGINE]` | Deterministic computation over reviewed rules |
| `[FALLBACK]` | AI was unavailable, so verified results are shown directly |

All citizens are synthetic. Scheme rules are real and cited.

## Offline fallback (no internet / AI quota exhausted)

Set `AI_ENABLED=false` and `GOVERNMENT_API_ENABLED=false` in `backend/.env`, then restart.

| Feature | Behaviour offline |
|---|---|
| Engine: dashboard, explanations, barriers, compatibility, documents (PDF text), anonymous check, popup | Fully functional |
| Chat | `mode:"fallback"`: answers built from engine results |
| Tour | Shown in English |
| Freshness | Shows the last verified date (`CACHED`) |

## Extra live moments (optional)

- **Swagger UI:** http://localhost:5000/docs/
- **Live AI ingestion:** `npm run ingest https://www.pmuy.gov.in/faq.html` takes about 30 s and produces a PENDING_REVIEW proposal with confidence and a diff vs approved rules.
- **Pages that can't be verified are refused:** pmkisan.gov.in uses a TLS root that Node and Windows don't trust, so we refuse to treat it as verified rather than disable TLS checks.
