import serverless from "serverless-http";
import { createApp } from "../src/app.js";
import { settings } from "../src/config.js";
import { connect } from "../src/database.js";

const config = settings();
const app = createApp(connect(config.DATABASE_URL), config);
const handleRequest = serverless(app);

export function api(event, context) {
  context.callbackWaitsForEmptyEventLoop = false;
  return handleRequest(event, context);
}

export async function sync() {
  // One source outage must not prevent the other refresh or document cleanup.
  const results = await Promise.allSettled([
    app.locals.services.documents.cleanupExpiredExtractions(),
    app.locals.services.ukCatalog.sync({ trigger: "aws-schedule" }),
    app.locals.services.catalog.sync({ trigger: "aws-schedule" }),
  ]);
  if (results.some((r) => r.status === "rejected" || r.value.failed || ["FAILED", "PARTIAL"].includes(r.value.status))) {
    throw Error("Scheduled maintenance requires retry");
  }
  return { status: results[2].value.status };
}
