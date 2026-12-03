// System Lab API (mounted at /lab behind authentication + ADMIN role, and only when
// DEMO_LAB_ENABLED=true outside production — see createApp).
import { Router } from "express";
import { ApiError, ok } from "../../http.js";
import { limiter } from "../citizen/routes.js";

export function labRoutes(lab) {
  const r = Router();
  r.get("/scenarios", (req, res) => ok(res, { scenarios: lab.list(), note: "Simulated inputs are listed per scenario; the backend logic executed is real." }));
  r.post("/scenarios/:id/run", limiter(60_000, 120), async (req, res) => {
    const out = await lab.run(String(req.params.id));
    if (!out) throw new ApiError(404, "NOT_FOUND", "Unknown scenario");
    ok(res, out);
  });
  r.post("/run-all", limiter(60_000, 5), async (req, res) => ok(res, await lab.runAll()));
  r.post("/reset", limiter(60_000, 10), async (req, res) => ok(res, await lab.reset(), "Demo environment reset (synthetic lab accounts only)"));
  // Access token for the synthetic lab citizen, so the product console uses the normal citizen APIs.
  r.post("/session", limiter(60_000, 30), async (req, res) => ok(res, await lab.session()));
  return r;
}
