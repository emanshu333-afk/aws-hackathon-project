# Yojana Saathi — DG-02 Citizen Frontend

Bilingual (English + हिन्दी) citizen scheme discovery, official-evidence verification, document readiness, and application guidance interface for **Yojana Saathi**.

## Local Development

```powershell
cd frontend
npm install
npm run dev
```

Default preview URL: `http://localhost:5173/`

## Quality Checks

```powershell
npm run typecheck
npm test
npm run build
```

## Design & Accessibility References

- **UI/UX Pro Max Skill (`nextlevelbuilder/ui-ux-pro-max-skill`)**: Semantic token hierarchy, >= 4.5:1 contrast guardrails, SVG iconography without decorative emoji icons, `prefers-reduced-motion` compliance, and visible `:focus-visible` states.
- **Radix UI (`@radix-ui/react-dropdown-menu`)**: Accessible keyboard-navigable `"Checking for: Myself ▾"` profile switcher.
- **Motion (`motion/react` / Motion Primitives)**: Restrained folded-page sheet enter transitions and introductory reveal guarded by `useReducedMotion()`.
- **Modern Web Guidance**: Native `<dialog>` scroll-containment patterns, non-intrusive blur/submit form validation with `aria-invalid` and `aria-describedby`, and `interpolate-size: allow-keywords` progressive disclosure transitions.

## Backend API Contract

See [src/services/apiContracts.md](src/services/apiContracts.md) for the expected `/auth/session` and `/recommendations/evaluate` payloads when switching from `Demo Mode` to `Live Backend API`.
