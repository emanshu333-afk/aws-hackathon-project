import { randomUUID } from "node:crypto";
import pino from "pino";
export const log = pino();
export class ApiError extends Error {
  constructor(status, code, message, errors = []) {
    super(message);
    Object.assign(this, { status, code, errors });
  }
}
export const unauthorized = () =>
  new ApiError(401, "UNAUTHORIZED", "Authentication required");
export const forbidden = () => new ApiError(403, "FORBIDDEN", "Access denied");
export const ok = (res, data, message = "OK", status = 200) =>
  res.status(status).json({ success: true, message, data });
export function requestContext(req, res, next) {
  req.id = randomUUID();
  res.set("X-Request-Id", req.id);
  const start = performance.now();
  res.on("finish", () =>
    log.info(
      {
        requestId: req.id,
        method: req.method,
        route: req.route?.path,
        status: res.statusCode,
        durationMs: Math.round(performance.now() - start),
      },
      "request",
    ),
  );
  next();
}
export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success)
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "Validation failed",
      result.error.issues.map((i) => ({
        field: i.path.join("."),
        message: i.message,
      })),
    );
  req.body = result.data;
  next();
};
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  let failure = err;
  if (err.type === "entity.parse.failed")
    failure = new ApiError(400, "INVALID_JSON", "Malformed JSON");
  if (err.type === "entity.too.large")
    failure = new ApiError(413, "BODY_TOO_LARGE", "Request body too large");
  if (err.status === 415 && !(err instanceof ApiError))
    failure = new ApiError(415, "UNSUPPORTED_MEDIA", "Unsupported encoding");
  if (!(failure instanceof ApiError)) {
    log.error({ requestId: req.id, errorType: err.name }, "Unhandled error");
    failure = new ApiError(500, "INTERNAL_ERROR", "Internal server error");
  }
  res
    .status(failure.status)
    .json({
      success: false,
      message: failure.message,
      code: failure.code,
      errors: failure.errors,
      requestId: req.id,
    });
}
export const roles =
  (...allowed) =>
  (req, res, next) => {
    if (!req.user) throw unauthorized();
    if (!allowed.includes(req.user.role)) throw forbidden();
    next();
  };
export function requireOwner(user, ownerId) {
  if (!user) throw unauthorized();
  if (user.id !== ownerId && user.role !== "ADMIN") throw forbidden();
}
