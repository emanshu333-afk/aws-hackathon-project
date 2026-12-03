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
  const result = await app.locals.services.catalog.sync({ trigger: "aws-schedule" });
  if (["FAILED", "PARTIAL"].includes(result.status)) throw Error("Catalogue refresh requires attention");
  return { status: result.status };
}
