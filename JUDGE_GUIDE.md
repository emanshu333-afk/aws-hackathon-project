# FairShare — judge presentation guide

## Release-candidate rehearsal · 10 minutes

| Time | Action | What the audience can verify |
|---|---|---|
| 0:00–1:00 | Open the local System Lab as an admin. Explain synthetic accounts and published scheme citations. | The UI calls the same services as the citizen API. |
| 1:00–2:15 | Run **profile-contradiction**. Compare the incompatible incomes with the returned question. | Only the affected facts become unknown. The engine exposes its reasons. |
| 2:15–3:30 | Run **renewal-boundary** and the closed-window scenario. | A document remains usable through its expiry date in India. Policy eligibility and permission to apply today are separate. |
| 3:30–4:30 | Run **scam-application-deadline**. Open the returned evidence or identify the labelled fixture. | A matched date, a contradicted date and an unverified claim have different meanings. |
| 4:30–6:00 | Show document and portfolio optimization. | In 300 synthetic document problems, exact averaged 3.53 visits, deduplicated 3.94 and independent 7.85. In 30/50 synthetic 24-node conflict graphs greedy missed the optimum. |
| 6:00–7:15 | Show a security scenario for account ownership or encrypted facts. Show a replayed sandbox webhook. | A foreign account receives 404. Processing a duplicate signed event cannot extend membership twice. |
| 7:15–8:15 | Show the Free quota and sandbox Plus activation. | The server applies limits. Fake checkout demonstrates entitlements and refund/expiry behavior. |
| 8:15–9:15 | Run **secondary-failover**, then show a deterministic answer. If a preflight `npm run ai:smoke` succeeded, show its uncached model and result separately. | The Lab uses a simulated provider. One real PMSBY overview succeeded in 19.46 s. Previous requests fell back or failed the quote check. A template is explicitly labelled. |
| 9:15–10:00 | Click Run All, show the counts and close on a cited result. | Chrome measured 77 passed, zero failed/blocked in 4.083 s. The audience can inspect each result. |

**If asked about accuracy**, distinguish exact optimization on the supplied graph from completeness of the official catalogue. **If asked about reach**, distinguish the local cached discovery test (160 requests, p95 16.59 ms) from a production traffic claim. **If asked what the team built**, point to the rule/evidence mapping, portfolio objective, conservative clarification and renewal decisions, metering and executable Lab. PostgreSQL, established graph algorithms and model APIs supply components. [Full technical Q&A](FAIRSHARE_TECHNOLOGY_GUIDE.md)


For the presenting team. Every number below was measured in this repository; anything simulated is labelled. Detailed engineering evidence: `FAIRSHARE_BACKEND_REPORT.md`.

## 1. Problem

India runs hundreds of welfare schemes, but citizens struggle to find which ones apply, why they were rejected, which documents to collect (often in several trips), whether a new scheme conflicts with one they already hold, and whether a WhatsApp forward about a "new scheme" is a scam.

## 2. Solution in one sentence

FairShare is a scheme navigator whose decisions come from **our own deterministic engines over cited government sentences**. Generative AI only explains, and its output is rejected unless it matches official evidence word for word.

## 3. What we built ourselves (not Gemini)

| Engine | What it does | Algorithm |
|---|---|---|
| Eligibility engine | Decides ELIGIBLE / NOT_ELIGIBLE / NEEDS_MORE_INFORMATION; window status separate | Three-valued (Kleene) logic over cited rule trees |
| Conflict engine | Finds conflicts with schemes you or your household already hold, quoting the rule | Counterfactual re-evaluation of the other scheme's own rules |
| Document planner | Fewest trips and lowest cost across all applications | Exact include/exclude search, OR-alternatives, cycle detection |
| Benefit optimizer | Best compatible combination; honest totals | Exact maximum-weight independent set (branch and bound); union-find ranges |
| Scam checker | Separates "does the scheme exist?" from "are the claims true?" | Alias matching, exact passage comparison, URL parsing — no AI, no network |
| Metering & billing | Unbypassable quotas; Plus only via signed payment webhooks | Single-statement conditional upsert; HMAC-SHA256; idempotent events |

## 4. Live demo (10 minutes)

**Setup (once):**
```powershell
cd backend
npm run db:migrate
$env:ADMIN_EMAIL="you@example.test"; $env:ADMIN_PASSWORD="<12+ chars>"; npm run admin:create
npm run lab          # http://127.0.0.1:5050/lab/  (lab is admin-only and refused in production)
```
Sign in, click **Reset demo environment**.

| Min | Show | Say |
|---|---|---|
| 0–1 | Banner: synthetic citizens, sandbox payments, simulated faults | "Everything you'll click runs our real backend; only external inputs are simulated, and each card says which." |
| 1–3 | **Citizen experience** tab: plan bar, ask "How do I apply for Ujjwala?" then "Tell me about Atal Pension" | First answer: our engine, no AI, unlimited. Second: AI, counted in the daily allowance, citations attached. |
| 3–4 | Paste the default scam text → SUSPICIOUS | "It recognises the real scheme name and still flags the fee, OTP request and lookalike domain. Unknown schemes are 'unverified', never 'fake'." |
| 4–5 | **System Lab → Eligibility and Conflicts**: run *Conflicting existing enrolment* and *Unknown window* | "The conflict quotes the official sentence. An unknown application window is never shown as open." |
| 5–6 | **Document Optimization**: *Traditional checklist vs FairShare*, *Circular dependencies* | Show the graph. "Here the shared document makes us cheaper; on our fixed 3-scheme example we only tie a deduplicated checklist — we report that." |
| 6–7 | **Reliability**: *Simulate HTTP 429*, *Simulate AI hallucination* | "One provider call, cooldown recorded, citizen still gets a cited answer. The invented ₹5 lakh claim is rejected." |
| 7–9 | **Monetization**: *Exhaust the free AI quota*, then **Pricing** tab → Yearly → Upgrade → *Simulate successful payment* | "Pending order changes nothing; the signed webhook activates Plus; limit 5 → 100. Basic access is free forever." |
| 9–10 | **Run all demo tests** | "73 scenarios, computed pass/fail, about 6 seconds." |

Fallback: if anything external is down, the lab still works — the AI provider is simulated by design. A terminal-only version: `npm run demo:fairshare`.

## 5. Likely questions — honest answers

**How is FairShare different from scheme portals?** Portals list schemes. We decide eligibility per person with reasons and citations, detect conflicts with what you already hold, plan documents jointly across schemes, check scam messages, and plan for the whole family.

**What did you build apart from Gemini?** All decision-making: the engines in section 3, the metering and billing system, encryption, notifications and the System Lab. Gemini is optional — every feature works with AI switched off.

**How do you avoid hallucinations?** Three layers: decisions never come from the model; the model sees only public official passages (never the citizen's message or profile); its answer must equal one of those passages verbatim, otherwise we show the engine's cited answer. Demo: *Simulate AI hallucination*, *Simulate incorrect citation*.

**How do you know a scheme is real?** Our catalogue contains only schemes whose rules quote allowlisted .gov.in/.nic.in pages; AI-extracted rules wait for human review; five Punjab entries are withheld until independently corroborated. A scheme not in our catalogue is reported as *unverified*, not fake.

**How does the conflict engine work?** Holding a scheme establishes facts (an Ujjwala connection means the household has LPG). We re-run the other scheme's official rules with those facts. If an official rule fails, that sentence is the conflict. Similar-looking schemes are never assumed to conflict.

**How does the document optimizer work?** It searches combinations of acquisition steps (with "any one of" alternatives and prerequisites) for the plan that makes the most applications ready at the lowest cost, then fewest visits. In 300 seeded synthetic cases it was cheaper than a deduplicated checklist 36.7% of the time and never more expensive.

**Why is benefit optimization hard?** Benefits differ in kind (cash, insurance cover, loans, in-kind), some combinations are excluded, and many combinations are simply undocumented. We optimise only over documented conflicts, add only cash, and show ranges when combinability is unknown (e.g. ₹3,600–₹7,200 for a widow with a disability).

**What if rules change?** Freshness checks re-fetch official pages and flag changes for human review; approved rules are never overwritten automatically; citizens whose result changes get a RULES_CHANGED notification (demo: *Changed eligibility requirement*).

**How do you protect data?** AES-256-GCM field encryption with per-owner binding and enforced auth tags, owner-scoped queries (another account's records return 404), no profile data sent to AI, usage analytics without text, key-rotation tooling. Honest limit: this is server-side encryption at rest, not end-to-end.

**How do you make money?** FairShare Plus (₹49/month or ₹499/year — experimental prices) adds a higher AI allowance, the compatible-scheme optimizer, household planning, more family members and a downloadable report. Scheme access, eligibility, conflict warnings and scam protection stay free.

**Why would users pay?** Convenience for families managing several people's applications and heavy assistant use. This is a hypothesis; we have no conversion data yet.

**What happens at the free AI limit?** The assistant keeps answering with verified, cited engine answers and says the AI limit resets at midnight; upgrade is offered, not forced.

**Does the subscription actually work?** The full lifecycle works in sandbox mode — checkout, signed webhook, activation, renewal, cancellation, refund, expiry, duplicate-event protection. No real payment provider is connected (needs a merchant account); we never claim real revenue.

**Can you prove the algorithms are correct?** The benefit optimizer matches brute force on 400 seeded graphs; the document optimizer matched an oracle on 600 seeded comparisons; 211 automated tests pass; the lab's 73 scenarios recompute pass/fail live.

**What if the AI provider fails?** Bounded retry with jitter for transient errors, no retry on 429 (Retry-After cooldown), hard timeouts, a shared daily budget, and deterministic fallback. Demo: the Reliability scenarios.

**Current limitations?** Live payments blocked on credentials; the product frontend is being built separately (the lab console is a demo client); only 14 published schemes; few documented compatibility statements; State top-ups not modelled; no verification of money actually received.

**Is it production-ready?** No. The backend is feature-rich and tested, but deployment hardening, a live payment provider, monitoring, legal review of family/minor data handling and validated pricing are still needed.

## 6. Innovation vs standard practice

Genuinely distinctive: verbatim-evidence gating of AI output; counterfactual conflict detection including household scope; honest benefit ranges; the System Lab that lets judges trigger real failure paths. Standard (but done carefully): JWT sessions, scrypt passwords, rate limiting, AES-GCM, idempotent webhooks.
