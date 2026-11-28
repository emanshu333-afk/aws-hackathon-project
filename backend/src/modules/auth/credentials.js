import {
  randomBytes,
  scrypt as derive,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { promisify } from "node:util";
import jwt from "jsonwebtoken";
const scrypt = promisify(derive);
const options = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export async function hashPassword(
  password,
  salt = randomBytes(16).toString("hex"),
) {
  const key = await scrypt(password, salt, 64, options);
  return ["scrypt", "32768", "8", "1", salt, key.toString("hex")].join("$");
}
export async function matches(password, encoded) {
  const [, N, r, p, salt] = encoded.split("$");
  if (N !== "32768" || r !== "8" || p !== "1") return false;
  const actual = Buffer.from(await hashPassword(password, salt)),
    expected = Buffer.from(encoded);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export const randomToken = () => randomBytes(32).toString("hex");
export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
export const accessSeconds = 900;
const issuer = "tech4society",
  audience = "tech4society-api";
export const sign = (userId, sid, secret) =>
  jwt.sign({ sid }, secret, {
    subject: userId,
    issuer,
    audience,
    algorithm: "HS256",
    expiresIn: accessSeconds,
  });
export const verify = (value, secret) =>
  jwt.verify(value, secret, { issuer, audience, algorithms: ["HS256"] });
