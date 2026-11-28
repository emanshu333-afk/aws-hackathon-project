// Field-level encryption (AES-256-GCM) and blind indexes (HMAC-SHA256) for citizen data.
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

const VERSION = "v1";

export function makeVault(config) {
  const key = Buffer.from(config.FIELD_ENCRYPTION_KEY, "base64");
  if (key.length !== 32) throw Error("FIELD_ENCRYPTION_KEY must be 32 bytes");
  const pepper = config.HASH_PEPPER;
  return {
    /** Encrypt any JSON value. AAD binds the ciphertext to its owner/purpose. */
    seal(value, aad = "") {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(Buffer.from(aad));
      const ct = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
      return [VERSION, iv.toString("base64"), cipher.getAuthTag().toString("base64"), ct.toString("base64")].join(".");
    },
    open(sealed, aad = "") {
      const [v, iv, tag, ct] = String(sealed).split(".");
      if (v !== VERSION || !iv || !tag || !ct) throw Error("Unsupported ciphertext");
      const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
      decipher.setAAD(Buffer.from(aad));
      decipher.setAuthTag(Buffer.from(tag, "base64"));
      return JSON.parse(Buffer.concat([decipher.update(Buffer.from(ct, "base64")), decipher.final()]).toString("utf8"));
    },
    /** Deterministic keyed hash for equality lookups (phone/email) without storing plaintext. */
    blindIndex(value, purpose = "phone") {
      return createHmac("sha256", pepper).update(`${purpose}:${value}`).digest("hex");
    },
  };
}

/** Normalize an Indian mobile number to 10 digits, or null if invalid. */
export function normalizePhone(raw) {
  const digits = String(raw ?? "").replace(/\D/g, "");
  const ten = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.length === 11 && digits.startsWith("0") ? digits.slice(1) : digits;
  return /^[6-9]\d{9}$/.test(ten) ? ten : null;
}
