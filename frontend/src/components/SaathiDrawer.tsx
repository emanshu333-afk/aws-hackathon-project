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
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  CitizenProfile,
  Language,
  RecommendationsResponse,
  SchemeRecommendation,
} from '../types/yojana';
import { getText } from '../types/yojana';
import { sanitizeGovUrl } from '../utils/urlPolicy';
import type { EvidenceTab } from './EvidenceSheet';

interface SaathiMessage {
  id: string;
  role: 'saathi' | 'citizen';
  text: string;
  citationLabel?: string;
  citationUrl?: string | null;
  silenceNotice?: string;
  actionSchemeId?: string;
  actionTab?: EvidenceTab;
}

interface SaathiDrawerProps {
  open: boolean;
  lang: Language;
  profile: CitizenProfile;
  recommendations: RecommendationsResponse | null;
  focusedScheme?: SchemeRecommendation | null;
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

function buildDeterministicReply(
  query: string,
  lang: Language,
  profile: CitizenProfile,
  recommendations: RecommendationsResponse | null,
  focusedScheme?: SchemeRecommendation | null
): Omit<SaathiMessage, 'id' | 'role'> {
  const q = query.trim().toLowerCase();
  const allPool = [
    ...(recommendations?.matches ?? []),
    ...(recommendations?.nonRecommendableSchemes ?? []),
  ];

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
    const needed = targetScheme.documents.filter((d) => d.status === 'needed');
    const have = targetScheme.documents.filter((d) => d.status === 'have');
    const firstNeeded = needed[0];
    if (firstNeeded) {
      const steps = firstNeeded.officialSteps.map((s) => getText(s, lang)).join(' → ');
      return {
        text:
          lang === 'hi'
            ? `${schemeTitle} के लिए आपके पास ${have.length} दस्तावेज़ तैयार हैं और ${needed.length} आवश्यक हैं। अगला दस्तावेज़ "${getText(firstNeeded.name, lang)}" (${getText(firstNeeded.issuingAuthority, lang)}) है: ${steps}`
            : lang === 'pa'
              ? `${schemeTitle} ਲਈ ਤੁਹਾਡੇ ਕੋਲ ${have.length} ਦਸਤਾਵੇਜ਼ ਤਿਆਰ ਹਨ ਅਤੇ ${needed.length} ਲੋੜੀਂਦੇ ਹਨ। ਅਗਲਾ ਦਸਤਾਵੇਜ਼ "${getText(firstNeeded.name, lang)}": ${steps}`
              : `For ${schemeTitle}, you have ${have.length} ready and ${needed.length} still needed. Next priority: ${getText(firstNeeded.name, lang)} (${getText(firstNeeded.issuingAuthority, lang)}). Path: ${steps}`,
        citationLabel: getText(firstNeeded.sourceTitle, lang),
        citationUrl: sanitizeGovUrl(firstNeeded.sourceUrl),
        actionSchemeId: targetScheme.schemeId,
        actionTab: 'need',
      };
    }
    return {
      text:
        lang === 'hi'
          ? `${schemeTitle} के सभी सूचीबद्ध दस्तावेज़ तैयार चिह्नित हैं।`
          : lang === 'pa'
            ? `${schemeTitle} ਦੇ ਸਾਰੇ ਸੂਚੀਬੱਧ ਦਸਤਾਵੇਜ਼ ਤਿਆਰ ਹਨ।`
            : `All listed documents for ${schemeTitle} are currently marked ready.`,
      citationLabel: getText(targetScheme.officialSourceTitle, lang),
      citationUrl: sanitizeGovUrl(targetScheme.officialSourceUrl),
      actionSchemeId: targetScheme.schemeId,
      actionTab: 'need',
    };
  }

  // 3. Where / when / how to apply
  if (
    q.includes('where') ||
    q.includes('apply') ||
    q.includes('when') ||
    q.includes('portal') ||
    q.includes('deadline') ||
    q.includes('कहाँ') ||
    q.includes('ਕਿੱਥੇ') ||
    q.includes('कब')
  ) {
    const guide = targetScheme.guideAnswers[0];
    if (guide) {
      const steps = guide.steps.map((s, i) => `${i + 1}. ${getText(s.text, lang)}`).join(' ');
      return {
        text: `${schemeTitle}: ${steps} (${getText(targetScheme.windowDetail, lang)})`,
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

export function SaathiDrawer({
  open,
  lang,
  profile,
  recommendations,
  focusedScheme,
  onClose,
  onOpenScheme,
  onStartTour,
}: SaathiDrawerProps) {
  const shouldReduceMotion = useReducedMotion();
  const [activeMode, setActiveMode] = useState<'qa' | 'ui_guide'>('qa');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<SaathiMessage[]>([]);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) {
      closeBtnRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const starterPrompts: Array<{ label: string; query: string }> =
    lang === 'hi'
      ? [
          { label: 'आवेदन कहाँ और कब करें?', query: 'where and when to apply' },
          { label: 'कौन-से दस्तावेज़ ले जाने हैं?', query: 'what documents do I need' },
          { label: 'क्या मैं वर्तमान लाभ के साथ जोड़ सकता हूँ?', query: 'can I combine with current benefit' },
          { label: 'होस्टल मेस शुल्क कितना वापस मिलेगा?', query: 'exact hostel mess fee reimbursement' },
        ]
      : lang === 'pa'
        ? [
            { label: 'ਅਰਜ਼ੀ ਕਿੱਥੇ ਅਤੇ ਕਦੋਂ ਦੇਣੀ ਹੈ?', query: 'where and when to apply' },
            { label: 'ਕਿਹੜੇ ਦਸਤਾਵੇਜ਼ ਲੈ ਕੇ ਜਾਣੇ ਹਨ?', query: 'what documents do I need' },
            { label: 'ਕੀ ਮੈਂ ਮੌਜੂਦਾ ਲਾਭ ਨਾਲ ਜੋੜ ਸਕਦਾ ਹਾਂ?', query: 'can I combine with current benefit' },
            { label: 'ਹੋਸਟਲ ਮੈੱਸ ਫ਼ੀਸ ਕਿੰਨੀ ਵਾਪਸ ਮਿਲੇਗੀ?', query: 'exact hostel mess fee reimbursement' },
          ]
        : [
            { label: 'Where do I apply?', query: 'Where do I apply?' },
            { label: 'What should I take?', query: 'What documents should I take?' },
            { label: 'Can I keep my current benefit?', query: 'Can I combine this with my current scholarship or NSS?' },
            { label: 'Test unknown detail (hostel mess fee)', query: 'What is the exact hostel mess fee reimbursement?' },
          ];

  const handleAsk = (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed) return;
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
  };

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
            role="dialog"
            aria-modal="true"
            aria-labelledby="saathi-drawer-title"
            className="saathi-drawer-panel"
            initial={shouldReduceMotion ? false : { x: '100%' }}
            animate={{ x: 0 }}
            exit={shouldReduceMotion ? { x: 0 } : { x: '100%' }}
            transition={{
              duration: shouldReduceMotion ? 0 : 0.24,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            {/* Header */}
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
                      ? 'साथी सहायक · स्रोत-आधारित'
                      : lang === 'pa'
                        ? 'ਸਾਥੀ ਸਹਾਇਕ · ਸਰੋਤ-ਆਧਾਰਤ'
                        : 'Saathi Assistant · Citations or Silence'}
                  </h2>
                  <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                    {lang === 'hi'
                      ? 'पात्रता नियम इंजन तय करता है; साथी केवल स्रोत समझाता है'
                      : lang === 'pa'
                        ? 'ਯੋਗਤਾ ਨਿਯਮ ਇੰਜਣ ਤੈਅ ਕਰਦਾ ਹੈ; ਸਾਥੀ ਕੇਵਲ ਸਰੋਤ ਸਮਝਾਉਂਦਾ ਹੈ'
                        : 'Rules engine decides eligibility · Saathi only explains with .gov.in proof'}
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

            {/* Mode Switcher: Scheme Q&A vs First-Login Button Guide */}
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
                      : 'Application & Rule Q&A'}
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
                      : 'Button & Screen Guide'}
                </span>
              </button>
            </div>

            {/* Scrollable Body */}
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '1rem 1.2rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.9rem',
              }}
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
                  {/* Context banner */}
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

                  {/* Starter quick prompts */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                    {starterPrompts.map((p, i) => (
                      <button
                        key={i}
                        type="button"
                        className="btn btn-secondary"
                        style={{
                          minHeight: '34px',
                          padding: '0.3rem 0.7rem',
                          fontSize: '0.8rem',
                          textAlign: 'left',
                        }}
                        onClick={() => handleAsk(p.query)}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  {/* Conversation stream */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {messages.map((msg) => (
                      <div
                        key={msg.id}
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
                        <p style={{ margin: 0 }}>{msg.text}</p>

                        {msg.silenceNotice && (
                          <div
                            className="badge badge-marigold"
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
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Composer */}
            {activeMode === 'qa' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAsk(input);
                }}
                style={{
                  padding: '0.85rem 1.2rem',
                  borderTop: '1px solid var(--border-rule)',
                  background: 'var(--bg-surface)',
                  display: 'flex',
                  gap: '0.5rem',
                }}
              >
                <label htmlFor="saathi-chat-input" className="visually-hidden">
                  Ask Saathi a question
                </label>
                <input
                  id="saathi-chat-input"
                  type="text"
                  className="field-input"
                  style={{ flex: 1, minHeight: '42px' }}
                  placeholder={
                    lang === 'hi'
                      ? 'कहाँ जाएँ, क्या ले जाएँ, या संगतता पूछें…'
                      : lang === 'pa'
                        ? 'ਕਿੱਥੇ ਜਾਈਏ, ਕੀ ਲੈ ਜਾਈਏ, ਜਾਂ ਸਵਾਲ ਪੁੱਛੋ…'
                        : 'Ask where to go, what to take, stacking…'
                  }
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ minHeight: '42px', padding: '0 0.9rem' }}
                  aria-label="Send question to Saathi"
                >
                  <Send size={16} aria-hidden="true" />
                </button>
              </form>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
