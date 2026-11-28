// Refresh the generated parts of FRONTEND_HANDOFF/ and package it as a ZIP.
//   node scripts/build-handoff.js
// - copies docs/openapi.json and the System Lab console (reference client)
// - generates a Postman collection from the OpenAPI spec (variables only, no secrets)
// - writes FRONTEND_HANDOFF.zip at the repository root (git-ignored)
import fs from "node:fs";
import { execFileSync } from "node:child_process";

const repo = new URL("../../", import.meta.url);
const out = new URL("FRONTEND_HANDOFF/", repo);
const copy = (from, to) => { fs.mkdirSync(new URL(".", to), { recursive: true }); fs.copyFileSync(from, to); };

copy(new URL("backend/docs/openapi.json", repo), new URL("openapi/openapi.json", out));
for (const f of ["index.html", "app.js", "styles.css"]) copy(new URL(`backend/public/lab/${f}`, repo), new URL(`lab-console-reference/${f}`, out));

const spec = JSON.parse(fs.readFileSync(new URL("backend/docs/openapi.json", repo), "utf8"));
const folders = new Map();
for (const [path, ops] of Object.entries(spec.paths))
  for (const [method, op] of Object.entries(ops)) {
    const tag = op.tags?.[0] ?? "Other";
    const body = op.requestBody?.content?.["application/json"]?.example;
    const segments = path.replace(/^\//, "").split("/").map((s) => s.replace(/^\{(\w+)\}$/, ":$1"));
    const item = {
      name: `${method.toUpperCase()} ${path}`,
      request: {
        method: method.toUpperCase(),
        header: [{ key: "X-Requested-With", value: "tech4society" }, ...(body ? [{ key: "Content-Type", value: "application/json" }] : [])],
        ...(op.security ? { auth: { type: "bearer", bearer: [{ key: "token", value: "{{accessToken}}", type: "string" }] } } : { auth: { type: "noauth" } }),
        url: { raw: `{{baseUrl}}/${segments.join("/")}`, host: ["{{baseUrl}}"], path: segments, variable: segments.filter((s) => s.startsWith(":")).map((s) => ({ key: s.slice(1), value: "" })) },
        ...(body ? { body: { mode: "raw", raw: JSON.stringify(body, null, 2) } } : {}),
        description: op.summary,
      },
    };
    if (!folders.has(tag)) folders.set(tag, []);
    folders.get(tag).push(item);
  }
const collection = {
  info: { name: "FairShare API (local)", schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json", description: "Generated from backend/docs/openapi.json. Set accessToken from the login response. Synthetic data only." },
  variable: [{ key: "baseUrl", value: "http://localhost:5000" }, { key: "accessToken", value: "" }],
  item: [...folders].map(([name, item]) => ({ name, item })),
};
fs.mkdirSync(new URL("postman/", out), { recursive: true });
fs.writeFileSync(new URL("postman/FairShare.postman_collection.json", out), JSON.stringify(collection, null, 2) + "\n");

const zip = new URL("FRONTEND_HANDOFF.zip", repo);
if (fs.existsSync(zip)) fs.rmSync(zip);
const src = decodeURIComponent(out.pathname).replace(/^\/([A-Za-z]:)/, "$1");
const dst = decodeURIComponent(zip.pathname).replace(/^\/([A-Za-z]:)/, "$1");
if (process.platform === "win32") execFileSync("powershell.exe", ["-NoProfile", "-Command", `Compress-Archive -Path '${src}' -DestinationPath '${dst}' -Force`], { stdio: "inherit" });
else execFileSync("zip", ["-qr", dst, "FRONTEND_HANDOFF"], { cwd: decodeURIComponent(repo.pathname), stdio: "inherit" });
console.log(`Postman requests: ${[...folders.values()].reduce((s, f) => s + f.length, 0)}; ZIP: ${dst}`);
