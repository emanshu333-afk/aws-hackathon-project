# FairShare Design System & Page Authoring Guide

## 1. Identity & Palette (`src/styles/tokens.css`)
- **Theme:** Luminous cool-white & Material 3 cobalt (`#f8f9fa` canvas, `#ffffff` card surface, `#f0f4f9` tonal subtle surface, `#1f2de6` primary cobalt accent with `#e8f0fe` tonal tint).
- **Semantic Roles:**
  - Surfaces: `--surface`, `--surface-raised`, `--surface-subtle`
  - Ink: `--text`, `--text-muted`, `--on-primary`
  - Borders & Focus: `--border`, `--focus-ring`, `--selection-bg`, `--selection-text`
  - Status: `--success` (`#17703a`), `--warning` (`#8a4f00`), `--danger` (`#b42318`), `--not-eligible` (`#4b5468`)
- **Rule:** Never hardcode hex values in components. Always reference semantic CSS variables so theme updates flow everywhere.

## 2. Spacing, Grid & Radius
- **Spacing scale:** `4, 8, 12, 16, 24, 32, 48, 64, 96 px` (`--space-1` through `--space-24`).
- **Container:** `.content-stage` caps width at `1200px` (`--container-max`) with fluid gutters `clamp(16px, 3vw, 32px)`. Prose blocks use `68ch` (`--prose-max`).
- **Radii:** Controls `12px` (`--radius-control`), primary buttons/chips `999px` (`--radius-btn`), cards `20px` (`--radius-card`), featured/media `24px` (`--radius-media`).
- **Elevation:** `--elevation-0` for resting cards/panels (separated by `1px solid var(--border)` and spacing), `--elevation-1` on hover, `--elevation-2` for overlays/dialogs/menus.

## 3. Typography & Copy
- **Font stack:** `Fraunces` (warm optical display serif for headlines & titles), `Switzer` (Swiss-precision sans-serif from Fontshare for body & controls), `Noto Sans Devanagari` (Hindi), `Noto Sans Gurmukhi` (Punjabi), `Noto Serif` (verbatim official quotes only), `JetBrains Mono` (receipt IDs/codes).
- **Roles:** `--type-display`, `--type-headline`, `--type-title`, `--type-body`, `--type-label`.
- **Copy rules:** Sentence case everywhere, action-oriented button labels (*"Find support"*, *"Save status"*, *"Clear filters"*), `tabular-nums` on dynamic counts, and limitations placed directly next to the decision they affect.

## 4. Accessibility & Responsive Standards
- **Touch targets:** All primary buttons, inputs, selects, chips, and bottom-nav controls enforce `min-height: 44px`.
- **Focus & Scroll:** `2px solid var(--focus-ring)` with `2px` offset on `:focus-visible`; `scroll-margin-top` clears the `64px` sticky top bar.
- **Motion:** `140ms` feedback, `220ms` panel transitions, respecting `prefers-reduced-motion`.

## 5. Adding a New Page Consistently
1. Define the page's **single primary job** in one sentence and pick its layout pattern (Utility, Dashboard, Detail/Evidence, or Help).
2. Add the route ID to `ActiveRoute` in `src/components/AppShell.tsx` and wire it in `src/App.tsx`.
3. Wrap sections in `.panel` or `.surface-panel` with semantic headings (`<h1>` once per view, `<h2>` for groups) and explicit loading, empty, and error/retry states.
4. Provide EN / HI / PA copy, keyboard navigation, and verify reflow at `320px`, `375px`, `768px`, `1024px`, and `1440px`.
