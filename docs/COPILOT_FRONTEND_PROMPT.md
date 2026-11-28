# GitHub Copilot Master Frontend Prompt — FairShare (`Indian Civic Gazette`)

> Paste everything inside the **Prompt Block** below directly into GitHub Copilot Chat (Agent Mode) with your repository workspace open (`frontend/`). It encodes the complete **5-Skill Anti-AI-Slop Frontend Architecture** (`frontend-design`, `impeccable`, `ui-ux-pro-max`, `taste-skill`, and `web-design-guidelines`) alongside every FairShare citizen-UX, multilingual, and deterministic-rules constraint.

---

## Prompt Block (Copy & Paste to GitHub Copilot)

```markdown
You are acting as a Principal UI/UX Architect, Typographer, and Senior React/TypeScript Frontend Engineer building **FairShare** (with **Saathi**), an Indian citizen welfare & scholarship eligibility platform in `frontend/` (React 19 + TypeScript + Vite + Motion + Vitest).

Before writing a single line of CSS or TSX, reject default AI web aesthetics completely:
- **BANNED PATTERNS ("AI Slop")**: No lilac/purple/violet/indigo gradients or accents, no generic Inter/Roboto/Arial/system stacks, no centered 3-column Bento/KPI strips above the fold, no identical multi-row rounded SaaS cards with drop-shadows, no percentage/confidence gauges on scheme eligibility, and no decorative glow/glassmorphism clutter.
- **CHOSEN VISUAL THESIS — "Indian Civic Gazette / Swiss Broadsheet Ledger"**: The interface must look like a warm, high-trust contemporary civic broadsheet crafted for Indian college students, families, and first-time applicants. Authoritative like an official gazette, light and effortless like a modern editorial digital publication.

---

### 1. Multi-Skill Engineering Rules to Enforce

Apply these five frontend discipline frameworks simultaneously:

1. **Bold Aesthetic Commitment (`frontend-design`)**:
   - Commit fully to warm paper-stock neutrals paired with carbon ink and postal vermilion. Every accent, rule, border, and surface must reinforce the printed-ledger metaphor.
   - Establish at least a **3× typographic scale jump** between display headlines and body text, paired with contrasting font voices (expressive grotesque display + crisp legible UI sans + editorial serif for verbatim statutory citations).

2. **Craft, Spacing & Micro-Interactions (`impeccable`)**:
   - Use a strict `4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 px` spacing rhythm.
   - Replace repetitive box borders with crisp `1px` editorial hairlines, `2px` dark index top-rules, and asymmetric alignment.
   - Add restraint-focused, tactile motion (`130ms–200ms` cubic-bezier `(0.22, 1, 0.36, 1)`): CTA directional arrow glide (`translateX(3px)` on hover), active press micro-scale (`0.985`), warm subtle row hover washes, immediate non-blocking drawer/evidence transitions, and full `@media (prefers-reduced-motion: reduce)` fallbacks.

3. **Domain Token Discipline (`ui-ux-pro-max`)**:
   - Define every surface, ink, semantic status, font family, spacing step, and hairline token cleanly in `frontend/src/styles/tokens.css` before styling components:
     - `--bg-canvas`: `#F6F3EC` (**Handloom Bone** — main page canvas)
     - `--bg-surface`: `#FFFFFF` (**Press Sheet** — reserved exclusively for elevated containers, modals, and `#01` featured match)
     - `--bg-surface-subtle`: `#EDE8DD` (Warm recessed panels, guide/policy boxes, subtle states)
     - `--ink-primary`: `#121619` (**Carbon Ink** — primary text & primary solid outlines)
     - `--ink-secondary`: `#434A52`
     - `--ink-muted`: `#5F666E`
     - `--accent-primary`: `#A83B1E` (**Postal Vermilion** — primary CTA & active editorial indicators; `#8B2F16` on hover; WCAG >= 5.7:1 with white `#FFFFFF`)
     - `--border-rule`: `#D8D1C5` | `--border-strong`: `#B9B0A1` | `--border-ink`: `#121619`
     - Semantic status (always paired with explicit text, never color alone): `--eligible: #1A6343`, `--needs-info: #855208`, `--not-eligible: #434A52`, `--error: #982D26`
   - Fonts loaded cleanly in `frontend/index.html`:
     - `--font-display`: `'Bricolage Grotesque', 'Noto Sans Devanagari', 'Noto Sans Gurmukhi', system-ui, sans-serif` (weights 500–800; `.page-heading` `clamp(2rem, 3.8vw, 3rem)` = `48px` desktop)
     - `--font-sans`: `'Plus Jakarta Sans', 'Noto Sans Devanagari', 'Noto Sans Gurmukhi', system-ui, sans-serif` (`16px` base, `62ch` editorial reading measure)
     - `--font-serif`: `'Instrument Serif', 'Noto Sans Devanagari', 'Noto Sans Gurmukhi', Georgia, serif` (verbatim `.gov.in` / `.nic.in` gazette rule quotes inside `EvidenceSheet`)
     - `--font-mono`: `'JetBrains Mono'` (used strictly in `/review` rule verification logs, never scattered on the citizen home)

4. **Structural Asymmetry & Variance (`taste-skill / gpt-taste-skill`)**:
   - **Asymmetric Swiss Broadsheet Homepage (`DashboardView.tsx` + `global.css`)**:
     - Desktop (`> 900px`): Two-column `.broadsheet-grid` (`grid-template-columns: 232px minmax(0, 740px)`, `gap: 48px`).
     - Left column (`.broadsheet-index`): Sticky (`top: 92px`), crisp `2px solid #121619` top rule, oversized `"Your matches"` heading (`48px` weight `800`), quiet match count (`"2 schemes match your profile."`), and optional isolated guest banner (`"Return to me"`) when inspecting another person.
     - Right column (`.broadsheet-feed`): Vertical ledger feed ordered strictly with the first match highlighted on an elevated Press Sheet (`#FFFFFF` with `2px solid #A83B1E` top rule + `01` tabular vermilion numeral + `"New match"` flag), while subsequent matches (`02`, `03`, ...) sit directly on `#F6F3EC` Handloom Bone separated by `1px solid #D8D1C5` hairlines and quiet secondary actions.
     - **ZERO homepage clutter**: Do NOT put 3-column summary strips, scheme stacking matrices, percentage readiness donuts, or birthday simulator widgets on `#route=matches`. Route those cleanly to scheme detail (`EvidenceSheet`), `My documents` (`DocumentPathView`), `ProfileDrawer`, and `Find a scheme` (`DirectLookupView`).
   - Collapse `.broadsheet-grid` to `1fr` cleanly at `<= 900px`.

5. **Production Accessibility, Indic Legibility & Reflow (`web-design-guidelines`)**:
   - Touch targets: every clickable button/nav item `>= 44×44px` (mobile bottom bar items `>= 52px` tall).
   - Multi-script Indic excellence (`en`, `hi`, `pa`): set `lang` attribute on containers, enforce generous `line-height: 1.72` for Devanagari (`Noto Sans Devanagari`) and Gurmukhi (`Noto Sans Gurmukhi`) without vertical clipping, never show raw ISO `YYYY-MM-DD` strings in localized views (format verified dates natively, e.g., `"ਪੁਸ਼ਟ 18 ਅਕਤੂ 2026"`), and keep official statutory quotations verbatim in English with an explicit language notice when UI is Hindi/Punjabi.
   - Breakpoints & Overflow:
     - `<= 1024px`: hide non-essential secondary nav hints (`.desktop-only`) and tighten header spacing so tablet split views (`~847px–1024px`) never scroll horizontally.
     - `<= 900px`: switch header links cleanly into the fixed 3-tab `.mobile-bottom-nav` (`My matches`, `My documents`, `Find a scheme`) so `900px`, `390×844`, and `320×640` have zero horizontal overflow (`scrollWidth <= innerWidth`).
   - Semantic HTML & keyboard support: `aria-expanded` on evidence rule disclosures, `role="status"` on inline confirmation alerts, visible focus rings, `Escape` closes drawers/modals, no `<AnimatePresence mode="wait">` around top-level route swaps (keeps transitions fast and Vitest state assertions synchronous).

---

### 2. Required Pages, Flows & Deterministic Product Architecture

Preserve and connect all existing FairShare routes, state isolation, and backend contracts (`src/services/yojanaApi.ts`, `src/types/yojana.ts`, `src/utils/urlPolicy.ts`, `src/i18n/translations.ts`):

1. **Citizen Navigation Chrome (`AppShell.tsx`)**:
   - Sticky ~68px header with custom overlapping-folio emblem (`BrandMark.tsx`: `#121619` + `#A83B1E`), strictly **3 top destinations** (`My matches`, `My documents`, `Find a scheme`) with `2px solid #A83B1E` underline on the active tab, plus Language switcher (`English`, `हिन्दी`, `ਪੰਜਾਬੀ`), `Help` dropdown (Saathi help guide, `/design-lab`, `/review`, `/settings`), and active profile menu (`Aarav · Demo profile` / `"Check for someone else"`).
   - Minimal footer with allowlist domain note and `About data & sources`.

2. **5-Second Citizen Answerability on `#route=matches` (`DashboardView.tsx`)**:
   - Within 768px laptop viewport fold (`1366×768`), display Scheme #01 title (`shortTitle` / `subtitle`), plain one-line personal reason (`homeReasonOneLine`), clear application-dates state (`Application dates unconfirmed` / `Applications closed · Rule update pending review`), primary `"See why I match ->"` CTA, quiet `"Documents needed"` link, and official guideline source + localized verified date.
   - Include a lightweight inline hostel prompt (`Yes / No / I’m not sure`) with `role="status"` confirmation when appropriate.

3. **Progressive-Disclosure Proof (`EvidenceSheet.tsx`)**:
   - Opening a scheme transitions smoothly into its dedicated evidence view: plain-language eligibility reason at top, `"Live official check"` button comparing against `.gov.in` / `.nic.in` sources (`urlPolicy.ts`), expandable `"Why you match"` rule clauses (`aria-expanded` revealing verbatim `.gov.in` source quote styled in `Instrument Serif` + direct source link), explicit `"Can I receive this alongside another benefit?"` compatibility block, `"Ask about this scheme"` button opening `SaathiDrawer`, and tabs (`Why you match`, `Documents`, `How to apply`).

4. **Actionable Checklists (`DocumentPathView.tsx`) & Direct Search (`DirectLookupView.tsx`)**:
   - Show concrete missing document counts (e.g., `"2 documents still needed"` — NO percentage rings or progress bars), accepted alternatives, issuing office acquisition steps, and synthetic demo upload preview (`DEMO_SYNTHETIC_SAMPLE`).
   - CRITICAL RULE: Toggling or uploading documents MUST NEVER change deterministic rule eligibility results.

5. **Grounded Assistant (`SaathiDrawer.tsx`) & Safe Profile Isolation (`ProfileDrawer.tsx`)**:
   - `SaathiDrawer` switches between grounded scheme Q&A (`Where do I apply?`, `What should I take?`, `Can I keep my current benefit?`, plus strict `"not found in official sources"` fallback on ungrounded questions) and the interactive **Button & Screen Guide**.
   - `"Check for someone else"` creates a completely isolated draft session (`Myself` state remains untouched when clicking `"Return to me"`).
   - Host the milestone birthday demo (`Milestone Eligibility Detector`) inside `ProfileDrawer` (`Demo Workspace`), source/domain transparency inside `SettingsView`, human rule verification queue inside `/review` (`RuleReviewView.tsx`), and editorial landing showcase at `#screen=signin` (`SignInScreen.tsx`).

---

### 3. Mandatory Pre-Completion Verification Protocol

After implementing changes in `frontend/`, verify every layer objectively:
1. **Static & Unit Suites**: Run `npm run typecheck`, `npm test` (Vitest coverage across citizen flows, document/eligibility independence, EN/HI/PA + verbatim quotes, temporary profile isolation, evidence disclosure, inline prompts), and `npm run build` — all must exit `0` after the final edit.
2. **Real Browser Audit (`1440×900`, `1366×768`, `900×800`, `390×844`, `320×640`)**:
   - Confirm `0` console errors and `0` failed network requests.
   - Confirm `#1` match title, one-line reason, dates status, and `"See why I match"` button are visible above `768px` at `1366×768`.
   - Confirm asymmetric `.broadsheet-grid` columns at `1440×900`, expanded rule quote font (`Instrument Serif`) inside `EvidenceSheet`, Punjabi localized verified dates without clipping, warm editorial styling on `#screen=signin`, and `0` horizontal overflow at every tested width down to `320px`.
```

---

## Quick Checklist Before Sending to Copilot
- Keep `frontend/src/services/yojanaApi.ts` rules evaluation untouched unless extending typed adapters.
- Verify no new file re-introduces legacy lilac/purple hexes (`#F2ECF5`, `#53365F`) or removed home summary widgets.
- Re-run `cd frontend && npm run typecheck && npm test && npm run build` after accepting Copilot edits.
