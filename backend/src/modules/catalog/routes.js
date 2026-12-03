// Public live-catalogue endpoints. Reads come from the stored catalogue (never a live call to the
// government source per page load). Manual refresh is an ADMIN route (see admin/routes.js).
import { Router } from "express";
import { z } from "zod";
import { ApiError, ok } from "../../http.js";
import { limiter } from "../citizen/routes.js";
import { STATES } from "../../engine/fields.js";
import { publicScheme } from "../schemes/routes.js";
import { banks, countries, needs, bankChannel } from "../../services/discovery.js";

const countrySchema = z.enum(["IN", "GB", "UK"]).transform((v) => (v === "UK" ? "GB" : v));

const listQuery = z.strictObject({
  country: countrySchema.default("IN"),
  need: z.enum(Object.keys(needs)).optional(),
  bank: z.enum(banks.map((b) => b.id)).optional(),
  search: z.string().trim().max(100).optional(),
  level: z.enum(["CENTRAL", "STATE"]).optional(),
  state: z.string().regex(/^[A-Z]{2}$/).refine((s) => Boolean(STATES[s]), "Unknown state").optional(),
  category: z.string().regex(/^[a-z-]{2,30}$/).optional(),
  page: z.coerce.number().int().min(1).max(500).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(24),
  new: z.enum(["true", "false"]).optional(),
  all: z.enum(["true", "false"]).optional(),
});

const facetsQuery = z.strictObject({
  country: countrySchema.default("IN"),
});

export function catalogRoutes({ catalog, ukCatalog = null, store }) {
  const r = Router();
  r.get("/status", limiter(60_000, 60, false), async (req, res) => {
    const [inStatus, ukStatus] = await Promise.all([
      catalog.status(),
      ukCatalog ? ukCatalog.status() : Promise.resolve(null),
    ]);
    ok(res, { ...inStatus, ...(ukStatus ? { pilots: { GB: ukStatus } } : {}) });
  });
  r.get("/facets", limiter(60_000, 60, false), async (req, res) => {
    const q = facetsQuery.safeParse(req.query);
    if (!q.success) throw new ApiError(400, "VALIDATION_ERROR", "Invalid query");
    const country = q.data.country;
    ok(res, {
      ...(await catalog.facets({ country })),
      countries,
      banks: country === "IN" ? banks : [],
      needs: Object.keys(needs),
    });
  });
  r.get("/", limiter(60_000, 120, false), async (req, res) => {
    const q = listQuery.safeParse(req.query);
    if (!q.success) throw new ApiError(400, "VALIDATION_ERROR", "Invalid query");
    const { country, search, level, state, category, page, pageSize } = q.data;
    if (country === "GB" && (state || q.data.bank)) {
      throw new ApiError(400, "VALIDATION_ERROR", "State and Indian bank filters are not supported for the UK browse pilot");
    }
    const needCategories = needs[q.data.need];
    const result = await catalog.list({
      country,
      search,
      level,
      state,
      category,
      needCategories,
      page,
      pageSize,
      onlyNew: q.data.new === "true",
      includeAdministrative: q.data.all === "true",
    });
    // Curated schemes with verified rules are India-only; UK pilot remains browse-only.
    let verified = [];
    if (country === "IN" && page === 1) {
      const t = search?.toLowerCase();
      verified = (await store.activeSchemes())
        .filter((s) => !needCategories || s.categories.some((c) => needCategories.includes(c)))
        .filter((s) => (!t || `${s.name} ${s.description} ${s.ministry}`.toLowerCase().includes(t)) && (!state || !s.state || s.state === state) && (!level || s.level === level) && (!category || s.categories.includes(category)))
        .map((s) => ({ ...publicScheme(s), bankChannel: bankChannel(s, q.data.bank), eligibility: "VERIFIED_RULES", eligibilityNote: "Eligibility rules verified against the official source; personalised results are available." }));
    }
    ok(res, { ...result, country, browseOnly: country === "GB", verified, servedFrom: "DATABASE_CACHE" });
  });
  r.get("/:id", limiter(60_000, 120, false), async (req, res) => {
    const entry = await catalog.get(req.params.id);
    if (!entry) throw new ApiError(404, "NOT_FOUND", "Catalogue entry not found");
    ok(res, entry);
  });
  return r;
}
