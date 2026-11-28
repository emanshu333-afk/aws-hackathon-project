import cron from "node-cron";
import { settings } from "./config.js";
import { connect } from "./database.js";
import { createApp } from "./app.js";
import { log } from "./http.js";
const config = settings(),
  db = connect(config.DATABASE_URL);
const app = createApp(db, config);
const { store, ingestion, citizen, notifications, billing } = app.locals.services;

// Idempotent: creates curated schemes/versions only when missing or changed.
try {
  log.info(await store.seedCurated(), "Curated schemes synchronised");
} catch (e) {
  log.error({ errorType: e.name }, "Scheme seeding failed; serving existing data");
}

const tasks = [];
if (config.INGEST_ENABLED && cron.validate(config.INGEST_CRON)) {
  tasks.push(
    cron.schedule(
      config.INGEST_CRON,
      async () => {
        try {
          const r = await ingestion.run({ trigger: "nightly" });
          log.info({ sources: r.sources, proposed: r.proposed, failed: r.failed }, "Nightly ingestion finished");
          // Ages change daily: re-evaluate everyone so newly eligible citizens get notified.
          log.info(await citizen.reevaluateAll(), "Daily re-evaluation finished");
        } catch (e) {
          log.error({ errorType: e.name }, "Nightly job failed");
        }
        // Independent of ingestion so a source outage never blocks reminders or expiry.
        try {
          log.info(await notifications.runReminders(), "Reminders generated");
          log.info(await billing.expireDue(), "Subscription expiry processed");
        } catch (e) {
          log.error({ errorType: e.name }, "Reminder/expiry job failed");
        }
      },
      { timezone: "Asia/Kolkata", noOverlap: true },
    ),
  );
  log.info({ cron: config.INGEST_CRON }, "Nightly ingestion scheduled");
}

const server = app.listen(config.PORT, config.HOST, () =>
  log.info({ port: config.PORT, host: config.HOST }, "Listening"),
);
function shutdown() {
  tasks.forEach((t) => t.stop());
  const deadline = setTimeout(() => process.exit(1), 10000).unref();
  server.close(async () => {
    await db.$disconnect();
    clearTimeout(deadline);
  });
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
