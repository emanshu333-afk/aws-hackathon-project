// The frontend handoff API reference must list exactly the routes the backend mounts.
import fs from "node:fs";
import { describe, it, expect } from "vitest";
import { createApp } from "../src/app.js";

const config = {
  NODE_ENV: "development", DEMO_LAB_ENABLED: true, CORS_ORIGINS: ["http://localhost:5173"], SUPPORTED_LANGUAGES: ["en"], DEFAULT_LANGUAGE: "en",
  FIELD_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString("base64"), HASH_PEPPER: "p".repeat(32), JWT_SECRET: "j".repeat(32), UPLOAD_MAX_MB: 5,
  ALLOWED_SOURCE_DOMAINS: ["gov.in"], AI_MODEL_PRICING: {}, PAYMENTS_PROVIDER: "sandbox", FIELD_ENCRYPTION_KEYS_PREVIOUS: [],
};

function mountedRoutes() {
  const app = createApp({}, config);
  const out = new Set();
  (function collect(stack, base = "") {
    for (const l of stack) {
      if (l.route) for (const m of Object.keys(l.route.methods)) out.add(`${m.toUpperCase()} ${(base + l.route.path).replace(/\/$/, "").replace(/:(\w+)/g, "{$1}")}`);
      else if (l.handle?.stack) {
        const mount = ["/api/v1", "/auth", "/users", "/schemes", "/catalog", "/eligibility", "/billing", "/me/billing", "/me/family", "/me/household", "/me", "/admin", "/lab"].find((p) => l.matchers?.some((mm) => mm(p)?.path === p));
        collect(l.handle.stack, base + (mount ?? ""));
      }
    }
  })(app.router.stack);
  return [...out].filter((r) => r.includes(" /api/v1"));
}

describe("FRONTEND_HANDOFF/API.md", () => {
  it("documents every mounted /api/v1 route and nothing that does not exist", () => {
    const doc = fs.readFileSync(new URL("../../FRONTEND_HANDOFF/API.md", import.meta.url), "utf8");
    const documented = new Set([...doc.matchAll(/`(GET|POST|PUT|PATCH|DELETE) (\/api\/v1[^`?\s]*)/g)].map((m) => `${m[1]} ${m[2].replace(/\/$/, "")}`));
    const mounted = mountedRoutes();
    expect(mounted.filter((r) => !documented.has(r)), "mounted but undocumented").toEqual([]);
    expect([...documented].filter((r) => !mounted.includes(r)), "documented but not mounted").toEqual([]);
    expect(mounted.length).toBeGreaterThanOrEqual(100);
  });
  it("ships no secrets in the handoff folder", () => {
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(new URL(`${e.name}/`, dir)) : [new URL(e.name, dir)]));
    for (const f of walk(new URL("../../FRONTEND_HANDOFF/", import.meta.url)).filter((u) => !u.pathname.endsWith(".zip"))) {
      const text = fs.readFileSync(f, "utf8");
      expect(text, f.pathname).not.toMatch(/AIza[0-9A-Za-z_-]{20,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}|passwordHash"\s*:|FIELD_ENCRYPTION_KEY=\S|JWT_SECRET=\S|HASH_PEPPER=\S|postgres(ql)?:\/\/[^<\s]*:[^@<\s]+@/);
    }
  });
});
