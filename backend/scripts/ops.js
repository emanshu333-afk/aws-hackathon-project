// Operational CLI (development).
//   node --env-file=.env scripts/ops.js create-admin            (ADMIN_EMAIL, ADMIN_PASSWORD env vars)
//   node --env-file=.env scripts/ops.js seed                    sync curated schemes
//   node --env-file=.env scripts/ops.js verify                  live re-check of every cited quote
//   node --env-file=.env scripts/ops.js ingest [url ...]        run the AI ingestion pipeline
//   node --env-file=.env scripts/ops.js reevaluate [YYYY-MM-DD] daily re-evaluation (optional as-of date)
//   node --env-file=.env scripts/ops.js reencrypt [--dry-run]   re-encrypt all fields under the current key
import { settings } from "../src/config.js";
import { connect } from "../src/database.js";
import { buildServices } from "../src/app.js";
import { hashPassword } from "../src/modules/auth/credentials.js";
import { reencryptAll } from "../src/services/key-rotation.js";

const [cmd, ...args] = process.argv.slice(2);
const config = settings();
const db = connect(config.DATABASE_URL);
const svc = buildServices(db, config);
try {
  if (cmd === "create-admin") {
    const email = String(process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD ?? "";
    if (!email.includes("@") || password.length < 12) throw Error("Set ADMIN_EMAIL and ADMIN_PASSWORD (12+ chars) in the shell");
    const passwordHash = await hashPassword(password);
    const u = await db.user.upsert({ where: { email }, create: { email, name: "Administrator", role: "ADMIN", passwordHash }, update: { role: "ADMIN" } });
    console.log(`Admin ready: ${u.email} (existing passwords are not changed)`);
  } else if (cmd === "reencrypt") {
    console.log(JSON.stringify(await reencryptAll(db, svc.vault, { dryRun: args.includes("--dry-run") }), null, 2));
  } else if (cmd === "seed") {
    console.log(await svc.store.seedCurated());
  } else if (cmd === "verify") {
    await svc.store.seedCurated();
    const schemes = await svc.store.activeSchemes();
    const rows = [];
    for (const s of schemes) {
      const r = await svc.sources.checkFreshness(s, { force: true });
      const quotes = (r.sources ?? []).reduce((n, x) => n + (x.quotesChecked ?? 0), 0);
      rows.push({ scheme: s.id, status: r.status, quotesChecked: quotes, missing: r.missingQuotes?.length ?? 0, unreachable: (r.sources ?? []).filter((x) => !x.reachable).map((x) => x.error).join(",") });
    }
    console.table(rows);
  } else if (cmd === "ingest") {
    const r = await svc.ingestion.run({ trigger: "cli", urls: args.length ? args : undefined });
    console.log(JSON.stringify({ ...r, results: r.results?.map((x) => ({ url: x.url, outcome: x.outcome, schemeId: x.schemeId, confidence: x.confidence, error: x.error })) }, null, 2));
  } else if (cmd === "reevaluate") {
    const now = args[0] ? new Date(`${args[0]}T06:00:00Z`) : new Date();
    console.log(await svc.citizen.reevaluateAll({ now }));
  } else {
    console.log("Commands: create-admin | seed | verify | ingest [url...] | reevaluate [YYYY-MM-DD]");
  }
} finally {
  await db.$disconnect();
}
