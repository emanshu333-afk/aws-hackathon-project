# FairShare Frontend QA & Verification Report

## Shipped Scope (Existing Codebase Rebrand + Selective FairShare Upgrades)

- **P0 Core Citizen Journey (Preserved & Rebranded):**
  - FairShare branding, split-join-tick-dot SVG logo mark & favicon, `#F7F5EE` / `#E4ECE4` / `#173C32` / `#C98923` folded-page motif, plus semantic tokens (`--eligible`, `--needs-info`, `--not-eligible`, `--error`).
  - Multilingual UI (`English`, `हिन्दी`, `ਪੰਜਾਬੀ`) with `Noto Sans`, `Newsreader`, `Noto Sans Devanagari`, and `Noto Sans Gurmukhi`, preserving form inputs across switches and keeping official quotes verbatim.
  - Citizen Matches Dashboard, Folded-Page Evidence Sheet with **Path Progress Strip** & **SVG Eligibility Stamp**, Document Path Finder (with sample OCR extraction & undo), **Saathi** Application Guide (with `.gov.in`/`.nic.in` policy & unavailable-model fallback), Direct Scheme Lookup, and `"Checking for: Myself | Someone else"` isolated comparison.
- **Selective Upgrades (§0A.5 & P1):**
  - `/design-lab` (`#route=design-lab`): Tri-script typography specimen, token contrast swatches, folded-page states, path strip, and replayable stamp.
  - `Settings` (`#route=settings`): Language, `A / A+ / A++` text scale (`data-text-scale`), privacy disclosure, JSON export, hold-to-confirm + keyboard session data delete, and tour replay.
  - `/review` (`#route=review`): Internal Human Rule Review Console with side-by-side highlighted official source text and editable rule parameters (`Approve` / `Reject`).
  - `NewlyEligibleDialog`: Modal `<dialog>` triggered on simulated backend age-transition confirmation.
  - `⌘K` Command Palette (`Ctrl+K` / `⌘K` / header trigger) and footer `/meta` status chip (`3 schemes verified`).

## Mock vs. Live Boundary
- **Demo Mode (`VITE_DEFAULT_MODE=demo`):** Synthetic citizen profiles (`Aarav Sharma`, `Priya Verma`, `Rohan Das`), sample Income Certificate OCR, review queue items, `/meta` fixture, and labelled birthday transition simulation.
- **API Mode (`Live Backend API`):** Expects backend endpoints documented in `docs/design/backend-requests.md` and `frontend/src/api/contract.ts`.

## Verification Results (Observed)
- **Above-the-Fold Acceptance Test (`1366×768` & `390×844`):** Both viewports show the first scheme title, why it matched, application status, and `View match →` action completely above the fold without scrolling (`allAboveFold: true`, zero horizontal overflow).
- **Typecheck, Unit Tests, & Production Build:** `tsc --noEmit` (0 errors), `vitest run` (6/6 tests passing), `vite build` (exit code 0).
- **Headless Chrome & Axe (`@axe-core/playwright`):**
  - `Dashboard`, `Evidence Sheet`, and `/design-lab`: 0 serious/critical axe violations.
  - Fonts loaded: `Newsreader`, `Noto Sans`, `Noto Sans Devanagari`, `Noto Sans Gurmukhi`.

## Screenshots (`docs/qa/`)
- `docs/qa/fairshare-dashboard-1366-fold.png`
- `docs/qa/fairshare-dashboard-1440.png`
- `docs/qa/fairshare-mobile-390-fold.png`
- `docs/qa/fairshare-mobile-390.png`
- `docs/qa/fairshare-design-lab.png`
- `docs/qa/fairshare-evidence-punjabi.png`
