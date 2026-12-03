import { randomUUID, generateKeyPairSync } from "node:crypto";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import { makeGoogleVerifier } from "../src/modules/auth/google.js";
import { createApp } from "../src/app.js";
import { settings } from "../src/config.js";
import { connect } from "../src/database.js";
import { assertTestDatabase } from "../scripts/test-db.js";

describe("Google token verification", () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const client = new OAuth2Client();
  client.getFederatedSignonCertsAsync = async () => ({ certs: { test: publicKey.export({ type: "spki", format: "pem" }) } });
  const verify = makeGoogleVerifier("our-client", client);
  const token = (changes = {}, signingKey = privateKey) => jwt.sign({
    sub: "google-subject", email: "citizen@example.test", email_verified: true,
    aud: "our-client", iss: "https://accounts.google.com", exp: Math.floor(Date.now() / 1000) + 600,
    ...changes,
  }, signingKey, { algorithm: "RS256", keyid: "test" });

  it("verifies RSA signature and returns only the required identity", async () => {
    expect(await verify(token())).toEqual({ subject: "google-subject", email: "citizen@example.test", name: "Google user" });
  });
  it.each([
    { aud: "another-client" }, { iss: "https://attacker.test" },
    { exp: Math.floor(Date.now() / 1000) - 3600 }, { email_verified: false }, { sub: "" },
  ])("rejects invalid claims %j", async (changes) => {
    await expect(verify(token(changes))).rejects.toThrow();
  });
  it("rejects an untrusted signature and disabled configuration", async () => {
    const other = generateKeyPairSync("rsa", { modulusLength: 2048 });
    await expect(verify(token({}, other.privateKey))).rejects.toThrow();
    await expect(makeGoogleVerifier(undefined)(token())).rejects.toMatchObject({ code: "GOOGLE_NOT_CONFIGURED" });
  });
});

describe.skipIf(!process.env.DATABASE_URL)("Google session exchange", () => {
  let db, app;
  const marker = randomUUID();
  const email = `google-${marker}@example.test`;
  const origin = "http://localhost:5173";
  const post = (target = app) => request(target).post("/api/v1/auth/google").set("Origin", origin).set("X-Requested-With", "tech4society");
  let identity = { subject: marker, email, name: "Synthetic Google user" };
  beforeAll(() => {
    assertTestDatabase();
    const config = { ...settings(), GOOGLE_CLIENT_ID: "test-client", CORS_ORIGINS: [origin] };
    db = connect(config.DATABASE_URL);
    app = createApp(db, config, { googleVerifier: async () => identity });
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { email } });
    await db.$disconnect();
  });
  it("creates a USER, reuses its Google subject and issues normal refreshable sessions", async () => {
    const first = (await post().send({ credential: "synthetic" }).expect(200));
    expect(first.body.data.user.role).toBe("USER");
    expect(first.body.data.user.googleSubject).toBeUndefined();
    expect(first.body.data.expiresIn).toBe(900);
    expect(first.headers["set-cookie"][0]).toContain("HttpOnly");
    identity = { ...identity, email: "changed-google-address@example.test" };
    const second = await post().send({ credential: "synthetic" }).expect(200);
    expect(second.body.data.user.id).toBe(first.body.data.user.id);
    await request(app).post("/api/v1/auth/refresh").set("Origin", origin).set("X-Requested-With", "tech4society")
      .set("Cookie", first.headers["set-cookie"][0].split(";")[0]).expect(200);
  });
  it("rejects missing/hostile origin, missing CSRF header and unconfigured login", async () => {
    await request(app).post("/api/v1/auth/google").set("X-Requested-With", "tech4society").send({ credential: "x" }).expect(403);
    await request(app).post("/api/v1/auth/google").set("Origin", origin).send({ credential: "x" }).expect(403);
    await post().set("Origin", "https://attacker.test").send({ credential: "x" }).expect(403);
    const disabled = createApp(db, { ...settings(), GOOGLE_CLIENT_ID: undefined, CORS_ORIGINS: [origin] });
    await post(disabled).send({ credential: "x" }).expect(503);
  });
  it("never links by email and blocks disabled users", async () => {
    identity = { subject: `${marker}-other`, email, name: "Other" };
    await post().send({ credential: "synthetic" }).expect(409);
    identity = { subject: marker, email, name: "Original" };
    await db.user.update({ where: { email }, data: { isActive: false } });
    await post().send({ credential: "synthetic" }).expect(401);
  });
});
