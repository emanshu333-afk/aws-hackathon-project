// Live catalogue synchronisation, fractional usage credits, application-link downgrading and the
// catalogue-backed assistant — against the isolated PostgreSQL test database with a FAKE data.gov.in
// transport (no network). Synthetic users only.
import { randomUUID } from "node:crypto";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { connect } from "../src/database.js";
import { settings } from "../src/config.js";
import { assertTestDatabase } from "../scripts/test-db.js";
import { REGISTERS, parseRegister, normalizeSchemeName, isAdministrative, makeCatalogService } from "../src/services/catalog.js";
import { makeBillingService } from "../src/services/billing.js";
import { applicationRoute, APPLICATION_LINKS } from "../src/data/application-links.js";

describe("catalogue parsing (pure)", () => {
  it("drops totals and NA serial rows and keeps scheme names with their ministry", () => {
    const reg = REGISTERS[0];
    const rows = parseRegister(reg, [
      { _sl_no_: "NA", ministry_department: "Department of Agriculture", scheme: "Total" },
      { _sl_no_: "1", ministry_department: "Department of Agriculture", scheme: "Crop Insurance Scheme" },
      { _sl_no_: "2", ministry_department: "Department of Agriculture", scheme: "  " },
      { _sl_no_: "3", ministry_department: "Department of Agriculture", scheme: "Grand Total" },
    ]);
    expect(rows).toEqual([{ name: "Crop Insurance Scheme", ministry: "Department of Agriculture", group: null }]);
  });
  it("normalises names for deduplication (case, punctuation, Unicode, parenthetical abbreviations)", () => {
    expect(normalizeSchemeName("Pradhan Mantri Kisan Samman Nidhi (PM-Kisan)")).toBe(normalizeSchemeName("PRADHAN  MANTRI KISAN SAMMAN-NIDHI"));
    expect(normalizeSchemeName("Ｓｗａｃｈｈ Bharat")).toBe("swachh bharat");
  });
  it("labels non-citizen budget lines as administrative without hiding welfare schemes", () => {
    expect(isAdministrative("Bhutan", "Ministry of External Affairs")).toBe(true);
    expect(isAdministrative("Land-Army", "Ministry of Defence")).toBe(true);
    expect(isAdministrative("Crop Insurance Scheme", "Department of Agriculture")).toBe(false);
    expect(isAdministrative("Pension to Freedom Fighters", "Ministry of Home Affairs")).toBe(false);
  });
});

describe("application routes", () => {
  it("never presents a broken official link as a working application link", () => {
    const ok = applicationRoute("pmay_u", { ok: true, checkedAt: "2026-11-29T00:00:00Z" });
    expect(ok).toMatchObject({ mode: "ONLINE_DIRECT", url: APPLICATION_LINKS.pmay_u.url, linkStatus: "WORKING" });
    const broken = applicationRoute("pmay_u", { ok: false, error: "HTTP_500", checkedAt: "2026-11-29T00:00:00Z" });
    expect(broken.url).toBeNull();
    expect(broken.linkStatus).toBe("BROKEN");
    expect(broken.note).toMatch(/did not respond/);
    expect(applicationRoute("unknown_scheme")).toMatchObject({ mode: "UNKNOWN", url: null });
  });
  it("only lists application URLs on allowlisted official domains", () => {
    for (const [id, meta] of Object.entries(APPLICATION_LINKS)) {
      if (!meta.url) continue;
      const host = new URL(meta.url).hostname;
      expect(/(?:^|\.)(?:gov|nic)\.in$/.test(host), id).toBe(true);
      expect(meta.url.startsWith("https://"), id).toBe(true);
    }
  });
});

const configured = Boolean(process.env.DATABASE_URL);

describe.skipIf(!configured)("live catalogue sync, credits and assistant with PostgreSQL", () => {
  let db, app, config, services;
  const tag = randomUUID().slice(0, 8);
  const emails = [];
  // Fake data.gov.in: two Central registers overlapping by one scheme, one State register.
  const transport = { mode: "ok", calls: 0, updated: "2026-01-01T00:00:00Z", extra: false };
  const reg = (label) => REGISTERS.find((r) => r.label.startsWith(label));
  const C21 = reg("Union Budget: Category-wise Central Sector"), C19 = reg("Union Budget: Central Sector Schemes 2019"), TAHDCO = reg("Tamil Nadu: Schemes implemented by TAHDCO"), MARRIAGE = reg("Tamil Nadu: Marriage Assistance Schemes");
  // Every other register is empty in this fake source.
  const datasets = () => ({
    ...Object.fromEntries(REGISTERS.map((r) => [r.id, { title: r.label, updated_date: "2025-01-01T00:00:00Z", records: [] }])),
    [C21.id]: { title: "Central Sector Schemes 2021-24", updated_date: transport.updated, records: [
      { _sl_no_: "NA", ministry_department: "Dept A", scheme: "Total" },
      { _sl_no_: "1", ministry_department: "Department of Agriculture and Farmers Welfare", scheme: "Pradhan Mantri Kisan Samman Nidhi (PM-Kisan)" },
      { _sl_no_: "2", ministry_department: "Ministry of External Affairs", scheme: "Bhutan" },
      ...(transport.extra ? [{ _sl_no_: "3", ministry_department: "Ministry of Labour", scheme: "Synthetic New Livelihood Scheme" }] : []),
    ] },
    [C19.id]: { title: "Central Sector Schemes 2019-22", updated_date: "2021-06-15T00:00:00Z", records: [
      { sl_no_: "1", ministry_department: "Department of Agriculture", scheme: "PRADHAN MANTRI KISAN SAMMAN NIDHI" },
    ] },
    [TAHDCO.id]: { title: "Schemes implemented by TAHDCO", updated_date: "2026-02-10T00:00:00Z", records: [{ _s_no: "1", name_of_the_schemes: "Land Purchase Scheme" }] },
    [MARRIAGE.id]: { title: "Marriage Assistance Schemes in Tamil Nadu", updated_date: "2025-09-30T00:00:00Z", records: [{ name_of_the_scheme: "Synthetic Marriage Assistance Scheme" }] },
  });
  const catalogFetch = async (url) => {
    transport.calls++;
    if (transport.mode === "down") throw new Error("network down");
    const u = new URL(url);
    if (u.hostname !== "api.data.gov.in") throw new Error("unexpected host");
    const id = u.pathname.split("/").pop();
    const d = datasets()[id];
    const offset = Number(u.searchParams.get("offset"));
    const limit = Number(u.searchParams.get("limit"));
    return { ok: true, status: 200, headers: new Map(), json: async () => ({ title: d.title, org: ["Ministry of Finance"], updated_date: d.updated_date, total: d.records.length, records: d.records.slice(offset, offset + limit) }) };
  };
  const register = async () => {
    const email = `${tag}-${randomUUID().slice(0, 6)}@example.test`;
    emails.push(email);
    const r = await request(app).post("/api/v1/auth/register").set("X-Requested-With", "tech4society").send({ name: "Synthetic Citizen", email, password: "synthetic-pass-123" }).expect(201);
    return { token: r.body.data.accessToken, id: r.body.data.user.id };
  };

  beforeAll(async () => {
    assertTestDatabase();
    config = { ...settings(), AI_ENABLED: false, DATA_GOV_API_KEY: "test-key", GOVERNMENT_API_ENABLED: true, CATALOG_REQUEST_DELAY_MS: 0, PLAN_FREE_AI_DAILY: 5, PAYMENTS_PROVIDER: "sandbox" };
    db = connect(config.DATABASE_URL);
    await db.catalogScheme.deleteMany({});
    await db.catalogSyncRun.deleteMany({});
    app = createApp(db, config, { catalogFetch });
    services = app.locals.services;
    await services.store.seedCurated();
  });
  afterAll(async () => {
    if (!db) return;
    try {
      await db.catalogScheme.deleteMany({});
      await db.catalogSyncRun.deleteMany({});
      await db.user.deleteMany({ where: { email: { in: emails } } });
    } finally {
      await db.$disconnect();
    }
  });

  it("synchronises, deduplicates across registers, records provenance and notifies once per run", async () => {
    const citizen = await register();
    const run = await services.catalog.sync({ trigger: "test" });
    expect(run.status).toBe("SUCCEEDED");
    // Kisan appears in two Central registers but is stored once; Bhutan is stored but administrative.
    expect(run.stats.created).toBe(4);
    const kisan = await db.catalogScheme.findMany({ where: { name: { contains: "Kisan", mode: "insensitive" } } });
    expect(kisan).toHaveLength(1);
    expect(kisan[0].registers).toHaveLength(2);
    expect(kisan[0].sourceDatasetId).toBe(C21.id); // newest register is the primary source
    expect(kisan[0].applicationUrl).toBeNull(); // never invented
    expect(kisan[0].description).toMatch(/does not include benefits, eligibility or application details/);
    // The eligibility engine never sees discovered entries.
    const active = await services.store.activeSchemes();
    expect(active.some((s) => /kisan/i.test(s.name))).toBe(false);
    const notes = await db.notification.findMany({ where: { userId: citizen.id, type: "CATALOG_DISCOVERY" } });
    expect(notes).toHaveLength(1);
    expect(notes[0].sourceUrl).toMatch(/^https:\/\/www\.data\.gov\.in\//);
    expect(notes[0].meta).toMatchObject({ runId: run.runId, newCount: 4 });
    expect(notes[0].meta.dateMeaning).toMatch(/Neither is a scheme announcement date/);
  });

  it("skips unchanged registers (incremental), and a new source row produces exactly one new notification", async () => {
    const citizen = await register();
    const before = transport.calls;
    const again = await services.catalog.sync({ trigger: "test" });
    expect(again.status).toBe("SUCCEEDED");
    expect(again.stats.created).toBe(0);
    expect(transport.calls - before).toBe(REGISTERS.length); // one metadata page per register, no full refetch
    expect(await db.notification.count({ where: { userId: citizen.id, type: "CATALOG_DISCOVERY" } })).toBe(0);
    transport.extra = true;
    transport.updated = "2026-11-29T00:00:00Z";
    const changed = await services.catalog.sync({ trigger: "test" });
    expect(changed.stats.created).toBe(1);
    const notes = await db.notification.findMany({ where: { userId: citizen.id, type: "CATALOG_DISCOVERY" } });
    expect(notes).toHaveLength(1);
    expect(notes[0].title).toBe("1 newly discovered government scheme");
  });

  it("a failed synchronisation is recorded as FAILED, keeps the catalogue and sends no notifications", async () => {
    const citizen = await register();
    const count = await db.catalogScheme.count();
    transport.mode = "down";
    const failed = await services.catalog.sync({ trigger: "test", force: true });
    transport.mode = "ok";
    expect(failed.status).toBe("FAILED");
    expect(await db.catalogScheme.count()).toBe(count);
    expect(await db.notification.count({ where: { userId: citizen.id, type: "CATALOG_DISCOVERY" } })).toBe(0);
    const status = (await request(app).get("/api/v1/catalog/status").expect(200)).body.data;
    expect(status.lastAttempt.status).toBe("FAILED");
    expect(status.lastSuccessfulStatus).toBe("SUCCEEDED");
    expect(status.servedFrom).toBe("DATABASE_CACHE");
    expect(status.notConnected.map((n) => n.source).join(" ")).toMatch(/myScheme/);
  });

  it("serves the catalogue with search, state filter, pagination and administrative lines hidden by default", async () => {
    const all = (await request(app).get("/api/v1/catalog?all=true").expect(200)).body.data;
    const citizenView = (await request(app).get("/api/v1/catalog").expect(200)).body.data;
    expect(all.total).toBe(citizenView.total + 1); // Bhutan hidden by default
    expect(citizenView.verified.length).toBeGreaterThan(0); // curated schemes with verified rules
    expect(citizenView.items.every((i) => ["VERIFICATION_PENDING", "VERIFIED_RULES_AVAILABLE"].includes(i.eligibility))).toBe(true);
    const tn = (await request(app).get("/api/v1/catalog?state=TN&level=STATE").expect(200)).body.data;
    expect(tn.items.map((i) => i.name).sort()).toEqual(["Land Purchase Scheme", "Synthetic Marriage Assistance Scheme"]);
    const page = (await request(app).get("/api/v1/catalog?pageSize=1&page=2").expect(200)).body.data;
    expect(page.items).toHaveLength(1);
    expect(page.pages).toBe(citizenView.total);
    await request(app).get("/api/v1/catalog?state=XX").expect(400);
    const one = citizenView.items[0];
    expect((await request(app).get(`/api/v1/catalog/${one.id}`).expect(200)).body.data.name).toBe(one.name);
    await request(app).get("/api/v1/catalog/dg_notarealid").expect(404);
  });

  it("only an admin can trigger a manual refresh", async () => {
    const citizen = await register();
    await request(app).post("/api/v1/admin/catalog/sync").set("Authorization", "Bearer " + citizen.token).send({}).expect(403);
  });

  it("Saathi names official catalogue entries for marriage questions instead of refusing or guessing", async () => {
    const r = await services.assistant.chat({ message: "how can i get benefits after marriage", language: "en", profile: {} });
    expect(r.intent).toBe("CATALOG");
    expect(r.answer).toContain("Synthetic Marriage Assistance Scheme");
    expect(r.answer).toMatch(/not verified the eligibility rules/);
    const unknown = await services.assistant.chat({ message: "what is the zzqx yojana", language: "en", profile: {} });
    expect(unknown.answer).toMatch(/won’t guess/);
    const offTopic = await services.assistant.chat({ message: "what is the capital of France?", language: "en", profile: {} });
    expect(offTopic.intent).toBe("HELP");
  });

  it("fractional credits: 0.5 for greetings, 1 for AI requests, exact integer units, concurrency-safe", async () => {
    const billing = makeBillingService(db, config);
    const u = await register();
    const half = await billing.reserve(u.id, "aiAssistant", undefined, { units: 1 });
    expect(half).toMatchObject({ ok: true, used: 0.5, usedUnits: 1, remaining: 4.5, cost: 0.5 });
    const full = await billing.reserve(u.id, "aiAssistant");
    expect(full).toMatchObject({ ok: true, used: 1.5, usedUnits: 3, remaining: 3.5, cost: 1 });
    await full.release();
    await full.release(); // idempotent
    expect((await billing.usage(u.id)).features.aiAssistant).toMatchObject({ used: 0.5, remaining: 4.5, usedUnits: 1 });
    // 30 parallel half-credit requests against 4.5 remaining credits: exactly 9 succeed.
    const results = await Promise.all(Array.from({ length: 30 }, () => billing.reserve(u.id, "aiAssistant", undefined, { units: 1 })));
    expect(results.filter((r) => r.ok)).toHaveLength(9);
    const row = await db.usageCounter.findFirst({ where: { userId: u.id } });
    expect(row.usedUnits).toBe(10);
    expect((await billing.usage(u.id)).features.aiAssistant).toMatchObject({ used: 5, remaining: 0 });
    // A full credit no longer fits; a refusal does not change the balance.
    expect((await billing.reserve(u.id, "aiAssistant")).ok).toBe(false);
    expect((await db.usageCounter.findFirst({ where: { userId: u.id } })).usedUnits).toBe(10);
  });

  it("chat charges 0.5 for a greeting, nothing for off-topic or verified answers, and still greets at zero balance", async () => {
    const u = await register();
    const chat = (message) => request(app).post("/api/v1/me/assistant/chat").set("Authorization", "Bearer " + u.token).send({ message, language: "en" }).expect(200);
    const hi = (await chat("Hi")).body.data;
    expect(hi.quota).toMatchObject({ used: 0.5, charged: true, cost: 0.5 });
    const hinglish = (await chat("kya haal hai")).body.data;
    expect(hinglish.answer).toMatch(/^Main badhiya hoon!/);
    expect(hinglish.quota).toMatchObject({ used: 1, cost: 0.5 });
    const off = (await chat("suggest romantic movies")).body.data;
    expect(off.quota).toBeUndefined();
    const verified = (await chat("How do I apply for PMSBY?")).body.data;
    expect(verified.mode).toBe("verified_template");
    expect(verified.quota).toBeUndefined();
    expect((await request(app).get("/api/v1/me/billing/usage").set("Authorization", "Bearer " + u.token).expect(200)).body.data.features.aiAssistant).toMatchObject({ used: 1, usedUnits: 2 });
    await db.usageCounter.updateMany({ where: { userId: u.id }, data: { usedUnits: 10, used: 5 } });
    const broke = (await chat("hello")).body.data;
    expect(broke.answer).toMatch(/Saathi/);
    expect(broke.quota).toMatchObject({ charged: false, cost: 0, used: 5 });
  });

  it("migration backfill keeps historical usage exact (1 historical request = 1 credit)", async () => {
    const u = await register();
    const period = (await makeBillingService(db, config).usage(u.id)).period;
    // Simulate a pre-0007 row (usedUnits defaulted to 0) and the migration's backfill statement.
    await db.usageCounter.create({ data: { userId: u.id, feature: "aiAssistant", period, used: 3 } });
    await db.$executeRaw`UPDATE "UsageCounter" SET "usedUnits" = "used" * 2 WHERE "usedUnits" = 0 AND "used" > 0 AND "userId" = ${u.id}::uuid`;
    expect((await makeBillingService(db, config).usage(u.id)).features.aiAssistant).toMatchObject({ used: 3, remaining: 2 });
  });
});

describe("catalogue service without a key", () => {
  it("does not pretend to synchronise", async () => {
    const svc = makeCatalogService({}, { GOVERNMENT_API_ENABLED: true, DATA_GOV_API_KEY: undefined });
    expect(await svc.sync()).toEqual({ status: "SKIPPED", reason: "NOT_CONFIGURED" });
  });
});
