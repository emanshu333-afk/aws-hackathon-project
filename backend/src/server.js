import { settings } from "./config.js";
import { connect } from "./database.js";
import { createApp } from "./app.js";
import { log } from "./http.js";
const config = settings(),
  db = connect(config.DATABASE_URL);
const server = createApp(db, config).listen(config.PORT, config.HOST, () =>
  log.info({ port: config.PORT, host: config.HOST }, "Listening"),
);
function shutdown() {
  const deadline = setTimeout(() => process.exit(1), 10000).unref();
  server.close(async () => {
    await db.$disconnect();
    clearTimeout(deadline);
  });
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
