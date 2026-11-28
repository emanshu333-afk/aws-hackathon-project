# Incomplete features and external blockers (be honest in the UI)

RC on 2026-11-29: one live Gemini answer passed grounding in 19.46 s after four calls, earlier probes fell back and Groq was fault-tested with simulated responses. Dashboard and pathfinder can return unknown compatibility or issuer-confirmation steps. Keep these states visible. Product UI integration still needs acceptance on Sparsh’s build.


| Item | Status | What the frontend should do |
|---|---|---|
| Real payments | **Blocked**: no payment provider/merchant account selected. Only the clearly labelled sandbox works (refused in production). | Show the sandbox label; hide "simulate" buttons when `/meta` → `billing.sandbox` is false; never call sandbox payments revenue. |
| Live AI (Gemini) | Key is valid, but on 2026-11-28 the primary model timed out, the second returned 503 (provider overload) and `gemini-2.5-flash` is retired (404). The assistant falls back to verified answers automatically. A second-provider adapter is being added. | Always handle `mode: "fallback"` gracefully; never assume AI is available. |
| Scheme coverage | 14 published schemes; 5 Punjab entries withheld pending independent official corroboration. | Do not show withheld schemes (the API does not return them). |
| Changed official pages | IGNOAPS/IGNWPS/IGNDPS source pages changed but every quoted rule is still present; awaiting human review. | Show `verification.sourceStatus` / `reviewRequired` from `/schemes/{id}`. |
| Compatibility data | Only a few schemes have official combination statements; most pairs are `UNKNOWN`. | Display UNKNOWN as "no official statement", never as compatible. |
| Benefit amounts | Central rates only; State top-ups not modelled; money actually received cannot be verified. | Label amounts as estimates; use ranges when `certain:false`. |
| Renewal dates | Not in official sources we hold. | Use the `nextActions` text; don't invent renewal dates. |
| Family members | No separate logins; managed by the account holder. | Make that clear in the family UI. |
| Translations | Hindi/Punjabi template frames exist; other languages depend on configured translation providers. | Check `/meta` `integrations.translation`. |
| Upcoming backend work (non-breaking) | Second AI provider, profile contradiction checks, scam deadline checks, document expiry in plans. New fields may be **added** to responses; existing fields will not be removed. | Ignore unknown fields. |
| Production deployment | Not done (TLS, hosting, monitoring, backups). | Use local URLs until a deployment URL is announced. |
