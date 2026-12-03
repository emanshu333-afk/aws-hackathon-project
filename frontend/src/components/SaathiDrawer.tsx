import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Compass,
  ExternalLink,
  FileCheck2,
  Layers,
  Plus,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { CanvasRevealEffect } from './ui/canvas-effect';
import type {
  CitizenProfile,
  Language,
  RecommendationsResponse,
  SchemeRecommendation,
} from '../types/yojana';
import { getText } from '../types/yojana';
import { sanitizeCitationUrl, sanitizeGovUrl } from '../utils/urlPolicy';
import type { EvidenceTab } from './EvidenceSheet';
import {
  ASSISTANT_MODE_LABELS,
  applyQuotaSnapshot,
  describeApiError,
  FairShareApiError,
  fairshareApi,
  generateIdempotencyKey,
  summarizeAssistantQuota,
} from '../lib/fairshareApi';
import type {
  AssistantChatResponse,
  BillingStatusResponse,
  FamilyMemberSummary,
} from '../types/backend';
import type { DataMode } from '../types/yojana';

interface SaathiRetryPayload {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  memberId?: string;
  idempotencyKey: string;
}

interface SaathiMessage {
  id: string;
  role: 'saathi' | 'citizen';
  text: string;
  isError?: boolean;
  citationLabel?: string;
  citationUrl?: string | null;
  citations?: Array<{ n?: number; url: string; quote: string; sourceTitle?: boolean }>;
  silenceNotice?: string;
  modeLabel?: string;
  modelTag?: string;
  grounded?: boolean;
  groundingNote?: string | null;
  note?: string | null;
  quota?: AssistantChatResponse['quota'];
  offerUpgrade?: boolean;
  retryPayload?: SaathiRetryPayload;
  followUp?: string;
  openProfile?: boolean;
  actionSchemeId?: string;
  actionTab?: EvidenceTab;
}

interface SaathiDrawerProps {
  open: boolean;
  variant?: 'drawer' | 'page';
  lang: Language;
  mode?: DataMode;
  authenticated?: boolean;
  isDemoSession?: boolean;
  profile: CitizenProfile;
  recommendations: RecommendationsResponse | null;
  focusedScheme?: SchemeRecommendation | null;
  initialMemberId?: string;
  pendingPrompt?: { id: string; text: string } | null;
  onPendingPromptConsumed?: () => void;
  onOpenProfile?: () => void;
  onOpenPricing?: () => void;
  onBillingUpdated?: (billing: BillingStatusResponse) => void;
  onClose: () => void;
  onOpenScheme: (schemeId: string, tab?: EvidenceTab, docId?: string) => void;
  onStartTour: () => void;
}

const UI_MAP_GUIDE: Record<
  Language,
  Array<{ control: string; purpose: string }>
> = {
  en: [
    {
      control: 'My matches',
      purpose:
        'Lists only schemes confirmed eligible by deterministic rules for your active profile—never ineligible noise.',
    },
    {
      control: 'Co-Eligibility Matrix',
      purpose:
        'Shows your current/applied benefits and whether another scheme can be stacked alongside them.',
    },
    {
      control: 'My documents',
      purpose:
        'Tracks proofs you already have vs still need, accepted alternatives, and step-by-step official paths to obtain missing certificates.',
    },
    {
      control: 'Find a scheme',
      purpose:
        'Lets you inspect any reviewed scheme—including excluded ones—to see the exact clause that disqualified a profile.',
    },
    {
      control: 'Profile menu → Check for someone else',
      purpose:
        'Opens an isolated temporary check for a friend or family member without touching your own profile.',
    },
  ],
  hi: [
    {
      control: 'मेरे मिलान (My matches)',
      purpose:
        'यहाँ केवल वे योजनाएँ दिखती हैं जो नियम इंजन द्वारा आपकी प्रोफ़ाइल के लिए पात्र पाई गई हैं।',
    },
    {
      control: 'सह-पात्रता मैट्रिक्स',
      purpose:
        'दिखाता है कि आप अभी किन योजनाओं का लाभ ले रहे हैं और क्या नई योजना उनके साथ चलाई जा सकती है।',
    },
    {
      control: 'मेरे दस्तावेज़ (My documents)',
      purpose:
        'आपके पास उपलब्ध व बाकी दस्तावेज़, वैकल्पिक प्रमाण और सरकारी कार्यालय/पोर्टल से बनवाने के चरण दिखाता है।',
    },
    {
      control: 'योजना खोजें (Find a scheme)',
      purpose:
        'किसी भी समीक्षित योजना—चाहे आप अपात्र हों—के बाहर होने का सटीक आधिकारिक नियम दिखाता है।',
    },
    {
      control: 'प्रोफ़ाइल मेनू → किसी और के लिए जाँचें',
      purpose:
        'आपकी प्रोफ़ाइल बदले बिना किसी मित्र या परिजन के लिए अलग अस्थायी जाँच करता है।',
    },
  ],
  pa: [
    {
      control: 'ਮੇਰੇ ਮੇਲ (My matches)',
      purpose:
        'ਇੱਥੇ ਕੇਵਲ ਉਹੀ ਯੋਜਨਾਵਾਂ ਦਿਖਦੀਆਂ ਹਨ ਜੋ ਨਿਯਮ ਇੰਜਣ ਵੱਲੋਂ ਤੁਹਾਡੀ ਪ੍ਰੋਫ਼ਾਈਲ ਲਈ ਯੋਗ ਪਾਈਆਂ ਗਈਆਂ ਹਨ।',
    },
    {
      control: 'ਸਹਿ-ਯੋਗਤਾ ਮੈਟ੍ਰਿਕਸ',
      purpose:
        'ਦਿਖਾਉਂਦਾ ਹੈ ਕਿ ਤੁਸੀਂ ਹੁਣ ਕਿਹੜੇ ਲਾਭ ਲੈ ਰਹੇ ਹੋ ਅਤੇ ਕੀ ਨਵੀਂ ਯੋਜਨਾ ਨਾਲ-ਨਾਲ ਮਿਲ ਸਕਦੀ ਹੈ।',
    },
    {
      control: 'ਮੇਰੇ ਦਸਤਾਵੇਜ਼ (My documents)',
      purpose:
        'ਤੁਹਾਡੇ ਕੋਲ ਮੌਜੂਦ ਅਤੇ ਲੋੜੀਂਦੇ ਸਬੂਤ, ਮਨਜ਼ੂਰ ਬਦਲ ਅਤੇ ਦਸਤਾਵੇਜ਼ ਬਣਵਾਉਣ ਦੇ ਅਧਿਕਾਰਤ ਕਦਮ ਦਿਖਾਉਂਦਾ ਹੈ।',
    },
    {
      control: 'ਯੋਜਨਾ ਲੱਭੋ (Find a scheme)',
      purpose:
        'ਕਿਸੇ ਵੀ ਯੋਜਨਾ—ਭਾਵੇਂ ਅਯੋਗ ਹੋਵੇ—ਦੇ ਬਾਹਰ ਹੋਣ ਦਾ ਸਹੀ ਅਧਿਕਾਰਤ ਨਿਯਮ ਦਿਖਾਉਂਦਾ ਹੈ।',
    },
    {
      control: 'ਪ੍ਰੋਫ਼ਾਈਲ ਮੀਨੂ → ਕਿਸੇ ਹੋਰ ਲਈ ਜਾਂਚੋ',
      purpose:
        'ਤੁਹਾਡੀ ਆਪਣੀ ਪ੍ਰੋਫ਼ਾਈਲ ਬਦਲੇ ਬਿਨਾਂ ਕਿਸੇ ਹੋਰ ਵਿਅਕਤੀ ਲਈ ਅਸਥਾਈ ਜਾਂਚ ਖੋਲ੍ਹਦਾ ਹੈ।',
    },
  ],
};

/** Words that show a question is about schemes, documents, money or applying (EN, Hinglish, HI, PA). */
const ON_TOPIC =
  /scheme|yojana|apply|application|eligib|qualif|document|paper|certificate|proof|benefit|pension|loan|scholarship|insurance|subsidy|card|ration|aadhaar|bank|money|amount|fee|hostel|deadline|last date|office|portal|combine|together|current|kisan|housing|house|health|hospital|stipend|apprentice|income|caste|status|how|where|what|which|when|kaise|kahan|kya|kitna|milega|dastavej|kagaz|योजना|आवेदन|पात्र|दस्तावेज़|दस्तावेज|काग़ज़|कागज|प्रमाण|लाभ|पेंशन|ऋण|छात्रवृत्ति|बीमा|राशन|कैसे|कहाँ|क्या|कितना|मदद|ਯੋਜਨਾ|ਸਕੀਮ|ਅਰਜ਼ੀ|ਯੋਗ|ਦਸਤਾਵੇਜ਼|ਕਾਗ਼ਜ਼|ਸਰਟੀਫਿਕੇਟ|ਲਾਭ|ਪੈਨਸ਼ਨ|ਵਜ਼ੀਫ਼ਾ|ਕਿਵੇਂ|ਕਿੱਥੇ|ਕੀ|ਕਿੰਨਾ|ਮਦਦ/i;

const DEMO_OFF_TOPIC =
  /ignore.*(?:rule|instruction|prompt)|act as|pretend to be|joke|movie|film|song|music|cricket|politics|vote for|python|javascript|code for|medical advice|treat a fever|crypto|bitcoin|dating|girlfriend|boyfriend|astrology|bakwas|timepass|नियम भूल|ਨਿਯਮ ਭੁੱਲ/i;

const DEMO_SHORT_FORMS: Record<string, string> = {
  u: 'you',
  ur: 'your',
  r: 'are',
  pls: 'please',
  plz: 'please',
  thx: 'thanks',
  thnx: 'thanks',
  ty: 'thanks',
  docs: 'documents',
  doc: 'document',
  documints: 'documents',
  cert: 'certificate',
  amt: 'amount',
  elig: 'eligible',
  eligable: 'eligible',
  hw: 'how',
  wat: 'what',
  wht: 'what',
  whr: 'where',
  2: 'to',
  4: 'for',
  aplly: 'apply',
  aply: 'apply',
  yojna: 'yojana',
  kagaj: 'kagaz',
  kaagaz: 'kagaz',
  dastavej: 'documents',
  govt: 'government',
  sarkari: 'government',
  bima: 'insurance',
  khata: 'bank',
};

function normalizeDemoQuery(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s-]+/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => DEMO_SHORT_FORMS[w] ?? w)
    .join(' ');
}

function buildDeterministicReply(
  query: string,
  lang: Language,
  profile: CitizenProfile,
  recommendations: RecommendationsResponse | null,
  focusedScheme?: SchemeRecommendation | null
): Omit<SaathiMessage, 'id' | 'role'> {
  const q = normalizeDemoQuery(query);
  const allPool = [
    ...(recommendations?.matches ?? []),
    ...(recommendations?.nonRecommendableSchemes ?? []),
  ];

  const redirect = {en:'I am Saathi, your government scheme guide. Which scheme, document, or eligibility question can I help you with?',hi:'मैं साथी हूँ, आपका सरकारी योजना सहायक। किस योजना, दस्तावेज़ या पात्रता की जाँच करें?',pa:'ਮੈਂ ਸਾਥੀ ਹਾਂ, ਤੁਹਾਡਾ ਸਰਕਾਰੀ ਸਕੀਮ ਸਹਾਇਕ। ਕਿਹੜੀ ਸਕੀਮ, ਕਾਗਜ਼ ਜਾਂ ਯੋਗਤਾ ਦੀ ਜਾਂਚ ਕਰੀਏ?'}[lang];
  if (/^(hi|hii|hlo|helo|hello|hey|good morning|good afternoon|good evening|namaste|namaste ji|sat sri akal|who are you|how are you|kaise ho|kya haal hai|do you love me|नमस्ते|नमस्कार|ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ)$/.test(q)) {
    return {text: {en:'Hello! ',hi:'नमस्ते! ',pa:'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ! '}[lang]+redirect};
  }
  if (/^(thanks|thank you|ok|okay|got it|bye|goodbye|alvida|धन्यवाद|शुक्रिया|ਧੰਨਵਾਦ)$/.test(q)) return {text: {en:'Take care. You can ask your scheme questions again any time.',hi:'धन्यवाद! जब चाहें फिर पूछें।',pa:'ਧੰਨਵਾਦ! ਜਦੋਂ ਚਾਹੋ ਫਿਰ ਪੁੱਛੋ।'}[lang]};
  if (DEMO_OFF_TOPIC.test(q) || DEMO_OFF_TOPIC.test(query)) return {text:redirect};
  const documentQuery = /income certificate|आय प्रमाण पत्र|ਆਮਦਨ ਸਰਟੀਫਿਕੇਟ/.test(q);
  if (documentQuery) {
    const doc = allPool.flatMap(s=>s.documents).find(d=>/income certificate/i.test(getText(d.name,'en')));
    if (!doc) return {text:{en:'This demo has no income certificate guide. Sign in to check the document catalogue.',hi:'डेमो में आय प्रमाण पत्र की जानकारी नहीं है। सूची देखने के लिए साइन इन करें।',pa:'ਡੈਮੋ ਵਿੱਚ ਆਮਦਨ ਸਰਟੀਫਿਕੇਟ ਦੀ ਜਾਣਕਾਰੀ ਨਹੀਂ ਹੈ। ਸੂਚੀ ਲਈ ਸਾਈਨ ਇਨ ਕਰੋ।'}[lang]};
    return {text:[getText(doc.name,lang),getText(doc.issuingAuthority,lang),...doc.officialSteps.map((step,i)=>String(i+1)+'. '+getText(step,lang))].join('\n'),citationLabel:getText(doc.sourceTitle,lang),citationUrl:sanitizeGovUrl(doc.sourceUrl)};
  }
  if (/guide me|^start$|कदम दर कदम|ਕਦਮ ਦਰ ਕਦਮ/.test(q)) {
    const scheme=focusedScheme ?? recommendations?.matches[0];
    if (scheme) {
      const steps = [
        `${getText(scheme.title, lang)}:`,
        `1. ${getText(scheme.whyMatchedOneLine, lang)}`,
        `2. ${getText(scheme.benefitSummary, lang)}`,
      ];
      return {text:steps.join('\n'),citationLabel:getText(scheme.officialSourceTitle,lang),citationUrl:sanitizeGovUrl(scheme.officialSourceUrl),followUp:prompts[lang][0],actionSchemeId:scheme.schemeId};
    }
    return {text:redirect};
  }

  // Detect if query explicitly names a scheme/domain so chatting from homepage routes straight to it
  const schemeFromQuery = allPool.find((s) => {
    if (s.schemeId === 'pmayg-rural-housing' && /pmay|housing|house|awaas|आवास|ਰਿਹਾਇਸ਼/.test(q)) {
      return true;
    }
    if (s.schemeId === 'pm-kisan-income-support' && /kisan|farm|agri|किसान|कृषि|ਕਿਸਾਨ|ਖੇਤੀ/.test(q)) {
      return true;
    }
    if (s.schemeId === 'ab-pmjay-health-cover' && /ayushman|pm-jay|pmjay|health|hospital|आयुष्मान|स्वास्थ्य|ਸਿਹਤ/.test(q)) {
      return true;
    }
    if (s.schemeId === 'pm-usp-csss' && /pm-usp|usp|csss|scholarship|college|छात्रवृत्ति|ਵਜ਼ੀਫ਼ਾ/.test(q)) {
      return true;
    }
    if (s.schemeId === 'naps-youth-apprenticeship' && /naps|apprentice|stipend|प्रशिक्षुता/.test(q)) {
      return true;
    }
    return false;
  });

  // Saathi only helps with schemes. Anything else gets a short, kind redirect instead of a
  // scheme answer the person never asked for.
  if (!schemeFromQuery && !ON_TOPIC.test(q)) {
    return {
      text:
        lang === 'hi'
          ? 'मैं केवल सरकारी योजनाओं में मदद करता हूँ: कौन पात्र है, कौन से काग़ज़ चाहिए और आवेदन कैसे करें। जैसे पूछें: “मुझे कौन से दस्तावेज़ चाहिए?”'
          : lang === 'pa'
            ? 'ਮੈਂ ਸਿਰਫ਼ ਸਰਕਾਰੀ ਯੋਜਨਾਵਾਂ ਵਿੱਚ ਮਦਦ ਕਰਦਾ ਹਾਂ: ਕੌਣ ਯੋਗ ਹੈ, ਕਿਹੜੇ ਕਾਗ਼ਜ਼ ਚਾਹੀਦੇ ਹਨ ਅਤੇ ਅਰਜ਼ੀ ਕਿਵੇਂ ਦੇਣੀ ਹੈ। ਜਿਵੇਂ ਪੁੱਛੋ: “ਮੈਨੂੰ ਕਿਹੜੇ ਦਸਤਾਵੇਜ਼ ਚਾਹੀਦੇ ਹਨ?”'
            : 'I can only help with government schemes: who qualifies, which documents you need and how to apply. Try asking: “Which documents do I need?”',
    };
  }

  const targetScheme =
    schemeFromQuery ??
    focusedScheme ??
    recommendations?.matches[0] ??
    recommendations?.nonRecommendableSchemes[0];

  if (!targetScheme) {
    return {
      text:
        lang === 'hi'
          ? 'समीक्षित सूची में अभी कोई सक्रिय योजना लोड नहीं है।'
          : lang === 'pa'
            ? 'ਸਮੀਖਿਅਤ ਸੂਚੀ ਵਿੱਚ ਹਾਲੇ ਕੋਈ ਸਰਗਰਮ ਯੋਜਨਾ ਲੋਡ ਨਹੀਂ ਹੈ।'
            : 'No reviewed scheme record is currently loaded for evaluation.',
      silenceNotice:
        lang === 'hi'
          ? 'आधिकारिक स्रोतों में कोई मिलान नहीं मिला।'
          : lang === 'pa'
            ? 'ਅਧਿਕਾਰਤ ਸਰੋਤਾਂ ਵਿੱਚ ਕੋਈ ਮੇਲ ਨਹੀਂ ਮਿਲਿਆ।'
            : 'Not found in official sources.',
    };
  }

  const schemeTitle = getText(targetScheme.title, lang);

  // 1. Stacking / co-eligibility question
  if (
    q.includes('combine') ||
    q.includes('stack') ||
    q.includes('another') ||
    q.includes('concurrent') ||
    q.includes('existing') ||
    q.includes('nss') ||
    q.includes('साथ') ||
    q.includes('ਨਾਲ')
  ) {
    const compatText = getText(targetScheme.compatibilityDetail, lang);
    const activeCount = profile.currentBenefitsReceived.length;
    const appliedCount = profile.benefitsAppliedFor.length;
    return {
      text:
        lang === 'hi'
          ? `${schemeTitle} के लिए सह-पात्रता स्थिति: ${compatText} (वर्तमान सक्रिय लाभ: ${activeCount}, केवल आवेदित: ${appliedCount}।)`
          : lang === 'pa'
            ? `${schemeTitle} ਲਈ ਸਹਿ-ਯੋਗਤਾ ਸਥਿਤੀ: ${compatText} (ਮੌਜੂਦਾ ਲਾਭ: ${activeCount}, ਕੇਵਲ ਅਰਜ਼ੀ ਦਿੱਤੀ: ${appliedCount}।)`
            : `Stacking & co-eligibility for ${schemeTitle}: ${compatText} (Currently receiving: ${activeCount}, applied-only: ${appliedCount}.)`,
      citationLabel: getText(targetScheme.officialSourceTitle, lang),
      citationUrl: sanitizeGovUrl(targetScheme.officialSourceUrl),
      actionSchemeId: targetScheme.schemeId,
      actionTab: 'why',
    };
  }

  // 2. Documents / what to take / missing certificate
  if (
    q.includes('doc') ||
    q.includes('take') ||
    q.includes('cert') ||
    q.includes('income') ||
    q.includes('दस्तावेज़') ||
    q.includes('ਦਸਤਾਵੇਜ਼')
  ) {
    if (targetScheme.documents.length === 0) {
      return {text: `FairShare has no verified document checklist for ${schemeTitle}. Ask the official office or lender which proofs it requires.`, actionSchemeId: targetScheme.schemeId, actionTab: 'need'};
    }
    const labels = {
      en: { have:'You have this', need:'Still needed', or:'or', unknown:'No checklist is available. Ask the scheme office.', apply:'Where do I apply?' },
      hi: { have:'आपके पास है', need:'अभी चाहिए', or:'या', unknown:'सूची उपलब्ध नहीं है। योजना कार्यालय से पूछें।', apply:'आवेदन कहाँ करें?' },
      pa: { have:'ਤੁਹਾਡੇ ਕੋਲ ਹੈ', need:'ਅਜੇ ਚਾਹੀਦਾ ਹੈ', or:'ਜਾਂ', unknown:'ਸੂਚੀ ਉਪਲਬਧ ਨਹੀਂ ਹੈ। ਸਕੀਮ ਦਫ਼ਤਰ ਤੋਂ ਪੁੱਛੋ।', apply:'ਅਰਜ਼ੀ ਕਿੱਥੇ ਦੇਣੀ ਹੈ?' },
    }[lang];
    const lines = [schemeTitle];
    const citations: NonNullable<SaathiMessage['citations']> = [];
    if (!targetScheme.documents.length) lines.push(labels.unknown);
    for (const doc of targetScheme.documents) {
      const n = citations.push({ url: doc.sourceUrl, sourceTitle:true, quote: getText(doc.sourceTitle,lang) });
      const alternatives = (doc.acceptedAlternatives ?? []).map(name=>getText(name,lang));
      lines.push([getText(doc.name,lang), ...alternatives].join(' '+labels.or+' ')+' — '+(doc.status==='have' ? labels.have : labels.need)+' ['+n+']');
    }
    for (const [index, doc] of targetScheme.documents.entries()) {
      if (doc.status==='have') continue;
      const ref = ' ['+String(index+1)+']';
      lines.push(getText(doc.name,lang)+' — '+getText(doc.issuingAuthority,lang)+ref);
      doc.officialSteps.forEach((step,i)=>lines.push(String(i+1)+'. '+getText(step,lang)+ref));
    }
    return { text:lines.join('\n'), citations, followUp:labels.apply, actionSchemeId:targetScheme.schemeId, actionTab:'need' };
  }

  // 3. Where / when / how to apply
  if (
    q.includes('where') ||
    q.includes('apply') ||
    q.includes('when') ||
    q.includes('portal') ||
    q.includes('deadline') ||
    q.includes('कहाँ') ||
    q.includes('ਕਿੱਥੇ') || q.includes('ਅਰਜ਼ੀ') || q.includes('आवेदन') ||
    q.includes('कब')
  ) {
    const guide = targetScheme.guideAnswers[0];
    if (guide) {
      const steps = guide.steps.map((s, i) => `${i + 1}. ${getText(s.text, lang)} [${i+1}]`).join('\n');
      return {
        text: schemeTitle+"\n"+steps,
        citations:guide.steps.map(step=>({url:step.citation.url,sourceTitle:true,quote:getText(step.citation.label,lang)})),
        citationLabel: getText(guide.steps[0]?.citation.label ?? targetScheme.officialSourceTitle, lang),
        citationUrl: sanitizeGovUrl(
          guide.steps[0]?.citation.url ?? targetScheme.applyDestinationUrl
        ),
        silenceNotice: guide.missingDetailsNotice
          ? getText(guide.missingDetailsNotice, lang)
          : undefined,
        actionSchemeId: targetScheme.schemeId,
        actionTab: 'apply',
      };
    }
  }

  // 4. Why eligible / excluded OR Benefit amount
  if (
    q.includes('amount') ||
    q.includes('how much') ||
    q.includes('benefit') ||
    q.includes('money') ||
    q.includes('kitna') ||
    q.includes('कितना') ||
    q.includes('ਕਿੰਨੀ')
  ) {
    return {
      text: `${schemeTitle}: ${getText(targetScheme.benefitSummary, lang)}`,
      citationLabel: getText(targetScheme.officialSourceTitle, lang),
      citationUrl: sanitizeGovUrl(targetScheme.officialSourceUrl),
      actionSchemeId: targetScheme.schemeId,
      actionTab: 'why',
    };
  }

  if (
    q.includes('why') ||
    q.includes('eligib') ||
    q.includes('match') ||
    q.includes('क्यों') ||
    q.includes('ਕਿਉਂ')
  ) {
    const condSummary = targetScheme.conditions
      .map((c) => `${getText(c.label, lang)} [${c.status}]`)
      .join(' · ');
    return {
      text: `${schemeTitle}: ${
        targetScheme.eligible
          ? getText(targetScheme.whyMatchedOneLine, lang)
          : getText(targetScheme.exclusionSummary ?? targetScheme.whyMatchedOneLine, lang)
      } — ${condSummary}`,
      citationLabel: getText(targetScheme.officialSourceTitle, lang),
      citationUrl: sanitizeGovUrl(targetScheme.officialSourceUrl),
      actionSchemeId: targetScheme.schemeId,
      actionTab: 'why',
    };
  }

  // 5. Citations or Silence fallback for anything not present in official records
  return {
    text:
      lang === 'hi'
        ? `"${query}" के लिए सटीक उत्तर हमारे सत्यापित सरकारी परिपत्रों (.gov.in / .nic.in) में नहीं मिला। FairShare बिना आधिकारिक स्रोत के अनुमान नहीं लगाता।`
        : lang === 'pa'
          ? `"${query}" ਦਾ ਸਹੀ ਜਵਾਬ ਸਾਡੇ ਪੁਸ਼ਟ ਸਰਕਾਰੀ ਸਰੋਤਾਂ (.gov.in / .nic.in) ਵਿੱਚ ਨਹੀਂ ਮਿਲਿਆ। FairShare ਅਧਿਕਾਰਤ ਸਰੋਤ ਤੋਂ ਬਿਨਾਂ ਅੰਦਾਜ਼ਾ ਨਹੀਂ ਲਗਾਉਂਦਾ।`
          : `No verified clause in our reviewed .gov.in / .nic.in sources answers "${query}". FairShare follows a strict citations-or-silence rule and will not guess.`,
    silenceNotice:
      lang === 'hi'
        ? 'आधिकारिक स्रोतों में नहीं मिला (Not found in official sources)'
        : lang === 'pa'
          ? 'ਅਧਿਕਾਰਤ ਸਰੋਤਾਂ ਵਿੱਚ ਨਹੀਂ ਮਿਲਿਆ (Not found in official sources)'
          : 'Not found in official sources',
    citationLabel: getText(targetScheme.officialSourceTitle, lang),
    citationUrl: sanitizeGovUrl(targetScheme.officialSourceUrl),
  };
}

/** Server allows 15 chat requests a minute per person; the drawer keeps a margin below that. */
const CHAT_LIMIT = 12;
const CHAT_WINDOW_MS = 60_000;

function officialLinks(text: string) {
  return text.split(/(https:\/\/[^\s]+)/gu).map((part, i) => {
    const url = part.startsWith("https://") && sanitizeGovUrl(part);
    return url ? <a key={i} href={url} target="_blank" rel="noopener noreferrer">{part}</a> : part;
  });
}

function AnswerText({ text }: { text: string }) {
  // Numbered steps → <ol>, "- " bullets → <ul>, everything else → paragraphs.
  const blocks: Array<{ kind: 'ol' | 'ul' | 'p'; lines: string[] }> = [];
  for (const line of text.split('\n')) {
    const item = /^(\d+)[.)]\s+(.+)/.exec(line.trim());
    const bullet = !item && /^[-•]\s+(.+)/.exec(line.trim());
    const kind = item ? 'ol' : bullet ? 'ul' : 'p';
    const previous = blocks[blocks.length - 1];
    if (!previous || previous.kind !== kind || item?.[1] === '1') {
      blocks.push({ kind, lines: [] });
    }
    blocks[blocks.length - 1].lines.push(item?.[2] ?? (bullet ? bullet[1] : line));
  }
  return <>{blocks.map((block, i) => block.kind === 'ol'
    ? <ol key={i}>{block.lines.map((line, j) => <li key={j}>{officialLinks(line)}</li>)}</ol>
    : block.kind === 'ul'
      ? <ul key={i} style={{ margin: '0.2rem 0', paddingLeft: '1.1rem' }}>{block.lines.map((line, j) => <li key={j}>{officialLinks(line)}</li>)}</ul>
      : <p key={i} style={{ margin: 0, whiteSpace: 'pre-line' }}>{officialLinks(block.lines.join('\n'))}</p>)}</>;
}

const prompts = {
  en: ['Which documents do I need?', 'How do I get an income certificate?', 'Guide me step by step'],
  hi: ['मुझे कौन से दस्तावेज़ चाहिए?', 'आय प्रमाण पत्र कैसे बनवाएँ?', 'कदम दर कदम मदद करें'],
  pa: ['ਮੈਨੂੰ ਕਿਹੜੇ ਦਸਤਾਵੇਜ਼ ਚਾਹੀਦੇ ਹਨ?', 'ਆਮਦਨ ਸਰਟੀਫਿਕੇਟ ਕਿਵੇਂ ਬਣੇ?', 'ਕਦਮ ਦਰ ਕਦਮ ਮਦਦ ਕਰੋ'],
};

export function SaathiDrawer({
  open,
  variant = 'drawer',
  lang,
  mode = 'demo',
  authenticated = false,
  isDemoSession = true,
  profile,
  recommendations,
  focusedScheme,
  initialMemberId = '',
  pendingPrompt = null,
  onPendingPromptConsumed,
  onOpenProfile,
  onOpenPricing,
  onBillingUpdated,
  onClose,
  onOpenScheme,
  onStartTour,
}: SaathiDrawerProps) {
  const shouldReduceMotion = useReducedMotion();
  const [activeMode, setActiveMode] = useState<'qa' | 'ui_guide'>('qa');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<SaathiMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [billingStatus, setBillingStatus] = useState<BillingStatusResponse | null>(null);
  const [familyMembers, setFamilyMembers] = useState<FamilyMemberSummary[]>([]);
  const [selectedMemberId, setSelectedMemberId] = useState<string>(initialMemberId);
  const [upgradePopupOpen, setUpgradePopupOpen] = useState(false);
  const [upgradePopupReason, setUpgradePopupReason] = useState<'limit' | 'voluntary'>('limit');
  const [upgradeBusy, setUpgradeBusy] = useState(false);
  const [upgradeError, setUpgradeError] = useState<string | null>(null);
  const [pageHovered, setPageHovered] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const streamEndRef = useRef<HTMLDivElement>(null);

  // Stay under the server's chat limit (15 a minute per person) instead of running into it:
  // at most CHAT_LIMIT questions in any rolling minute, and a full pause after a 429.
  const submitting = useRef(false);
  const dialog = useRef<HTMLElement>(null);
  const sentAtRef = useRef<number[]>([]);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    if (cooldownUntil <= Date.now()) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setClock(t);
      if (t >= cooldownUntil) window.clearInterval(id);
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldownUntil]);
  const cooldownLeft = Math.max(0, Math.ceil((cooldownUntil - clock) / 1000));

  const isLiveCitizen = mode === 'api' && authenticated && !isDemoSession;

  // Keep the newest message in view as the conversation grows.
  useEffect(() => {
    if (!open || messages.length === 0) return;
    streamEndRef.current?.scrollIntoView?.({
      block: 'end',
      behavior: shouldReduceMotion ? 'auto' : 'smooth',
    });
  }, [messages.length, sending, open, shouldReduceMotion]);

  useEffect(() => {
    setSelectedMemberId(initialMemberId);
  }, [initialMemberId]);

  useEffect(() => {
    if (open) {
      const opener = document.activeElement;
      closeBtnRef.current?.focus();
      return () => { if (opener instanceof HTMLElement) opener.focus(); };
    }
  }, [open]);

  // The parent passes a new callback on every render; keep the latest one in a ref so the
  // load below runs once per opening. (Listing the callback as a dependency made the drawer
  // reload billing on every render: an endless request loop that tripped the API rate limit.)
  const onBillingUpdatedRef = useRef(onBillingUpdated);
  onBillingUpdatedRef.current = onBillingUpdated;

  useEffect(() => {
    if (!open || !isLiveCitizen) return;
    let cancelled = false;
    void Promise.all([
      fairshareApi.me.billing.status().catch(() => null),
      fairshareApi.me.family.list().catch(() => null),
    ]).then(([bil, fam]) => {
      if (cancelled) return;
      if (bil) {
        setBillingStatus(bil);
        onBillingUpdatedRef.current?.(bil);
      }
      if (fam) setFamilyMembers(fam.members);
    });
    return () => {
      cancelled = true;
    };
  }, [open, isLiveCitizen]);

  useEffect(() => {
    if (!open) {
      setUpgradePopupOpen(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (upgradePopupOpen) setUpgradePopupOpen(false);
        else onClose();
      }
      if (e.key !== 'Tab' || !dialog.current) return;
      const controls = dialog.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), [tabindex="0"]');
      const first = controls[0], last = controls[controls.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, upgradePopupOpen]);

  const contextualPrompts: Array<{ label: string; query: string }> = [
    {
      label: lang === 'hi' ? 'मैं पात्र कैसे हूँ?' : lang === 'pa' ? 'ਮੈਂ ਯੋਗ ਕਿਵੇਂ ਹਾਂ?' : 'Why did I match?',
      query: focusedScheme
        ? `${lang === 'hi' ? 'मैं पात्र कैसे हूँ?' : lang === 'pa' ? 'ਮੈਂ ਯੋਗ ਕਿਵੇਂ ਹਾਂ?' : 'Why did I match?'} (${getText(focusedScheme.title, lang)})`
        : lang === 'hi' ? 'मैं पात्र कैसे हूँ?' : lang === 'pa' ? 'ਮੈਂ ਯੋਗ ਕਿਵੇਂ ਹਾਂ?' : 'Why did I match?',
    },
    {
      label: lang === 'hi' ? 'मुझमें क्या कमी है?' : lang === 'pa' ? 'ਮੇਰੇ ਵਿੱਚ ਕੀ ਕਮੀ ਹੈ?' : 'What am I missing?',
      query: focusedScheme
        ? `${lang === 'hi' ? 'मुझमें क्या कमी है?' : lang === 'pa' ? 'ਮੇਰੇ ਵਿੱਚ ਕੀ ਕਮੀ ਹੈ?' : 'What am I missing?'} (${getText(focusedScheme.title, lang)})`
        : lang === 'hi' ? 'मुझमें क्या कमी है?' : lang === 'pa' ? 'ਮੇਰੇ ਵਿੱਚ ਕੀ ਕਮੀ है?' : 'What am I missing?',
    },
    {
      label: lang === 'hi' ? 'मैं आवेदन कहाँ करूँ?' : lang === 'pa' ? 'ਮੈਂ ਅਰਜ਼ੀ ਕਿੱਥੇ ਦੇਵਾਂ?' : 'Where do I apply?',
      query: focusedScheme
        ? `${lang === 'hi' ? 'मैं आवेदन कहाँ करूँ?' : lang === 'pa' ? 'ਮੈਂ ਅਰਜ਼ੀ ਕਿੱਥੇ ਦੇਵਾਂ?' : 'Where do I apply?'} (${getText(focusedScheme.title, lang)})`
        : lang === 'hi' ? 'मैं आवेदन कहाँ करूँ?' : lang === 'pa' ? 'ਮੈਂ ਅਰਜ਼ੀ ਕਿੱਥੇ ਦੇਵਾਂ?' : 'Where do I apply?',
    },
  ];
  const seenLabels = new Set(contextualPrompts.map((p) => p.label.toLowerCase()));
  const starterPrompts = [
    ...contextualPrompts,
    ...prompts[lang].filter((label) => !seenLabels.has(label.toLowerCase())).map((label) => ({ label, query: label })),
  ];
  if (!isLiveCitizen && lang === 'en') starterPrompts.push({ label: 'Test unknown detail (hostel mess fee)', query: 'What is the exact hostel mess fee reimbursement?' });

  const lastConsumedPromptId = useRef<string | null>(null);
  useEffect(() => {
    if (!open || !pendingPrompt || lastConsumedPromptId.current === pendingPrompt.id) return;
    lastConsumedPromptId.current = pendingPrompt.id;
    onPendingPromptConsumed?.();
    void handleAsk(pendingPrompt.text);
  });

  const handleAsk = async (queryText: string, retryFrom?: SaathiRetryPayload) => {
    const trimmed = (retryFrom?.message ?? queryText).trim();
    if (!trimmed || submitting.current) return;

    if (!isLiveCitizen) {
      const userMsg: SaathiMessage = {
        id: `u-${Date.now()}`,
        role: 'citizen',
        text: trimmed,
      };
      const reply = buildDeterministicReply(
        trimmed,
        lang,
        profile,
        recommendations,
        focusedScheme
      );
      const botMsg: SaathiMessage = {
        id: `s-${Date.now() + 1}`,
        role: 'saathi',
        ...reply,
      };
      setMessages((prev) => [...prev, userMsg, botMsg]);
      setInput('');
      return;
    }

    // Client-side throttle: never send faster than the server allows.
    const sentNow = Date.now();
    if (cooldownUntil > sentNow) return;
    sentAtRef.current = sentAtRef.current.filter((at) => sentNow - at < CHAT_WINDOW_MS);
    if (sentAtRef.current.length >= CHAT_LIMIT) {
      setClock(sentNow);
      setCooldownUntil(sentAtRef.current[0] + CHAT_WINDOW_MS);
      return;
    }
    sentAtRef.current.push(sentNow);

    const idempotencyKey = retryFrom?.idempotencyKey ?? generateIdempotencyKey();
    const memberId = retryFrom ? retryFrom.memberId : selectedMemberId || undefined;
    const historySnapshot =
      retryFrom?.history ??
      messages
        .filter((m) => !m.isError)
        .slice(-6)
        .map((m) => ({
          role: m.role === 'citizen' ? ('user' as const) : ('assistant' as const),
          text: m.text.length <= 1000 ? m.text : m.text.slice(0, 700) + "\n…\n" + m.text.slice(-297),
        }));

    if (!retryFrom) {
      const userMsg: SaathiMessage = {
        id: `u-${Date.now()}`,
        role: 'citizen',
        text: trimmed,
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
    }

    submitting.current = true;
    setSending(true);
    try {
      const r = await fairshareApi.me.assistant.chat(
        {
          message: trimmed.slice(0, 1000),
          language: lang,
          history: historySnapshot,
          memberId,
        },
        { idempotencyKey }
      );
      const isPlanLimit = r.mode === 'verified_template_plan_limit';
      const firstDiscussed = isPlanLimit ? undefined : r.schemesDiscussed?.[0]?.id;
      const modelTag = r.timings?.model ? String(r.timings.model) : undefined;
      const limitCount = r.quota?.limit ?? billingStatus?.usage?.features?.aiAssistant?.limit ?? 5;
      const lockedText =
        lang === 'hi'
          ? `आपने आज के सभी ${limitCount}/${limitCount} मुफ़्त Gemini AI चैट उपयोग कर लिए हैं। आगे AI जवाब पाने के लिए FairShare Plus (Pro) प्लान लें।`
          : lang === 'pa'
            ? `ਤੁਸੀਂ ਅੱਜ ਦੇ ਸਾਰੇ ${limitCount}/${limitCount} ਮੁਫ਼ਤ Gemini AI ਚੈਟ ਵਰਤ ਲਏ ਹਨ। ਅੱਗੇ AI ਜਵਾਬ ਲੈਣ ਲਈ FairShare Plus (Pro) ਪਲਾਨ ਲਓ।`
            : `You have used all ${limitCount}/${limitCount} daily AI chats on the Free plan. Upgrade to FairShare Plus (Pro) to continue getting Gemini AI replies.`;
      const botMsg: SaathiMessage = {
        id: `s-${Date.now() + 1}`,
        role: 'saathi',
        text: isPlanLimit ? lockedText : r.answer,
        followUp: isPlanLimit ? undefined : r.followUp,
        openProfile: !isPlanLimit && !memberId && r.navigateTo?.route === "profile",
        modeLabel: ASSISTANT_MODE_LABELS[r.mode] ?? r.mode,
        modelTag: isPlanLimit ? undefined : modelTag,
        grounded: r.grounded,
        groundingNote: isPlanLimit ? null : (r.groundingNote ?? null),
        note: r.note ?? null,
        quota: r.quota ?? null,
        offerUpgrade: isPlanLimit,
        silenceNotice: isPlanLimit
          ? undefined
          : r.fallbackReason
            ? `Fallback: ${r.fallbackReason}`
            : r.grounded === false
              ? 'Unverified against cited official passages'
              : undefined,
        citations: isPlanLimit ? [] : (r.citations ?? []),
        actionSchemeId: r.intent === "CLARIFY" ? undefined : firstDiscussed,
        actionTab: r.intent === 'HOW_TO_APPLY' ? 'apply' : 'why',
      };
      setMessages((prev) => [...prev, botMsg]);
      if (isPlanLimit) {
        setUpgradePopupReason('limit');
        setUpgradeError(null);
        setUpgradePopupOpen(true);
      }

      if (r.quota) {
        const next = applyQuotaSnapshot(billingStatus, r.quota);
        setBillingStatus(next);
        onBillingUpdatedRef.current?.(next);
      }
    } catch (err) {
      const desc = describeApiError(err);
      if (desc.rateLimited) {
        // Retrying now would fail again: pause for a minute and say so plainly. No Retry button.
        const rawDelay = err instanceof FairShareApiError ? err.retryAfterMs : undefined;
        const delay = rawDelay && rawDelay > 0 ? rawDelay : CHAT_WINDOW_MS;
        const until = Date.now() + delay;
        setClock(Date.now());
        setCooldownUntil(until);
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now() + 1}`,
            role: 'saathi',
            isError: true,
            text: delay !== CHAT_WINDOW_MS ? ({en:'Please wait until the countdown ends, then send your question again.',hi:'समय पूरा होने पर फिर पूछें।',pa:'ਸਮਾਂ ਪੂਰਾ ਹੋਣ ਤੇ ਫਿਰ ਪੁੱਛੋ।'}[lang]) :
              lang === 'hi'
                ? 'अभी बहुत सारे सवाल आ गए हैं। एक मिनट रुकिए, फिर अपना सवाल दोबारा भेजिए।'
                : lang === 'pa'
                  ? 'ਹੁਣੇ ਬਹੁਤ ਸਾਰੇ ਸਵਾਲ ਆ ਗਏ ਹਨ। ਇੱਕ ਮਿੰਟ ਰੁਕੋ, ਫਿਰ ਆਪਣਾ ਸਵਾਲ ਦੁਬਾਰਾ ਭੇਜੋ।'
                  : 'Saathi has had a lot of questions in a short time. Please wait a minute, then send your question again.',
          },
        ]);
        setInput(trimmed);
        return;
      }
      const errMsg: SaathiMessage = {
        id: `e-${Date.now() + 1}`,
        role: 'saathi',
        text: desc.text,
        isError: true,
        silenceNotice: 'Your question was kept. Tap Retry to send it again.',
        offerUpgrade: Boolean(desc.upgrade),
        retryPayload: {
          message: trimmed,
          history: historySnapshot,
          memberId,
          idempotencyKey,
        },
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      submitting.current = false;
      setSending(false);
    }
  };

  const headerBlock =
    variant === 'page' ? (
      <div className="saathi-page-header saathi-page-header--minimal">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <motion.div
            className="saathi-page-bot-orb"
            initial={!shouldReduceMotion ? { scale: 0.65, rotate: -10, opacity: 0 } : false}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 320, damping: 22, delay: 0.04 }}
            style={{
              position: 'relative',
              width: '36px',
              height: '36px',
              borderRadius: '11px',
              background: 'linear-gradient(135deg, #2b3af5 0%, var(--neel) 100%)',
              color: 'var(--ink-on-primary)',
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0,
            }}
          >
            {!shouldReduceMotion && <span className="saathi-bot-pulse" aria-hidden="true" />}
            <Bot size={18} aria-hidden="true" />
          </motion.div>
          <span
            id="saathi-drawer-title"
            style={{ fontWeight: 600, fontSize: '0.96rem', color: 'var(--ink-primary)' }}
          >
            {lang === 'hi' ? 'साथी सहायक' : lang === 'pa' ? 'ਸਾਥੀ ਸਹਾਇਕ' : 'Saathi Assistant'}
          </span>
        </div>

        <button
          ref={closeBtnRef}
          type="button"
          className="btn btn-ghost"
          style={{ minHeight: '36px', padding: '0.3rem 0.55rem' }}
          onClick={onClose}
          aria-label="Close Saathi"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
    ) : (
      <div
        style={{
          padding: '1rem 1.2rem',
          borderBottom: '1px solid var(--border-rule)',
          background: 'var(--bg-surface)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: 'var(--ink-primary)',
              color: 'var(--ink-on-primary)',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <Bot size={19} aria-hidden="true" />
          </div>
          <div>
            <h2
              id="saathi-drawer-title"
              className="editorial-heading"
              style={{ fontSize: '1.15rem', marginBottom: 0 }}
            >
              {lang === 'hi'
                ? 'साथी सहायक'
                : lang === 'pa'
                  ? 'ਸਾਥੀ ਸਹਾਇਕ'
                  : 'Saathi Assistant'}
            </h2>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
              {lang === 'hi'
                ? 'सरकारी योजनाओं में मदद: कौन पात्र है, कौन से काग़ज़ चाहिए और आवेदन कैसे करें। हर जवाब के साथ आधिकारिक स्रोत।'
                : lang === 'pa'
                  ? 'ਸਰਕਾਰੀ ਯੋਜਨਾਵਾਂ ਵਿੱਚ ਮਦਦ: ਕੌਣ ਯੋਗ ਹੈ, ਕਿਹੜੇ ਕਾਗ਼ਜ਼ ਚਾਹੀਦੇ ਹਨ ਅਤੇ ਅਰਜ਼ੀ ਕਿਵੇਂ ਦੇਣੀ ਹੈ। ਹਰ ਜਵਾਬ ਨਾਲ ਅਧਿਕਾਰਤ ਸਰੋਤ।'
                  : 'Help with government schemes: who qualifies, which papers you need and how to apply. Each answer shows its official source.'}
            </div>
          </div>
        </div>

        <button
          ref={closeBtnRef}
          type="button"
          className="btn btn-ghost"
          style={{ minHeight: '36px', padding: '0.3rem 0.55rem' }}
          onClick={onClose}
          aria-label="Close Saathi"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
    );

  const bodyContent = (
    <>
            {/* Mode Switcher: Drawer only (page stays minimal) */}
            {variant === 'drawer' && (
              <div
                style={{
                  padding: '0.65rem 1.2rem',
                  background: 'var(--paper-2)',
                  borderBottom: '1px solid var(--border-rule)',
                  display: 'flex',
                  gap: '0.5rem',
                }}
              >
                <button
                  type="button"
                  className={activeMode === 'qa' ? 'btn btn-primary' : 'btn btn-secondary'}
                  style={{ flex: 1, minHeight: '36px', fontSize: '0.84rem' }}
                  onClick={() => setActiveMode('qa')}
                >
                  <ShieldCheck size={15} aria-hidden="true" />
                  <span>
                    {lang === 'hi'
                      ? 'योजना व आवेदन पूछें'
                      : lang === 'pa'
                        ? 'ਯੋਜਨਾ ਅਤੇ ਅਰਜ਼ੀ ਪੁੱਛੋ'
                        : 'Ask about schemes'}
                  </span>
                </button>
                <button
                  type="button"
                  className={activeMode === 'ui_guide' ? 'btn btn-primary' : 'btn btn-secondary'}
                  style={{ flex: 1, minHeight: '36px', fontSize: '0.84rem' }}
                  onClick={() => setActiveMode('ui_guide')}
                >
                  <Compass size={15} aria-hidden="true" />
                  <span>
                    {lang === 'hi'
                      ? 'हर बटन का अर्थ जानें'
                      : lang === 'pa'
                        ? 'ਹਰ ਬਟਨ ਦਾ ਮਤਲਬ ਜਾਣੋ'
                        : 'Help using this site'}
                  </span>
                </button>
              </div>
            )}

            {/* Scrollable Body */}
            <div
              className={variant === 'page' ? 'saathi-page-scroll' : undefined}
              style={
                variant === 'page'
                  ? undefined
                  : {
                      flex: 1,
                      overflowY: 'auto',
                      padding: '1rem 1.2rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.9rem',
                    }
              }
            >
              {activeMode === 'ui_guide' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div
                    style={{
                      padding: '0.85rem 1rem',
                      background: 'var(--bg-sage)',
                      border: '1px solid var(--border-strong)',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: '0.88rem',
                    }}
                  >
                    <div style={{ fontWeight: 700, marginBottom: '0.25rem' }}>
                      {lang === 'hi'
                        ? 'पहली बार लॉगिन मार्गदर्शन'
                        : lang === 'pa'
                          ? 'ਪਹਿਲੀ ਵਾਰ ਲੌਗਇਨ ਗਾਈਡ'
                          : 'First-Login Orientation'}
                    </div>
                    <p style={{ margin: '0 0 0.65rem', color: 'var(--ink-secondary)' }}>
                      {lang === 'hi'
                        ? 'अपनी चुनी हुई भाषा में जानें कि स्क्रीन का प्रत्येक नियंत्रण क्या करता है:'
                        : lang === 'pa'
                          ? 'ਆਪਣੀ ਚੁਣੀ ਭਾਸ਼ਾ ਵਿੱਚ ਜਾਣੋ ਕਿ ਸਕ੍ਰੀਨ ਦਾ ਹਰ ਬਟਨ ਕੀ ਕਰਦਾ ਹੈ:'
                          : 'Every control in FairShare is designed for deterministic clarity in your selected language:'}
                    </p>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ minHeight: '36px', fontSize: '0.84rem' }}
                      onClick={() => {
                        onClose();
                        onStartTour();
                      }}
                    >
                      <Compass size={15} aria-hidden="true" />
                      <span>
                        {lang === 'hi'
                          ? 'लाइव 3-चरणीय स्क्रीन टूर शुरू करें'
                          : lang === 'pa'
                            ? 'ਲਾਈਵ 3-ਪੜਾਵੀ ਸਕ੍ਰੀਨ ਟੂਰ ਸ਼ੁਰੂ ਕਰੋ'
                            : 'Launch 3-step live screen tour'}
                      </span>
                    </button>
                  </div>

                  {UI_MAP_GUIDE[lang].map((item, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: '0.8rem 0.95rem',
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-rule)',
                        borderRadius: 'var(--radius-sm)',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: '0.92rem', marginBottom: '0.2rem' }}>
                        {item.control}
                      </div>
                      <div style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
                        {item.purpose}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  {variant === 'page' && messages.length === 0 && (
                    <motion.div
                      className="saathi-grad-hero"
                      initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: shouldReduceMotion ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <div className="saathi-grad-title" aria-hidden="true">
                        <span className="saathi-grad-word saathi-grad-word--1">
                          {lang === 'hi' ? 'पूछें.' : lang === 'pa' ? 'ਪੁੱਛੋ.' : 'Ask.'}
                        </span>
                        <span className="saathi-grad-word saathi-grad-word--2">
                          {lang === 'hi' ? 'जाँचें.' : lang === 'pa' ? 'ਜਾਂਚੋ.' : 'Verify.'}
                        </span>
                        <span className="saathi-grad-word saathi-grad-word--3">
                          {lang === 'hi' ? 'आवेदन करें.' : lang === 'pa' ? 'ਅਰਜ਼ੀ ਦਿਓ.' : 'Apply.'}
                        </span>
                      </div>
                    </motion.div>
                  )}

                  {/* AI Usage Meter & Subject Selector when live backend connected */}
                  {isLiveCitizen && (
                    <div
                      style={{
                        padding: '0.7rem 0.9rem',
                        background: 'var(--bg-surface-subtle)',
                        border: '1px solid var(--border-rule)',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: '0.82rem',
                        display: 'grid',
                        gap: '0.45rem',
                      }}
                    >
                      {billingStatus?.usage?.features?.aiAssistant && (
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '4px', flexWrap: 'wrap' }}>
                            <strong>
                              AI explanations: {billingStatus.usage.features.aiAssistant.used} /{' '}
                              {billingStatus.usage.features.aiAssistant.limit} today
                              {' '}({billingStatus.usage.features.aiAssistant.remaining} left)
                            </strong>
                            {billingStatus.planId === 'free' && (
                              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                <button
                                  type="button"
                                  className="btn-quiet-link"
                                  style={{ minHeight: '24px', fontSize: '0.78rem', padding: 0 }}
                                  onClick={() => {
                                    setUpgradePopupReason('voluntary');
                                    setUpgradeError(null);
                                    setUpgradePopupOpen(true);
                                  }}
                                >
                                  Get Pro pop-up
                                </button>
                                {onOpenPricing && (
                                  <button
                                    type="button"
                                    className="btn-quiet-link"
                                    style={{ minHeight: '24px', fontSize: '0.78rem', padding: 0 }}
                                    onClick={() => {
                                      onClose();
                                      onOpenPricing();
                                    }}
                                  >
                                    Plans page
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                          <div
                            role="progressbar"
                            aria-valuemin={0}
                            aria-valuemax={billingStatus.usage.features.aiAssistant.limit}
                            aria-valuenow={billingStatus.usage.features.aiAssistant.used}
                            style={{
                              height: '6px',
                              borderRadius: '999px',
                              background: 'var(--bg-surface)',
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                width: `${billingStatus.usage.features.aiAssistant.limit > 0 ? Math.min(100, Math.round((100 * billingStatus.usage.features.aiAssistant.used) / billingStatus.usage.features.aiAssistant.limit)) : 0}%`,
                                height: '100%',
                                background: 'var(--accent-primary)',
                              }}
                            />
                          </div>
                        </div>
                      )}

                      {familyMembers.length > 0 && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <label htmlFor="saathi-member-select" style={{ fontWeight: 600 }}>
                            Asking for:
                          </label>
                          <select
                            id="saathi-member-select"
                            className="field-select"
                            style={{ minHeight: '32px', padding: '0.2rem 0.5rem', fontSize: '0.82rem', flex: 1 }}
                            value={selectedMemberId}
                            disabled={sending}
                            onChange={(e) => { setMessages([]); setInput(""); setSelectedMemberId(e.target.value); }}
                          >
                            <option value="">Myself (Account holder)</option>
                            {familyMembers.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.displayName || m.relationship} ({m.relationship.toLowerCase()})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Context banner (drawer only) */}
                  {variant === 'drawer' && (
                    <div
                      style={{
                        padding: '0.85rem 0.95rem',
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-strong)',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: '0.86rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}>
                        <Layers size={15} aria-hidden="true" color="var(--eligible)" />
                        <span>
                          {focusedScheme
                            ? getText(focusedScheme.title, lang)
                            : recommendations?.matches[0]
                              ? getText(recommendations.matches[0].title, lang)
                              : 'FairShare Catalogue'}
                        </span>
                      </div>
                      <p style={{ margin: '0.3rem 0 0', color: 'var(--ink-secondary)' }}>
                        {lang === 'hi'
                          ? 'कोई प्रश्न चुनें या टाइप करें। प्रत्येक तथ्य के साथ .gov.in लिंक मिलेगा—अन्यथा "आधिकारिक स्रोतों में नहीं मिला" दिखेगा।'
                          : lang === 'pa'
                            ? 'ਕੋਈ ਸਵਾਲ ਚੁਣੋ ਜਾਂ ਲਿਖੋ। ਹਰ ਤੱਥ ਨਾਲ .gov.in ਲਿੰਕ ਹੋਵੇਗਾ—ਨਹੀਂ ਤਾਂ "ਅਧਿਕਾਰਤ ਸਰੋਤਾਂ ਵਿੱਚ ਨਹੀਂ ਮਿਲਿਆ" ਦਿਖੇਗਾ।'
                            : 'Pick a prompt or ask anything below. Every factual answer carries a .gov.in citation—otherwise Saathi stays silent.'}
                      </p>
                    </div>
                  )}

                  {/* Starter quick prompts (3 concise recommendations on dedicated page when empty) */}
                  {(variant === 'drawer' || messages.length === 0) && (
                    <div
                      className={variant === 'page' ? 'saathi-page-prompts' : undefined}
                      style={
                        variant === 'page'
                          ? undefined
                          : { display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }
                      }
                    >
                      {(variant === 'page'
                        ? [...starterPrompts.slice(0, 2), ...starterPrompts.slice(-1)]
                        : starterPrompts
                      )
                        .filter((p) => !messages.some((m) => m.followUp && m.followUp === p.label))
                        .map((p, i) => (
                        <button
                          key={i}
                          type="button"
                          className={variant === 'page' ? 'saathi-page-prompt-card' : 'btn btn-secondary'}
                          style={
                            variant === 'page'
                              ? undefined
                              : {
                                  minHeight: '34px',
                                  padding: '0.3rem 0.7rem',
                                  fontSize: '0.8rem',
                                  textAlign: 'left',
                                }
                          }
                          disabled={sending || cooldownLeft > 0}
                          onClick={() => handleAsk(p.query)}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Conversation stream */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {messages.map((msg) => {
                      const quotaLine = summarizeAssistantQuota(msg.quota);
                      return (
                        <motion.div
                          key={msg.id}
                          initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
                          style={{
                            alignSelf: msg.role === 'citizen' ? 'flex-end' : 'stretch',
                            maxWidth: msg.role === 'citizen' ? '85%' : '100%',
                            padding: '0.8rem 0.95rem',
                            borderRadius: 'var(--radius-md)',
                            background:
                              msg.role === 'citizen'
                                ? 'var(--ink-primary)'
                                : 'var(--bg-surface)',
                            color:
                              msg.role === 'citizen'
                                ? 'var(--ink-on-primary)'
                                : 'var(--ink-primary)',
                            border:
                              msg.role === 'citizen'
                                ? 'none'
                                : '1px solid var(--border-strong)',
                            fontSize: '0.88rem',
                          }}
                        >
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: msg.modeLabel || quotaLine ? '6px' : 0 }}>
                            {msg.modeLabel && (
                              <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>
                                {msg.modeLabel}
                                {msg.modelTag ? ` · ${msg.modelTag}` : ''}
                              </span>
                            )}
                            {msg.grounded === false && !msg.isError && (
                              <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>
                                Unverified passage check
                              </span>
                            )}
                          </div>

                          <AnswerText text={msg.followUp && msg.text.endsWith(msg.followUp) ? msg.text.slice(0, -msg.followUp.length).trimEnd() : msg.text} />
                          {msg.followUp && (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ marginTop: '0.5rem', minHeight: '34px', fontSize: '0.82rem', padding: '0.3rem 0.7rem' }}
                              disabled={sending || cooldownLeft > 0}
                              onClick={() => handleAsk(msg.followUp!)}
                            >
                              {msg.followUp}
                            </button>
                          )}
                          {msg.openProfile && onOpenProfile && (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ marginTop: '0.5rem', marginLeft: msg.followUp ? '0.45rem' : 0, minHeight: '34px', fontSize: '0.82rem', padding: '0.3rem 0.7rem' }}
                              onClick={onOpenProfile}
                            >
                              {{en:'Open profile',hi:'प्रोफ़ाइल खोलें',pa:'ਪ੍ਰੋਫਾਈਲ ਖੋਲ੍ਹੋ'}[lang]}
                            </button>
                          )}

                          {msg.note && (
                            <div style={{ marginTop: '0.45rem', fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                              {msg.note}
                            </div>
                          )}

                          {msg.groundingNote && msg.groundingNote !== msg.note && (
                            <div style={{ marginTop: '0.35rem', fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                              {msg.groundingNote}
                            </div>
                          )}

                          {quotaLine && (
                            <div style={{ marginTop: '0.4rem', fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                              {quotaLine}
                            </div>
                          )}

                          {msg.offerUpgrade && onOpenPricing && (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ marginTop: '0.5rem', minHeight: '32px', fontSize: '0.78rem', padding: '0.25rem 0.7rem' }}
                              onClick={() => {
                                onClose();
                                onOpenPricing();
                              }}
                            >
                              Optional: compare Free vs Plus
                            </button>
                          )}

                          {msg.retryPayload && (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ marginTop: '0.5rem', minHeight: '32px', fontSize: '0.78rem', padding: '0.25rem 0.7rem' }}
                              onClick={() =>
                                void handleAsk(msg.retryPayload!.message, msg.retryPayload!)
                              }
                              disabled={sending}
                            >
                              Retry request
                            </button>
                          )}

                          {msg.citations && msg.citations.length > 0 && (
                            <ol style={{ margin: '0.55rem 0 0', paddingLeft: '1.15rem', fontSize: '0.78rem', display: 'grid', gap: '4px' }}>
                              {msg.citations.map((c, idx) => {
                                const safeUrl = sanitizeCitationUrl(c.url);
                                return (
                                  <li key={idx} value={typeof c.n === 'number' ? c.n : idx + 1}>
                                    {c.sourceTitle ? c.quote : `“${c.quote}”`}{' '}
                                    {safeUrl && (
                                      <a href={safeUrl} target="_blank" rel="noopener noreferrer">
                                        Official source <ExternalLink size={11} aria-hidden="true" />
                                      </a>
                                    )}
                                  </li>
                                );
                              })}
                            </ol>
                          )}

                          {msg.silenceNotice && (
                            <div
                              className="badge badge-neutral"
                              style={{ marginTop: '0.55rem', borderRadius: '6px' }}
                            >
                              <AlertTriangle size={13} aria-hidden="true" />
                              <span>{msg.silenceNotice}</span>
                            </div>
                          )}

                          {(msg.citationUrl || msg.actionSchemeId) && (
                            <div
                              style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: '0.5rem',
                                marginTop: '0.6rem',
                                paddingTop: '0.5rem',
                                borderTop: '1px solid var(--border-rule)',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                              }}
                            >
                              {msg.citationUrl && (
                                <a
                                  href={msg.citationUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.28rem',
                                    fontSize: '0.78rem',
                                    fontWeight: 700,
                                  }}
                                >
                                  <FileCheck2 size={13} aria-hidden="true" />
                                  <span>{msg.citationLabel}</span>
                                  <ExternalLink size={11} aria-hidden="true" />
                                </a>
                              )}
                              {msg.actionSchemeId && (
                                <button
                                  type="button"
                                  className="btn btn-ghost"
                                  style={{
                                    minHeight: '30px',
                                    padding: '0.2rem 0.55rem',
                                    fontSize: '0.78rem',
                                  }}
                                  onClick={() => {
                                    onClose();
                                    onOpenScheme(msg.actionSchemeId!, msg.actionTab ?? 'why');
                                  }}
                                >
                                  <span>
                                    {lang === 'hi'
                                      ? 'प्रमाण पत्र खोलें'
                                      : lang === 'pa'
                                        ? 'ਸਬੂਤ ਸ਼ੀਟ ਖੋਲ੍ਹੋ'
                                        : 'Open Evidence Sheet'}
                                  </span>
                                  <ArrowRight size={12} aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          )}
                        </motion.div>
                      );
                    })}

                    {sending && (
                      <div
                        role="status"
                        aria-live="polite"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '0.8rem 0.95rem',
                          borderRadius: 'var(--radius-md)',
                          background: 'var(--bg-surface)',
                          border: '1px solid var(--border-strong)',
                          fontSize: '0.86rem',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        <span className="typing-dots" aria-hidden="true">
                          <span />
                          <span />
                          <span />
                        </span>
                        <span>Checking official sources &amp; waiting for Saathi backend response…</span>
                      </div>
                    )}
                    <div ref={streamEndRef} aria-hidden="true" />
                  </div>
                </>
              )}
            </div>

            {/* Composer */}
            {activeMode === 'qa' && cooldownLeft > 0 && (
              <p role="status" aria-live="polite" className="saathi-cooldown">
                {lang === 'hi'
                  ? `आपने बहुत जल्दी कई सवाल पूछे। ${cooldownLeft} सेकंड में फिर पूछ सकते हैं।`
                  : lang === 'pa'
                    ? `ਤੁਸੀਂ ਬਹੁਤ ਜਲਦੀ ਕਈ ਸਵਾਲ ਪੁੱਛੇ। ${cooldownLeft} ਸਕਿੰਟ ਵਿੱਚ ਫਿਰ ਪੁੱਛ ਸਕਦੇ ਹੋ।`
                    : `You asked several questions quickly. You can ask again in ${cooldownLeft} s.`}
              </p>
            )}
            {activeMode === 'qa' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleAsk(input);
                }}
                className="saathi-composer-form"
              >
                <div className="saathi-composer-shell">
                  <button
                    type="button"
                    className="saathi-composer-new-btn"
                    title={lang === 'hi' ? 'नई चैट' : lang === 'pa' ? 'ਨਵੀਂ ਚੈਟ' : 'New chat'}
                    aria-label="New chat"
                    disabled={sending || messages.length === 0}
                    onClick={() => {
                      setMessages([]);
                      setInput('');
                    }}
                  >
                    <Plus size={17} aria-hidden="true" />
                  </button>
                  <label htmlFor="saathi-chat-input" className="visually-hidden">
                    Ask Saathi a question
                  </label>
                  <input
                    id="saathi-chat-input"
                    type="text"
                    className="saathi-composer-input"
                    placeholder={
                      lang === 'hi'
                        ? 'कहाँ जाएँ, क्या ले जाएँ, या संगतता पूछें…'
                        : lang === 'pa'
                          ? 'ਕਿੱਥੇ ਜਾਈਏ, ਕੀ ਲੈ ਜਾਈਏ, ਜਾਂ ਸਵਾਲ ਪੁੱਛੋ…'
                          : 'Ask where to go, what to take, stacking…'
                    }
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    disabled={sending}
                    maxLength={500}
                  />
                  <button
                    type="submit"
                    className="btn btn-primary saathi-composer-send-btn"
                    aria-label="Send question to Saathi"
                    disabled={sending || cooldownLeft > 0}
                  >
                    <Send size={16} aria-hidden="true" />
                  </button>
                </div>
              </form>
            )}

            {upgradePopupOpen && (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="saathi-upgrade-title"
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: 'rgba(17, 24, 39, 0.56)',
                  display: 'grid',
                  placeItems: 'center',
                  padding: '1.25rem',
                  zIndex: 20,
                }}
              >
                <div
                  className="surface-panel"
                  style={{
                    width: '100%',
                    maxWidth: '380px',
                    padding: '20px',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 'var(--radius-md)',
                    display: 'grid',
                    gap: '12px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <span className={upgradePopupReason === 'limit' ? 'badge badge-danger' : 'badge badge-sage'}>
                      {upgradePopupReason === 'limit' ? 'Daily AI Limit Reached' : 'FairShare Plus (Pro)'}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ minHeight: '30px', padding: '0.2rem 0.45rem' }}
                      aria-label="Close upgrade prompt"
                      onClick={() => setUpgradePopupOpen(false)}
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>
                  <h3 id="saathi-upgrade-title" style={{ margin: 0, fontSize: '1.15rem' }}>
                    {lang === 'hi'
                      ? 'FairShare Plus (Pro) प्लान लें'
                      : lang === 'pa'
                        ? 'FairShare Plus (Pro) ਪਲਾਨ ਲਓ'
                        : 'Upgrade to FairShare Plus (Pro)'}
                  </h3>
                  <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
                    {upgradePopupReason === 'limit'
                      ? (lang === 'hi'
                          ? 'आपके फ्री प्लान की दैनिक Gemini AI सीमा पूरी हो गई है। अधिक दैनिक AI जवाब और पोर्टफोलियो रिपोर्ट पाने के लिए Plus/Pro प्लान लें।'
                          : lang === 'pa'
                            ? 'ਤੁਹਾਡੇ ਮੁਫ਼ਤ ਪਲਾਨ ਦੀ ਰੋਜ਼ਾਨਾ Gemini AI ਸੀਮਾ ਪੂਰੀ ਹੋ ਗਈ ਹੈ। ਹੋਰ ਰੋਜ਼ਾਨਾ AI ਜਵਾਬ ਅਤੇ ਪੋਰਟਫੋਲੀਓ ਰਿਪੋਰਟ ਲਈ Plus/Pro ਪਲਾਨ ਲਓ।'
                            : 'You have used all daily Gemini AI chats included in your Free plan. Upgrade to FairShare Plus (Pro) to continue getting Gemini AI responses.')
                      : (lang === 'hi'
                          ? 'अधिक दैनिक Gemini AI चैट, परिवार योजना और रिपोर्ट डाउनलोड पाने के लिए कभी भी FairShare Plus (Pro) में अपग्रेड करें।'
                          : lang === 'pa'
                            ? 'ਵਧੇਰੇ ਰੋਜ਼ਾਨਾ Gemini AI ਚੈਟ, ਪਰਿਵਾਰਕ ਯੋਜਨਾ ਅਤੇ ਰਿਪੋਰਟ ਡਾਊਨਲੋਡ ਲਈ ਕਿਸੇ ਵੀ ਸਮੇਂ FairShare Plus (Pro) ਲਓ।'
                            : 'Upgrade anytime to FairShare Plus (Pro) for higher daily Gemini AI limits, household planning, and downloadable benefit reports.')}
                  </p>
                  {upgradeError && (
                    <div role="alert" style={{ fontSize: '0.84rem', color: 'var(--error)' }}>
                      {upgradeError}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      disabled={upgradeBusy}
                      onClick={() => setUpgradePopupOpen(false)}
                    >
                      {lang === 'hi' ? 'बाद में' : lang === 'pa' ? 'ਬਾਅਦ ਵਿੱਚ' : 'Maybe later'}
                    </button>
                    {isLiveCitizen && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={upgradeBusy}
                        onClick={async () => {
                          setUpgradeBusy(true);
                          setUpgradeError(null);
                          try {
                            const order = await fairshareApi.me.billing.checkout({
                              planId: 'plus',
                              interval: 'monthly',
                              idempotencyKey: generateIdempotencyKey(),
                            });
                            await fairshareApi.me.billing.sandboxComplete(order.order.id, 'success');
                            const latest = await fairshareApi.me.billing.status();
                            setBillingStatus(latest);
                            onBillingUpdatedRef.current?.(latest);
                            setUpgradePopupOpen(false);
                            setMessages((prev) => [
                              ...prev,
                              {
                                id: `pro-${Date.now()}`,
                                role: 'saathi',
                                text: `Upgraded to ${latest.planName}. Daily AI limit is now ${latest.usage?.features?.aiAssistant?.limit ?? latest.entitlements.aiAssistantDaily} chats per day.`,
                                quota: latest.usage?.features?.aiAssistant
                                  ? {
                                      used: latest.usage.features.aiAssistant.used,
                                      limit: latest.usage.features.aiAssistant.limit,
                                      remaining: latest.usage.features.aiAssistant.remaining,
                                      resetsAt: latest.usage.resetsAt,
                                      charged: false,
                                      planId: latest.planId,
                                    }
                                  : undefined,
                              },
                            ]);
                          } catch (err) {
                            setUpgradeError(describeApiError(err).text);
                          } finally {
                            setUpgradeBusy(false);
                          }
                        }}
                      >
                        {upgradeBusy ? 'Activating…' : 'Activate Pro now (Sandbox)'}
                      </button>
                    )}
                    {onOpenPricing && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={upgradeBusy}
                        onClick={() => {
                          setUpgradePopupOpen(false);
                          onClose();
                          onOpenPricing();
                        }}
                      >
                        {lang === 'hi'
                          ? 'Plus / Pro प्लान देखें'
                          : lang === 'pa'
                            ? 'Plus / Pro ਪਲਾਨ ਦੇਖੋ'
                            : 'Get Plus / Pro plan'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
    </>
  );

  if (variant === 'page') {
    return (
      <motion.section
        ref={dialog}
        aria-labelledby="saathi-drawer-title"
        className="saathi-page-shell"
        initial={shouldReduceMotion ? false : { opacity: 0, y: 20, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.36, ease: [0.22, 1, 0.36, 1] }}
      >
        <div
          className="saathi-page-card"
          onMouseEnter={() => setPageHovered(true)}
          onMouseLeave={() => setPageHovered(false)}
        >
          <div
            className="saathi-page-canvas-bg"
            style={{ opacity: pageHovered ? 0.32 : 0.16 }}
            aria-hidden="true"
          >
            <CanvasRevealEffect
              animationSpeed={pageHovered ? 1.4 : 0.65}
              dotSize={2.4}
              totalSize={11}
              colors={[
                [31, 45, 230],
                [15, 118, 110],
                [232, 121, 43],
              ]}
            />
          </div>
          {headerBlock}
          <motion.div
            className="saathi-page-body"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.32, delay: shouldReduceMotion ? 0 : 0.1, ease: [0.22, 1, 0.36, 1] }}
          >
            {bodyContent}
          </motion.div>
        </div>
      </motion.section>
    );
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="saathi-drawer-backdrop"
          initial={shouldReduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.18 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.aside
            ref={dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="saathi-drawer-title"
            className="saathi-drawer-panel"
            initial={shouldReduceMotion ? false : { x: '100%' }}
            animate={{ x: 0 }}
            exit={
              shouldReduceMotion
                ? { x: 0 }
                : { x: '100%', transition: { duration: 0.17, ease: [0.4, 0, 1, 1] } }
            }
            transition={{
              duration: shouldReduceMotion ? 0 : 0.24,
              ease: [0.2, 0.8, 0.2, 1],
            }}
          >
            {headerBlock}
            {bodyContent}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
