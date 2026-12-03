// Live audit of every curated application and source URL. Writes LINK_AUDIT.json/.md at repo root.
// Usage: npm run links:audit
import { writeFileSync } from "node:fs";
import { settings } from "../src/config.js";
import { connect } from "../src/database.js";
import { makeLinkAudit } from "../src/services/link-audit.js";
import { APPLICATION_LINKS } from "../src/data/application-links.js";
const config = settings();
const db = connect(config.DATABASE_URL);
const result = await makeLinkAudit(db, config).run();
writeFileSync(new URL("../../LINK_AUDIT.json", import.meta.url), JSON.stringify(result, null, 2));
const rows = result.report.flatMap((r) => r.checks.map((c) => `| ${r.schemeId} | ${c.role} | ${c.url} | ${c.ok ? "OK" : "FAIL"} ${c.httpStatus ?? ""} ${c.error && !c.ok ? c.error : ""} | ${c.finalUrl ?? "—"} | ${c.redirects.length} | ${(c.title ?? "").replace(/\|/g, "/")} |`));
const md = `# Application link audit

Run: ${result.checkedAt} (live, through the SSRF-safe official-domain fetcher: HTTPS only, gov.in/nic.in allowlist checked on every redirect hop).

URLs checked: ${result.urlsChecked} across ${result.schemes} curated schemes. Application entries reachable: ${result.working}/${result.schemes}.

## Classification

| Scheme | Mode | Entry URL | Note |
|---|---|---|---|
${result.report.map((r) => `| ${r.schemeId} | ${APPLICATION_LINKS[r.schemeId]?.mode ?? "UNKNOWN"} | ${APPLICATION_LINKS[r.schemeId]?.url ?? "—"} | ${(APPLICATION_LINKS[r.schemeId]?.note ?? "").replace(/\|/g, "/")} |`).join("\n")}

## Every URL and its actual destination

| Scheme | Role | URL | Result | Final destination | Redirects | Page title |
|---|---|---|---|---|---|---|
${rows.join("\n")}
`;
writeFileSync(new URL("../../LINK_AUDIT.md", import.meta.url), md);
console.log(JSON.stringify({ checkedAt: result.checkedAt, urlsChecked: result.urlsChecked, working: result.working, schemes: result.schemes }));
for (const r of result.report) for (const c of r.checks) console.log(r.schemeId.padEnd(26), c.role.padEnd(24), (c.ok ? "OK " : "FAIL") , String(c.httpStatus ?? c.error).padEnd(16), c.url, "->", c.finalUrl, "|", c.title);
await db.$disconnect();
