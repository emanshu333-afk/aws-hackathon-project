// Pure local analysis. Only catalog metadata and citations can enter the response.
import { isIP } from "node:net";
import { SCHEMES } from "../data/schemes.js";
import { ALIASES } from "../services/assistant.js";

const normalize = (value) =>
  value.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim();
const broad = new Set([
  "bank account",
  "pregnan",
  "punjab disab",
  "artisan",
  "acid",
  "ਪੈਨਸ਼ਨ",
  "lpg",
  "housing",
]);
const words = (value) =>
  normalize(value)
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
const aliasList = (s) => [
  ...new Set(
    [
      s.name,
      s.id,
      s.name.split(" (")[0],
      ...(s.aliases ?? []),
      ...(ALIASES[s.id] ?? []).filter((a) => !broad.has(a)),
      ...(s.id === "pb_old_age_pension" ? ["old age pension"] : []),
    ]
      .map(words)
      .filter(Boolean),
  ),
];
const urls =
  /(?:javascript|data|file|mailto):[^\s<>"']+|(?:[a-z][a-z0-9+.-]*:\/\/|www\.)[^\s<>"']*|(?:[\p{L}\p{N}-]+\.)+(?:in|com|org|net|xyz|top|link|info|co|ly|me|test|invalid|example|localhost|local|site|online|club|icu|buzz|click|vip|shop|store|pro|app)(?:[/:?#][^\s<>"']*)?/giu;
const shorteners = new Set([
  "bit.ly",
  "tinyurl.com",
  "t.co",
  "shorturl.at",
  "goo.gl",
  "t.me",
]);
const signals = [
  [
    "CREDENTIAL_DISCLOSURE",
    /(?:share|send|forward|tell|reply|provide|भेज|बताएं|साझा|भेजें|ਭੇਜ|ਦੱਸ|ਸਾਂਝ).{0,45}(?:otp|ओटीपी|ਓਟੀਪੀ|upi pin|bank(?:ing)? password)|(?:otp|ओटीपी|ਓਟੀਪੀ|upi pin|bank(?:ing)? password).{0,30}(?:भेज|बताएं|ਸਾਂਝ|ਭੇਜ|ਦੱਸ|to me)/iu,
  ],
  [
    "ADVANCE_PAYMENT",
    // Fee demands in their many wordings ("processing fee", "activation charge", "pay ₹500"),
    // excluding a stated insurance premium, which is a genuine scheme cost.
    /(?:registration fee|advance payment|pay first|pay now|send money|पहले भुगतान|पंजीकरण शुल्क|ਪਹਿਲਾਂ ਭੁਗਤਾਨ|ਰਜਿਸਟ੍ਰੇਸ਼ਨ ਫੀਸ)|(?:processing|service|activation|verification|application|kyc|clearance|release|approval|delivery|file|form)\s+(?:fee|fees|charge|charges)\b|\b(?:pay|deposit|transfer|send)\s+(?:₹|rs\.?|inr|rupees)\s*\d[\d,]*(?!.{0,20}premium)|(?:प्रोसेसिंग|सेवा|आवेदन)\s*(?:शुल्क|फीस|चार्ज)|ਫੀਸ\s*ਭਰੋ/iu,
  ],
  [
    "SENSITIVE_ID_REQUEST",
    /(?:send|share|upload|भेज|ਭੇਜ).{0,30}(?:aadhaar|aadhar|आधार|ਆਧਾਰ|bank details)/iu,
  ],
  [
    "URGENT_THREAT",
    /(?:immediately|today only|last chance|act now|तुरंत|तुरन्त|तुरंत बंद|ਤੁਰੰਤ|ਹੁਣੇ)|lose.{0,18}benefit/iu,
  ],
  [
    "GUARANTEED_PAYOUT",
    /guaranteed.{0,30}(?:cash|grant|money|income)|गारंटीड पैसा|ਗਾਰੰਟੀਸ਼ੁਦਾ ਪੈਸਾ/iu,
  ],
  [
    "PAYMENT_INSTRUCTIONS",
    /(?:scan.{0,12}qr|pay.{0,15}upi|send.{0,15}(?:upi|wallet))/iu,
  ],
];
const advice = {
  en: [
    "Use an official channel found independently.",
    "Keep OTPs, PINs and banking passwords private.",
  ],
  hi: [
    "स्वतंत्र रूप से खोजे गए आधिकारिक माध्यम का उपयोग करें।",
    "ओटीपी, पिन और बैंक पासवर्ड निजी रखें।",
  ],
  pa: [
    "ਆਪਣੇ ਆਪ ਲੱਭੇ ਅਧਿਕਾਰਤ ਮਾਧਿਅਮ ਦੀ ਵਰਤੋਂ ਕਰੋ।",
    "ਓਟੀਪੀ, ਪਿੰਨ ਅਤੇ ਬੈਂਕ ਪਾਸਵਰਡ ਗੁਪਤ ਰੱਖੋ।",
  ],
};
function inspectUrl(raw, scheme) {
  const input = raw.replace(/[),;.!।]+$/u, "");
  try {
    const u = new URL(
      /^[a-z][a-z0-9+.-]*:/i.test(input) ? input : "https://" + input,
    );
    const h = u.hostname.toLowerCase().replace(/\.$/, "");
    const gov = /(^|\.)(gov|nic)\.in$/.test(h);
    const application = scheme?.applicationUrl;
    let appHost = null;
    try {
      if (application) appHost = new URL(application).hostname.toLowerCase().replace(/\.$/, "");
    } catch {
      appHost = null;
    }
    const reasons = [];
    if (u.protocol !== "https:") reasons.push("NON_HTTPS");
    if (u.username || u.password) reasons.push("USER_INFO");
    if (isIP(h.replace(/^\[|\]$/g, ""))) reasons.push("IP_ADDRESS");
    if (shorteners.has(h)) reasons.push("SHORTENER");
    if (
      /(^|\.)xn--/.test(h) ||
      input.split("://").at(-1).split(/[/?#]/)[0].includes("%")
    )
      reasons.push("ENCODED_HOST");
    if (/\.(?:invalid|test|example|localhost|local|onion)$/i.test(h))
      reasons.push("RESERVED_OR_FAKE_TLD");
    if (!gov && /(?:gov|g0v|nic)[.-]?in|govt[-.]/i.test(h))
      reasons.push("GOVERNMENT_LOOKALIKE");
    if (
      !gov &&
      h !== appHost &&
      /pmkisan|pm-kisan|ujjwala|pmuy|pmsby|pmjjby|pmay|ayushman|pmjay|mudra|pmmy|standup|stand-up|vishwakarma|svanidhi|jandhan|pmjdy|yojana|yojna|sarkari/i.test(h)
    )
      reasons.push("SCHEME_IMPERSONATION_DOMAIN");
    if (u.port) reasons.push("NONSTANDARD_PORT");
    if (reasons.length) return { classification: "SUSPICIOUS", reasons };
    // A curated URL plus a citation explicitly naming that destination is needed.
    const cited = scheme?.version?.procedure?.find((p) =>
      p.citation?.quote
        ?.split(/\s+/)
        .some((t) => t.replace(/[),;]+$/, "") === application),
    );
    if (application && cited && u.href === new URL(application).href)
      return {
        classification: "APPROVED_APPLICATION_DESTINATION",
        evidence: cited.citation,
      };
    return {
      classification: gov ? "GOVERNMENT_DOMAIN" : "UNVERIFIED_EXTERNAL",
      reasons: gov ? [] : ["NON_GOVERNMENT_DOMAIN"],
    };
  } catch {
    return { classification: "SUSPICIOUS", reasons: ["MALFORMED_URL"] };
  }
}
function claimTypes(text) {
  const types = [];
  if (/fee|शुल्क|ਫੀਸ/i.test(text)) types.push("REGISTRATION_FEE");
  if (/age|years old|उम्र|ਉਮਰ/i.test(text)) types.push("AGE");
  if (/income|आय|ਆਮਦਨ/i.test(text)) types.push("INCOME");
  if (/deadline|last date|अंतिम तिथि|ਆਖਰੀ ਮਿਤੀ/i.test(text))
    types.push("DEADLINE");
  if (/ministry|department|मंत्रालय|ਵਿਭਾਗ/i.test(text)) types.push("DEPARTMENT");
  if (
    /₹|rs\.?\s*\d|inr|amount|grant|premium|loan|insurance|पैसे|रुपये|रुपए|ਰੁਪਏ/i.test(
      text,
    )
  )
    types.push("FINANCIAL");
  return types.length ? types : ["OTHER"];
}
// A single unconditional premium in rupees. No cross-period or cross-benefit arithmetic.
function premium(text) {
  const match =
    /^(annual |monthly )?premium(?: is)?\s*[:=]?\s*(?:rs\.?|inr|₹)\s*(\d+(?:,\d{3})*)(?:\s*(lakh|crore))?(?:\s*(?:per|a|each|\/)\s*(month|year))?$/i.exec(
      text,
    );
  if (!match) return null;
  const named =
    match[1]?.trim() === "annual" ? "year" : match[1] ? "month" : null;
  if (named && match[4] && named !== match[4]) return null;
  const period = named ?? match[4];
  if (!period) return null;
  const amount =
    Number(match[2].replaceAll(",", "")) *
    ({ lakh: 100000, crore: 10000000 }[match[3]] ?? 1);
  return Number.isSafeInteger(amount) ? { period, amount } : null;
}
function verify(text, scheme) {
  const [type] = claimTypes(text);
  const unknown = { type, outcome: "UNVERIFIED" };
  if (!scheme?.version || scheme.sourceStatus === "REVIEW_REQUIRED")
    return unknown;
  const key = normalize(text).replace(/[.!।]+$/, "");
  const deadline=/^(?:application deadline|last date to apply|आवेदन की अंतिम तिथि|ਅਰਜ਼ੀ ਦੀ ਆਖਰੀ ਮਿਤੀ)\s*[:=]?\s*(\d{4}-\d{2}-\d{2})$/u.exec(key);
  if(deadline){
    const w=scheme.version.assurance?.applicationWindow;
    const valid=d=>typeof d==="string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
    if(valid(deadline[1]) && valid(w?.until) && ["OPEN","CLOSED"].includes(w.status) && w.citation?.quote && w.citation.url)
      return {type:"DEADLINE",outcome:deadline[1]===w.until?"SUPPORTED":"CONTRADICTED",evidence:w.citation};
    return {type:"DEADLINE",outcome:"UNVERIFIED"};
  }
  // Full-passage equality preserves qualifiers, amounts, currency, frequency and benefit type.
  const leaves = [];
  function visit(node) {
    if (node?.all || node?.any) (node.all ?? node.any).forEach(visit);
    else if (node?.not) visit(node.not);
    else if (node?.citation) leaves.push(node);
  }
  visit(scheme.version.rules);
  const facts = [
    ...(scheme.version.benefits ?? []),
    ...(scheme.version.procedure ?? []),
    ...leaves,
  ];
  const cited = facts.find(
    (f) =>
      f.citation?.quote &&
      normalize(f.citation.quote).replace(/[.!।]+$/, "") === key,
  );
  if (cited) return { type, outcome: "SUPPORTED", evidence: cited.citation };
  // Only compare an explicit scheme-wide age interval against a mandatory top-level rule.
  const stated = premium(key);
  if (stated) {
    for (const benefit of scheme.version.benefits ?? []) {
      if (!benefit.citation?.quote) continue;
      const official = premium(
        normalize(benefit.citation.quote).replace(/[.!]+$/, ""),
      );
      if (official?.period === stated.period)
        return {
          type: "INSURANCE_PREMIUM",
          outcome:
            official.amount === stated.amount ? "SUPPORTED" : "CONTRADICTED",
          evidence: benefit.citation,
        };
    }
  }
  const range =
    /^age(?: range)?\s*[:=]?\s*(\d{1,3})\s*(?:to|–|-)\s*(\d{1,3})(?: years)?$/i.exec(
      text,
    );
  const rule = scheme.version.rules?.all?.find(
    (r) => r.field === "age" && r.op === "between" && r.citation?.quote,
  );
  if (range && rule)
    return {
      type: "AGE",
      outcome:
        Number(range[1]) === rule.value[0] && Number(range[2]) === rule.value[1]
          ? "SUPPORTED"
          : "CONTRADICTED",
      evidence: rule.citation,
    };
  return unknown;
}
export function analyzeMessage(
  { message, language = "en", schemeId },
  active,
  catalog = SCHEMES,
) {
  const known = new Map(
    catalog.map((s) => [s.id, { id: s.id, name: s.name, aliases: s.aliases }]),
  );
  for (const s of active) known.set(s.id, s);
  const rawLinks = message.match(urls) ?? [];
  const local = message.replace(urls, " ").normalize("NFKC");
  const padded = " " + words(local) + " ";
  const matched = [...known.values()].filter(
    (s) =>
      s.id === schemeId ||
      aliasList(s).some((a) => padded.includes(" " + a + " ")),
  );
  const unique =
    matched.length === 1 && (!schemeId || schemeId === matched[0].id)
      ? matched[0]
      : null;
  const eligible =
    unique?.version && unique.sourceStatus !== "REVIEW_REQUIRED"
      ? unique
      : null;
  const links = rawLinks.map((raw) => {
    const info = inspectUrl(raw, eligible);
    return {
      ...info,
      outcome:
        info.classification === "APPROVED_APPLICATION_DESTINATION"
          ? "SUPPORTED"
          : "UNVERIFIED",
    };
  });
  const instructions = local.replace(
    /\b(?:never|do not|don't)\s+(?:share|send|forward|disclose)\s+(?:(?:your|an|the)\s+)?(?:otp|upi pin|banking password)\b/gi,
    "",
  );
  const riskIndicators = signals
    .filter(([id, re]) =>
      re.test(id === "CREDENTIAL_DISCLOSURE" ? instructions : local),
    )
    .map(([id]) => id);
  if (links.some((l) => l.classification === "SUSPICIOUS"))
    riskIndicators.push("SUSPICIOUS_LINK");
  if (links.some((l) => l.classification === "UNVERIFIED_EXTERNAL"))
    riskIndicators.push("UNOFFICIAL_WEBSITE");
  if (
    links.some((l) => l.classification === "UNVERIFIED_EXTERNAL") &&
    /register|apply|पंजीकरण|ਰਜਿਸਟ/i.test(local)
  )
    riskIndicators.push("UNVERIFIED_REGISTRATION_CHANNEL");
  const catalogStatus = new Map(catalog.map((s) => [s.id, s.reviewStatus]));
  const claims = [];
  for (let part of local
    .split(/[\n।]+|[.!?](?=\s+[A-Z]|\s*$)/u)
    .map((x) => x.trim())
    .filter(Boolean)) {
    // Remove a heading such as "PMSBY:" only when it names the selected scheme exactly.
    const prefix = part.indexOf(":");
    if (
      unique &&
      prefix >= 0 &&
      aliasList(unique).includes(words(part.slice(0, prefix)))
    )
      part = part.slice(prefix + 1).trim();
    else if (unique) {
      // Also strip a leading scheme name without a colon ("PMSBY annual premium is ..."), only
      // when the leading tokens normalise exactly to one of the selected scheme's aliases.
      const tokens = part.split(/\s+/);
      for (const alias of [...aliasList(unique)].sort((a, b) => b.length - a.length)) {
        const n = alias.split(" ").length;
        if (tokens.length > n && words(tokens.slice(0, n).join(" ")) === alias) {
          part = tokens.slice(n).join(" ");
          break;
        }
      }
    }
    if (!part || matched.some((s) => aliasList(s).includes(words(part))))
      continue;
    const claim = verify(part, eligible);
    const kind = [
      ["LOAN", /loan|ऋण|ਕਰਜ਼/i],
      ["INSURANCE", /insurance|premium|बीमा|ਬੀਮਾ/i],
      ["SUBSIDY", /subsidy|सब्सिडी|ਸਬਸਿਡੀ/i],
      ["REIMBURSEMENT", /reimburse/i],
      ["GRANT", /grant|अनुदान|ਗ੍ਰਾਂਟ/i],
      ["CONDITIONAL_ASSISTANCE", /conditional assistance/i],
    ].filter(([, pattern]) => pattern.test(part));
    if (kind.length) claim.claimedBenefitKinds = kind.map(([name]) => name);
    claims.push(claim);
    if (claim.outcome === "UNVERIFIED")
      for (const type of claimTypes(part).slice(1))
        claims.push({ type, outcome: "UNVERIFIED" });
  }
  const supported =
    claims.length > 0 && claims.every((c) => c.outcome === "SUPPORTED");
  const result = claims.some((c) => c.outcome === "CONTRADICTED")
    ? "CONTRADICTED"
    : riskIndicators.length
      ? "SUSPICIOUS"
      : supported &&
          links.every(
            (l) => l.classification === "APPROVED_APPLICATION_DESTINATION",
          )
        ? "CHECKED_CLAIMS_SUPPORTED"
        : "UNVERIFIED";
  return {
    result,
    schemeMatch: !matched.length
      ? "UNVERIFIED_SCHEME"
      : unique
        ? "MATCHED"
        : "MULTIPLE_OR_AMBIGUOUS",
    matchedSchemes: matched.map((s) => ({
      id: s.id,
      name: s.name,
      approved: Boolean(s.version) || catalogStatus.get(s.id) === "APPROVED",
      availableForChecks: Boolean(s.version),
      reviewStatus: s.version
        ? "APPROVED"
        : (catalogStatus.get(s.id) ?? "UNKNOWN"),
      humanVerified: Boolean(s.version?.humanVerified),
      lastVerifiedAt: s.lastVerifiedAt ?? null,
      sourceUrl: s.sourceUrl ?? null,
      applicationUrl: s.applicationUrl ?? null,
    })),
    claims,
    links,
    riskIndicators,
    safeActions: advice[language] ?? advice.en,
    ruleVersion: "fairshare-scam-v1",
    lastVerifiedAt: eligible?.lastVerifiedAt ?? null,
    coverage:
      "Limited to available approved catalog evidence. A match does not authenticate a sender or message.",
    stored: false,
  };
}
