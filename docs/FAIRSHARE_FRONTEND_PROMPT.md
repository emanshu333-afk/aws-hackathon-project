# FAIRSHARE — FRONTEND MASTER PROMPT (Saved Reference)

> Authoritative product & upgrade brief provided by the team for FairShare (with Saathi as the in-app guide/chatbot). Saved verbatim as requested alongside `docs/design/decisions.md`, `docs/design/research-log.md`, and `docs/design/backend-requests.md`.

## Key Alignment with Existing Codebase Mode (§0A)
- **Brand:** `FairShare` (Latin wordmark in every language + localized tagline). `Saathi` is the in-app guide/chatbot name.
- **Palette:** Preserves existing `#F7F5EE` (paper), `#E4ECE4` (pale sage), `#173C32` (deep green ink), `#C98923` (gold/marigold fill & accent, never small text on `#F7F5EE`), plus semantic tokens `--eligible: #2E7D5B`, `--needs-info: #B7791F`, `--not-eligible: #6F7F7C`, `--error: #B3402F`.
- **Signature Motifs:** Folded-page sheet + FairShare split-join-tick-dot logo mark + Path Line (dotted = unknown/pending, solid = confirmed) + SVG Eligibility Stamp (180ms thud / 1.5° tilt, static under `prefers-reduced-motion`).
- **Stack Kept (§0A.4):** Vite + React 19 + TypeScript + CSS semantic tokens + Radix UI + Motion (`motion/react`) + Lucide + Vitest.
- **Selective Additions (§0A.5):** `/design-lab`, Punjabi (`pa`) + Noto Sans Gurmukhi, Settings (language, A/A+/A++ text size, export JSON, hold-to-delete), `/review` Rule Review Console, Newly-Eligible dialog, `⌘K` command palette, and `/meta` footer status chip.
