# FairShare Frontend Research Log (§07)

- **UI/UX Pro Max CLI Check:** Checked `Get-Command uipro, ui-ux-pro-max`; CLI not installed locally. Design decisions were grounded directly in the §01–§08 FairShare specification and the applied references below.

## Applied Reference Decisions

1. **Linear UI Redesign (`https://linear.app/now/how-we-redesigned-the-linear-ui`)**
   - *Decision taken:* Removed the boxed navigation tray, noisy badges, and competing dashboard panels; switched to a quiet ~68px header with simple active underline indicators and crisp alignment so primary content reads first.
2. **Nielsen Norman Group — Progressive Disclosure (`https://www.nngroup.com/articles/progressive-disclosure/`)**
   - *Decision taken:* Replaced dense side-by-side rule dumps on the homepage with a single personal reason per scheme, moving full rule traces, verbatim official quotations, and compatibility clauses into expandable disclosure rows (`aria-expanded`) inside `EvidenceSheet`.
3. **Adobe Spectrum — Status Light (`https://spectrum.adobe.com/page/status-light/`)**
   - *Decision taken:* Assigned one consistent meaning per status color paired with explicit text (`#246044` for open/positive, `#805315` for unconfirmed dates or pending rule updates, neutral `#57515B` for closed windows, `#923D46` for blocking errors).
4. **GOV.UK Design System — Complete Multiple Tasks & Summary Lists (`https://design-system.service.gov.uk/patterns/complete-multiple-tasks/`, `https://design-system.service.gov.uk/components/summary-list/`)**
   - *Decision taken:* Organized `DocumentPathView` into task states (`Still needed`, `You have this`, `Accepted alternative`) with a concrete completion count naming missing proofs, and paired each recorded citizen fact with its provenance and source in `EvidenceSheet`.
5. **W3C Design System Typography & Reflow (`https://design-system.w3.org/styles/typography.html`, `https://www.w3.org/WAI/WCAG22/Understanding/reflow.html`)**
   - *Decision taken:* Implemented fluid `clamp()` headings (`42px` desktop / `30px` mobile `h1`), `64ch` readable line lengths, proportional numerals, and verified zero horizontal overflow across `1440px`, `1366px`, `390px`, and `320px`.
6. **Radix Dialog & Motion `useReducedMotion` (`https://www.radix-ui.com/primitives/docs/components/dialog`, `https://motion.dev/docs/react-use-reduced-motion`)**
   - *Decision taken:* Reused installed Radix Dropdown/Dialog primitives and `motion/react` `useReducedMotion()`, removing animated counters, sweeping progress fills, and entrance delays while keeping a crisp 140–200ms transition into scheme evidence.
