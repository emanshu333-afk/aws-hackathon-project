// Exercise the current UI against the local catalogue with one disposable citizen.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

import { chromium } from "playwright-core";
import { settings } from "../src/config.js";
import { connect } from "../src/database.js";
import { createApp } from "../src/app.js";

function makePdf(text, extra = "") {
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R " + extra + ">>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 400] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    null,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  const stream = `BT /F1 12 Tf 20 300 Td (${text.replace(/[()\\]/g, "")}) Tj ET`;
  objs[3] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  let out = "%PDF-1.4\n";
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, "latin1");
}

const config = settings();
assert.ok(!config.IS_PRODUCTION && config.NODE_ENV !== "production" && ["localhost","127.0.0.1","[::1]"].includes(new URL(config.DATABASE_URL).hostname));
const db = connect(config.DATABASE_URL);
const origins = [];
const app = createApp(db, { ...config, CORS_ORIGINS: origins, AI_ENABLED: false, INGEST_ENABLED: false, GOVERNMENT_API_ENABLED: false });
const api = app.listen(0, "127.0.0.1");
const email = randomUUID() + "@example.test";
const password = randomUUID() + "Aa1!";
let vite, browser;
try {
  await once(api, "listening");
  const base = "http://127.0.0.1:" + api.address().port;
  const root = fileURLToPath(new URL("../../frontend/",import.meta.url));
  const requireFrontend = createRequire(new URL("../../frontend/package.json",import.meta.url));
  const { createServer } = await import(pathToFileURL(requireFrontend.resolve("vite")).href);
  vite = await createServer({ root, define: { "import.meta.env.VITE_API_ORIGIN": JSON.stringify(base) }, server: { host: "127.0.0.1", port: 0 }, logLevel:"error" });
  await vite.listen();
  const ui = vite.resolvedUrls.local[0].replace(/\/$/,"");
  origins.push(ui);
  browser = await chromium.launch({channel: process.platform === "win32" ? "chrome" : undefined,headless:true});
  const errors = [];
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  const benefitDialog = page.locator('dialog[open][aria-labelledby="newly-eligible-heading"]');
  await page.addLocatorHandler(benefitDialog, () => benefitDialog.locator(".btn-ghost").click());
  page.on("response", response => { if (response.status() >= 400 && response.url().includes("/notifications")) console.log("Alert request", response.request().method(),response.status()); });
  page.on("pageerror", e => errors.push(e.name));
  const auth = async (tab) => {
    await page.goto(ui + "/#screen=signin", { waitUntil: "domcontentloaded" });
    if(tab==="register") {
      await page.getByRole("tab",{name:/create account/i}).click();
      await page.locator("#auth-name").fill("Release Test");
    }
    await page.locator("#auth-identifier").fill(email);
    await page.locator("#auth-passcode").fill(password);
    const [r] = await Promise.all([page.waitForResponse(r => r.url().endsWith("/auth/"+tab) && r.request().method()==="POST"),page.locator("form button[type=submit]").click()]);
    assert.ok(r.ok(),tab+" returned "+r.status());
    await page.waitForURL(url => !url.hash.includes("signin"));
  };
  await auth("register");
  console.log("PASS browser registration");
  const user = await db.user.findUniqueOrThrow({where:{email},select:{id:true}});
  await app.locals.services.citizen.saveProfile(user.id,{hasBankAccount:true,state:"TN",gender:"male"},{onboardingCompleted:true});
  await page.context().clearCookies();
  await page.goto(ui, { waitUntil: "domcontentloaded" }); await page.evaluate(()=>{localStorage.clear();sessionStorage.clear()});
  await page.reload();
  await auth("login");
  console.log("PASS browser login");
  const visit = async (hash) => { await page.goto(ui+"/#"+hash, { waitUntil: "domcontentloaded" }); };
  await visit("route=lookup");
  const search = page.locator(".fs-catalog-panel input[type=search], input[placeholder*='earch' i]").last();
  await search.fill("National Means");
  const scholarship = page.locator(".fs-catalog-card").filter({hasText:/National Means cum Merit/i}).first();
  await scholarship.waitFor();
  const notice=scholarship.getByRole("link",{name:/closing notice/i});
  assert.match(await notice.getAttribute("href"),/2330936/);
  console.log("PASS live catalogue search and scheme-specific closing notice");
  await visit("scheme=pmmy&tab=need");
  await page.getByText("Document requirements unverified",{exact:true}).first().waitFor();
  await visit("route=documents");
  const file = page.getByLabel(/^Upload Age proof/);
  await file.setInputFiles({name:"synthetic.pdf",mimeType:"application/pdf",buffer:makePdf("School leaving certificate - Age proof - Date of Birth 01/01/1990")});
  await page.getByRole("checkbox",{name:/dateOfBirth/}).check();
  assert.equal(await db.userDocument.count({where:{userId:user.id}}),0);
  const [dashboard] = await Promise.all([page.waitForResponse(r=>r.url().endsWith("/me/dashboard") && r.ok()),page.getByRole("button",{name:/Confirm document and selected changes/}).click()]);
  const groups=(await dashboard.json()).data;
  assert.ok([...groups.eligible,...groups.eligibleToConfirm].some(s=>s.id==="pmsby"),"PMSBY eligibility recalculated after confirmation");
  assert.equal(await db.userDocument.count({where:{userId:user.id}}),1);
  console.log("PASS unknown checklist, upload, explicit confirmation and eligibility update");
  await page.getByRole("row").filter({ hasText: "Age proof" }).getByRole("button", { name: "View", exact: true }).click();
  await page.getByRole("dialog", { name: /^View Age proof/ }).waitFor();
  await page.getByRole("button", { name: "Close document preview" }).click();
  console.log("PASS private document preview");
  await visit("route=lookup");
  await page.locator("#lookup-group-matched").waitFor();
  const titles=await page.locator(".lookup-group-title").allTextContents();
  assert.match(titles[0],/Matched to your profile/);
  assert.ok(titles.some(text=>/Not eligible right now/.test(text)));
  await page.getByText("Explore this scheme — eligibility assessment unavailable.",{exact:true}).first().waitFor();
  await visit("scheme=pmuy&tab=apply");
  await page.locator('a[href*="pmuy.gov.in/ujjwala2.html"]').first().waitFor();
  console.log("PASS ordered eligibility sections and scheme-specific application link");
  await app.locals.services.notifications.send({userId:user.id,type:"CATALOG_DISCOVERY",title:"Release test discovery",body:"Synthetic catalogue alert",dedupeKey:"release-citizen"});
  await visit("route=notifications");
  const alert=page.getByText("Release test discovery",{exact:true}); await alert.waitFor();
  const before=await db.notification.count({where:{userId:user.id,readAt:null}});
  const row=page.getByRole("listitem").filter({hasText:"Release test discovery"});
  await row.getByRole("button",{name:"Mark as read"}).click();
  await row.getByRole("button",{name:"Mark as read"}).waitFor({state:"hidden"});
  assert.ok(await db.notification.count({where:{userId:user.id,readAt:null}}) < before);
  console.log("PASS live alert and unread count");
  await page.locator(".saathi-fab").click();
  await page.locator("#saathi-chat-input").fill("Hi");
  const [reply]=await Promise.all([page.waitForResponse(r=>r.url().endsWith("/assistant/chat")&&r.ok()),page.getByLabel("Send question to Saathi").click()]);
  const chat=(await reply.json()).data;
  assert.match(chat.answer,/hello|hi|Saathi/i);
  assert.equal(chat.quota.cost,0.5);
  await page.getByText(/0\.5 credit charged/i).first().waitFor();
  assert.deepEqual(errors,[]);
  console.log("PASS Saathi response, fractional credit display and no browser exceptions");
  await page.getByRole("button", { name: "Close Saathi", exact: true }).click();
  await visit("route=documents");
  await page.getByRole("button", { name: /^Delete Age proof/ }).click();
  await page.getByText(/^Removed .* and updated document readiness/).waitFor();
  assert.equal(await db.userDocument.count({where:{userId:user.id}}),0);
  console.log("PASS document deletion and readiness refresh");
} finally {
  await browser?.close();
  await vite?.close();
  await new Promise(resolve=>api.close(resolve));
  const cleanupUser = await db.user.findUnique({where:{email},select:{id:true}});
  if (cleanupUser) {
    const docs = await db.userDocument.findMany({where:{userId:cleanupUser.id},select:{docType:true}});
    for (const doc of docs) await app.locals.services.documents.removeDocument(cleanupUser.id,doc.docType);
  }
  await db.user.deleteMany({where:{email}});
  await db.$disconnect();
}
