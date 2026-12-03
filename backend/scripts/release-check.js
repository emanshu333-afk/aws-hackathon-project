// Run separately from Vitest, using only a disposable local test database and synthetic lab accounts.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { chromium } from "playwright-core";
import { assertTestDatabase } from "./test-db.js";
import { settings } from "../src/config.js";
import { connect } from "../src/database.js";
import { createApp } from "../src/app.js";
import { hashPassword } from "../src/modules/auth/credentials.js";
assertTestDatabase();
const config = {
  ...settings(),
  DEMO_LAB_ENABLED: true,
  AI_ENABLED: false,
  GOVERNMENT_API_ENABLED: false,
  INGEST_ENABLED: false,
};
const db = connect(config.DATABASE_URL),
  app = createApp(db, config);
const email = randomUUID() + "@example.test",
  password = randomUUID();
let server, browser;
try {
  await app.locals.services.store.seedCurated();
  await db.user.create({
    data: {
      name: "RC synthetic admin",
      email,
      role: "ADMIN",
      passwordHash: await hashPassword(password),
    },
  });
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  browser = await chromium.launch({
    channel: process.platform === "win32" ? "chrome" : undefined,
    headless: true,
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.name));
  await page.goto(base + "/lab/");
  await page.locator('[name="email"]').fill(email);
  await page.locator('[name="password"]').fill(password);
  const login = page.waitForResponse(
    (r) => r.url() === base + "/api/v1/auth/login",
  );
  await page.locator("#login-form button").click();
  const token = (await (await login).json()).data.accessToken;
  const card = page.locator("#sc-profile-contradiction");
  await card.getByRole("button").click();
  await card.locator(".status.PASS").waitFor();
  const response = page.waitForResponse(
    (r) => r.url() === base + "/api/v1/lab/run-all",
    { timeout: 90000 },
  );
  await page.locator("#run-all").click();
  const report = (await (await response).json()).data;
  assert.equal(
    report.summary.fail,
    0,
    JSON.stringify(
      report.results.filter((r) => r.status === "FAIL").map((r) => r.id),
    ),
  );
  assert.equal(report.summary.blocked, 0);
  await page.waitForFunction(
    (total) =>
      globalThis.document.querySelectorAll(".scenario .status.PASS").length ===
      total,
    report.summary.total,
  );
  assert.deepEqual(errors, []);
  console.log(
    "BROWSER_RESULT",
    JSON.stringify({ version: browser.version(), ...report.summary }),
  );
  const times = [];
  const start = performance.now();
  const workers = 8;
  await Promise.all(
    Array.from({ length: workers }, async () => {
      for (let i = 0; i < 20; i++) {
        const t = performance.now(),
          r = await fetch(base + "/api/v1/schemes");
        assert.equal(r.status, 200);
        assert.ok((await r.json()).data.items.length);
        times.push(performance.now() - t);
      }
    }),
  );
  const elapsed = performance.now() - start;
  times.sort((a, b) => a - b);
  console.log(
    "LOAD_RESULT",
    JSON.stringify({
      route: "GET /api/v1/schemes",
      requests: times.length,
      workers,
      p50Ms: times[79],
      p95Ms: times[151],
      maxMs: times.at(-1),
      requestsPerSecond: (times.length * 1000) / elapsed,
    }),
  );
  for (const [path, options] of [
    ["/me/dashboard", {}],
    [
      "/me/assistant/chat",
      {
        method: "POST",
        body: JSON.stringify({ message: "What documents do I need?" }),
      },
    ],
  ]) {
    const samples = [];
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        for (let i = 0; i < 2; i++) {
          const start = performance.now();
          const response = await fetch(base + "/api/v1" + path, {
            ...options,
            headers: {
              Authorization: "Bearer " + token,
              "Content-Type": "application/json",
            },
          });
          assert.equal(response.status, 200);
          const { data } = await response.json();
          assert.ok(data);
          if (options.method) assert.notEqual(data.mode, "ai");
          samples.push(performance.now() - start);
        }
      }),
    );
    samples.sort((a, b) => a - b);
    console.log(
      "LOAD_RESULT",
      JSON.stringify({
        route: path,
        requests: samples.length,
        workers: 4,
        medianMs: (samples[3] + samples[4]) / 2,
        maxMs: samples.at(-1),
      }),
    );
  }
} finally {
  if (browser) await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
  await db.user.deleteMany({ where: { email } });
  await db.$disconnect();
}
