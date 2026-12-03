import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import {
  hashPassword,
  matches,
  randomToken,
  digest,
  accessSeconds,
  sign,
  verify,
} from "./credentials.js";
import { register, login, publicFields } from "../users/schema.js";
import { ApiError, validate, unauthorized, forbidden, ok } from "../../http.js";
import { makeGoogleVerifier } from "./google.js";
const cookieName = "t4s_refresh";
const lifetime = 7 * 24 * 3600 * 1000;
const dummyHash = hashPassword(randomToken());
const uuid = z.uuid();
function readCookie(req) {
  const cookies = (req.headers.cookie ?? "").split(";").map((s) => s.trim());
  const value = cookies
    .find((s) => s.startsWith(cookieName + "="))
    ?.slice(cookieName.length + 1);
  return /^[a-f0-9]{64}$/.test(value ?? "") ? value : null;
}
export function authenticated(db, config) {
  return async (req, res, next) => {
    let claims;
    try {
      const [scheme, token, ...extra] = (req.get("Authorization") ?? "").split(
        " ",
      );
      if (scheme !== "Bearer" || extra.length) throw Error();
      claims = verify(token, config.JWT_SECRET);
      if (
        !uuid.safeParse(claims.sid).success ||
        !uuid.safeParse(claims.sub).success
      )
        throw Error();
    } catch {
      throw unauthorized();
    }
    const session = await db.session.findFirst({
      where: {
        id: claims.sid,
        userId: claims.sub,
        expiresAt: { gt: new Date() },
        user: { isActive: true },
      },
      select: { user: { select: publicFields } },
    });
    if (!session) throw unauthorized();
    req.user = session.user;
    next();
  };
}
export function authRoutes(db, config, { originAllowed = (req, origin) => config.CORS_ORIGINS.includes(origin), googleVerifier = makeGoogleVerifier(config.GOOGLE_CLIENT_ID) } = {}) {
  const router = Router();
  const isProd = config.NODE_ENV === "production";
  const options = {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "strict",
    path: "/api/v1/auth",
  };
  const limited = rateLimit({
    windowMs: 600000,
    limit: 20,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => req.ip || String(req.headers["x-forwarded-for"] || "anonymous").split(",")[0].trim(),
    validate: { ip: false, trustProxy: false, xForwardedForHeader: false, keyGeneratorIpFallback: false },
    handler: (req, res, next) =>
      next(new ApiError(429, "RATE_LIMITED", "Too many attempts")),
  });
  router.use((req, res, next) => {
    if (
      req.method === "POST" &&
      (req.get("X-Requested-With") !== "tech4society" ||
        (req.get("Origin") && !originAllowed(req, req.get("Origin"))))
    )
      throw forbidden();
    next();
  });
  function tokens(res, session, raw) {
    res.cookie(cookieName, raw, { ...options, expires: session.expiresAt });
    return {
      accessToken: sign(session.userId, session.id, config.JWT_SECRET),
      expiresIn: accessSeconds,
    };
  }
  async function createSession(tx, userId, raw) {
    return tx.session.create({
      data: {
        userId,
        tokenHash: digest(raw),
        expiresAt: new Date(Date.now() + lifetime),
      },
    });
  }
  router.get("/google/config", (req, res) => {
    ok(res, { enabled: Boolean(config.GOOGLE_CLIENT_ID), clientId: config.GOOGLE_CLIENT_ID ?? null });
  });
  router.post("/google", limited, validate(z.strictObject({ credential: z.string().min(1).max(12000) })), async (req, res) => {
    // GIS JavaScript callback flow only: custom header plus explicit allowed Origin.
    if (!req.get("Origin") || !originAllowed(req, req.get("Origin"))) throw forbidden();
    if (!config.GOOGLE_CLIENT_ID) throw new ApiError(503, "GOOGLE_NOT_CONFIGURED", "Google sign-in is not configured");
    const identity = await googleVerifier(req.body.credential);
    const raw = randomToken();
    try {
      const result = await db.$transaction(async (tx) => {
        let account = await tx.user.findUnique({ where: { googleSubject: identity.subject } });
        if (!account) {
          // Email equality must never grant access to an existing password account.
          if (await tx.user.findUnique({ where: { email: identity.email } })) {
            throw new ApiError(409, "ACCOUNT_LINK_REQUIRED", "Use your existing sign-in method. Automatic account linking is disabled.");
          }
          account = await tx.user.create({ data: {
            googleSubject: identity.subject, email: identity.email, name: identity.name,
            passwordHash: await hashPassword(randomToken()),
          } });
        }
        const rows = await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${account.id}::uuid AND "isActive" FOR UPDATE`;
        if (!rows.length) throw unauthorized();
        const user = Object.fromEntries(Object.keys(publicFields).map((k) => [k, account[k]]));
        return { user, session: await createSession(tx, account.id, raw) };
      });
      ok(res, { user: result.user, ...tokens(res, result.session, raw) });
    } catch (err) {
      if (err.code === "P2002") throw new ApiError(409, "CONFLICT", "Account changed. Retry sign-in using your existing method.");
      throw err;
    }
  });
  router.post("/register", limited, validate(register), async (req, res) => {
    const { name, email, password } = req.body,
      passwordHash = await hashPassword(password),
      raw = randomToken();
    try {
      const { user, session } = await db.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: { name, email, passwordHash },
          select: publicFields,
        });
        return { user, session: await createSession(tx, user.id, raw) };
      });
      ok(res, { user, ...tokens(res, session, raw) }, "Registered", 201);
    } catch (err) {
      if (err.code === "P2002")
        throw new ApiError(409, "CONFLICT", "Account already exists");
      throw err;
    }
  });
  router.post("/login", limited, validate(login), async (req, res) => {
    const account = await db.user.findUnique({
      where: { email: req.body.email },
    });
    const valid = await matches(
      req.body.password,
      account?.passwordHash ?? (await dummyHash),
    );
    if (!valid || !account?.isActive) throw unauthorized();
    const raw = randomToken();
    const session = await db.$transaction(async (tx) => {
      // Serialize session creation with password changes without holding a lock during scrypt.
      const rows =
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${account.id}::uuid AND "passwordHash" = ${account.passwordHash} AND "isActive" FOR UPDATE`;
      if (!rows.length) throw unauthorized();
      return createSession(tx, account.id, raw);
    });
    const user = Object.fromEntries(
      Object.keys(publicFields).map((k) => [k, account[k]]),
    );
    ok(res, { user, ...tokens(res, session, raw) });
  });
  router.post("/refresh", async (req, res) => {
    const old = readCookie(req);
    if (!old) throw unauthorized();
    const raw = randomToken();
    const changed = await db.session.updateManyAndReturn({
      where: {
        tokenHash: digest(old),
        expiresAt: { gt: new Date() },
        user: { isActive: true },
      },
      data: { tokenHash: digest(raw) },
      select: { id: true, userId: true, expiresAt: true },
    });
    if (!changed.length) throw unauthorized();
    ok(res, tokens(res, changed[0], raw));
  });
  router.post("/logout", async (req, res) => {
    const raw = readCookie(req);
    if (raw) await db.session.deleteMany({ where: { tokenHash: digest(raw) } });
    res.clearCookie(cookieName, options);
    ok(res, null, "Logged out");
  });
  return router;
}
