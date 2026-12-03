import { describe, it, expect, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { roles, requireOwner, ApiError } from "../src/http.js";
import { listQuery, paginated } from "../src/list-query.js";
import { settings } from "../src/config.js";
import { hashPassword, matches } from "../src/modules/auth/credentials.js";
const config = settings({
  NODE_ENV: "test",
  DATABASE_URL: "postgresql://test@localhost/test",
  JWT_SECRET: "x".repeat(32),
  CORS_ORIGINS: "http://localhost:5173",
  FIELD_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
  HASH_PEPPER: "p".repeat(32),
});
const app = createApp(
  { $queryRaw: () => Promise.reject(Error("private database details")) },
  config,
);
describe("HTTP infrastructure (database unavailable stub)", () => {
  it("serves live probes with unique IDs and headers", async () => {
    const a = await request(app).get("/health").expect(200),
      b = await request(app).get("/api/v1/health").expect(200);
    expect(a.body.data.status).toBe("up");
    expect(a.headers["x-request-id"]).not.toBe(b.headers["x-request-id"]);
    expect(a.headers["x-content-type-options"]).toBe("nosniff");
  });
  it("returns a safe readiness failure", async () => {
    const r = await request(app).get("/ready").expect(503);
    expect(r.body).toEqual({
      success: false,
      message: "Database unavailable",
      code: "DATABASE_UNAVAILABLE",
      errors: [],
      requestId: r.headers["x-request-id"],
    });
  });
  it("handles unknown routes", async () => {
    await request(app).get("/unknown").expect(404);
  });
  it("rejects malformed JSON", async () => {
    const r = await request(app)
      .post("/api/v1/auth/login")
      .type("json")
      .send("{")
      .expect(400);
    expect(r.body.code).toBe("INVALID_JSON");
  });
  it("limits body size", async () => {
    await request(app)
      .post("/api/v1/auth/login")
      .send({ data: "x".repeat(17000) })
      .expect(413);
  });
  it("requires the custom CSRF header", async () => {
    await request(app).post("/api/v1/auth/logout").expect(403);
  });
  it("rejects foreign origins", async () => {
    await request(app)
      .post("/api/v1/auth/logout")
      .set("Origin", "https://foreign.example")
      .set("X-Requested-With", "tech4society")
      .expect(403);
  });
  it("allows credentialed preflight for configured origin", async () => {
    const r = await request(app)
      .options("/api/v1/auth/login")
      .set("Origin", config.CORS_ORIGINS[0])
      .expect(204);
    expect(r.headers["access-control-allow-origin"]).toBe(
      config.CORS_ORIGINS[0],
    );
    expect(r.headers["access-control-allow-credentials"]).toBe("true");
  });
  it("enforces the IP attempt budget", async () => {
    const isolated = createApp({}, config);
    for (let i = 0; i < 20; i++)
      await request(isolated)
        .post("/api/v1/auth/login")
        .set("X-Requested-With", "tech4society")
        .send({})
        .expect(400);
    await request(isolated)
      .post("/api/v1/auth/login")
      .set("X-Requested-With", "tech4society")
      .send({})
      .expect(429);
  });
  it("serves development Swagger and spec", async () => {
    const dev = createApp({}, { ...config, NODE_ENV: "development" });
    await request(dev).get("/docs/").expect(200);
    const r = await request(dev).get("/openapi.json").expect(200);
    const paths = Object.keys(r.body.paths);
    // Original foundation contract is preserved, platform endpoints are documented too.
    expect(paths).toEqual(expect.arrayContaining(["/health", "/ready", "/api/v1/health", "/api/v1/auth/register", "/api/v1/auth/login", "/api/v1/auth/refresh", "/api/v1/auth/logout", "/api/v1/users/me", "/api/v1/users/me/password"]));
    expect(paths).toEqual(expect.arrayContaining(["/api/v1/me/dashboard", "/api/v1/schemes/{id}/freshness", "/api/v1/admin/review-queue"]));
    expect(paths).toHaveLength(103);
    const mounted=[];
    function collect(stack,base=""){
      for(const layer of stack){
        if(layer.route){
          const path=(base+layer.route.path).replace(/\/$/,"").replace(/:(\w+)/g,"{$1}");
          for(const method of Object.keys(layer.route.methods))mounted.push(method+" "+path);
        } else if(layer.handle.stack){
          const mount=["/api/v1","/auth","/users","/schemes","/catalog","/eligibility","/billing","/me/billing","/me/family","/me/household","/me","/admin"].find(p=>layer.matchers.some(match=>match(p)?.path===p));
          expect(mount).toBeTruthy();
          collect(layer.handle.stack,base+mount);
        }
      }
    }
    collect(app.router.stack);
    expect(mounted.sort()).toEqual(Object.entries(r.body.paths).flatMap(([path,ops])=>Object.keys(ops).map(method=>method+" "+path)).sort());
    await request(app).get("/docs/").expect(404);
  });
});
describe("unit helpers", () => {
  it("uses random password salts and verifies correct passwords", async () => {
    const hash = await hashPassword("correct");
    expect(hash).not.toEqual(await hashPassword("correct"));
    expect(await matches("correct", hash)).toBe(true);
    expect(await matches("wrong", hash)).toBe(false);
  });
  it("requires configuration and exact origins", () => {
    expect(() => settings({})).toThrow();
    expect(() => settings({ ...config, CORS_ORIGINS: "*" })).toThrow();
  });
  it("enforces roles and ownership", () => {
    const next = vi.fn();
    expect(() => roles("ADMIN")({ user: { role: "USER" } }, {}, next)).toThrow(
      ApiError,
    );
    expect(() => roles("ADMIN")({}, {}, next)).toThrow();
    roles("ADMIN")({ user: { role: "ADMIN" } }, {}, next);
    expect(next).toHaveBeenCalledOnce();
    expect(() => requireOwner({ id: "a", role: "USER" }, "b")).toThrow();
    requireOwner({ id: "a", role: "USER" }, "a");
  });
  it("builds bounded filtered pages with deterministic order", () => {
    const opts = {
        sortFields: ["name"],
        searchFields: ["name"],
        filters: { role: ["USER", "ADMIN"] },
      },
      p = listQuery({ page: "2", search: "Ada", role: "USER" }, opts);
    expect(p.query).toEqual({
      skip: 20,
      take: 20,
      where: {
        role: "USER",
        OR: [{ name: { contains: "Ada", mode: "insensitive" } }],
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    expect(paginated([], 21, p).meta.totalPages).toBe(2);
    for (const q of [
      { limit: 101 },
      { sort: "passwordHash" },
      { role: "unknown" },
      { arbitrary: 1 },
    ])
      expect(() => listQuery(q, opts)).toThrow();
  });
});
