/**
 * Vercel serverless entry point.
 * Lazily loads all modules and initialises settings/Prisma/Express inside the
 * request handler so any module, env, or cold-start failure is caught, logged
 * safely without secrets, and never crashes module evaluation with
 * 500 FUNCTION_INVOCATION_FAILED.
 */
let cached = null;
let seedPromise = null;

async function getRuntime() {
  if (!cached) {
    const [{ settings }, { connect }, { createApp }, { log }] = await Promise.all([
      import("../src/config.js"),
      import("../src/database.js"),
      import("../src/app.js"),
      import("../src/http.js"),
    ]);
    const config = settings();
    const db = connect(config.DATABASE_URL);
    const app = createApp(db, config);
    cached = { config, db, app, log };
  }
  return cached;
}

function ensureSeeded(store, log) {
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

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

function invokeExpress(app, req, res) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    res.once("finish", finish);
    res.once("close", finish);
    app(req, res, (err) => {
      if (err && !settled) {
        settled = true;
        reject(err);
      } else {
        finish();
      }
    });
  });
}

export default async function handler(req, res) {
  try {
    const path = String(req.url || "/").split("?")[0];

    if (req.method === "GET" && path === "/") {
      sendJson(res, 200, {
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
      });
      return;
    }

    const { app, config, log } = await getRuntime();

    // Serverless cron entrypoint (replaces node-cron from server.js).
    if (path === "/api/v1/internal/cron") {
      const secret = process.env.CRON_SECRET;
      const auth = req.headers?.authorization || "";
      if (!secret || auth !== `Bearer ${secret}`) {
        sendJson(res, 401, { success: false, code: "UNAUTHORIZED", message: "Invalid cron authorization" });
        return;
      }
      const { store, citizen, notifications, billing, catalog, ukCatalog, documents } = app.locals.services;
      await ensureSeeded(store, log);
      const out = {
        reevaluated: await citizen.reevaluateAll().catch((e) => ({ error: e?.name ?? "ERROR" })),
        reminders: await notifications.runReminders().catch((e) => ({ error: e?.name ?? "ERROR" })),
        subscriptions: await billing.expireDue().catch((e) => ({ error: e?.name ?? "ERROR" })),
        expiredUploads: await documents.cleanupExpiredExtractions().catch((e) => ({ error: e?.name ?? "ERROR" })),
        catalog: config.CATALOG_SYNC_ENABLED && catalog.enabled()
          ? await catalog.sync({ trigger: "scheduled" }).catch((e) => ({ error: e?.name ?? "ERROR" }))
          : { status: "SKIPPED" },
        ukCatalog: config.CATALOG_SYNC_ENABLED && ukCatalog?.enabled()
          ? await ukCatalog.sync({ trigger: "uk_scheduled" }).catch((e) => ({ error: e?.name ?? "ERROR" }))
          : { status: "SKIPPED" },
      };
      sendJson(res, 200, { success: true, message: "OK", data: out });
      return;
    }

    if (!isFastProbe(req.url)) {
      const seeding = ensureSeeded(app.locals.services.store, log);
      await Promise.race([
        seeding,
        new Promise((resolve) => setTimeout(resolve, 2500).unref?.()),
      ]);
    }

    await invokeExpress(app, req, res);
  } catch (err) {
    console.error("Serverless handler failure:", {
      name: err?.name,
      code: err?.code,
      message: String(err?.message || "").slice(0, 300),
    });
    const msg = String(err?.message || "");
    const safeMsg = /^(Invalid environment variables:|Production requires HTTPS|DEMO_LAB_ENABLED|DEFAULT_LANGUAGE)/.test(msg)
      ? msg
      : "Server configuration or startup failed. Check deployment logs and environment variables.";
    if (!res.headersSent) {
      sendJson(res, 500, {
        success: false,
        code: "SERVER_CONFIGURATION_ERROR",
        message: safeMsg,
      });
    }
  }
}
