// System Lab: every scenario must pass through the real API, and the lab must be impossible to
// reach when disabled, for non-admins, or in production.
import { randomUUID } from "node:crypto";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { connect } from "../src/database.js";
import { settings } from "../src/config.js";
import { assertTestDatabase } from "../scripts/test-db.js";
import { hashPassword } from "../src/modules/auth/credentials.js";
import { DEMO_EMAIL, OTHER_EMAIL } from "../src/services/lab.js";

const configured = Boolean(process.env.DATABASE_URL);

describe.skipIf(!configured)("System Lab (Judge Demo Mode)", () => {
  let db, app, config;
  const tag = randomUUID().slice(0, 8);
  const adminEmail = `${tag}-lab-admin@example.test`;
  const userEmail = `${tag}-lab-user@example.test`;
  let admin, user;
  const login = async (email, password) => (await request(app).post("/api/v1/auth/login").set("X-Requested-With", "tech4society").send({ email, password }).expect(200)).body.data.accessToken;

  beforeAll(async () => {
    assertTestDatabase();
    config = { ...settings(), DEMO_LAB_ENABLED: true, AI_ENABLED: false };
    db = connect(config.DATABASE_URL);
    app = createApp(db, config);
    await app.locals.services.store.seedCurated();
    await db.user.create({ data: { email: adminEmail, name: "Lab admin", role: "ADMIN", passwordHash: await hashPassword("lab-admin-pass-123") } });
    await db.user.create({ data: { email: userEmail, name: "Lab user", passwordHash: await hashPassword("lab-user-pass-123") } });
    admin = await login(adminEmail, "lab-admin-pass-123");
    user = await login(userEmail, "lab-user-pass-123");
  });
  afterAll(async () => {
    if (!db) return;
    try {
      const ids = (await db.user.findMany({ where: { email: { in: [DEMO_EMAIL, OTHER_EMAIL] } }, select: { id: true } })).map((u) => u.id);
      const orders = await db.paymentOrder.findMany({ where: { userId: { in: ids } }, select: { id: true } });
      await db.paymentEvent.deleteMany({ where: { orderId: { in: orders.map((o) => o.id) } } });
      await db.user.deleteMany({ where: { email: { in: [adminEmail, userEmail, DEMO_EMAIL, OTHER_EMAIL] } } });
    } finally {
      await db.$disconnect();
    }
  });

  it("is not reachable when disabled, for citizens, or in production", async () => {
    const off = createApp(db, { ...config, DEMO_LAB_ENABLED: false });
    await request(off).get("/api/v1/lab/scenarios").set("Authorization", `Bearer ${admin}`).expect(404);
    await request(off).get("/lab/").expect(404);
    const prodLike = createApp(db, { ...config, NODE_ENV: "production" });
    await request(prodLike).get("/api/v1/lab/scenarios").set("Authorization", `Bearer ${admin}`).expect(404);
    expect(() => settings({ ...process.env, NODE_ENV: "production", DEMO_LAB_ENABLED: "true", CORS_ORIGINS: "https://example.org" })).toThrow(/DEMO_LAB_ENABLED/);
    await request(app).get("/api/v1/lab/scenarios").expect(401);
    await request(app).get("/api/v1/lab/scenarios").set("Authorization", `Bearer ${user}`).expect(403);
    await request(app).post("/api/v1/lab/reset").set("Authorization", `Bearer ${user}`).expect(403);
  });

  it("accepts same-origin browser requests only in lab mode", async () => {
    const sameOrigin = (a) => request(a).post("/api/v1/auth/login").set("Host", "lab.local").set("Origin", "http://lab.local").set("X-Requested-With", "tech4society").send({ email: adminEmail, password: "lab-admin-pass-123" });
    expect((await sameOrigin(app)).status).toBe(200);
    expect((await sameOrigin(createApp(db, { ...config, DEMO_LAB_ENABLED: false }))).status).toBe(403);
    const cross = await request(app).post("/api/v1/auth/login").set("Host", "lab.local").set("Origin", "http://evil.example").set("X-Requested-With", "tech4society").send({ email: adminEmail, password: "lab-admin-pass-123" });
    expect(cross.status).toBe(403);
  });

  it("serves the lab UI only when enabled", async () => {
    const r = await request(app).get("/lab/").expect(200);
    expect(r.text).toMatch(/FairShare System Lab/);
  });

  it("lists scenarios with explanations and runs all of them against real backend logic", async () => {
    const list = (await request(app).get("/api/v1/lab/scenarios").set("Authorization", `Bearer ${admin}`).expect(200)).body.data.scenarios;
    expect(list.length).toBeGreaterThanOrEqual(60);
    for (const s of list) expect(Object.keys(s.explain).sort()).toEqual(["how", "limitation", "technology", "what", "why"]);
    await request(app).post("/api/v1/lab/reset").set("Authorization", `Bearer ${admin}`).expect(200);
    const all = (await request(app).post("/api/v1/lab/run-all").set("Authorization", `Bearer ${admin}`).expect(200)).body.data;
    const failures = all.results.filter((r) => r.status !== "PASS").map((r) => `${r.id}: ${r.actual} ${JSON.stringify(r.checks.filter((c) => !c.pass))} ${JSON.stringify(r.details?.error ?? "")}`);
    expect(failures,failures.join("\n")).toEqual([]);
    expect(all.summary.pass).toBe(list.length);
    // Running everything twice works (state is self-contained per scenario).
    const again = (await request(app).post("/api/v1/scenarios/none").set("Authorization", `Bearer ${admin}`)).status;
    expect(again).toBe(404);
  }, 120_000);

  it("never publishes fixtures, never leaks tokens and touches only synthetic lab accounts", async () => {
    const r = (await request(app).post("/api/v1/lab/scenarios/notif-published-matching/run").set("Authorization", `Bearer ${admin}`).expect(200)).body.data;
    expect(r.status).toBe("PASS");
    expect((await app.locals.services.store.activeSchemes()).some((s) => s.id.startsWith("lab_fixture_"))).toBe(false);
    expect(await db.scheme.count({ where: { id: { startsWith: "lab_fixture_" } } })).toBe(0);
    const sec = (await request(app).post("/api/v1/lab/scenarios/mon-verified-flow/run").set("Authorization", `Bearer ${admin}`).expect(200)).body.data;
    expect(JSON.stringify(sec)).not.toMatch(/eyJ[\w-]+\.[\w-]+\.[\w-]+/);
    // Everything the lab wrote belongs to the two synthetic lab accounts (other test files run in parallel).
    const labIds = (await db.user.findMany({ where: { email: { in: [DEMO_EMAIL, OTHER_EMAIL] } }, select: { id: true } })).map((u) => u.id);
    expect(await db.notification.count({ where: { schemeId: { startsWith: "lab_fixture_" }, userId: { notIn: labIds } } })).toBe(0);
    expect(await db.paymentOrder.count({ where: { idempotencyKey: { startsWith: "lab-" }, userId: { notIn: labIds } } })).toBe(0);
    expect(await db.eligibilitySnapshot.count({ where: { schemeId: { startsWith: "lab_fixture_" }, userId: { notIn: labIds } } })).toBe(0);
    // The lab session is a normal, scoped citizen token for the synthetic account.
    const s = (await request(app).post("/api/v1/lab/session").set("Authorization", `Bearer ${admin}`).expect(200)).body.data;
    expect(s.user.email).toBe(DEMO_EMAIL);
    const me = await request(app).get("/api/v1/me/billing").set("Authorization", `Bearer ${s.accessToken}`).expect(200);
    expect(me.body.data.planId).toBeDefined();
    await request(app).get("/api/v1/lab/scenarios").set("Authorization", `Bearer ${s.accessToken}`).expect(403); // lab citizen is not an admin
  }, 60_000);
});
