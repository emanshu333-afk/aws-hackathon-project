# FairShare Frontend Architecture & Citizen Homepage Redesign Decisions

## Core Redesign Principles (§01–§06)

- **Single Centered Column on `My matches` (`max-width: 960px`, `40px` top margin):** Removed the 3-column summary/KPI strip, permanent right rail, stacking matrix widget, and birthday simulator from the citizen homepage so the scheme name, application window status, one grounded personal reason, and primary `See why I match` action are immediately clear above the fold at both `1366×768` and `390×844`.
- **Restrained Warm Editorial Palette (`tokens.css`):** `#FAF9F7` canvas, `#FFFFFF` surface, `#29252D` primary text, `#57515B` secondary text, `#68616B` muted metadata, `#53365F` (`#41294C` hover) for primary actions & active navigation, `#F2ECF5` concentrated on a genuine `New match` featured surface, `#E5DFE5` subtle dividers, `#246044` only for confirmed-positive states, `#805315` for attention/unconfirmed states, and `#923D46` for blocking errors.
- **Typography (`DM Sans`, `Noto Sans Devanagari`, `Noto Sans Gurmukhi`):** Proportional numerals and sentence case across citizen views (`JetBrains Mono` restricted to technical identifiers in `/review`). Guaranteed generous vertical growth and `1.72` line-height for Indic scripts.
- **Recognizable Paired-Leaf / Overlapping-Page Mark (`BrandMark.tsx`):** Replaced folded-page corners and heavy borders with one paired-leaf emblem beside the wordmark, echoed once on a genuine `New match` event.
- **Destination Routing of Advanced Features (§05):**
  - Rule decision trace & verbatim quotations → `EvidenceSheet` (`#scheme=<id>&tab=why`) with progressive disclosure rows (`aria-expanded`).
  - Existing benefit compatibility (`Can I receive this alongside another benefit?`) → dedicated section inside `Why you match`.
  - Document counts & missing proofs → `My documents` (`DocumentPathView.tsx`) and scheme `Documents` tab (concrete counts naming missing proofs, no percentage ring).
  - Technical diagnostics (allowlist, catalogue count, sync date) → `Settings → About data & source policy` and `/review`.
  - Birthday transition simulator → Demo workspace inside `ProfileDrawer` (synthetic demo mode only).
  - Saathi assistant → Accessible via `Help` menu and `Ask about this scheme` inside scheme detail.
- **Optional Hostel Question (`DashboardView.tsx`):** Sits quietly below results when `isHosteller === null`, preserves scroll position during re-evaluation, announces the saved state via `role="status"`, and offers `Retry` on API failure.
