// Safe fetcher for official government sources.
// - Only hosts on the configured allowlist (default gov.in, nic.in), checked on every redirect hop.
// - DNS is resolved once, private/loopback/link-local addresses are rejected and the socket is
//   pinned to the vetted address (prevents SSRF and DNS rebinding).
// - HTTPS uses preconfigured trusted roots. Incomplete or untrusted chains fail closed.
// - Response bodies are size-limited and treated strictly as untrusted data.
import https from "node:https";
import tls from "node:tls";
import dns from "node:dns/promises";
import net from "node:net";
import zlib from "node:zlib";

export class FetchError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const baseCa = (() => {
  const set = new Set(tls.rootCertificates);
  try {
    for (const c of tls.getCACertificates?.("system") ?? []) set.add(c);
  } catch {
    /* system store unavailable */
  }
  return [...set];
})();

export function hostAllowed(hostname, allowed) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return allowed.some((d) => host === d || host.endsWith("." + d));
}

export function isPublicAddress(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v.startsWith("::ffff:")) return isPublicAddress(v.slice(7));
    return !(
      v === "::" ||
      v === "::1" ||
      v.startsWith("fc") ||
      v.startsWith("fd") ||
      v.startsWith("fe8") ||
      v.startsWith("fe9") ||
      v.startsWith("fea") ||
      v.startsWith("feb") ||
      v.startsWith("ff")
    );
  }
  return false;
}

async function vettedAddress(hostname) {
  if (net.isIP(hostname))
    throw new FetchError("BLOCKED_HOST", "IP literals are not allowed");
  let records;
  try {
    records = await dns.lookup(hostname, { all: true });
  } catch {
    throw new FetchError("DNS_FAILED", "Host could not be resolved");
  }
  const good = records.filter((r) => isPublicAddress(r.address));
  if (!good.length || good.length !== records.length)
    throw new FetchError("BLOCKED_ADDRESS", "Host resolves to a private address");
  return good[0];
}

function rawRequest(url, addr, { timeoutMs, maxBytes, ca, headers = {} }) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      {
        method: "GET",
        lookup: (_h, opts, cb) =>
          opts?.all
            ? cb(null, [{ address: addr.address, family: addr.family }])
            : cb(null, addr.address, addr.family),
        servername: url.hostname,
        ca,
        rejectUnauthorized: true,
        timeout: timeoutMs,
        headers: {
          "user-agent":
            "Mozilla/5.0 (compatible; SchemeSaathi/1.0; official-source verification)",
          accept: "text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.5",
          "accept-encoding": "gzip, deflate, br",
          ...headers,
        },
      },
      (res) => {
        const chunks = [];
        let size = 0;
        let stream = res;
        const enc = res.headers["content-encoding"];
        if (enc === "gzip") stream = res.pipe(zlib.createGunzip());
        else if (enc === "deflate") stream = res.pipe(zlib.createInflate());
        else if (enc === "br") stream = res.pipe(zlib.createBrotliDecompress());
        stream.on("data", (c) => {
          size += c.length;
          if (size > maxBytes) {
            req.destroy();
            reject(new FetchError("TOO_LARGE", "Response exceeds size limit"));
          } else chunks.push(c);
        });
        stream.on("end", () =>
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks),
          }),
        );
        stream.on("error", () =>
          reject(new FetchError("DECODE_FAILED", "Could not decode response")),
        );
      },
    );
    req.on("timeout", () => {
      req.destroy();
      reject(new FetchError("TIMEOUT", "Source did not respond in time"));
    });
    req.on("error", (e) => {
      if (e instanceof FetchError) return reject(e);
      const tlsCode = /CERT|SIGNATURE|SSL|TLS/.test(e.code ?? "");
      const err = new FetchError(
        tlsCode ? "TLS_ERROR" : "NETWORK_ERROR",
        tlsCode ? "TLS verification failed" : "Source unreachable",
      );
      err.cause = e;
      reject(err);
    });
    req.end();
  });
}

/**
 * Fetch an allowlisted official URL.
 * @returns {Promise<{url:string,status:number,contentType:string,body:Buffer,fetchedAt:Date}>}
 */
export async function safeFetch(
  input,
  { allowedDomains, timeoutMs = 15000, maxBytes = 8 * 1024 * 1024, maxRedirects = 5, headers = {}, trace = null },
) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new FetchError("INVALID_URL", "Invalid URL");
  }
  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (url.protocol !== "https:")
      throw new FetchError("BLOCKED_PROTOCOL", "HTTPS is required");
    if (url.username || url.password)
      throw new FetchError("BLOCKED_URL", "Credentials in URL are not allowed");
    if (url.port && url.port !== "443")
      throw new FetchError("BLOCKED_PORT", "Non-standard ports are not allowed");
    if (!hostAllowed(url.hostname, allowedDomains))
      throw new FetchError(
        "DOMAIN_NOT_ALLOWED",
        `Only official domains (${allowedDomains.join(", ")}) may be fetched`,
      );
    const addr = await vettedAddress(url.hostname);
    const res = await rawRequest(url, addr, {timeoutMs,maxBytes,ca:baseCa,headers:hop===0?headers:{}});
    if ([301, 302, 303, 307, 308].includes(res.status) && res.headers.location) {
      const next = new URL(res.headers.location, url);
      // Optional redirect trace (link audits). Every hop is still validated by the checks above.
      trace?.push({ from: url.toString(), status: res.status, to: next.toString() });
      url = next;
      continue;
    }
    return {
      url: url.toString(),
      status: res.status,
      contentType: String(res.headers["content-type"] ?? "").split(";")[0].trim(),
      etag: res.headers.etag ?? null,
      lastModified: res.headers["last-modified"] ?? null,
      body: res.body,
      fetchedAt: new Date(),
    };
  }
  throw new FetchError("TOO_MANY_REDIRECTS", "Too many redirects");
}

const entities = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&rsquo;": "'",
  "&lsquo;": "'",
  "&ldquo;": '"',
  "&rdquo;": '"',
  "&ndash;": "-",
  "&mdash;": "-",
};
/** Convert HTML to normalized plain text (scripts/styles/comments removed). */
export function htmlToText(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&[a-z]+;/gi, (m) => entities[m.toLowerCase()] ?? " ")
    .replace(/[ \t\r\f\v]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

/** Whitespace/quote-insensitive normalization used for quote matching and change detection. */
export const normalizeText = (s) =>
  s
    .toLowerCase()
    .replace(/[‘’`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
