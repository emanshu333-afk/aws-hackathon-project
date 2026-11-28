# FairShare Frontend Architecture & Upgrade Decisions

## Existing vs. Kept vs. Restyled vs. New Screens (§0A.7)

| Screen / Surface | Status | Plan |
|---|---|---|
| Sign-In / Language Screen (`#screen=signin`) | **Restyled & Extended** | Rebrand to FairShare, add Punjabi (`pa`), preserve existing working Demo Citizen Session + backend `/auth/session` flow (§0A.6) |
| App Shell (`AppShell.tsx`) | **Restyled & Extended** | FairShare split-join-tick logo, EN/HI/PA switcher, `A / A+ / A++` text size support, `⌘K` command palette trigger, `/design-lab`, `/review`, Settings, and `/meta` status footer chip |
| Citizen Matches Dashboard (`DashboardView.tsx`) | **Restyled & Extended** | Rebrand copy, keep folded-page & typographic rows, add Path Progress Line, semantic verdict colours, and Newly Eligible popup trigger |
| Evidence Sheet (`EvidenceSheet.tsx`) | **Restyled & Extended** | Keep folded-page motif, add Path Line rule strip + SVG Eligibility Stamp (`ELIGIBLE` / `पात्र` / `ਯੋਗ`) with reduced-motion static fallback |
| Document Path Finder (`DocumentPathView.tsx`) | **Kept & Rebranded** | Keep existing readiness tracking, synthetic OCR demo, and `.gov.in`/`.nic.in` policy; ensure EN/HI/PA labels |
| Application Guide (`ApplicationGuidePanel.tsx`) | **Kept & Rebranded** | Name assistant **Saathi**, keep cited steps, "Not found in official sources" fallback, and external portal warning |
| Direct Lookup (`DirectLookupView.tsx`) | **Kept & Rebranded** | Add Punjabi support and FairShare semantic tokens |
| Profile Editor (`ProfileDrawer.tsx`) | **Kept & Rebranded** | Preserve form inputs across EN/HI/PA switches and "Check for someone else" isolation |
| Design Lab (`#route=design-lab` / `/design-lab`) | **New** | Renders Latin, Devanagari, and Gurmukhi type specimens, token contrast swatches, buttons, inputs, folded-page cards, path line, and stamp states |
| Settings (`#route=settings`) | **New** | Language, text size (`A / A+ / A++`), active profiles, "What we store" transparency summary, Export JSON, Hold-to-confirm Delete my data (with keyboard Space/Enter fallback), and Replay Tour |
| Rule Review Console (`#route=review` / `/review`) | **New** | Side-by-side official source text with highlighted clause vs. editable rule fields, extraction confidence score, Approve / Edit / Reject updating `lastVerified` |
| Newly-Eligible Dialog | **New** | Modal `<dialog>` triggered by `eligibility.changed` (e.g., birthday simulation) showing the stamp, scheme, exact passing rule, and "See how to apply" / "Remind me later" |
| Quick-Jump Command Palette (`⌘K`) | **New** | Keyboard-accessible modal dialog to jump to any scheme or screen (`Matches`, `Documents`, `Lookup`, `Profile`, `Settings`, `Design Lab`, `Review`) |

## Decision Log (§0.2 & §8)

- **Keep existing CSS custom property + Radix + Motion stack (no Tailwind/shadcn migration):** Per §0A.4, rewriting working screens into Tailwind would risk regressions without adding citizen value in a 24h window. Semantic tokens `--paper`, `--ink`, `--accent`, `--eligible`, `--needs-info`, `--not-eligible`, `--error` live in `src/styles/tokens.css`.
- **Keep `SignInScreen` backend `/auth/session` + Demo Citizen Session flow:** Per §0A.6, OTP screens are deferred until the backend exposes `/auth/otp/request` and `/auth/otp/verify`.
- **Support both hash routing (`#route=design-lab`, `#route=review`) and path routing (`/design-lab`, `/review`):** Ensures direct navigation to `/design-lab` and `/review` works cleanly alongside browser Back/Forward and hash links.
- **No `localStorage` persistence of personal data or uploaded documents (§1.7):** Only non-PII UI preferences (`fairshare_lang`, `fairshare_text_scale`, `fairshare_tour_done_<accountId>`) are stored in `localStorage`. Citizen profile data and document readiness remain in memory.
- **No new npm dependencies added beyond existing `package.json`:** `lucide-react`, `motion`, `@radix-ui/react-dropdown-menu`, and `clsx` already cover SVG icons, springs, accessible menus, and `useReducedMotion()`. `⌘K` palette and Newly Eligible dialog use native `<dialog>` (`showModal()`) per `modern-web-guidance`.
