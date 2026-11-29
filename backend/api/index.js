/**
 * Vercel serverless entry point.
 * Lazily initialises settings/Prisma/Express inside the request handler so missing
 * env vars or slow database cold-starts never crash module evaluation with
 * 500 FUNCTION_INVOCATION_FAILED.
 */
import { settings } from "../src/config.js";
import { connect } from "../src/database.js";
import { createApp } from "../src/app.js";
import { log } from "../src/http.js";

let cached = null;
let seedPromise = null;

function getRuntime() {
  if (!cached) {
    const config = settings();
    const db = connect(config.DATABASE_URL);
    const app = createApp(db, config);
    cached = { config, db, app };
  }
  return cached;
}

function ensureSeeded(store) {
  if (!seedPromise) {
    seedPromise = store
      .seedCurated()
      .then((result) => {
        log.info(result, "Curated schemes synchronised (serverless)");
        return result;
      })
      .catch((e) => {
        log.error({ errorType: e?.name }, "Scheme seeding failed; serving existing data");
        seedPromise = null;
        return null;
      });
  }
  return seedPromise;
}

function isFastProbe(url = "") {
  const path = String(url).split("?")[0];
  return (
    path === "/" ||
    path === "/health" ||
    path === "/ready" ||
    path === "/api/v1" ||
    path === "/api/v1/" ||
    path === "/api/v1/health"
  );
}

export default async function handler(req, res) {
  try {
    const { app } = getRuntime();
    const path = String(req.url || "/").split("?")[0];

    if (req.method === "GET" && path === "/") {
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.end(
        JSON.stringify({
          success: true,
          message: "OK",
          data: {
            name: "FairShare API",
            version: "v1",
            health: "/health",
            readiness: "/ready",
            meta: "/api/v1/meta",
            api: "/api/v1",
          },
        }),
      );
      return;
    }

    if (!isFastProbe(req.url)) {
      const seeding = ensureSeeded(app.locals.services.store);
      await Promise.race([
        seeding,
        new Promise((resolve) => setTimeout(resolve, 2500).unref?.()),
      ]);
    }

    return app(req, res);
  } catch (err) {
    log.error({ errorType: err?.name }, "Serverless initialisation failed");
    const msg = String(err?.message || "");
    const safeMsg = /^(Invalid environment variables:|Production requires HTTPS|DEMO_LAB_ENABLED|DEFAULT_LANGUAGE)/.test(msg)
      ? msg
      : "Server configuration or startup failed. Check deployment logs and environment variables.";
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(
      JSON.stringify({
        success: false,
        code: "SERVER_CONFIGURATION_ERROR",
        message: safeMsg,
      }),
    );
  }
}
