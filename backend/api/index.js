/**
 * Vercel serverless entry point.
 * Vercel runs this file as a Node.js function; it must export the Express app
 * (or a compatible handler) as the default export.
 *
 * We build the app once per cold-start (Vercel reuses the module across
 * invocations in the same instance).  Cron jobs / file-watchers are skipped —
 * use Vercel Cron or an external scheduler for the nightly ingestion job.
 */
import { settings } from "../src/config.js";
import { connect } from "../src/database.js";
import { createApp } from "../src/app.js";
import { log } from "../src/http.js";

const config = settings();
const db = connect(config.DATABASE_URL);
const app = createApp(db, config);

// Seed curated schemes once on cold-start (idempotent, safe to repeat)
try {
  const result = await app.locals.services.store.seedCurated();
  log.info(result, "Curated schemes synchronised (serverless cold-start)");
} catch (e) {
  log.error({ errorType: e?.name }, "Scheme seeding failed on cold-start; serving existing data");
}

export default app;
