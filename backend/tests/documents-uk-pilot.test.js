// Tests for Priority 1 (document validation & empty checklists), Priority 2 (private encrypted
// storage, signed preview, View/Replace/Delete, IDOR & expiry, S3 adapter), and Priority 3
// (UK GOV.UK browse-only pilot & India compatibility).
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { connect } from "../src/database.js";
import { settings } from "../src/config.js";
import { assertTestDatabase } from "../scripts/test-db.js";
import { documentReadiness } from "../src/engine/eligibility.js";
import { makeDocumentStorage, presignS3GetUrl } from "../src/lib/document-storage.js";
import { makeUkCatalogService } from "../src/services/uk-catalog.js";
import { detectNonSlotDocument } from "../src/services/documents.js";

function makePdf(text) {
  const safe = text.replace(/[()\\]/g, " ");
  let out = "%PDF-1.4\n";
  const objs = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
    "3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 612 792] /Contents 5 0 R >> endobj\n",
    "4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
    `5 0 obj << /Length ${safe.length + 34} >> stream\nBT /F1 12 Tf 72 720 Td (${safe}) Tj ET\nendstream endobj\n`,
  ];
  const off = [0];
  for (const o of objs) {
    off.push(out.length);
    out += o;
  }
  const xref = out.length;
  out += `xref\n0 6\n0000000000 65535 f \n${off.slice(1).map((n) => String(n).padStart(10, "0") + " 00000 n ").join("\n")}\n`;
  out += `trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, "latin1");
}

describe("document readiness & validation (pure)", () => {
  it("reports UNKNOWN (never READY) for empty/unknown document checklists", () => {
    const r = documentReadiness([], ["aadhaar"]);
    expect(r.status).toBe("UNKNOWN");
    expect(r.requirementsKnown).toBe(false);
    expect(r.note).toMatch(/no verified document checklist/i);
  });

  it("detects PAN card text so uploading a PAN card into Aadhaar slot is rejected", () => {
    expect(detectNonSlotDocument("INCOME TAX DEPARTMENT GOVT. OF INDIA Permanent Account Number ABCDE1234F")?.key).toBe("pan_card");
    expect(detectNonSlotDocument("Unique Identification Authority of India Aadhaar")).toBeNull();
  });

  it("supports private AWS S3 SigV4 adapter and short-lived presigned URLs without calling live AWS", async () => {
    const calls = [];
    const storage = makeDocumentStorage(
      {
        JWT_SECRET: "secret-at-least-32-chars-for-tests-1234",
        FIELD_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
        HASH_PEPPER: "pepper-at-least-32-chars-for-tests-1234",
        DOCUMENT_STORAGE_PROVIDER: "s3",
        DOCUMENT_S3_BUCKET: "fairshare-private-docs-test",
        DOCUMENT_S3_REGION: "ap-south-1",
        DOCUMENT_S3_PREFIX: "private-documents/",
        DOCUMENT_SIGNED_URL_TTL_SECONDS: 60,
        AWS_ACCESS_KEY_ID: "TESTKEYID00000000001",
        AWS_SECRET_ACCESS_KEY: "test-sigv4-secret-placeholder-value-only",
      },
      null,
      {
        fetchImpl: async (url, init) => {
          calls.push({ url, method: init.method, sse: init.headers["x-amz-server-side-encryption"] });
          return new Response(null, { status: 200 });
        },
        now: () => new Date("2026-12-03T06:00:00Z"),
      },
    );
    expect(storage.enabled()).toBe(true);
    const put = await storage.putObject({ scope: "pending", buffer: Buffer.from("%PDF-1.4 sample"), mimeType: "application/pdf" });
    expect(put.storageProvider).toBe("s3");
    expect(put.storageKey).toMatch(/^private-documents\/pending\/[0-9a-f-]+\.pdf$/);
    expect(calls[0]).toMatchObject({ method: "PUT", sse: "AES256" });
    const view = await storage.getSignedView({ storageKey: put.storageKey, mimeType: "application/pdf" });
    expect(view.url).toContain("X-Amz-Algorithm=AWS4-HMAC-SHA256");
    expect(view.url).toContain("X-Amz-Expires=60");
    await storage.deleteObject(put.storageKey);
    expect(calls[1].method).toBe("DELETE");
    const directPresign = presignS3GetUrl({
      bucket: "fairshare-private-docs-test",
      region: "ap-south-1",
      key: put.storageKey,
      accessKeyId: "TESTKEYID00000000001",
      secretAccessKey: "test-sigv4-secret-placeholder-value-only",
      expiresSeconds: 45,
      mimeType: "application/pdf",
      now: new Date("2026-12-03T06:00:00Z"),
    });
    expect(directPresign).toContain("X-Amz-Signature=");
  });
});

const configured = Boolean(process.env.DATABASE_URL);

describe.skipIf(!configured)("documents private storage, validation, and UK GOV.UK pilot (Postgres)", () => {
  let db, app, config, vaultDir;
  const tag = randomUUID().slice(0, 8);
  const emails = [];
  let ukMode = "ok";

  const ukFetch = async (url) => {
    if (ukMode === "down") throw new Error("network down");
    const u = new URL(url);
    expect(["www.gov.uk", "content-api.publishing.service.gov.uk"]).toContain(u.hostname);
    const slug = u.pathname.split("/").pop();
    return new Response(
      JSON.stringify({
        title: `UK ${slug.replace(/-/g, " ")}`,
        base_path: `/${slug}`,
        description: "Official UK support guide.",
        public_updated_at: "2026-11-01T10:00:00Z",
        links: { organisations: [{ title: "Department for Work and Pensions" }] },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };

  async function register(suffix) {
    const email = `docuk-${tag}-${suffix}@example.com`;
    emails.push(email);
    const r = await request(app)
      .post("/api/v1/auth/register")
      .set("X-Requested-With", "tech4society")
      .send({ name: "Test User", email, password: "Password!12345" })
      .expect(201);
    return { token: r.body.data.accessToken, id: r.body.data.user.id };
  }

  const as = (token) => ({
    get: (p) => request(app).get(`/api/v1${p}`).set("Authorization", `Bearer ${token}`),
    post: (p) => request(app).post(`/api/v1${p}`).set("Authorization", `Bearer ${token}`),
    patch: (p) => request(app).patch(`/api/v1${p}`).set("Authorization", `Bearer ${token}`),
    del: (p) => request(app).delete(`/api/v1${p}`).set("Authorization", `Bearer ${token}`),
  });

  beforeAll(async () => {
    assertTestDatabase();
    vaultDir = await mkdtemp(join(tmpdir(), "fs-doc-vault-"));
    config = {
      ...settings(),
      NODE_ENV: "test",
      AI_ENABLED: false,
      GOVERNMENT_API_ENABLED: false,
      DOCUMENT_STORAGE_PROVIDER: "local",
      DOCUMENT_STORAGE_LOCAL_DIR: vaultDir,
      DOCUMENT_SIGNED_URL_TTL_SECONDS: 60,
    };
    db = connect(config.DATABASE_URL);
    app = createApp(db, config, { ukFetch });
    await app.locals.services.store.seedCurated();
  });

  afterAll(async () => {
    if (db) {
      await db.user.deleteMany({ where: { email: { in: emails } } });
      await db.catalogScheme.deleteMany({ where: { country: "GB" } });
      await db.catalogSyncRun.deleteMany({ where: { trigger: { startsWith: "uk_" } } });
      await db.$disconnect();
    }
    if (vaultDir) await rm(vaultDir, { recursive: true, force: true }).catch(() => {});
  });

  it("rejects wrong type (PAN in Aadhaar slot), renamed extension, encrypted, blank, and corrupt files without changing profile", async () => {
    const { token } = await register("val");
    await as(token).patch("/me/profile").send({ facts: { annualFamilyIncome: 90000 } }).expect(200);

    // 1. Renamed .pdf containing plain text -> 415
    await as(token).post("/me/documents/upload").field("docType", "aadhaar").attach("file", Buffer.from("plain text pretending to be pdf"), "fake.pdf").expect(415);

    // 2. Corrupt PNG (IHDR 0x0) -> 415
    const corruptPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    ]);
    await as(token).post("/me/documents/upload").field("docType", "aadhaar").attach("file", corruptPng, "corrupt.png").expect(415);

    // 3. Password-protected / encrypted PDF -> 415 ENCRYPTED_FILE
    const encPdf = Buffer.from("%PDF-1.4\n1 0 obj << /Encrypt 2 0 R >> endobj\n%%EOF", "latin1");
    const encRes = await as(token).post("/me/documents/upload").field("docType", "aadhaar").attach("file", encPdf, "locked.pdf").expect(415);
    expect(encRes.body.code).toBe("ENCRYPTED_FILE");

    // 4. Blank PDF (no text layer, no AI consent) -> REJECTED, cannot mark Aadhaar ready
    const blankRes = (await as(token).post("/me/documents/upload").field("docType", "aadhaar").attach("file", makePdf("   "), "blank.pdf").expect(200)).body.data;
    expect(blankRes.verificationStatus).toBe("REJECTED");
    expect(blankRes.contentMatchStatus).toBe("UNCERTAIN");

    // 5. PAN card uploaded in Aadhaar slot -> REJECTED mismatch
    const panPdf = makePdf("INCOME TAX DEPARTMENT GOVT OF INDIA Permanent Account Number ABCDE1234F");
    const panRes = (await as(token).post("/me/documents/upload").field("docType", "aadhaar").field("storeFile", "true").attach("file", panPdf, "pan.pdf").expect(200)).body.data;
    expect(panRes.verificationStatus).toBe("REJECTED");
    expect(panRes.contentMatchStatus).toBe("MISMATCH");
    expect(panRes.rawFileStored).toBe(false); // rejected uploads are never persisted
    expect(panRes.authenticityStatus).toBe("NOT_GOVERNMENT_VERIFIED");

    // Profile and readiness remain untouched
    const p = (await as(token).get("/me/profile").expect(200)).body.data.profile;
    expect(p.annualFamilyIncome).toBe(90000);
    expect(p.documents ?? []).not.toContain("aadhaar");
  });

  it("supports encrypted storage, View after reload, IDOR protection, expired signed links, Replace, and Delete without losing profile facts", async () => {
    const userA = await register("owner");
    const userB = await register("other");
    await as(userA.token).patch("/me/profile").send({ facts: { dateOfBirth: "1995-05-05", annualFamilyIncome: 85000 } }).expect(200);

    const aadhaarPdf = makePdf("Unique Identification Authority of India Aadhaar DOB: 05/05/1995");
    const up = (await as(userA.token).post("/me/documents/upload")
      .field("docType", "aadhaar")
      .field("storeFile", "true")
      .attach("file", aadhaarPdf, "aadhaar.pdf").expect(200)).body.data;
    expect(up.verificationStatus).toBe("VERIFIED");
    expect(up.contentMatchStatus).toBe("MATCHED");
    expect(up.authenticityStatus).toBe("NOT_GOVERNMENT_VERIFIED");
    expect(up.rawFileStored).toBe(true);

    const conf = (await as(userA.token).post(`/me/documents/extractions/${up.extractionId}/confirm`).send({ docType: "aadhaar" }).expect(200)).body.data;
    expect(conf.rawFileStored).toBe(true);
    expect(conf.authenticityStatus).toBe("NOT_GOVERNMENT_VERIFIED");

    // Encrypted at rest on disk (never plaintext %PDF-)
    const docRow = await db.userDocument.findUnique({ where: { userId_docType: { userId: userA.id, docType: "aadhaar" } } });
    const rawOnDisk = await readFile(join(vaultDir, docRow.storageKey));
    expect(rawOnDisk.subarray(0, 4).toString("ascii")).toBe("FSB1");
    expect(rawOnDisk.includes("%PDF-")).toBe(false);

    // View after reload
    const listAfter = (await as(userA.token).get("/me/documents").expect(200)).body.data;
    expect(listAfter.uploaded[0].rawFileStored).toBe(true);
    const view = (await as(userA.token).get("/me/documents/aadhaar/view").expect(200)).body.data;
    expect(view.available).toBe(true);
    expect(view.url).toContain("/api/v1/documents/content/aadhaar?token=");

    // Signed URL returns exact decrypted bytes with strict security headers
    const contentPath = view.url.replace(/^.*\/api\/v1/, "/api/v1");
    const preview = await request(app).get(contentPath).expect(200);
    expect(preview.headers["content-type"]).toMatch(/application\/pdf/);
    expect(preview.headers["x-content-type-options"]).toBe("nosniff");
    expect(Buffer.compare(preview.body, aadhaarPdf)).toBe(0);

    // Tampered or expired signed link fails closed
    await request(app).get(contentPath + "tamper").expect(403);
    const expiredToken = app.locals.services.documentStorage.signViewToken({
      userId: userA.id,
      docType: "aadhaar",
      storageKey: docRow.storageKey,
      expiresAtMs: Date.now() - 5000,
    });
    await request(app).get(`/api/v1/documents/content/aadhaar?token=${encodeURIComponent(expiredToken)}`).expect(403);

    // IDOR: User B cannot view, download, or delete User A's document
    await as(userB.token).get("/me/documents/aadhaar/view").expect(404);
    await as(userB.token).get("/me/documents/aadhaar/file").expect(404);
    await as(userB.token).del("/me/documents/aadhaar").expect(404);

    // Delete removes document & readiness without wiping unrelated profile facts
    const delRes = (await as(userA.token).del("/me/documents/aadhaar").expect(200)).body.data;
    expect(delRes.deleted).toBe(true);
    await as(userA.token).get("/me/documents/aadhaar/view").expect(404);
    const profileAfterDel = (await as(userA.token).get("/me/profile").expect(200)).body.data.profile;
    expect(profileAfterDel.annualFamilyIncome).toBe(85000);
    expect(profileAfterDel.documents ?? []).not.toContain("aadhaar");
  });

  it("preserves an existing proof on rejected replacement, prevents type switching, and enforces file retention", async () => {
    const user = await register("retain");
    const pdf = makePdf("Unique Identification Authority of India UIDAI Government of India Aadhaar Card");
    const up = (await as(user.token).post("/me/documents/upload").field("docType", "aadhaar")
      .field("storeFile", "true").attach("file", pdf, "aadhaar.pdf").expect(200)).body.data;
    await as(user.token).post(`/me/documents/extractions/${up.extractionId}/confirm`)
      .send({ docType: "income_certificate" }).expect(400);
    await as(user.token).post(`/me/documents/extractions/${up.extractionId}/confirm`).send({}).expect(200);
    const before = await db.userDocument.findUnique({ where: { userId_docType: { userId: user.id, docType: "aadhaar" } } });
    const bad = (await as(user.token).post("/me/documents/upload").field("docType", "aadhaar")
      .attach("file", makePdf("INCOME TAX DEPARTMENT Permanent Account Number ABCDE1234F"), "pan.pdf").expect(200)).body.data;
    const rejected = (await as(user.token).post(`/me/documents/extractions/${bad.extractionId}/confirm`).send({}).expect(200)).body.data;
    expect(rejected.addedToDocuments).toBe(false);
    expect(await db.userDocument.findUnique({ where: { id: before.id } })).toEqual(before);
    expect((await as(user.token).get("/me/profile").expect(200)).body.data.profile.documents).toContain("aadhaar");
    const access = (await as(user.token).get("/me/documents/aadhaar/view").expect(200)).body.data;
    await db.userDocument.update({ where: { id: before.id }, data: { retentionUntil: new Date(Date.now() - 1000) } });
    expect((await as(user.token).get("/me/documents/aadhaar/view").expect(200)).body.data.available).toBe(false);
    await as(user.token).get("/me/documents/aadhaar/file").expect(404);
    await request(app).get(access.url.replace(/^.*\/api\/v1/, "/api/v1")).expect(404);
    const storage = app.locals.services.documentStorage;
    const deleteObject = storage.deleteObject;
    storage.deleteObject = async () => { throw Error("Simulated storage outage"); };
    try {
      const failed = await app.locals.services.documents.cleanupExpiredExtractions();
      expect(failed.failed).toBeGreaterThan(0);
      expect((await db.userDocument.findUnique({ where: { id: before.id } })).storageKey).toBe(before.storageKey);
    } finally { storage.deleteObject = deleteObject; }
    const cleaned = await app.locals.services.documents.cleanupExpiredExtractions();
    expect(cleaned.retainedFilesCleaned).toBeGreaterThan(0);
    expect((await db.userDocument.findUnique({ where: { id: before.id } })).storageKey).toBeNull();
    expect(await app.locals.services.documentStorage.getObject(before.storageKey)).toBeNull();
  });

  it("serves UK GOV.UK pilot as browse-only without affecting India compatibility or eligibility", async () => {
    const syncRes = await app.locals.services.ukCatalog.sync({ trigger: "uk_test" });
    expect(syncRes.status).toBe("SUCCEEDED");
    expect(syncRes.stats.created).toBe(10);

    // Default India endpoint works unchanged
    const inRes = (await request(app).get("/api/v1/catalog").expect(200)).body.data;
    expect(inRes.country).toBe("IN");
    expect(inRes.browseOnly).toBe(false);
    expect(inRes.verified.length).toBeGreaterThan(0);

    // UK endpoint returns browse-only guides and zero verified/engine items
    const ukRes = (await request(app).get("/api/v1/catalog?country=GB").expect(200)).body.data;
    expect(ukRes.country).toBe("GB");
    expect(ukRes.browseOnly).toBe(true);
    expect(ukRes.verified).toEqual([]);
    expect(ukRes.items.length).toBe(10);
    expect(ukRes.items[0].eligibility).toBe("BROWSE_ONLY");

    // India-only state/bank filters rejected on UK
    await request(app).get("/api/v1/catalog?country=GB&state=PB").expect(400);

    // Status exposes pilot health cleanly
    const status = (await request(app).get("/api/v1/catalog/status").expect(200)).body.data;
    expect(status.pilots.GB.mode).toBe("BROWSE_ONLY");
    expect(status.pilots.GB.counts.listed).toBe(10);

    // UK source outage fails gracefully without crashing
    ukMode = "down";
    const failSync = await makeUkCatalogService(db, config, { fetchImpl: ukFetch, sleep: () => Promise.resolve() }).sync({ trigger: "uk_fail_test" });
    expect(failSync.status).toBe("FAILED");
    const stillCached = (await request(app).get("/api/v1/catalog?country=GB").expect(200)).body.data;
    expect(stillCached.items.length).toBe(10);

    // Saathi treats UK GOV.UK entries as browse-only guides and never claims UK eligibility
    const { token: chatToken } = await register("ukchat");
    await as(chatToken).patch("/me/profile").send({ facts: { state: "PB", dateOfBirth: "1992-05-01" } }).expect(200);
    const ukChat = (await as(chatToken).post("/me/assistant/chat").send({ message: "Universal Credit UK", language: "en", history: [] }).expect(200)).body.data;
    expect(ukChat.catalogMatches?.some((m) => m.country === "GB" && m.eligibility === "BROWSE_ONLY")).toBe(true);
    expect(ukChat.answer.toLowerCase()).toContain("browse-only");

    // AI outage falls back deterministically without altering eligibility
    const eligBefore = (await as(chatToken).get("/me/eligibility").expect(200)).body.data;
    const chatRes = (await as(chatToken).post("/me/assistant/chat").send({ message: "pmuy benefits", language: "en", history: [] }).expect(200)).body.data;
    expect(chatRes.mode).toBeTruthy();
    expect(chatRes.answer.length).toBeGreaterThan(10);
    const eligAfter = (await as(chatToken).get("/me/eligibility").expect(200)).body.data;
    expect(eligAfter.map((s) => [s.schemeId, s.status])).toEqual(eligBefore.map((s) => [s.schemeId, s.status]));
  });
});
