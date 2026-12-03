// Verifies Google Identity Services ID tokens (RS256) against Google's JWKS.
// Checks signature, audience, issuer, expiry, and verified email.
import crypto from "node:crypto";

const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const VALID_ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);

let cachedJwks = { keys: [], expiresAt: 0 };

function decodeBase64UrlJson(segment) {
  const json = Buffer.from(segment, "base64url").toString("utf8");
  return JSON.parse(json);
}

async function defaultFetchJwks() {
  const now = Date.now();
  if (cachedJwks.keys.length > 0 && now < cachedJwks.expiresAt) {
    return cachedJwks.keys;
  }
  const res = await fetch(GOOGLE_JWKS_URL, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) {
    const err = new Error(`Google JWKS fetch failed with HTTP ${res.status}`);
    err.code = "GOOGLE_UNAVAILABLE";
    throw err;
  }
  const body = await res.json();
  const keys = Array.isArray(body?.keys) ? body.keys : [];
  const cc = res.headers.get("cache-control") ?? "";
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.min(Number(maxAgeMatch[1]), 3600) * 1000 : 300_000;
  cachedJwks = { keys, expiresAt: now + ttlMs };
  return keys;
}

export function resetGoogleJwksCache() {
  cachedJwks = { keys: [], expiresAt: 0 };
}

export async function verifyGoogleIdToken(
  credential,
  { clientId, fetchJwks = defaultFetchJwks, now = () => Date.now() } = {},
) {
  if (!clientId) {
    const err = new Error("Google sign-in is not configured");
    err.code = "GOOGLE_AUTH_DISABLED";
    throw err;
  }
  if (typeof credential !== "string") {
    const err = new Error("Invalid Google credential");
    err.code = "INVALID_GOOGLE_TOKEN";
    throw err;
  }
  const parts = credential.split(".");
  if (parts.length !== 3) {
    const err = new Error("Malformed Google ID token");
    err.code = "INVALID_GOOGLE_TOKEN";
    throw err;
  }

  let header, payload;
  try {
    header = decodeBase64UrlJson(parts[0]);
    payload = decodeBase64UrlJson(parts[1]);
  } catch {
    const err = new Error("Unreadable Google ID token");
    err.code = "INVALID_GOOGLE_TOKEN";
    throw err;
  }

  if (header?.alg !== "RS256" || !header?.kid) {
    const err = new Error("Unsupported Google token algorithm");
    err.code = "INVALID_GOOGLE_TOKEN";
    throw err;
  }

  let keys;
  try {
    keys = await fetchJwks();
  } catch (e) {
    const err = new Error(e?.message || "Unable to reach Google key service");
    err.code = "GOOGLE_UNAVAILABLE";
    throw err;
  }

  const jwk = Array.isArray(keys) ? keys.find((k) => k.kid === header.kid && k.kty === "RSA") : null;
  if (!jwk) {
    const err = new Error("Signing key not found for Google token");
    err.code = "INVALID_GOOGLE_TOKEN";
    throw err;
  }

  let verified;
  try {
    const keyObj = crypto.createPublicKey({ key: jwk, format: "jwk" });
    const verifier = crypto.createVerify("RSA-SHA256");
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    verified = verifier.verify(keyObj, Buffer.from(parts[2], "base64url"));
  } catch {
    verified = false;
  }

  if (!verified) {
    const err = new Error("Invalid Google token signature");
    err.code = "INVALID_GOOGLE_TOKEN";
    throw err;
  }

  const nowSec = Math.floor(now() / 1000);
  if (!VALID_ISSUERS.has(payload?.iss)) {
    const err = new Error("Invalid Google token issuer");
    err.code = "INVALID_GOOGLE_TOKEN";
    throw err;
  }
  if (payload?.aud !== clientId) {
    const err = new Error("Invalid Google token audience");
    err.code = "INVALID_GOOGLE_TOKEN";
    throw err;
  }
  if (typeof payload?.exp !== "number" || payload.exp <= nowSec) {
    const err = new Error("Google token expired");
    err.code = "INVALID_GOOGLE_TOKEN";
    throw err;
  }
  if (typeof payload?.nbf === "number" && payload.nbf > nowSec + 60) {
    const err = new Error("Google token not yet valid");
    err.code = "INVALID_GOOGLE_TOKEN";
    throw err;
  }
  if (payload?.email_verified !== true || typeof payload?.email !== "string" || !payload.email.trim()) {
    const err = new Error("Google account email is not verified");
    err.code = "INVALID_GOOGLE_TOKEN";
    throw err;
  }
  if (typeof payload?.sub !== "string" || !payload.sub.trim()) {
    const err = new Error("Missing Google account subject");
    err.code = "INVALID_GOOGLE_TOKEN";
    throw err;
  }

  return {
    sub: payload.sub.trim(),
    email: payload.email.trim().toLowerCase(),
    name: typeof payload.name === "string" && payload.name.trim() ? payload.name.trim().slice(0, 100) : payload.email.split("@")[0].slice(0, 100),
  };
}
