# FairShare — Citizen Frontend (with Saathi)

Multilingual (`English`, `हिन्दी`, `ਪੰਜਾਬੀ`) citizen scheme discovery, official-evidence verification, document readiness, and Saathi application guidance interface for **FairShare**.

## Local Development

```powershell
cd frontend
npm install
npm run dev
```

Default preview URL: `http://127.0.0.1:5173/`

## Key Routes
- `#route=matches` — Citizen scheme matches dashboard
- `#scheme=<id>&tab=<why|need|apply>` — Folded-page official evidence, path strip, eligibility stamp, documents, and Saathi guide
- `#route=documents` — Document Path Finder & sample certificate extraction
- `#route=lookup` — Check any scheme & exclusions
- `#route=settings` — Language, `A / A+ / A++` text scale, export JSON, and delete session data
- `/design-lab` (`#route=design-lab`) — Tri-script specimen (`Latin`, `Devanagari`, `Gurmukhi`), palette contrast swatches, and motif states
- `/review` (`#route=review`) — Internal Human Rule Review Console

## Quality Checks

```powershell
npm run typecheck
npm test
npm run build
```

## Backend API Contract

See [src/services/apiContracts.md](src/services/apiContracts.md) and [src/api/contract.ts](src/api/contract.ts) alongside [../docs/design/backend-requests.md](../docs/design/backend-requests.md).
