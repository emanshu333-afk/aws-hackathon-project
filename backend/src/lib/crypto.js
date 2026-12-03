// Field-level encryption (AES-256-GCM) and blind indexes (HMAC-SHA256) for citizen data.
//
// Ciphertext format: "v1.<iv b64>.<tag b64>.<ciphertext b64>"
//  - 96-bit random IV per seal (never reused with the same key: 2^-32 collision bound is reached
//    only after ~4 billion seals per key, far beyond this application's volume).
//  - 128-bit authentication tag, enforced on decryption (Node otherwise accepts truncated tags,
//    which would weaken forgery resistance).
//  - AAD binds every ciphertext to its owner and purpose (e.g. "profile:<userId>"), so a value
//    copied into another user's row fails authentication instead of decrypting.
//
// Key rotation: FIELD_ENCRYPTION_KEY always encrypts. FIELD_ENCRYPTION_KEYS_PREVIOUS (comma-separated
// base64 keys) are tried for decryption only. `reseal()` re-encrypts a value under the current key,
// so a background job can migrate rows and the old key can then be retired.
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

const VERSION = "v1";
const BIN_MAGIC = Buffer.from("FSB1", "ascii");
const IV_BYTES = 12;
const TAG_BYTES = 16;

const decodeKey = (b64, name) => {
  const key = Buffer.from(b64, "base64");
  if (key.length !== 32) throw Error(`${name} must be 32 bytes`);
  return key;
};

export function makeVault(config) {
  const key = decodeKey(config.FIELD_ENCRYPTION_KEY, "FIELD_ENCRYPTION_KEY");
  const previous = (config.FIELD_ENCRYPTION_KEYS_PREVIOUS ?? []).map((k, i) => decodeKey(k, `FIELD_ENCRYPTION_KEYS_PREVIOUS[${i}]`));
  const pepper = config.HASH_PEPPER;

  function decryptWith(k, iv, tag, ct, aad) {
    const decipher = createDecipheriv("aes-256-gcm", k, iv, { authTagLength: TAG_BYTES });
    decipher.setAAD(Buffer.from(aad));
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8"));
  }

  /** Returns { value, keyIndex } where keyIndex 0 = current key, >0 = a previous key. */
  function openDetailed(sealed, aad = "") {
    const [v, ivB64, tagB64, ctB64, ...extra] = String(sealed).split(".");
    if (v !== VERSION || !ivB64 || !tagB64 || ctB64 === undefined || extra.length) throw Error("Unsupported ciphertext");
    const iv = Buffer.from(ivB64, "base64");
    const tag = Buffer.from(tagB64, "base64");
    if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) throw Error("Unsupported ciphertext");
    const ct = Buffer.from(ctB64, "base64");
    const keys = [key, ...previous];
    for (let i = 0; i < keys.length; i++) {
      try {
        return { value: decryptWith(keys[i], iv, tag, ct, aad), keyIndex: i };
      } catch (e) {
        if (i === keys.length - 1) throw e;
      }
    }
    throw Error("Unsupported ciphertext");
  }

  return {
    /** Encrypt any JSON value. AAD binds the ciphertext to its owner/purpose. */
    seal(value, aad = "") {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: TAG_BYTES });
      cipher.setAAD(Buffer.from(aad));
      const ct = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
      return [VERSION, iv.toString("base64"), cipher.getAuthTag().toString("base64"), ct.toString("base64")].join(".");
    },
    open(sealed, aad = "") {
      return openDetailed(sealed, aad).value;
    },
    /** Re-encrypt under the current key when the value was sealed with a previous key; else null. */
    reseal(sealed, aad = "") {
      const { value, keyIndex } = openDetailed(sealed, aad);
      return keyIndex === 0 ? null : this.seal(value, aad);
    },
    /** Deterministic keyed hash for equality lookups (phone/email) without storing plaintext. */
    blindIndex(value, purpose = "phone") {
      return createHmac("sha256", pepper).update(`${purpose}:${value}`).digest("hex");
    },
    /** Encrypt raw document bytes with AES-256-GCM + AAD (binary FSB1 header). */
    sealBytes(buf, aad = "") {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: TAG_BYTES });
      cipher.setAAD(Buffer.from(aad));
      const ct = Buffer.concat([cipher.update(buf), cipher.final()]);
      return Buffer.concat([BIN_MAGIC, iv, cipher.getAuthTag(), ct]);
    },
    /** Decrypt raw document bytes sealed with sealBytes(). */
    openBytes(blob, aad = "") {
      const data = Buffer.isBuffer(blob) ? blob : Buffer.from(blob);
      const minLen = BIN_MAGIC.length + IV_BYTES + TAG_BYTES;
      if (data.length < minLen || !data.subarray(0, 4).equals(BIN_MAGIC)) throw Error("Unsupported binary ciphertext");
      const iv = data.subarray(4, 4 + IV_BYTES);
      const tag = data.subarray(4 + IV_BYTES, minLen);
      const ct = data.subarray(minLen);
      const keys = [key, ...previous];
      for (let i = 0; i < keys.length; i++) {
        try {
          const decipher = createDecipheriv("aes-256-gcm", keys[i], iv, { authTagLength: TAG_BYTES });
          decipher.setAAD(Buffer.from(aad));
          decipher.setAuthTag(tag);
          return Buffer.concat([decipher.update(ct), decipher.final()]);
        } catch (e) {
          if (i === keys.length - 1) throw e;
        }
      }
      throw Error("Unsupported binary ciphertext");
    },
  };
}

/** Normalize an Indian mobile number to 10 digits, or null if invalid. */
export function normalizePhone(raw) {
  const digits = String(raw ?? "").replace(/\D/g, "");
  const ten = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.length === 11 && digits.startsWith("0") ? digits.slice(1) : digits;
  return /^[6-9]\d{9}$/.test(ten) ? ten : null;
}
