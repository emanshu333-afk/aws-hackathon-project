// Public live-catalogue endpoints. Reads come from the stored catalogue (never a live call to the
// government source per page load). Manual refresh is an ADMIN route (see admin/routes.js).
import { Router } from "express";
import { z } from "zod";
import { ApiError, ok } from "../../http.js";
import { limiter } from "../citizen/routes.js";
import { STATES } from "../../engine/fields.js";
import { publicScheme } from "../schemes/routes.js";
import { banks, countries, needs, bankChannel } from "../../services/discovery.js";

const listQuery = z.strictObject({
  country: z.literal("IN").optional(),
  need: z.enum(Object.keys(needs)).optional(),
  bank: z.enum(banks.map(b => b.id)).optional(),
  search: z.string().trim().max(100).optional(),
  level: z.enum(["CENTRAL", "STATE"]).optional(),
  state: z.string().regex(/^[A-Z]{2}$/).refine((s) => Boolean(STATES[s]), "Unknown state").optional(),
  category: z.string().regex(/^[a-z-]{2,30}$/).optional(),
  page: z.coerce.number().int().min(1).max(500).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(24),
  new: z.enum(["true", "false"]).optional(),
  all: z.enum(["true", "false"]).optional(),
});

export function catalogRoutes({ catalog, store }) {
  const r = Router();
  r.get("/status", limiter(60_000, 60, false), async (req, res) => ok(res, await catalog.status()));
  r.get("/facets", limiter(60_000, 60, false), async (req, res) => ok(res, { ...await catalog.facets(), countries, banks, needs: Object.keys(needs) }));
  r.get("/", limiter(60_000, 120, false), async (req, res) => {
    const q = listQuery.safeParse(req.query);
    if (!q.success) throw new ApiError(400, "VALIDATION_ERROR", "Invalid query");
    const { search, level, state, category, page, pageSize } = q.data;
    const needCategories = needs[q.data.need];
    const result = await catalog.list({ search, level, state, category, needCategories, page, pageSize, onlyNew: q.data.new === "true", includeAdministrative: q.data.all === "true" });
    // Curated schemes with verified rules are part of the browsable catalogue too (first page only).
    let verified = [];
    if (page === 1) {
      const t = search?.toLowerCase();
      verified = (await store.activeSchemes())
        .filter(s => !needCategories || s.categories.some(c => needCategories.includes(c)))
        .filter((s) => (!t || `${s.name} ${s.description} ${s.ministry}`.toLowerCase().includes(t)) && (!state || !s.state || s.state === state) && (!level || s.level === level) && (!category || s.categories.includes(category)))
        .map((s) => ({ ...publicScheme(s), bankChannel: bankChannel(s, q.data.bank), eligibility: "VERIFIED_RULES", eligibilityNote: "Eligibility rules verified against the official source; personalised results are available." }));
    }
    ok(res, { ...result, verified, servedFrom: "DATABASE_CACHE" });
  });
  r.get("/:id", limiter(60_000, 120, false), async (req, res) => {
    const entry = await catalog.get(req.params.id);
    if (!entry) throw new ApiError(404, "NOT_FOUND", "Catalogue entry not found");
    ok(res, entry);
  });
  return r;
}
