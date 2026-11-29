// Read-only export of public rule proposals for the human reviewers.
import { writeFile } from "node:fs/promises";
import { settings } from "../src/config.js";
import { connect } from "../src/database.js";
import { humanReviewItems, describeCondition } from "../src/services/review-queue.js";
import { ENRICHMENT_TARGETS } from "../src/data/enrichment-targets.js";

// Notes below apply only to the listed versions inspected for the November release.
const inspected = {
  "pmuy:2": "Hold. The rules omit the deprivation declaration and household category pathways. Compare with the active LPG rule tree.",
  "nfbs:4": "Recommend rejection. The proposal mixes widowhood, disability and old-age pension conditions from adjacent NSAP schemes with the family benefit. Check the deceased breadwinner and surviving household separately.",
  "nfbs:5": "Recommend rejection for the same cross-scheme mixture as version 4. Neither version is an independent corroborating source.",
  "pmay_g:3": "Hold. Check the permanent wait list, Gram Sabha verification and boundary changes. BPL alone cannot establish selection.",
  "pmay_g:4": "Hold. Compare with version 3 and the approved tree. The same guideline and missing selection steps recur.",
  "pb_acid_attack_assistance:3": "Recommend rejection. The extracted conditions describe a girl-child scheme on a shared state page. They cannot establish acid attack assistance. The independent Punjab evidence gate also applies.",
  "janani_suraksha_yojana:1": "Hold. Pregnancy alone cannot establish qualification. Check delivery location and the different state, poverty and caste pathways.",
  "pm_jay": "Check only the senior-citizen expansion. Age 70 cannot be used as a minimum age for every PM-JAY pathway.",
  "pm_sym": "Hold. The notice measures the individual worker’s monthly income. An annual family income field cannot establish that condition. Check unorganised work and EPFO, ESIC, NPS and pension exclusions.",
  "nmmss": "Hold. Distinguish parental income from household income. Check school type, examination, marks, SC/ST relaxation and renewal. Officer verification dates are separate from student submission.",
  "pm_internship": "Hold. Separate the pilot’s expanded student pathway and NOC requirement from other youth pathways. Verify the current round.",
  "pmfby": "Hold. Farmer occupation alone cannot establish cover. Check notified area, crop, season, tenure and the state enrolment window.",
  "pm_kusum": "Hold. The 2022 FAQ describes several components with different applicants. Check current component guidelines and the state implementing agency. Project completion dates do not establish new intake.",
  "eshram": "Hold. Separate portal registration from entitlements in linked schemes. Check worker status, tax and statutory coverage exclusions.",
  "soil_health_card": "Check district annual action plan coverage and the testing process with the agriculture office.",
};
const db = connect(settings().DATABASE_URL);
const tidy = value => String(value ?? "").replace(/[\r\n]+/g," ").replace(/[<>]/g,"").trim();
function expression(n) {
  if (n.not) return "NOT (" + expression(n.not) + ")";
  if (n.all || n.any) return "(" + (n.all ?? n.any).map(expression).join(n.all ? " AND " : " OR ") + ")";
  return describeCondition(n);
}
try {
  const items=(await humanReviewItems(db)).filter(v=>v.origin==="AI_EXTRACTED" && v.status==="PENDING_REVIEW");
  const lines=["# FairShare pending proposal checklist","","Snapshot for Emanshu and Sparsh. Every listed version is pending. Recommendations are advisory.","",
    "1. Sign in as an administrator. Open the version detail at `GET /api/v1/admin/rule-versions/{versionId}` and compare its latest snapshot checks with the official page.",
    "2. Check each quotation, the person or household it refers to, units, dates, AND/OR grouping, omitted exceptions and the current approved version.",
    "3. Record the decision and unresolved issues. Use the existing approve or reject endpoint only after a human decision. Record human verification separately after checking the approved version. Leave uncertain versions pending.",""];
  for(const v of items) {
    const src = v.conditions[0]?.sourceUrl;
    const target = ENRICHMENT_TARGETS.find(t=>t.sources.includes(src));
    lines.push("## "+tidy(v.schemeName)+" · version "+v.version,"","Version ID `"+v.versionId+"`","","**Recommendation.** "+(inspected[v.schemeId+":"+v.version] ?? (v.version===1 ? inspected[target?.key] : null) ?? "Hold for manual assessment."),"","**Application availability.** "+(target?.route?.note ?? "No current intake window established for this proposal."),"","**Proposed logic**","`"+tidy(expression(v.ruleTree))+"`","");
    for(const c of v.conditions)lines.push("- "+tidy(c.plainLanguage)+" — “"+tidy(c.officialPassage)+"” [Official source]("+c.sourceUrl+")");
    lines.push("","**Conditions and differences to resolve**","");
    for(const q of [...v.openQuestions,...v.missingConditions,...v.droppedConditions.map(d=>d.reason+" "+(d.label??"")), ...(v.differencesFromActive?.removed??[]).map(t=>"Removed from the active rule tree: "+t), ...(v.differencesFromActive?.added??[]).map(t=>"Added to the active rule tree: "+t)])lines.push("- "+tidy(q));
    lines.push("");
  }
  await writeFile(new URL("../../PENDING_SCHEME_REVIEW.md",import.meta.url),lines.join("\n"));
  console.log(items.length+" pending versions across "+new Set(items.map(v=>v.schemeId)).size+" schemes");
} finally {await db.$disconnect();}
