import cron from "node-cron";
import { settings } from "./config.js";
import { connect } from "./database.js";
import { createApp } from "./app.js";
import { log } from "./http.js";
const config = settings(),
  db = connect(config.DATABASE_URL);
const app = createApp(db, config);
const { store, ingestion, citizen, notifications, billing, catalog, ukCatalog, documents } = app.locals.services;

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
          log.info(await documents.cleanupExpiredExtractions(), "Expired upload cleanup finished");
        } catch (e) {
          log.error({ errorType: e.name }, "Reminder/expiry/cleanup job failed");
        }
      },
      { timezone: "Asia/Kolkata", noOverlap: true },
    ),
  );
  log.info({ cron: config.INGEST_CRON }, "Nightly ingestion scheduled");
}

// Live catalogue: incremental sync on a schedule (never per page load). On first start with no
// successful sync yet, bootstrap once in the background.
if (config.CATALOG_SYNC_ENABLED && (catalog.enabled() || ukCatalog?.enabled()) && cron.validate(config.CATALOG_SYNC_CRON)) {
  tasks.push(
    cron.schedule(
      config.CATALOG_SYNC_CRON,
      async () => {
        try {
          if (catalog.enabled()) {
            const r = await catalog.sync({ trigger: "scheduled" });
            log.info({ status: r.status, created: r.stats?.created, updated: r.stats?.updated }, "Scheduled catalogue sync finished");
          }
          if (ukCatalog?.enabled()) {
            const uk = await ukCatalog.sync({ trigger: "uk_scheduled" });
            log.info({ status: uk.status, fetched: uk.stats?.fetched }, "Scheduled UK pilot sync finished");
          }
        } catch (e) {
          log.error({ errorType: e.name }, "Scheduled catalogue sync failed");
        }
      },
      { timezone: "Asia/Kolkata", noOverlap: true },
    ),
  );
  if (catalog.enabled()) {
    catalog.status().then((s) => {
      if (!s.lastSuccessfulSyncAt) catalog.sync({ trigger: "bootstrap" }).catch((e) => log.error({ errorType: e.name }, "Catalogue bootstrap failed"));
    }).catch(() => {});
  }
  if (ukCatalog?.enabled()) {
    ukCatalog.status().then((s) => {
      if (!s.lastSuccessfulSyncAt) ukCatalog.sync({ trigger: "uk_bootstrap" }).catch((e) => log.error({ errorType: e.name }, "UK pilot bootstrap failed"));
    }).catch(() => {});
  }
  log.info({ cron: config.CATALOG_SYNC_CRON }, "Catalogue sync scheduled");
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
