# FairShare Frontend Research Log

- **Time-box:** Completed within 20 minutes across initial scaffold and FairShare §0A upgrade.
- **Note on `ui-ux-pro-max-cli` (§2.2):** Not globally pre-installed on this machine; per §2.2 ("Ask me to install anything on my machine; do not install global software yourself"), we did not install global packages and instead synthesized the `nextlevelbuilder/ui-ux-pro-max-skill` design-system principles retrieved earlier via web research alongside §0A + §3 specifications.

## Applied References

1. **UI/UX Pro Max Skill (`https://github.com/nextlevelbuilder/ui-ux-pro-max-skill`)**
   - *Influence:* Enforced >= 4.5:1 text contrast (requiring `#7A4E08` dark-gold or `#173C32` deep-green text rather than `#C98923` gold text on `#F7F5EE`), semantic token structure, Lucide SVG iconography without decorative sparkles, `:focus-visible` outlines, and `prefers-reduced-motion` static fallbacks.
2. **Motion Primitives (`https://motion-primitives.com/`) via `motion/react`**
   - *Influence:* Restrained folded-page sheet enter motion (`duration: 0.14s`), SVG `pathLength` line drawing on the FairShare brand mark / rule progress strip, and SVG Eligibility Stamp landing (`180ms`, `1.5°` rotation) gated by `useReducedMotion()`.
3. **Modern Web Guidance (`dialog`, `forms`, `accordion`, `motion`, `persistent-app-tours`)**
   - *Influence:* Native `<dialog>` (`showModal()`) with `overscroll-behavior: contain` for the Newly Eligible dialog and `⌘K` Command Palette; blur/submit form validation; and non-modal anchored tour positioning keeping mobile targets above the tour card.
4. **Google Fonts Indic Readability (`Noto Sans`, `Noto Sans Devanagari`, `Noto Sans Gurmukhi`, `Newsreader`)**
   - *Influence:* Dedicated `lang`-scoped font stacks (`en`, `hi`, `pa`) with `line-height: 1.72` for Devanagari and Gurmukhi so upper/lower matras (`ि`, `ी`, `ੁ`, `ੂ`, `ਿ`, `ੀ`) never clip at 16px or 200% zoom, tested live in `/design-lab`.
