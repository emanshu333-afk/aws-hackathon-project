// Adds the scheme-platform endpoints to docs/openapi.json (idempotent).
//   node scripts/build-openapi.js
import fs from "node:fs";

const file = new URL("../docs/openapi.json", import.meta.url);
const spec = JSON.parse(fs.readFileSync(file, "utf8"));
const B = "bearer", A = "admin", P = "public";
// [method, path, auth, tag, summary, example request body?]
const E = [
  ["get","/api/v1/schemes/{id}/comments",P,"Schemes","Read recent community comments"],
  ["post","/api/v1/schemes/{id}/comments",B,"Schemes","Post a community comment",{body:"Example comment"}],
  ["delete","/api/v1/schemes/{id}/comments/{commentId}",B,"Schemes","Delete your own comment"],
  ["get","/api/v1/auth/google/config",P,"Auth","Google sign-in availability and public OAuth client ID"],
  ["post","/api/v1/auth/google",P,"Auth","Exchange a Google ID token for a FairShare session; requires allowed Origin and X-Requested-With",{credential:"<google-id-token>"}],
  ["get","/api/v1",P,"Meta","API entry point: name, version, health/readiness/meta links; docs links in development; System Lab link only in demo mode"],
  // Conflict engine, portfolio, family and notifications
  ["get","/api/v1/me/conflicts",B,"Conflicts","Documented pairwise compatibility, enrolment-derived conflicts (confirmed/potential, cited), prerequisites and profile contradictions"],
  ["get","/api/v1/me/portfolio",B,"Portfolio","Benefit portfolio: held/applied/potential schemes, benefit types, next actions, totals by status (ranges where combinability is unknown). Optimizer recommendation requires Plus"],
  ["post","/api/v1/me/portfolio/compare",B,"Portfolio","Compare 2 or more schemes against current/pre-existing schemes using deterministic rules and Gemini explanation",{schemeIds:["pmmy","pm_vishwakarma"],language:"en"}],
  ["get","/api/v1/me/portfolio/report",B,"Portfolio","Plus: download a Markdown benefit report (no profile facts or names). 402 PLUS_REQUIRED on Free"],
  ["get","/api/v1/me/family",B,"Family","Household members (summaries) and the plan's member limit"],
  ["post","/api/v1/me/family",B,"Family","Add a member with consent (guardianConfirmed for minors, memberConsented for adults). 402 PLAN_LIMIT when over the plan limit",{relationship:"PARENT",displayName:"Mother",facts:{dateOfBirth:"1956-04-02",gender:"female",isBpl:true},enrolments:[{schemeId:"pmsby",status:"ENROLLED"}],inheritHousehold:true,consent:{memberConsented:true}}],
  ["get","/api/v1/me/family/{id}",B,"Family","One member's decrypted details"],
  ["patch","/api/v1/me/family/{id}",B,"Family","Update a member (null clears a fact). Minors accept only child-relevant fields",{facts:{isBpl:true}}],
  ["delete","/api/v1/me/family/{id}",B,"Family","Delete a member and all their data"],
  ["get","/api/v1/me/family/{id}/eligibility",B,"Family","Eligibility for this member using only their facts (+ listed inherited household facts)"],
  ["get","/api/v1/me/family/{id}/conflicts",B,"Family","Conflicts for this member including other household members' enrolments"],
  ["get","/api/v1/me/family/{id}/portfolio",B,"Family","Portfolio for this member"],
  ["get","/api/v1/me/household/plan",B,"Family","Plus: per-person portfolios for the whole household (never merged into one total). 402 PLUS_REQUIRED on Free"],
  ["get","/api/v1/me/notifications/unread-count",B,"Notifications","Unread notification count for badges"],
  ["get","/api/v1/me/notification-preferences",B,"Notifications","Notification types, enabled state and daily cap"],
  ["put","/api/v1/me/notification-preferences",B,"Notifications","Disable notification types (transactional types cannot be disabled)",{disabledTypes:["APPLICATION_REMINDER"]}],
  // Freemium billing (sandbox provider)
  ["get","/api/v1/billing/plans",P,"Billing","Plans, entitlements, always-free features and pricing note"],
  ["post","/api/v1/billing/webhooks/{provider}",P,"Billing","Payment provider webhook. Requires X-FairShare-Signature = hex HMAC-SHA256 of the raw body; idempotent by event id",{id:"sbx_evt_0001abcd",type:"payment.succeeded",data:{orderId:"00000000-0000-0000-0000-000000000000"}}],
  ["get","/api/v1/me/billing",B,"Billing","Current plan, entitlements, subscription state, today's usage and plans"],
  ["get","/api/v1/me/billing/usage",B,"Billing","Remaining AI explanations today (verified answers are unlimited)"],
  ["get","/api/v1/me/billing/history",B,"Billing","Payment orders (latest 50)"],
  ["post","/api/v1/me/billing/checkout",B,"Billing","Create a PENDING payment order (idempotent per idempotencyKey). Does not activate anything",{planId:"plus",idempotencyKey:"checkout-2026-11-28-a1"}],
  ["post","/api/v1/me/billing/cancel",B,"Billing","Stop renewal; Plus stays active until the paid period ends"],
  ["post","/api/v1/me/billing/resume",B,"Billing","Undo a cancellation before the period ends"],
  ["post","/api/v1/me/billing/sandbox/orders/{id}/complete",B,"Billing","SANDBOX ONLY (refused in production): simulate the provider webhook for your order",{outcome:"success"}],
  // Admin economics & operations
  ["get","/api/v1/admin/economics",A,"Admin","AI requests by feature/outcome/plan, tokens, estimated cost (configured prices only), cache hits, deterministic answers, rate limits, retries (query: days)"],
  ["post","/api/v1/admin/economics/unit",A,"Admin","Unit economics from explicit, labelled assumptions; INCOMPLETE when AI cost is unknown",{conversionRatePct:3,aiCostPerRequestInr:0.05}],
  ["post","/api/v1/admin/users/{id}/subscription",A,"Admin","Grant a plan for testing without payment (audit-logged)",{planId:"plus",days:7,reason:"Judge demo account"}],
  ["post","/api/v1/admin/notifications/run-reminders",A,"Admin","Run deadline/document/application reminders and subscription expiry now (asOf outside production)",{asOf:"2026-12-01"}],
  // Live government catalogue (data.gov.in OGD registers) — browsable, never used for eligibility
  ["get","/api/v1/catalog",P,"Catalog","Discovered schemes from official registers (query: search, level, state, category, page, pageSize, new, all). Includes verified[] curated schemes on page 1"],
  ["get","/api/v1/catalog/status",P,"Catalog","Last successful sync, last attempt, refreshing flag, cache source, counts, per-register status and unconnected sources"],
  ["get","/api/v1/catalog/facets",P,"Catalog","Counts by level, state and inferred category"],
  ["get","/api/v1/catalog/{id}",P,"Catalog","One discovered catalogue entry (eligibility verification pending unless linked to verified rules)"],
  ["post","/api/v1/admin/catalog/sync",A,"Admin","Authorised manual catalogue refresh (background unless wait=true; audit-logged)",{force:false,wait:false}],
  ["post","/api/v1/admin/links/audit",A,"Admin","Live audit of every curated application/source URL through the SSRF-safe official-domain fetcher"],
  ["post","/api/v1/admin/documents/cleanup-expired",A,"Admin","Delete expired pending document extractions and orphaned private temp files"],
  ["post","/api/v1/tools/scam-check",P,"Tools","Local claim and URL analysis. No raw message retention or external lookup.",{message:"PMSBY: annual premium ₹20",language:"en"}],
  ["get","/api/v1/me/pathfinder",B,"Documents","Hypothetical plan with default constraints"],
  ["post","/api/v1/me/pathfinder",B,"Documents","Compare feasible document acquisition plans",{budgetInr:100,allowUnknownCostWithBudget:false}],
  ["post","/api/v1/me/eligibility/{schemeId}/receipt",B,"Eligibility","Issue an owner-scoped decision receipt",{includeAnswers:false}],
  ["get","/api/v1/me/receipts",B,"Eligibility","Latest 50 receipt summaries"],
  ["get","/api/v1/me/receipts/{id}",B,"Eligibility","Recompute recorded rule version with current facts"],
  ["get","/api/v1/me/onboarding",B,"Assistant","First-login state and offline tour (query: lang)"],
  ...["complete","skip","restart"].map(action=>["post","/api/v1/me/onboarding/"+action,B,"Assistant","Update onboarding state and return tour",{language:"pa"}]),
  ["get","/api/v1/me/documents/discrepancies",B,"Documents","Potential differences between confirmed documents and profile"],
  ["get","/api/v1/admin/human-review-queue",A,"Admin","Evidence checklist and conditions awaiting human review"],
  ["get","/api/v1/admin/source-review-tasks",A,"Admin","Changed sources awaiting review"],
  ["post","/api/v1/admin/rule-versions/{id}/human-verify",A,"Admin","Explicit human sign-off after evidence review",{notes:"Record what you independently checked"}],
  ["get", "/api/v1/meta", P, "Meta", "Languages, feature flags, integration status, profile field catalog, states"],
  ["get", "/api/v1/schemes", P, "Schemes", "List approved schemes (query: category, search)"],
  ["get", "/api/v1/schemes/{id}", P, "Schemes", "Scheme detail: rules with citations, documents, procedure, compatibility, verification"],
  ["post", "/api/v1/schemes/{id}/freshness", P, "Schemes", "Re-check the live official page (cached; never overwrites rules)"],
  ["get", "/api/v1/schemes/{id}/open-data", P, "Schemes", "Related official datasets from data.gov.in (cached)"],
  ["post", "/api/v1/eligibility/check", P, "Eligibility", "Anonymous check for someone else; nothing stored; ineligible schemes hidden", { facts: { dateOfBirth: "1958-03-01", isBpl: true } }],
  ["get", "/api/v1/me/profile", B, "Profile", "Decrypted profile facts + field catalog"],
  ["patch", "/api/v1/me/profile", B, "Profile", "Merge facts (null clears); re-evaluates; returns newlyEligible + popup flag", { facts: { dateOfBirth: "1994-05-10", gender: "female", hasBankAccount: true }, language: "hi", onboardingCompleted: true, phone: "9876543210" }],
  ["put", "/api/v1/me/profile", B, "Profile", "Replace all facts", { facts: { state: "UP" } }],
  ["delete", "/api/v1/me/profile", B, "Profile", "Delete all citizen data (profile, documents, applications, notifications)"],
  ["get", "/api/v1/me/profile/questions", B, "Profile", "Next questions ranked by how many schemes they would decide"],
  ["get", "/api/v1/me/dashboard", B, "Dashboard", "Eligible (ranked), needs-info, correctable, coming soon, recently unlocked, saved, applications, top actions"],
  ["get", "/api/v1/me/eligibility", B, "Eligibility", "Status for every approved scheme"],
  ["get", "/api/v1/me/eligibility/{schemeId}", B, "Eligibility", "Rule-by-rule explanation with citations and document readiness"],
  ["post", "/api/v1/me/eligibility/{schemeId}/simulate", B, "Eligibility", "Hypothetical evaluation; only correctable facts (422 NOT_CORRECTABLE otherwise)", { changes: { hasBankAccount: true, documents: ["bank_account_details"] } }],
  ["get", "/api/v1/me/barriers", B, "Barriers", "Prioritised action plan, shared blockers, counterfactual unlocks, questions"],
  ["get", "/api/v1/me/compatibility", B, "Compatibility", "Pairwise COMPATIBLE/CONFLICTING/CONDITIONAL/UNKNOWN + recommended combination (query: schemes=a,b,c)"],
  ["get", "/api/v1/me/saved", B, "Saved", "Saved schemes"],
  ["put", "/api/v1/me/saved/{schemeId}", B, "Saved", "Save a scheme"],
  ["delete", "/api/v1/me/saved/{schemeId}", B, "Saved", "Unsave a scheme"],
  ["get", "/api/v1/me/applications", B, "Applications", "Tracked applications"],
  ["post", "/api/v1/me/applications", B, "Applications", "Track an application", { schemeId: "pmuy", status: "PLANNING", notes: "Visit distributor on Monday" }],
  ["patch", "/api/v1/me/applications/{id}", B, "Applications", "Update status/notes", { status: "SUBMITTED" }],
  ["get", "/api/v1/me/notifications", B, "Notifications", "Latest 50 notifications"],
  ["get", "/api/v1/me/notifications/popup", B, "Notifications", "Unread NEWLY_ELIGIBLE items for the popup"],
  ["post", "/api/v1/me/notifications/{id}/read", B, "Notifications", "Mark one read"],
  ["post", "/api/v1/me/notifications/read-all", B, "Notifications", "Mark all read"],
  ["get", "/api/v1/me/documents", B, "Documents", "Held documents, confirmed uploads and document catalog"],
  ["get", "/api/v1/me/documents/checklist", B, "Documents", "Required documents across relevant schemes with alternatives and how to get them"],
  ["post", "/api/v1/me/documents/declare", B, "Documents", "Self-declare holding a document", { docType: "ration_card", held: true }],
  ["post", "/api/v1/me/documents/upload", B, "Documents", "multipart/form-data: file (PDF/JPEG/PNG), consentToAi=true|false, storeFile=true|false, docType?"],
  ["get", "/api/v1/me/documents/{docType}/view", B, "Documents", "Get a short-lived signed view URL (or honest unavailable reason) for an uploaded document"],
  ["get", "/api/v1/me/documents/{docType}/file", B, "Documents", "Stream decrypted private document bytes for an authenticated owner"],
  ["get", "/api/v1/documents/content/{docType}", P, "Documents", "Stream private document bytes using a short-lived HMAC signed view token"],
  ["delete", "/api/v1/me/documents/{docType}", B, "Documents", "Delete a stored document record and private file while keeping unrelated profile facts"],
  ["post", "/api/v1/me/documents/extractions/{id}/confirm", B, "Documents", "Confirm extracted values; store document; apply chosen fields", { applyFields: ["annualFamilyIncome"] }],
  ["delete", "/api/v1/me/documents/extractions/{id}", B, "Documents", "Discard a pending extraction"],
  ["post", "/api/v1/me/assistant/chat", B, "Assistant", "Grounded multilingual assistant", { message: "How do I apply for Ujjwala?", language: "hi", history: [] }],
  ["get", "/api/v1/me/assistant/tour", B, "Assistant", "Onboarding tour steps (query: lang)"],
  ["post", "/api/v1/me/translate", B, "Assistant", "Translate UI strings", { texts: ["Eligible schemes"], language: "hi" }],
  ["get", "/api/v1/admin/review-queue", A, "Admin", "Rule versions pending review"],
  ["get", "/api/v1/admin/rule-versions/{id}", A, "Admin", "Version detail with quote check against latest source snapshot"],
  ["post", "/api/v1/admin/rule-versions/{id}/approve", A, "Admin", "Approve and activate", { notes: "Verified against source" }],
  ["post", "/api/v1/admin/rule-versions/{id}/reject", A, "Admin", "Reject", { notes: "Incomplete" }],
  ["get", "/api/v1/admin/schemes", A, "Admin", "All schemes incl. unapproved"],
  ["get", "/api/v1/admin/schemes/{id}/versions", A, "Admin", "Rule version history"],
  ["post", "/api/v1/admin/ingestion/run", A, "Admin", "Start ingestion (202); optional official URLs", { urls: ["https://www.pmuy.gov.in/faq.html"] }],
  ["get", "/api/v1/admin/ingestion/runs", A, "Admin", "Recent ingestion runs"],
  ["post", "/api/v1/admin/reevaluate", A, "Admin", "Re-evaluate all citizens (asOf only outside production)", { asOf: "2026-11-29" }],
  ["get", "/api/v1/admin/health", A, "Admin", "AI / data.gov.in / translation status and queue size"],
  ["get", "/api/v1/admin/audit-log", A, "Admin", "Recent audit entries"],
];
const errorRef = { description: "Error", content: { "application/json": { schema: { type: "object", properties: { success: { const: false }, message: { type: "string" }, code: { type: "string" }, errors: { type: "array" }, requestId: { type: "string" } } } } } };
for (const [method, path, auth, tag, summary, example] of E) {
  const params = [...path.matchAll(/\{(\w+)\}/g)].map((m) => ({ name: m[1], in: "path", required: true, schema: { type: "string" } }));
  const op = {
    tags: [tag], summary, operationId: `${method}_${path.replace(/[^a-z0-9]+/gi, "_")}`,
    ...(params.length ? { parameters: params } : {}),
    ...(auth !== P ? { security: [{ bearer: [] }] } : {}),
    ...(example ? { requestBody: { required: true, content: { "application/json": { example } } } } : {}),
    responses: {
      200: { description: "Success envelope {success:true,message,data}", content: { "application/json": { schema: { type: "object", properties: { success: { const: true }, message: { type: "string" }, data: {} } } } } },
      400: errorRef, ...(auth !== P ? { 401: errorRef } : {}), ...(auth === A ? { 403: errorRef } : {}), 404: errorRef, 429: errorRef,
    },
  };
  if (path.includes("/upload")) op.requestBody = { required: true, content: { "multipart/form-data": { schema: { type: "object", properties: { file: { type: "string", format: "binary" }, consentToAi: { type: "string", enum: ["true", "false"] }, docType: { type: "string" } }, required: ["file"] } } } };
  if(path.endsWith("/receipt") || path.endsWith("/ingestion/run")){
    const status=path.endsWith("/receipt")?201:202;op.responses[status]=op.responses[200];delete op.responses[200];
  }
  if(path.endsWith("/human-verify")||path.endsWith("/simulate"))op.responses[422]=errorRef;
  if(path.endsWith("/scam-check")){
    op.requestBody.content["application/json"].schema={type:"object",additionalProperties:false,required:["message"],properties:{message:{type:"string",minLength:1,maxLength:4000},language:{enum:["en","hi","pa"]},schemeId:{type:"string",pattern:"^[a-z0-9_]{2,60}$"}}};
    op.responses[200].content["application/json"].schema.properties.data={type:"object",required:["result","schemeMatch","claims","links","riskIndicators","matchedSchemes","safeActions","ruleVersion","coverage","lastVerifiedAt","stored"],properties:{result:{enum:["CONTRADICTED","SUSPICIOUS","UNVERIFIED","CHECKED_CLAIMS_SUPPORTED"]},schemeMatch:{enum:["MATCHED","MULTIPLE_OR_AMBIGUOUS","UNVERIFIED_SCHEME"]},stored:{const:false},...Object.fromEntries(["claims","links","matchedSchemes"].map(k=>[k,{type:"array",items:{type:"object"}}])),...Object.fromEntries(["riskIndicators","safeActions"].map(k=>[k,{type:"array",items:{type:"string"}}])),ruleVersion:{type:"string"},coverage:{type:"string"},lastVerifiedAt:{type:["string","null"]}}};
  }
  spec.paths[path] = { ...(spec.paths[path] ?? {}), [method]: op };
}
spec.info.title = "Fairshare API — Intelligent Government Scheme Discovery";
spec.info.description = "Deterministic, source-backed eligibility engine. AI explains and extracts; it never decides eligibility. See API.md for full examples.";
fs.writeFileSync(file, JSON.stringify(spec, null, 2) + "\n");
console.log(`OpenAPI now documents ${Object.keys(spec.paths).length} paths.`);
