// Private document storage interface with local encrypted development storage and an AWS S3
// production adapter. Document bytes never live in public folders, Git, logs, analytics or AI caches.
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ALLOWED_VIEW_MIMES = new Set(["application/pdf", "image/jpeg", "image/png"]);
const DEFAULT_LOCAL_DIR = process.env.VERCEL
  ? "/tmp/fairshare-doc-vault"
  : resolve(fileURLToPath(new URL("../../../.local-vault/documents", import.meta.url)));

const sha256Hex = (data) => createHash("sha256").update(data).digest("hex");
const hmac = (key, msg) => createHmac("sha256", key).update(msg).digest();

function safeKeyPart(key) {
  const clean = String(key ?? "").replace(/^\/+/, "");
  if (!/^[a-zA-Z0-9/_-]+\.[a-z0-9]+$/.test(clean) || clean.includes("..")) {
    throw Object.assign(new Error("Invalid storage key"), { code: "INVALID_STORAGE_KEY" });
  }
  return clean;
}

function sigV4Headers({ method, host, canonicalUri, canonicalQuery = "", payloadHash, region, service = "s3", accessKeyId, secretAccessKey, sessionToken, extraHeaders = {}, date = new Date() }) {
  const amzDate = date.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const headers = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    ...(sessionToken ? { "x-amz-security-token": sessionToken } : {}),
    ...extraHeaders,
  };
  const sortedKeys = Object.keys(headers).map((k) => k.toLowerCase()).sort();
  const headerMap = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v).trim()]));
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headerMap[k]}\n`).join("");
  const signedHeaders = sortedKeys.join(";");
  const canonicalRequest = [method, canonicalUri, canonicalQuery, canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonicalRequest)].join("\n");
  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");
  return {
    ...headerMap,
    authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

export function presignS3GetUrl({
  bucket,
  region,
  key,
  accessKeyId,
  secretAccessKey,
  sessionToken,
  expiresSeconds = 60,
  mimeType,
  now = new Date(),
}) {
  const cleanKey = safeKeyPart(key);
  const host = `${bucket}.s3.${region}.amazonaws.com`;
  const canonicalUri = `/${cleanKey.split("/").map(encodeURIComponent).join("/")}`;
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/${region}/s3/aws4_request`;
  const ttl = Math.min(Math.max(Number(expiresSeconds) || 60, 15), 300);
  const params = new URLSearchParams({
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${accessKeyId}/${scope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(ttl),
    "X-Amz-SignedHeaders": "host",
    ...(sessionToken ? { "X-Amz-Security-Token": sessionToken } : {}),
    "response-content-disposition": "inline",
    ...(mimeType && ALLOWED_VIEW_MIMES.has(mimeType) ? { "response-content-type": mimeType } : {}),
  });
  const sorted = [...params.entries()].sort(([a], [b]) => a.localeCompare(b));
  const canonicalQuery = sorted.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
  const canonicalRequest = ["GET", canonicalUri, canonicalQuery, `host:${host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonicalRequest)].join("\n");
  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");
  return `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

export function makeDocumentStorage(config, vault, { fetchImpl = fetch, now = () => new Date() } = {}) {
  const provider = config.DOCUMENT_STORAGE_PROVIDER ?? "local";
  const signingSecret = config.JWT_SECRET;
  const ttlSeconds = Math.min(Math.max(config.DOCUMENT_SIGNED_URL_TTL_SECONDS ?? 60, 15), 300);

  function signViewToken({ userId, docType, storageKey, expiresAtMs = now().getTime() + ttlSeconds * 1000 }) {
    const payload = Buffer.from(JSON.stringify({ u: userId, d: docType, k: storageKey, exp: expiresAtMs })).toString("base64url");
    const sig = createHmac("sha256", signingSecret).update(`doc-view:${payload}`).digest("base64url");
    return `${payload}.${sig}`;
  }

  function verifyViewToken(token) {
    const parts = String(token ?? "").split(".");
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expected = createHmac("sha256", signingSecret).update(`doc-view:${payload}`).digest("base64url");
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    let parsed;
    try {
      parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    } catch {
      return null;
    }
    if (!parsed?.u || !parsed?.d || !parsed?.k || !Number.isFinite(parsed.exp)) return null;
    if (now().getTime() > parsed.exp) return { expired: true };
    return { expired: false, userId: parsed.u, docType: parsed.d, storageKey: parsed.k, exp: parsed.exp };
  }

  if (provider === "none") {
    return {
      providerName: "none",
      enabled: () => false,
      signViewToken,
      verifyViewToken,
      async putObject() {
        throw Object.assign(new Error("Private document file storage is disabled"), { code: "STORAGE_DISABLED" });
      },
      async getObject() {
        return null;
      },
      async deleteObject() {},
      async getSignedView() {
        return null;
      },
    };
  }

  if (provider === "s3") {
    const bucket = config.DOCUMENT_S3_BUCKET;
    const region = config.DOCUMENT_S3_REGION ?? "ap-south-1";
    const prefix = String(config.DOCUMENT_S3_PREFIX ?? "private-documents/").replace(/^\/+|\/+$/g, "");
    const accessKeyId = config.AWS_ACCESS_KEY_ID;
    const secretAccessKey = config.AWS_SECRET_ACCESS_KEY;
    const sessionToken = config.AWS_SESSION_TOKEN;
    const configured = Boolean(bucket && accessKeyId && secretAccessKey);

    const keyFor = (scope, ext) => `${prefix}/${scope}/${randomUUID()}.${ext}`;

    return {
      providerName: "s3",
      enabled: () => configured,
      signViewToken,
      verifyViewToken,
      async putObject({ scope = "docs", buffer, mimeType }) {
        if (!configured) throw Object.assign(new Error("AWS S3 document storage is not configured"), { code: "STORAGE_NOT_CONFIGURED" });
        if (!ALLOWED_VIEW_MIMES.has(mimeType)) throw Object.assign(new Error("Unsupported document format"), { code: "UNSUPPORTED_FILE" });
        const ext = mimeType === "application/pdf" ? "pdf" : mimeType === "image/png" ? "png" : "jpg";
        const key = keyFor(scope, ext);
        const host = `${bucket}.s3.${region}.amazonaws.com`;
        const canonicalUri = `/${safeKeyPart(key).split("/").map(encodeURIComponent).join("/")}`;
        const payloadHash = sha256Hex(buffer);
        const headers = sigV4Headers({
          method: "PUT",
          host,
          canonicalUri,
          payloadHash,
          region,
          accessKeyId,
          secretAccessKey,
          sessionToken,
          extraHeaders: {
            "content-type": mimeType,
            "x-amz-server-side-encryption": "AES256",
          },
          date: now(),
        });
        const res = await fetchImpl(`https://${host}${canonicalUri}`, { method: "PUT", headers, body: buffer });
        if (!res.ok) throw Object.assign(new Error(`S3 upload failed (${res.status})`), { code: "STORAGE_WRITE_FAILED" });
        return { storageProvider: "s3", storageKey: key, mimeType, sizeBytes: buffer.length, sha256: payloadHash };
      },
      async getObject(key) {
        if (!configured || !key) return null;
        const cleanKey = safeKeyPart(key);
        const host = `${bucket}.s3.${region}.amazonaws.com`;
        const canonicalUri = `/${cleanKey.split("/").map(encodeURIComponent).join("/")}`;
        const payloadHash = sha256Hex("");
        const headers = sigV4Headers({ method: "GET", host, canonicalUri, payloadHash, region, accessKeyId, secretAccessKey, sessionToken, date: now() });
        const res = await fetchImpl(`https://${host}${canonicalUri}`, { method: "GET", headers });
        if (res.status === 404) return null;
        if (!res.ok) throw Object.assign(new Error(`S3 read failed (${res.status})`), { code: "STORAGE_READ_FAILED" });
        return Buffer.from(await res.arrayBuffer());
      },
      async deleteObject(key) {
        if (!configured || !key) return;
        const cleanKey = safeKeyPart(key);
        const host = `${bucket}.s3.${region}.amazonaws.com`;
        const canonicalUri = `/${cleanKey.split("/").map(encodeURIComponent).join("/")}`;
        const payloadHash = sha256Hex("");
        const headers = sigV4Headers({ method: "DELETE", host, canonicalUri, payloadHash, region, accessKeyId, secretAccessKey, sessionToken, date: now() });
        const res = await fetchImpl(`https://${host}${canonicalUri}`, { method: "DELETE", headers });
        if (!res.ok && res.status !== 404) throw Object.assign(new Error(`S3 delete failed (${res.status})`), { code: "STORAGE_DELETE_FAILED" });
      },
      async getSignedView({ storageKey, mimeType }) {
        if (!configured || !storageKey) return null;
        const expMs = now().getTime() + ttlSeconds * 1000;
        const url = presignS3GetUrl({ bucket, region, key: storageKey, accessKeyId, secretAccessKey, sessionToken, expiresSeconds: ttlSeconds, mimeType, now: now() });
        return { url, expiresAt: new Date(expMs).toISOString(), expiresInSeconds: ttlSeconds, provider: "s3" };
      },
    };
  }

  // Default: private encrypted local development storage (never in public/ or Git).
  const rootDir = resolve(config.DOCUMENT_STORAGE_LOCAL_DIR || DEFAULT_LOCAL_DIR);
  const pathFor = (key) => {
    const clean = safeKeyPart(key);
    const full = resolve(join(rootDir, clean));
    if (!full.startsWith(rootDir)) throw Object.assign(new Error("Invalid storage path"), { code: "INVALID_STORAGE_KEY" });
    return full;
  };

  return {
    providerName: "local",
    enabled: () => true,
    signViewToken,
    verifyViewToken,
    async putObject({ scope = "docs", buffer, mimeType }) {
      if (!ALLOWED_VIEW_MIMES.has(mimeType)) throw Object.assign(new Error("Unsupported document format"), { code: "UNSUPPORTED_FILE" });
      const key = `${scope}/${randomUUID()}.bin`;
      const fullPath = pathFor(key);
      await mkdir(dirname(fullPath), { recursive: true });
      const sealed = vault.sealBytes(buffer, `rawdoc:${key}`);
      await writeFile(fullPath, sealed, { mode: 0o600 });
      return { storageProvider: "local", storageKey: key, mimeType, sizeBytes: buffer.length, sha256: sha256Hex(buffer) };
    },
    async getObject(key) {
      if (!key) return null;
      try {
        const sealed = await readFile(pathFor(key));
        return vault.openBytes(sealed, `rawdoc:${safeKeyPart(key)}`);
      } catch (e) {
        if (e.code === "ENOENT") return null;
        throw e;
      }
    },
    async deleteObject(key) {
      if (!key) return;
      await rm(pathFor(key), { force: true }).catch(() => {});
    },
    async getSignedView({ userId, docType, storageKey }) {
      if (!storageKey) return null;
      const expMs = now().getTime() + ttlSeconds * 1000;
      const token = signViewToken({ userId, docType, storageKey, expiresAtMs: expMs });
      return {
        url: `/api/v1/documents/content/${encodeURIComponent(docType)}?token=${encodeURIComponent(token)}`,
        expiresAt: new Date(expMs).toISOString(),
        expiresInSeconds: ttlSeconds,
        provider: "local",
      };
    },
  };
}
