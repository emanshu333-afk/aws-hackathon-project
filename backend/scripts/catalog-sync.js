// Run one live catalogue synchronisation against data.gov.in and print the summary.
// Usage: npm run catalog:sync [-- --force]
import { settings } from "../src/config.js";
import { connect } from "../src/database.js";
import { buildServices } from "../src/app.js";
const config = settings();
const db = connect(config.DATABASE_URL);
const { catalog } = buildServices(db, config);
const t0 = Date.now();
const result = await catalog.sync({ trigger: "cli", force: process.argv.includes("--force") });
console.log(JSON.stringify({ ...result, elapsedMs: Date.now() - t0 }, null, 2));
const status = await catalog.status();
console.log(JSON.stringify({ lastSuccessfulSyncAt: status.lastSuccessfulSyncAt, counts: status.counts }, null, 2));
await db.$disconnect();
