// Resumable official-source enrichment (see src/services/enrichment.js).
//   npm run enrich -- --batch 5 --concurrency 2        process the next 5 pending targets
//   npm run enrich -- --only pmfby,jsy --force          re-run specific targets
//   npm run enrich -- --retry-failed                    retry failed / rejected targets
//   npm run enrich -- --status                          checkpoint + trust-level counts only
// Results are PENDING_REVIEW proposals; approval only via the admin review queue (store.approve()).
import { settings } from "../src/config.js";
import { connect } from "../src/database.js";
import { buildServices } from "../src/app.js";
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const config = settings();
const db = connect(config.DATABASE_URL);
const { enrichment } = buildServices(db, config);
if (!process.argv.includes("--status")) {
  const r = await enrichment.run({ batch: Number(arg("--batch", 5)), concurrency: Number(arg("--concurrency", 2)), only: arg("--only", null)?.split(","), force: process.argv.includes("--force"), retryFailed: process.argv.includes("--retry-failed") });
  for (const x of r.results) console.log(`${x.key.padEnd(18)} ${x.outcome.padEnd(22)} ${x.schemeId ?? ""} ${x.confidence ?? ""} ${x.error ?? ""} ${x.ms}ms`);
  console.log(`processed ${r.processed}, remaining ${r.remaining}`);
}
console.log(JSON.stringify({ levels: await enrichment.levels(), checkpoint: Object.values((await enrichment.status()).items).map((i) => `${i.key}: ${i.outcome}`) }, null, 2));
await db.$disconnect();
