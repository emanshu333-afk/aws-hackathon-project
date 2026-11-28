import express from "express";
import helmet from "helmet";
import cors from "cors";
import swagger from "swagger-ui-express";
import spec from "../docs/openapi.json" with { type: "json" };
import {
  ApiError,
  ok,
  requestContext,
  errorHandler,
  forbidden,
} from "./http.js";
import { authRoutes, authenticated } from "./modules/auth/routes.js";
import { userRoutes } from "./modules/users/routes.js";
export function createApp(db, config) {
  const app = express();
  app.disable("x-powered-by");
  app.use(requestContext, helmet());
  app.use(
    cors({
      origin: (origin, callback) =>
        callback(
          origin && !config.CORS_ORIGINS.includes(origin) ? forbidden() : null,
          Boolean(origin),
        ),
      credentials: true,
      allowedHeaders: ["Authorization", "Content-Type", "X-Requested-With"],
      exposedHeaders: ["X-Request-Id"],
      methods: ["GET", "POST", "PATCH", "OPTIONS"],
    }),
  );
  app.use(express.json({ limit: "16kb" }));
  const live = (req, res) => ok(res, { status: "up" });
  app.get("/health", live);
  app.get("/ready", async (req, res) => {
    try {
      await db.$queryRaw`SELECT 1`;
    } catch {
      throw new ApiError(503, "DATABASE_UNAVAILABLE", "Database unavailable");
    }
    ok(res, { status: "ready" });
  });
  const api = express.Router();
  api.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  api.get("/health", live);
  api.use("/auth", authRoutes(db, config));
  api.use("/users", userRoutes(db, authenticated(db, config)));
  app.use("/api/v1", api);
  if (config.NODE_ENV === "development") {
    app.get("/openapi.json", (req, res) => res.json(spec));
    app.use("/docs", swagger.serve, swagger.setup(spec));
  }
  app.use((req, res, next) =>
    next(new ApiError(404, "NOT_FOUND", "Route not found")),
  );
  app.use(errorHandler);
  return app;
}
