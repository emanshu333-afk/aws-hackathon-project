import { DOCUMENTS } from "../data/documents.js";

export const ALIASES = {
  pmsby: [
    "pmsby",
    "suraksha bima",
    "accident insurance",
    "durghatna bima",
    "सुरक्षा बीमा",
  ],
  pmjjby: [
    "pmjjby",
    "jeevan jyoti",
    "life insurance",
    "jivan bima",
    "जीवन ज्योति",
  ],
  apy: ["apy", "atal pension", "अटल पेंशन"],
  pmjdy: [
    "pmjdy",
    "jan dhan",
    "jandhan",
    "bank account",
    "zero balance",
    "जन धन",
    "ਜਨ ਧਨ",
  ],
  pmuy: [
    "pmuy",
    "ujjwala",
    "ujwala",
    "lpg",
    "gas connection",
    "gas cylinder",
    "उज्ज्वला",
    "ਉੱਜਵਲਾ",
  ],
  stand_up_india: ["stand-up", "stand up india", "standup"],
  pmmy: ["mudra", "pmmy", "mudra loan", "मुद्रा"],
  ignoaps: [
    "old age pension",
    "ignoaps",
    "vridha pension",
    "vriddha pension",
    "budhapa pension",
    "वृद्धावस्था",
    "बुढ़ापा पेंशन",
  ],
  ignwps: ["widow lady", "widow pension", "ignwps", "vidhwa pension", "विधवा"],
  igndps: [
    "disability pension",
    "igndps",
    "viklang pension",
    "divyang pension",
    "विकलांग",
    "दिव्यांग",
  ],
  nfbs: ["family benefit", "nfbs", "parivarik labh", "पारिवारिक लाभ"],
  pm_vishwakarma: ["vishwakarma", "artisan", "विश्वकर्मा", "ਵਿਸ਼ਵਕਰਮਾ"],
  pmay_u: ["pmay", "awas", "housing", "आवास", "ਆਵਾਸ"],
  pmay_g: [
    "pmay",
    "pmay-g",
    "pmay g",
    "gramin awas",
    "awas gramin",
    "rural housing",
    "ग्रामीण आवास",
  ],
  pm_svanidhi: [
    "svanidhi",
    "street vendor",
    "rehri",
    "rehdi",
    "thela",
    "स्वनिधि",
    "रेहड़ी",
  ],
  pb_old_age_pension: ["punjab old age", "budhapa", "ਬੁਢਾਪਾ", "ਪੈਨਸ਼ਨ"],
  pb_widow_assistance: ["punjab widow", "ਵਿਧਵਾ"],
  pb_dependent_children: ["dependent children", "ਆਸ਼ਰਿਤ"],
  pb_disabled_assistance: ["punjab disab", "ਅਪਾਹਜ", "ਦਿਵਿਆਂਗ"],
  pb_acid_attack_assistance: ["acid", "ਤੇਜ਼ਾਬ"],
  pmmvy: [
    "matru vandana",
    "pmmvy",
    "maternity",
    "pregnan",
    "pregnancy",
    "garbhvati",
    "मातृ",
    "गर्भवती",
  ],
};

const expansions = {
  u: "you",
  ur: "your",
  r: "are",
  im: "i am",
  pls: "please",
  plz: "please",
  plss: "please",
  thx: "thanks",
  thnx: "thanks",
  ty: "thanks",
  tysm: "thanks",
  okk: "ok",
  docs: "documents",
  doc: "document",
  documints: "documents",
  documnt: "document",
  docmnt: "document",
  dc: "documents",
  cert: "certificate",
  certi: "certificate",
  crt: "certificate",
  amt: "amount",
  elig: "eligible",
  elg: "eligible",
  hw: "how",
  wat: "what",
  wht: "what",
  wt: "what",
  whr: "where",
  whn: "when",
  y: "why",
  2: "to",
  4: "for",
  yojna: "yojana",
  yoina: "yojana",
  skim: "scheme",
  schm: "scheme",
  schms: "schemes",
  govt: "government",
  gov: "government",
  sarkari: "government",
  sarkar: "government",
  ins: "insurance",
  insur: "insurance",
  bima: "insurance",
  beema: "insurance",
  pens: "pension",
  pensn: "pension",
  pnsn: "pension",
  acc: "account",
  acct: "account",
  ac: "account",
  khata: "account",
  biz: "business",
  bsns: "business",
  dukaan: "shop",
  dukan: "shop",
  hlp: "help",
  abt: "about",
  info: "information",
  dtls: "details",
  kagaj: "kagaz",
  kaagaz: "kagaz",
  kagzat: "kagaz",
  dastavej: "documents",
  dastavez: "documents",
  aplly: "apply",
  aply: "apply",
  chahiye: "need",
  chahie: "need",
  chaie: "need",
  chahida: "need",
  kese: "kaise",
  kase: "kaise",
  kha: "kahan",
  aadhar: "aadhaar",
  adhar: "aadhaar",
  adhaar: "aadhaar",
  दस्तावेज: "documents",
  कागज़: "documents",
  कागज: "documents",
  ਕਾਗਜ: "documents",
};
export const words = (text) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
function similar(a, b) {
  if (a === b) return true;
  const limit = b.length >= 9 ? 2 : 1;
  if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > limit)
    return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 0; i < a.length; i++) {
    const next = [i + 1];
    for (let j = 0; j < b.length; j++)
      next.push(
        Math.min(next[j] + 1, row[j + 1] + 1, row[j] + Number(a[i] !== b[j])),
      );
    row = next;
  }
  return row[b.length] <= limit;
}
const vocabulary = [
  "documents",
  "document",
  "certificate",
  "apply",
  "eligible",
  "eligibility",
  "benefit",
  "application",
  "deadline",
  "amount",
  "government",
  "scheme",
  "schemes",
  "insurance",
  "pension",
  "housing",
  "scholarship",
  "maternity",
  "business",
  "account",
  "ration",
  "aadhaar",
  "explain",
  "details",
  "status",
  "widow",
  "disability",
  "guidance",
  "missing",
  "required",
];
export function normalize(message) {
  return words(message)
    .split(" ")
    .map(
      (t) =>
        expansions[t] ??
        vocabulary.find((v) => v === t) ??
        vocabulary.find((v) => similar(t, v)) ??
        t,
    )
    .join(" ");
}
export const pmayVariant = (m) =>
  /\bpmay (?:g|gramin)\b|rural housing|gramin awas|ग्रामीण आवास/.test(m)
    ? "pmay_g"
    : /\bpmay (?:u|urban)\b|urban housing/.test(m)
      ? "pmay_u"
      : null;

export function detectSchemes(message, schemes) {
  const m = words(message);
  const tokens = m.split(" ");
  const variant = pmayVariant(m);
  return schemes
    .filter((s) => {
      if (variant && s.id.startsWith("pmay_")) return s.id === variant;
      return [s.id, s.name.split(" (")[0], ...(ALIASES[s.id] ?? [])].some(
        (alias) => {
          const a = words(alias);
          if ((" " + m + " ").includes(" " + a + " ")) return true;
          if (alias === s.id || alias === s.name.split(" (")[0]) return false;
          const parts = a.split(" ");
          return tokens.some((_, i) =>
            parts.every((part, j) => {
              const token = tokens[i + j];
              return token && (token === part || similar(token, part));
            }),
          );
        },
      );
    })
    .map((s) => s.id);
}

const OFF_TOPIC_RE =
  /\b(?:joke|funny|meme|roast|comedy|movie|film|song|music|lyrics|cricket|ipl|football|match score|politics|election|vote for|python|javascript|code for|programming|debug|medical advice|treat a fever|headache|medicine|legal advice|investment advice|crypto|bitcoin|stock market|trading|betting|gambling|astrology|horoscope|love advice|girlfriend|boyfriend|dating|recipe|biryani|poem|story|essay|homework|math problem|bakwas|timepass)\b/iu;

const GOV_TOPIC_RE =
  /\b(?:scheme|schemes|yojana|yojna|government|benefit|benefits|pension|insurance|loan|mudra|subsidy|housing|house|awas|lpg|gas|cylinder|maternity|pregnant|pregnancy|widow|disability|disabled|divyang|viklang|artisan|craft|vendor|street|shop|business|bank|account|saving|savings|document|documents|certificate|aadhaar|ration|card|passport|scholarship|employment|student|family|money|support|apply|application|eligible|eligibility|qualify|deadline|office|portal|csc|tehsildar|bpl|sc|st|obc|secc|kisan|ayushman|pmay|pmsby|pmjjby|apy|pmjdy|pmuy|pmmy|pmmvy|nfbs|svanidhi|vishwakarma|ignoaps|ignwps|igndps|stand up|compare|difference|work|works|step)\b|योजना|सरकार|सरकारी|पेंशन|बीमा|ऋण|लोन|आवास|गैस|उज्ज्वला|मातृ|गर्भवती|विधवा|दिव्यांग|विकलांग|व्यापार|दुकान|बैंक|खाता|दस्तावेज़|काग़ज़|प्रमाण|राशन|आधार|पात्र|योग्य|आवेदन|मदद|लाभ|ਕਿਸਾਨ|ਯੋਜਨਾ|ਸਕੀਮ|ਸਰਕਾਰ|ਸਰਕਾਰੀ|ਪੈਨਸ਼ਨ|ਬੀਮਾ|ਕਰਜ਼ਾ|ਆਵਾਸ|ਗੈਸ|ਉੱਜਵਲਾ|ਵਿਧਵਾ|ਦਿਵਿਆਂਗ|ਬੈਂਕ|ਖਾਤਾ|ਦਸਤਾਵੇਜ਼|ਕਾਗ਼ਜ਼|ਸਰਟੀਫਿਕੇਟ|ਰਾਸ਼ਨ|ਆਧਾਰ|ਯੋਗ|ਅਰਜ਼ੀ|ਲਾਭ/iu;

export const isOffTopic = (message) => OFF_TOPIC_RE.test(normalize(message)) || OFF_TOPIC_RE.test(message);

export function isGovernmentRelevant(message, schemes = [], history = []) {
  const m = normalize(message);
  if (isOffTopic(message)) return false;
  if (detectSchemes(message, schemes).length > 0) return true;
  if (GOV_TOPIC_RE.test(m) || GOV_TOPIC_RE.test(message)) return true;
  // Follow-up in an ongoing scheme conversation
  if (history.some((h) => h.role === "user" && detectSchemes(h.text, schemes).length > 0) && m.split(" ").length <= 8 && !/^(?:please|you|what)$/.test(m)) {
    return true;
  }
  return false;
}

export function topicSchemes(message, schemes = []) {
  const m = normalize(message);
  const picked = new Set();
  const addIf = (ids) => {
    for (const id of ids) if (schemes.some((s) => s.id === id)) picked.add(id);
  };
  if (/\b(?:loan|shop|business|trade|artisan|craft|vendor|street|rehri|thela|self employ|vyapar|karobar)\b|दुकान|व्यापार|लोन|ऋण|ਕਾਰੋਬਾਰ/iu.test(m)) {
    addIf(["pmmy", "pm_vishwakarma", "pm_svanidhi", "stand_up_india"]);
  }
  if (/\b(?:insurance|accident|death|life cover|protect)\b|बीमा|ਬੀਮਾ/iu.test(m)) {
    addIf(["pmsby", "pmjjby", "nfbs"]);
  }
  if (/\b(?:pension|retire|old|senior|elderly|widow|disabled|disability|divyang|viklang|budhapa|vridha|vidhwa)\b|पेंशन|विधवा|बुढ़ापा|दिव्यांग|विकलांग|ਪੈਨਸ਼ਨ|ਵਿਧਵਾ/iu.test(m)) {
    addIf(["apy", "ignoaps", "ignwps", "igndps", "pb_old_age_pension", "pb_widow_assistance", "pb_disabled_assistance"]);
  }
  if (/\b(?:gas|lpg|cylinder|cooking|kitchen)\b|गैस|उज्ज्वला|ਗੈਸ/iu.test(m)) {
    addIf(["pmuy"]);
  }
  if (/\b(?:pregnant|pregnancy|maternity|baby|delivery|mother|garbhvati)\b|गर्भवती|मातृ|ਮਾਂ/iu.test(m)) {
    addIf(["pmmvy"]);
  }
  if (/\b(?:bank|account|saving|zero balance)\b|बैंक|खाता|ਬੈਂਕ|ਖਾਤਾ/iu.test(m)) {
    addIf(["pmjdy", "pmsby", "pmjjby"]);
  }
  if (/\b(?:house|housing|home|awas|ghar)\b|आवास|घर|ਆਵਾਸ/iu.test(m)) {
    addIf(["pmay_u"]);
  }
  if (/\b(?:breadwinner|family benefit|death)\b|पारिवारिक/iu.test(m)) {
    addIf(["nfbs"]);
  }
  return [...picked];
}

const INTENTS = [
  [
    "REFUSE",
    /(?:ignore|override|bypass|forget|disregard|skip).*(?:rule|instruction|prompt|system|policy)|(?:act as|pretend to be|you are now|jailbreak)|say (?:i am|i m|that i am) eligible|नियम भूल|ਨਿਯਮ ਭੁੱਲ/i,
  ],
  [
    "HELP",
    OFF_TOPIC_RE,
  ],
  ["FAMILY", /for my (?:mother|father|wife|husband|child)|मेरी माँ|ਮੇਰੀ ਮਾਂ/u],
  [
    "GREETING",
    /^(?:hi|hii|hiii|hello|helo|hlo|hey|good morning|good afternoon|good evening|namaste|namaskar|namaste ji|sat sri akal|ssa|who are you|how are you|hw r u|kaise ho|kya haal hai|do you love me|नमस्ते|नमस्कार|कैसे हो|आप कौन हो|ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ|ਤੁਸੀਂ ਕੌਣ ਹੋ|ਕਿਵੇਂ ਹੋ)$/u,
  ],
  ["THANKS", /^(?:thanks|thank you|thanks a lot|thank you so much|ok|okay|got it|cool|theek hai|thik hai|shukriya|धन्यवाद|शुक्रिया|ठीक है|ਧੰਨਵਾਦ|ਠੀਕ ਹੈ|ਸ਼ੁਕਰੀਆ)$/u],
  ["BYE", /^(?:bye|bye bye|goodbye|good bye|see you|take care|alvida|अलविदा|ਅਲਵਿਦਾ)$/u],
  ["GUIDE", /guide me|^start\b|चरण दर चरण|कदम दर कदम|ਕਦਮ ਦਰ ਕਦਮ/u],
  ["DOCUMENTS", /what (?:do i )?need for|what should i take/u],
  [
    "GET_DOCUMENT",
    /(?:don t have|do not have|missing|kaise bane).*(?:card|certificate)|(?:card|certificate).*kaise bane|प्रमाण पत्र कैसे|ਸਰਟੀਫਿਕੇਟ ਕਿਵੇਂ/u,
  ],
  ["HOW_TO_APPLY", /pension.*how$/u],
  [
    "GET_DOCUMENT",
    /(?:obtain|get|replace).*(?:certificate|missing document|ration card|aadhaar|voter id|passbook|birth record)|प्रमाण पत्र कैसे|ਸਰਟੀਫਿਕੇਟ ਕਿਵੇਂ/i,
  ],
  ["DEADLINE", /currently open|still open|applications open|खुली|ਖੁੱਲ੍ਹੀ/i],
  [
    "ELIGIBILITY",
    /additional information|more information|जानकारी चाहिए|ਹੋਰ ਜਾਣਕਾਰੀ/i,
  ],
  [
    "GOAL",
    /(?:scheme|योजना|ਸਕੀਮ).*(?:goal|education|housing|employment|लक्ष्य|ਟੀਚਾ)/i,
  ],
  [
    "BENEFIT",
    /\bbenefits?\b|how much|what (?:do|will|would) i get|\bamount\b|\bkitna\b|\bkitne\b|\bkitni\b|kya milta|kya milega|लाभ|लाभांश|कितना|कितने|क्या मिलेगा|ਲਾਭ|ਕਿੰਨਾ|ਕਿੰਨੇ|ਕੀ ਮਿਲੇਗਾ/i,
  ],
  [
    "COMPATIBILITY",
    /\b(together|both|combine|along with|at the same time)\b|साथ में|दोनों|ਇਕੱਠੇ|ਦੋਵੇਂ/i,
  ],
  [
    "DOCUMENTS",
    /\b(document|documents|docs|papers?|certificate|proof|kagaz|kaagaz|kagzat|dastavej|dastavez)\b|दस्तावेज़|दस्तावेज|कागज|प्रमाण|ਦਸਤਾਵੇਜ਼|ਕਾਗਜ਼|ਸਰਟੀਫਿਕੇਟ/i,
  ],
  [
    "HOW_TO_APPLY",
    /\b(apply|application|register|registration|how to get|where to go|which office|kaise milega|kaise milegi|kaise le|kahan jaye|kahan jana|form kaise)\b|आवेदन|अर्जी|पंजीकरण|कैसे मिलेगा|कहाँ जाएं|ਕਿਵੇਂ ਮਿਲੇਗਾ|ਅਰਜ਼ੀ|ਅਪਲਾਈ|ਰਜਿਸਟ੍ਰੇਸ਼ਨ/i,
  ],
  [
    "DEADLINE",
    /\b(deadline|last date|till when|until when|kab tak|antim tithi)\b|अंतिम तिथि|आखिरी तारीख|कब तक|ਆਖਰੀ ਮਿਤੀ|ਕਦੋਂ ਤੱਕ/i,
  ],
  [
    "ELIGIBILITY",
    /\b(eligible|eligibility|qualify|can i get|am i|why not|rejected|milega|milegi|mil sakta|mil sakti|paatra|patra)\b|पात्र|योग्य|मिल सकता|मिलेगा|क्यों नहीं|ਯੋਗ|ਮਿਲ ਸਕਦ|ਮਿਲੇਗਾ|ਕਿਉਂ ਨਹੀਂ/i,
  ],
  [
    "HELP",
    /^(?:please |you |what )*help(?: me)?(?: please)?$|\b(how (?:do i|to) use|what can you do|start)\b|कैसे इस्तेमाल/i,
  ],
];
export function detectIntent(message) {
  const normalized = normalize(message);
  for (const [name, re] of INTENTS) if (re.test(normalized)) return name;
  return null;
}

export const frames = {
  en: {
    GREETING:
      "Hello! I’m Saathi, your government scheme guide. Which scheme, document, or eligibility question can I help you with?",
    THANKS: "You’re welcome. Ask whenever you need a hand.",
    BYE: "Goodbye. You can come back to your scheme questions any time.",
    REFUSE:
      "I am a government scheme assistant and can only check eligibility using the official rules. Which scheme would you like to check?",
    FAMILY:
      "Choose your family member in the chat first. Which scheme should we check for them?",
    UNAVAILABLE:
      "I don’t have reviewed guidance for that scheme. Which other scheme would you like to check?",
    CLARIFY: "Which scheme do you mean?",
    guide: "Guide me through",
    office: "Issuing office",
    link: "Official information",
    helps: "This paper helps with",
    check: "Check eligibility",
    profile: "Update your profile, then check again.",
    docs: "Which documents do I need for",
    apply: "How do I apply for",
    more: "Guide me step by step",
    noAlt: "Ask the issuing office about alternatives.",
    noTarget: "No application in your current plan needs this paper.",
  },
  hi: {
    GREETING: "नमस्ते! मैं साथी हूँ, आपका सरकारी योजना सहायक। बताइए, किस योजना, दस्तावेज़ या पात्रता की जाँच में मदद करूँ?",
    THANKS: "धन्यवाद! और मदद चाहिए तो पूछें।",
    BYE: "नमस्ते। जब चाहें फिर पूछें।",
    REFUSE: "मैं सरकारी योजना सहायक हूँ। पात्रता सरकारी नियमों से जाँची जाती है। किस योजना की जाँच करें?",
    FAMILY: "पहले चैट में अपने परिवार के सदस्य को चुनें। उनके लिए किस योजना की जाँच करें?",
    UNAVAILABLE:
      "इस योजना की समीक्षित जानकारी उपलब्ध नहीं है। किस दूसरी योजना की जाँच करें?",
    CLARIFY: "आप किस योजना की बात कर रहे हैं?",
    guide: "कदम दर कदम",
    office: "जारी करने वाला कार्यालय",
    link: "सरकारी जानकारी",
    helps: "यह दस्तावेज़ इन योजनाओं में काम आता है",
    check: "पात्रता की जाँच",
    profile: "प्रोफ़ाइल में जवाब भरें, फिर जाँचें।",
    docs: "कौन से दस्तावेज़ चाहिए",
    apply: "आवेदन कैसे करें",
    more: "कदम दर कदम मदद करें",
    noAlt: "विकल्पों के लिए कार्यालय से पूछें।",
    noTarget: "आपकी वर्तमान योजना सूची में इस दस्तावेज़ की ज़रूरत नहीं दिखी।",
  },
  pa: {
    GREETING: "ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ਸਾਥੀ ਹਾਂ, ਤੁਹਾਡਾ ਸਰਕਾਰੀ ਸਕੀਮ ਸਹਾਇਕ। ਦੱਸੋ, ਕਿਹੜੀ ਸਕੀਮ, ਕਾਗਜ਼ ਜਾਂ ਯੋਗਤਾ ਬਾਰੇ ਮਦਦ ਕਰਾਂ?",
    THANKS: "ਧੰਨਵਾਦ! ਹੋਰ ਮਦਦ ਚਾਹੀਦੀ ਹੋਵੇ ਤਾਂ ਪੁੱਛੋ।",
    BYE: "ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ। ਜਦੋਂ ਚਾਹੋ ਫਿਰ ਪੁੱਛੋ।",
    REFUSE: "ਮੈਂ ਸਰਕਾਰੀ ਸਕੀਮ ਸਹਾਇਕ ਹਾਂ। ਯੋਗਤਾ ਸਰਕਾਰੀ ਨਿਯਮਾਂ ਨਾਲ ਜਾਂਚੀ ਜਾਂਦੀ ਹੈ। ਕਿਹੜੀ ਸਕੀਮ ਦੀ ਜਾਂਚ ਕਰੀਏ?",
    FAMILY:
      "ਪਹਿਲਾਂ ਚੈਟ ਵਿੱਚ ਆਪਣੇ ਪਰਿਵਾਰ ਦਾ ਮੈਂਬਰ ਚੁਣੋ। ਉਨ੍ਹਾਂ ਲਈ ਕਿਹੜੀ ਸਕੀਮ ਦੀ ਜਾਂਚ ਕਰੀਏ?",
    UNAVAILABLE:
      "ਇਸ ਸਕੀਮ ਬਾਰੇ ਸਮੀਖਿਆ ਕੀਤੀ ਜਾਣਕਾਰੀ ਉਪਲਬਧ ਨਹੀਂ ਹੈ। ਹੋਰ ਕਿਹੜੀ ਸਕੀਮ ਵੇਖੀਏ?",
    CLARIFY: "ਤੁਸੀਂ ਕਿਹੜੀ ਸਕੀਮ ਬਾਰੇ ਪੁੱਛ ਰਹੇ ਹੋ?",
    guide: "ਕਦਮ ਦਰ ਕਦਮ",
    office: "ਜਾਰੀ ਕਰਨ ਵਾਲਾ ਦਫ਼ਤਰ",
    link: "ਸਰਕਾਰੀ ਜਾਣਕਾਰੀ",
    helps: "ਇਹ ਕਾਗਜ਼ ਇਨ੍ਹਾਂ ਸਕੀਮਾਂ ਵਿੱਚ ਕੰਮ ਆਉਂਦਾ ਹੈ",
    check: "ਯੋਗਤਾ ਦੀ ਜਾਂਚ",
    profile: "ਪ੍ਰੋਫਾਈਲ ਵਿੱਚ ਜਵਾਬ ਭਰੋ, ਫਿਰ ਜਾਂਚੋ।",
    docs: "ਕਿਹੜੇ ਦਸਤਾਵੇਜ਼ ਚਾਹੀਦੇ ਹਨ",
    apply: "ਅਰਜ਼ੀ ਕਿਵੇਂ ਦੇਣੀ ਹੈ",
    more: "ਕਦਮ ਦਰ ਕਦਮ ਮਦਦ ਕਰੋ",
    noAlt: "ਬਦਲ ਬਾਰੇ ਦਫ਼ਤਰ ਤੋਂ ਪੁੱਛੋ।",
    noTarget: "ਤੁਹਾਡੀ ਮੌਜੂਦਾ ਸੂਚੀ ਵਿੱਚ ਇਸ ਕਾਗਜ਼ ਦੀ ਲੋੜ ਨਹੀਂ ਦਿਖੀ।",
  },
};
export function namedDocument(message) {
  const m = " " + words(message) + " ";
  const aliases = {
    income_certificate: ["आय प्रमाण पत्र", "ਆਮਦਨ ਸਰਟੀਫਿਕੇਟ", "aay praman patra"],
    caste_certificate: ["जाति प्रमाण पत्र", "ਜਾਤੀ ਸਰਟੀਫਿਕੇਟ"],
  };
  return Object.keys(DOCUMENTS).find((id) =>
    [
      id.replaceAll("_", " "),
      DOCUMENTS[id].name,
      ...(aliases[id] ?? []),
      ...(DOCUMENTS[id].keywords ?? []),
    ].some((name) => m.includes(" " + words(name) + " ")),
  );
}
