import crypto from "node:crypto";
import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { authRoutes } from "../src/modules/auth/routes.js";
import { verifyGoogleIdToken } from "../src/modules/auth/google.js";
import { errorHandler } from "../src/http.js";

const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "test-key-1", use: "sig", alg: "RS256" };
const CLIENT_ID = "1234567890-test.apps.googleusercontent.com";

function signGoogleJwt(claims, { kid = "test-key-1", alg = "RS256", key = privateKey } = {}) {
  const header = Buffer.from(JSON.stringify({ alg, typ: "JWT", kid })).toString("base64url");
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(`${header}.${payload}`);
  signer.end();
  const sig = signer.sign(key).toString("base64url");
  return `${header}.${payload}.${sig}`;
}

function makeFakeDb() {
  const users = [];
  const sessions = [];
  const pick = (u, select) =>
    select ? Object.fromEntries(Object.keys(select).map((k) => [k, u[k]])) : { ...u };

  const tx = {
    user: {
      create: async ({ data, select }) => {
        if (users.some((u) => u.email === data.email || (data.googleSub && u.googleSub === data.googleSub))) {
          const e = new Error("Unique constraint");
          e.code = "P2002";
          throw e;
        }
        const u = {
          id: crypto.randomUUID(),
          role: "USER",
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        users.push(u);
        return pick(u, select);
      },
    },
    session: {
      create: async ({ data }) => {
        const s = { id: crypto.randomUUID(), ...data };
        sessions.push(s);
        return s;
      },
    },
  };

  return {
    users,
    sessions,
    $transaction: async (fn) => fn(tx),
    user: {
      findUnique: async ({ where, select }) => {
        const u = users.find((x) =>
          where.googleSub ? x.googleSub === where.googleSub : x.email === where.email,
        );
        return u ? pick(u, select) : null;
      },
    },
  };
}

function makeTestApp({ clientId = CLIENT_ID, fetchGoogleJwks = async () => [jwk] } = {}) {
  const db = makeFakeDb();
  const app = express();
  app.use(express.json());
  const config = {
    NODE_ENV: "test",
    JWT_SECRET: "test-jwt-secret-at-least-32-characters-long",
    CORS_ORIGINS: ["http://localhost:5173"],
    GOOGLE_CLIENT_ID: clientId,
  };
  app.use("/api/v1/auth", authRoutes(db, config, { fetchGoogleJwks }));
  app.use(errorHandler);
  return { app, db };
}

describe("Google ID token verification & auth routes", () => {
  const validClaims = () => ({
    iss: "https://accounts.google.com",
    aud: CLIENT_ID,
    sub: "google-sub-1001",
    email: "citizen.google@example.test",
    email_verified: true,
    name: "Google Citizen",
    exp: Math.floor(Date.now() / 1000) + 300,
  });

  it("verifies a valid RS256 token and rejects wrong audience, issuer, expiry, and unverified email", async () => {
    const token = signGoogleJwt(validClaims());
    const out = await verifyGoogleIdToken(token, { clientId: CLIENT_ID, fetchJwks: async () => [jwk] });
    expect(out).toEqual({ sub: "google-sub-1001", email: "citizen.google@example.test", name: "Google Citizen" });

    await expect(
      verifyGoogleIdToken(signGoogleJwt({ ...validClaims(), aud: "other-client" }), {
        clientId: CLIENT_ID,
        fetchJwks: async () => [jwk],
      }),
    ).rejects.toMatchObject({ code: "INVALID_GOOGLE_TOKEN" });

    await expect(
      verifyGoogleIdToken(signGoogleJwt({ ...validClaims(), iss: "https://evil.example" }), {
        clientId: CLIENT_ID,
        fetchJwks: async () => [jwk],
      }),
    ).rejects.toMatchObject({ code: "INVALID_GOOGLE_TOKEN" });

    await expect(
      verifyGoogleIdToken(signGoogleJwt({ ...validClaims(), exp: Math.floor(Date.now() / 1000) - 10 }), {
        clientId: CLIENT_ID,
        fetchJwks: async () => [jwk],
      }),
    ).rejects.toMatchObject({ code: "INVALID_GOOGLE_TOKEN" });

    await expect(
      verifyGoogleIdToken(signGoogleJwt({ ...validClaims(), email_verified: false }), {
        clientId: CLIENT_ID,
        fetchJwks: async () => [jwk],
      }),
    ).rejects.toMatchObject({ code: "INVALID_GOOGLE_TOKEN" });
  });

  it("reports enabled=false when GOOGLE_CLIENT_ID is unset and enabled=true when configured", async () => {
    const disabled = makeTestApp({ clientId: null });
    const r1 = await request(disabled.app).get("/api/v1/auth/google/config");
    expect(r1.status).toBe(200);
    expect(r1.body.data).toEqual({ enabled: false, clientId: null });

    const enabled = makeTestApp({ clientId: CLIENT_ID });
    const r2 = await request(enabled.app).get("/api/v1/auth/google/config");
    expect(r2.status).toBe(200);
    expect(r2.body.data).toEqual({ enabled: true, clientId: CLIENT_ID });
  });

  it("creates a new Google user with random password hash, reuses the same user by googleSub, and rejects same-email password collision with 409 ACCOUNT_LINK_REQUIRED", async () => {
    const { app, db } = makeTestApp();
    const token = signGoogleJwt(validClaims());

    const r1 = await request(app)
      .post("/api/v1/auth/google")
      .set("X-Requested-With", "tech4society")
      .send({ credential: token });
    expect(r1.status).toBe(201);
    expect(r1.body.data.user.email).toBe("citizen.google@example.test");
    expect(r1.body.data.accessToken).toBeTruthy();
    expect(r1.headers["set-cookie"]?.[0]).toContain("t4s_refresh=");
    expect(db.users[0].googleSub).toBe("google-sub-1001");
    expect(db.users[0].passwordHash).toBeTruthy();

    // Subsequent login with same googleSub signs into same account (200)
    const r2 = await request(app)
      .post("/api/v1/auth/google")
      .set("X-Requested-With", "tech4society")
      .send({ credential: token });
    expect(r2.status).toBe(200);
    expect(r2.body.data.user.id).toBe(r1.body.data.user.id);

    // Existing password account with same email -> 409 ACCOUNT_LINK_REQUIRED (no silent merge)
    db.users.push({
      id: crypto.randomUUID(),
      email: "existing@example.test",
      name: "Existing",
      passwordHash: "scrypt$hash",
      googleSub: null,
      role: "USER",
      isActive: true,
    });
    const collisionToken = signGoogleJwt({
      ...validClaims(),
      sub: "google-sub-2002",
      email: "existing@example.test",
    });
    const r3 = await request(app)
      .post("/api/v1/auth/google")
      .set("X-Requested-With", "tech4society")
      .send({ credential: collisionToken });
    expect(r3.status).toBe(409);
    expect(r3.body.code).toBe("ACCOUNT_LINK_REQUIRED");
  });

  it("returns 503 when JWKS is unavailable", async () => {
    const { app } = makeTestApp({
      fetchGoogleJwks: async () => {
        throw new Error("Network down");
      },
    });
    const token = signGoogleJwt(validClaims());
    const r = await request(app)
      .post("/api/v1/auth/google")
      .set("X-Requested-With", "tech4society")
      .send({ credential: token });
    expect(r.status).toBe(503);
    expect(r.body.code).toBe("GOOGLE_UNAVAILABLE");
  });
});
