// Run a multi-turn Saathi conversation in-process against the dev database (synthetic profile).
// Usage: node --env-file=.env scripts/saathi-probe.js '["Hi","pmay kaise apply karu","city"]' ['{"state":"TN"}']
// Set PROBE_AI=1 to allow live Gemini/Groq calls.
import { settings } from "../src/config.js"; import { connect } from "../src/database.js"; import { buildServices } from "../src/app.js";
const config = { ...settings(), AI_ENABLED: process.env.PROBE_AI === "1" };
const db = connect(config.DATABASE_URL);
const s = buildServices(db, config);
const turns = JSON.parse(process.argv[2]);
const profile = process.argv[3] ? JSON.parse(process.argv[3]) : {};
const history = [];
for (const msg of turns) {
  const r = await s.assistant.chat({ message: msg, language: "en", profile, history });
  console.log(`\n### ${msg} -> intent=${r.intent} mode=${r.mode} schemes=${r.schemesDiscussed.map(x=>x.id)} catalog=${(r.catalogMatches??[]).length} ${r.timings?.totalMs}ms`);
  console.log(r.answer);
  history.push({ role: "user", text: msg }, { role: "assistant", text: r.answer });
}
await db.$disconnect();
