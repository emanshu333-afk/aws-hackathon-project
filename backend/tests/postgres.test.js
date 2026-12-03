import { randomUUID } from "node:crypto";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.js";
import { connect } from "../src/database.js";
import { settings } from "../src/config.js";
import { assertTestDatabase } from "../scripts/test-db.js";
const configured = Boolean(process.env.DATABASE_URL);
describe.skipIf(!configured)("HTTP with isolated PostgreSQL", () => {
  let db, app, user, access, cookie, rotated;
  const email = randomUUID() + "@example.test",
    password = "initial-password-123",
    newPassword = "changed-password-234";
  const body = { name: "Example", email, password };
  const post = (name) =>
    request(app)
      .post("/api/v1/auth/" + name)
      .set("X-Requested-With", "tech4society");
  const profile = (token) =>
    request(app)
      .get("/api/v1/users/me")
      .set("Authorization", "Bearer " + token);
  const patch = (suffix = "") =>
    request(app)
      .patch("/api/v1/users/me" + suffix)
      .set("Authorization", "Bearer " + access);
  beforeAll(() => {
    assertTestDatabase();
    const c = settings();
    db = connect(c.DATABASE_URL);
    app = createApp(db, c);
  });
  afterAll(async () => {
    if (db) {
      try {
        await db.user.deleteMany({ where: { email } });
      } finally {
        await db.$disconnect();
      }
    }
  });
  it("checks actual database readiness", async () => {
    await request(app).get("/ready").expect(200);
  });
  it("rejects missing fields, invalid email and weak passwords", async () => {
    for (const data of [
      {},
      { ...body, email: "wrong" },
      { ...body, password: "short" },
    ])
      await post("register").send(data).expect(400);
  });
  it("blocks registration role escalation", async () => {
    await post("register")
      .send({ ...body, role: "ADMIN" })
      .expect(400);
  });
  it("atomically registers a normalized USER with cookie", async () => {
    const r = await post("register")
      .send({ ...body, email: email.toUpperCase() })
      .expect(201);
    user = r.body.data.user;
    expect(user.email).toBe(email);
    expect(user.role).toBe("USER");
    expect(Object.keys(user).sort()).toEqual(
      [
        "id",
        "name",
        "email",
        "role",
        "isActive",
        "createdAt",
        "updatedAt",
      ].sort(),
    );
    expect(r.headers["set-cookie"][0]).toMatch(/HttpOnly/);
    expect(r.headers["set-cookie"][0]).toMatch(/SameSite=Strict/);
  });
  it("rejects duplicate email", async () => {
    await post("register").send(body).expect(409);
  });
  it("rejects incorrect password", async () => {
    await post("login").send({ email, password: "incorrect" }).expect(401);
  });
  it("logs in and reads the profile", async () => {
    const r = await post("login").send({ email, password }).expect(200);
    access = r.body.data.accessToken;
    cookie = r.headers["set-cookie"][0].split(";")[0];
    expect((await profile(access).expect(200)).body.data).toEqual(user);
  });
  it("rejects missing, invalid, expired and wrongly signed tokens", async () => {
    await request(app).get("/api/v1/users/me").expect(401);
    const { sid, sub, iss, aud } = jwt.decode(access);
    const claims = { sid, sub, iss, aud };
    for (const token of [
      "invalid",
      jwt.sign(claims, process.env.JWT_SECRET, { expiresIn: -1 }),
      jwt.sign(claims, "wrong secret", { expiresIn: 60 }),
    ])
      await profile(token).expect(401);
  });
  it("allows a name edit and blocks protected properties", async () => {
    await patch().send({ name: "Renamed" }).expect(200);
    for (const field of ["role", "isActive", "passwordHash", "id", "email"])
      await patch()
        .send({ [field]: "changed" })
        .expect(400);
  });
  it("rotates atomically under concurrent refresh and rejects replay", async () => {
    const requests = await Promise.all([
      post("refresh").set("Cookie", cookie),
      post("refresh").set("Cookie", cookie),
    ]);
    expect(requests.map((r) => r.status).sort()).toEqual([200, 401]);
    rotated = requests
      .find((r) => r.status === 200)
      .headers["set-cookie"][0].split(";")[0];
    expect(rotated).not.toBe(cookie);
    await post("refresh").set("Cookie", cookie).expect(401);
  });
  it("revokes access and refresh on logout", async () => {
    await post("logout").set("Cookie", rotated).expect(200);
    await post("refresh").set("Cookie", rotated).expect(401);
    await profile(access).expect(401);
  });
  it("denies deactivated accounts immediately", async () => {
    const r = await post("login").send({ email, password }).expect(200);
    access = r.body.data.accessToken;
    cookie = r.headers["set-cookie"][0].split(";")[0];
    await db.user.update({ where: { email }, data: { isActive: false } });
    await profile(access).expect(401);
    await post("refresh").set("Cookie", cookie).expect(401);
    await post("login").send({ email, password }).expect(401);
    await db.user.update({ where: { email }, data: { isActive: true } });
  });
  it("requires current password and revokes all sessions after change", async () => {
    await patch("/password")
      .send({ currentPassword: "wrong", newPassword })
      .expect(401);
    await patch("/password")
      .send({ currentPassword: password, newPassword })
      .expect(200);
    expect(await db.session.count({ where: { userId: user.id } })).toBe(0);
    await profile(access).expect(401);
    await post("refresh").set("Cookie", cookie).expect(401);
    await post("login").send({ email, password }).expect(401);
    await post("login").send({ email, password: newPassword }).expect(200);
  });
  it("rejects expired sessions even with an unexpired access JWT", async () => {
    const r = await post("login")
      .send({ email, password: newPassword })
      .expect(200);
    await db.session.update({
      where: { id: jwt.decode(r.body.data.accessToken).sid },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await profile(r.body.data.accessToken).expect(401);
    await post("refresh")
      .set("Cookie", r.headers["set-cookie"][0].split(";")[0])
      .expect(401);
  });
});
