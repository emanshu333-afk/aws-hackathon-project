import { Fragment, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  BookOpen,
  Briefcase,
  Check,
  ChevronRight,
  Clock,
  FileCheck2,
  HeartHandshake,
  HeartPulse,
  ListChecks,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Sprout,
} from 'lucide-react';
import type { MetaResponse, WorthCheckingItem } from '../types/backend';
import { HELP_NEEDS, type HelpNeedId } from '../utils/discovery';
import type {
  CitizenProfile,
  DataMode,
  DocumentRequirement,
  Language,
  RecommendationsResponse,
  SchemeRecommendation,
} from '../types/yojana';
import { getText } from '../types/yojana';
import { t } from '../i18n/translations';
import type { EvidenceTab } from './EvidenceSheet';
import { SERVICE_STEPS, type ArchJourneyStep } from '../utils/archGeometry';

interface DashboardViewProps {
  lang: Language;
  mode?: DataMode;
  authenticated?: boolean;
  isDemoSession?: boolean;
  eligibleToConfirmIds?: Set<string>;
  profile: CitizenProfile;
  isTemporaryProfile: boolean;
  recommendations: RecommendationsResponse | null;
  likedSchemeIds: Set<string>;
  onToggleLikeScheme: (schemeId: string) => void;
  isLoading: boolean;
  apiError: string | null;
  hostelPromptDismissed: boolean;
  activePortalStep?: ArchJourneyStep | null;
  onStartTubeTransition?: (
    step: ArchJourneyStep,
    rect: DOMRect | null,
    executeNavigation: () => void
  ) => void;
  onRetryApi: () => void;
  onSwitchToDemo: () => void;
  onRequireSignIn?: () => void;
  onReturnToMyself?: () => void;
  onSwitchDemoCitizen?: (scenarioKey: 'meera_household' | 'aarav_myself') => void;
  onOpenScheme: (schemeId: string, tab?: EvidenceTab, docId?: string) => void;
  onOpenDocuments: () => void;
  onOpenLookup: () => void;
  onOpenScamDetector: () => void;
  onOpenSaathi: (scheme?: SchemeRecommendation) => void;
  onAskSaathiText?: (question: string, scheme?: SchemeRecommendation) => void;
  onEditProfile: () => void;
  onAnswerHostel: (answer: boolean | 'unsure') => void;
  meta?: MetaResponse | null;
  selectedCountry?: string;
  onChangeCountry?: (code: string) => void;
  unsupportedCountry?: string | null;
  onCheckUnsupportedCountry?: (code: string | null) => void;
  selectedState?: string;
  onChangeState?: (state: string) => void;
  selectedBank?: string;
  onChangeBank?: (bankId: string) => void;
  selectedNeed?: HelpNeedId;
  onSelectNeed?: (need: HelpNeedId) => void;
  worthCheckingNow?: WorthCheckingItem[];
}

function ServiceIcon({ step }: { step: ArchJourneyStep }) {
  if (step === 'eligibility') return <ListChecks size={20} aria-hidden="true" />;
  if (step === 'documents') return <FileCheck2 size={20} aria-hidden="true" />;
  if (step === 'explore') return <Search size={20} aria-hidden="true" />;
  return <ShieldAlert size={20} aria-hidden="true" />;
}

const ENTER_EASE = [0.22, 1, 0.36, 1] as const;
const ENTERED_KEY = 'fs-dash-entered';

/** The hero entrance (taste-skill motion.md): words rise out of masks once a visit, then the page stands. */
function EnterHeadline({ text, play }: { text: string; play: boolean }) {
  const words = text.split(' ');
  if (!play) return <h1 className="dash-headline">{text}</h1>;
  return (
    <h1 className="dash-headline" aria-label={text}>
      {words.map((w, i) => (
        <Fragment key={i}>
          <span className="word-mask" aria-hidden="true">
            <motion.span
              className="word"
              initial={{ y: '105%' }}
              animate={{ y: 0 }}
              transition={{ duration: 0.7, delay: Math.min(i * 0.03, 0.24), ease: ENTER_EASE }}
            >
              {w}
            </motion.span>
          </span>
          {i < words.length - 1 ? ' ' : null}
        </Fragment>
      ))}
    </h1>
  );
}

interface ProgressTrackerProps {
  lang: Language;
  play: boolean;
  matchCount: number;
  docsNeeded: number;
  onEditProfile: () => void;
  onOpenDocuments: () => void;
  onOpenFirstScheme: () => void;
}

/** Four real steps from profile to application, with the one next step made obvious. */
function ProgressTracker({
  lang,
  play,
  matchCount,
  docsNeeded,
  onEditProfile,
  onOpenDocuments,
  onOpenFirstScheme,
}: ProgressTrackerProps) {
  const pick = (en: string, hi: string, pa: string) => (lang === 'hi' ? hi : lang === 'pa' ? pa : en);
  const editDetails = pick('Edit details', 'विवरण बदलें', 'ਵੇਰਵਾ ਬਦਲੋ');
  const steps = [
    {
      title: pick('Your details', 'आपका विवरण', 'ਤੁਹਾਡਾ ਵੇਰਵਾ'),
      note: pick('Saved', 'सहेजा गया', 'ਸੁਰੱਖਿਅਤ'),
      done: true,
      action: { label: editDetails, run: onEditProfile },
    },
    {
      title: pick('Matching schemes', 'मिलती योजनाएँ', 'ਮਿਲਦੀਆਂ ਯੋਜਨਾਵਾਂ'),
      note:
        matchCount > 0
          ? pick(`${matchCount} found`, `${matchCount} मिलीं`, `${matchCount} ਮਿਲੀਆਂ`)
          : pick('None yet', 'अभी नहीं', 'ਹਾਲੇ ਨਹੀਂ'),
      done: matchCount > 0,
      action: { label: editDetails, run: onEditProfile },
    },
    {
      title: pick('Documents', 'दस्तावेज़', 'ਦਸਤਾਵੇਜ਼'),
      note:
        docsNeeded === 0
          ? pick('All ready', 'सब तैयार', 'ਸਭ ਤਿਆਰ')
          : pick(`${docsNeeded} to get`, `${docsNeeded} बनवाने हैं`, `${docsNeeded} ਬਣਵਾਉਣੇ ਹਨ`),
      done: matchCount > 0 && docsNeeded === 0,
      action: { label: pick('See my documents', 'मेरे दस्तावेज़ देखें', 'ਮੇਰੇ ਦਸਤਾਵੇਜ਼ ਦੇਖੋ'), run: onOpenDocuments },
    },
    {
      title: pick('Apply', 'आवेदन', 'ਅਰਜ਼ੀ'),
      note: pick('At the office or portal', 'कार्यालय या पोर्टल पर', 'ਦਫ਼ਤਰ ਜਾਂ ਪੋਰਟਲ ਤੇ'),
      done: false,
      action: { label: pick('See how to apply', 'आवेदन का तरीका देखें', 'ਅਰਜ਼ੀ ਦਾ ਤਰੀਕਾ ਦੇਖੋ'), run: onOpenFirstScheme },
    },
  ];
  const current = steps.findIndex((s) => !s.done);
  const doneCount = steps.filter((s) => s.done).length;
  const next = steps[current === -1 ? steps.length - 1 : current];
  const title = pick('Your progress', 'आपकी प्रगति', 'ਤੁਹਾਡੀ ਤਰੱਕੀ');
  return (
    <div className="tracker" role="group" aria-label={title}>
      <div className="tracker-head">
        <div>
          <h2 className="tracker-title">{title}</h2>
          <span className="tracker-count">
            {pick(`${doneCount} of 4 steps done`, `4 में से ${doneCount} चरण पूरे`, `4 ਵਿੱਚੋਂ ${doneCount} ਕਦਮ ਪੂਰੇ`)}
          </span>
        </div>
        <button type="button" className="btn btn-primary tracker-next" onClick={next.action.run}>
          <span>
            {pick('Next step: ', 'अगला कदम: ', 'ਅਗਲਾ ਕਦਮ: ')}
            {next.action.label}
          </span>
          <ChevronRight size={18} className="btn-arrow-glide" aria-hidden="true" />
        </button>
      </div>
      {/* The journey line: each finished step fills the line to the next one, once a visit */}
      <ol className="tracker-steps">
        {steps.map((s, i) => (
          <li
            key={s.title}
            className={s.done ? 'tracker-step is-done' : i === current ? 'tracker-step is-current' : 'tracker-step'}
            aria-current={i === current ? 'step' : undefined}
          >
            <span className="tracker-track" aria-hidden="true">
              <span className="tracker-dot">{s.done ? <Check size={15} strokeWidth={2.5} /> : i + 1}</span>
              {i < steps.length - 1 && (
                <span className="tracker-line">
                  <motion.span
                    className="tracker-line-fill"
                    initial={play ? { scaleX: 0 } : false}
                    animate={{ scaleX: s.done ? 1 : 0 }}
                    transition={{ duration: 0.5, delay: 0.55 + i * 0.22, ease: ENTER_EASE }}
                  />
                </span>
              )}
            </span>
            <span className="tracker-label">
              <strong>{s.title}</strong>
              <span className="tracker-note">{s.note}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

interface OneDocOpportunity {
  doc: DocumentRequirement;
  linkedSchemes: SchemeRecommendation[];
  isStrictlyOneDoc: boolean;
}

export function DashboardView({
  lang,
  mode = 'demo',
  authenticated = true,
  isDemoSession = mode === 'demo',
  eligibleToConfirmIds = new Set(),
  profile,
  isTemporaryProfile,
  recommendations,
  likedSchemeIds,
  isLoading,
  apiError,
  hostelPromptDismissed,
  onStartTubeTransition,
  onRetryApi,
  onSwitchToDemo,
  onRequireSignIn,
  onReturnToMyself,
  onOpenScheme,
  onOpenDocuments,
  onOpenLookup,
  onOpenScamDetector,
  onOpenSaathi,
  onAskSaathiText,
  onEditProfile,
  onAnswerHostel,
  meta = null,
  selectedCountry = 'IN',
  onChangeCountry,
  unsupportedCountry = null,
  onCheckUnsupportedCountry,
  selectedState = '',
  onChangeState,
  selectedBank = '',
  onChangeBank,
  selectedNeed = 'all',
  onSelectNeed,
  worthCheckingNow = [],
}: DashboardViewProps) {
  const shouldReduceMotion = useReducedMotion();

  const [trackedProfileId, setTrackedProfileId] = useState(profile.id);
  const [selectedLikedId, setSelectedLikedId] = useState<string | null>(null);
  const [selectedOneDocId, setSelectedOneDocId] = useState<string | null>(null);
  const [hostelSavedNote, setHostelSavedNote] = useState<string | null>(null);
  const [saathiDraft, setSaathiDraft] = useState('');
  const [showCountryCheck, setShowCountryCheck] = useState(false);
  const [countryCheckInput, setCountryCheckInput] = useState('');
  // The entrance plays once a visit (read here, recorded after mount so StrictMode cannot skip it).
  const [firstVisit] = useState(() => {
    try {
      return !window.sessionStorage.getItem(ENTERED_KEY);
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      window.sessionStorage.setItem(ENTERED_KEY, '1');
    } catch {
      /* private mode: the entrance simply plays again */
    }
  }, []);
  const playEntrance = firstVisit && !shouldReduceMotion;
  const [lastHostelChoice, setLastHostelChoice] = useState<boolean | 'unsure' | null>(null);

  useEffect(() => {
    if (profile.id !== trackedProfileId) {
      setTrackedProfileId(profile.id);
      setSelectedLikedId(null);
      setSelectedOneDocId(null);
    }
  }, [profile.id, trackedProfileId]);

  useEffect(() => {
    if (!selectedLikedId && !selectedOneDocId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedLikedId(null);
        setSelectedOneDocId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedLikedId, selectedOneDocId]);

  if (apiError && !recommendations) {
    return (
      <div style={{ padding: '40px 24px', maxWidth: '640px', margin: '0 auto' }}>
        <section role="alert" className="surface-panel" style={{ padding: '24px' }}>
          <h1 className="standard-scheme-title" style={{ marginBottom: '8px' }}>
            {t(lang, 'apiErrorTitle')}
          </h1>
          <p className="readable-copy" style={{ color: 'var(--ink-secondary)', marginBottom: '20px' }}>
            {t(lang, 'apiErrorBody')} ({apiError})
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
            <button type="button" className="btn btn-primary" onClick={onRetryApi}>
              <RefreshCw size={16} aria-hidden="true" />
              <span>{t(lang, 'retryApi')}</span>
            </button>
            <button type="button" className="btn btn-secondary" onClick={onSwitchToDemo}>
              {t(lang, 'switchToDemo')}
            </button>
          </div>
        </section>
      </div>
    );
  }

  if (!recommendations) {
    return (
      <section aria-busy="true" style={{ padding: '48px 24px', maxWidth: '720px', margin: '0 auto' }}>
        <p style={{ fontWeight: 500, color: 'var(--ink-secondary)', marginBottom: 0 }}>
          {lang === 'hi'
            ? 'योजना पात्रता की जाँच हो रही है…'
            : lang === 'pa'
              ? 'ਯੋਜਨਾ ਯੋਗਤਾ ਦੀ ਜਾਂਚ ਹੋ ਰਹੀ ਹੈ…'
              : 'Checking your scheme matches…'}
        </p>
      </section>
    );
  }

  const isGuestPublic = mode === 'api' && !authenticated;
  void isDemoSession;
  void onRequireSignIn;

  const matches = recommendations.matches;
  const likedSchemes = matches.filter((s) => likedSchemeIds.has(s.schemeId));
  const displayedLiked =
    likedSchemes.length > 0
      ? likedSchemes
      : isGuestPublic
        ? matches.slice(0, 3)
        : matches.slice(0, 2);

  // Build One Document Away list prioritizing schemes missing strictly 1 document (also checks needsMoreInformation in API mode)
  const oneDocMap = new Map<string, OneDocOpportunity>();
  const docPool =
    mode === 'api'
      ? [...matches, ...recommendations.nonRecommendableSchemes]
      : matches;
  for (const scheme of docPool) {
    const neededDocs = scheme.documents.filter((d) => d.status === 'needed');
    const isOne = neededDocs.length === 1;
    for (const doc of neededDocs) {
      const existing = oneDocMap.get(doc.id);
      if (existing) {
        if (!existing.linkedSchemes.some((s) => s.schemeId === scheme.schemeId)) {
          existing.linkedSchemes.push(scheme);
        }
        if (isOne) existing.isStrictlyOneDoc = true;
      } else {
        oneDocMap.set(doc.id, {
          doc,
          linkedSchemes: [scheme],
          isStrictlyOneDoc: isOne,
        });
      }
    }
  }
  const oneDocOpportunities = Array.from(oneDocMap.values()).sort((a, b) =>
    a.isStrictlyOneDoc === b.isStrictlyOneDoc ? 0 : a.isStrictlyOneDoc ? -1 : 1
  );

  const activeLiked = selectedLikedId
    ? displayedLiked.find((s) => s.schemeId === selectedLikedId) ?? null
    : null;
  const activeOneDoc = selectedOneDocId
    ? oneDocOpportunities.find((o) => o.doc.id === selectedOneDocId) ?? null
    : null;

  const focusPosition: 'center' | 'right' | 'left' = activeLiked
    ? 'right'
    : activeOneDoc
      ? 'left'
      : 'center';

  const primaryExplorationScheme =
    matches[0] ?? recommendations.nonRecommendableSchemes[0];

  const excludedPmUsp = recommendations.nonRecommendableSchemes.find(
    (s) => s.schemeId === 'pm-usp-csss' && s.exclusionSummary
  );

  const showHostelQuestion =
    mode === 'demo' &&
    profile.occupationOrStatus === 'student' &&
    profile.isHosteller === null &&
    !hostelPromptDismissed;

  const handleHostelPick = (choice: boolean | 'unsure') => {
    setLastHostelChoice(choice);
    onAnswerHostel(choice);
    setHostelSavedNote(
      choice === 'unsure'
        ? lang === 'hi'
          ? 'उत्तर सहेजा गया। आप इसे प्रोफ़ाइल से कभी भी जोड़ सकते हैं।'
          : lang === 'pa'
            ? 'ਜਵਾਬ ਸੁਰੱਖਿਅਤ। ਤੁਸੀਂ ਇਸ ਨੂੰ ਪ੍ਰੋਫ਼ਾਈਲ ਤੋਂ ਕਦੇ ਵੀ ਅੱਪਡੇਟ ਕਰ ਸਕਦੇ ਹੋ।'
            : 'Saved. You can update this later from your profile.'
        : t(lang, 'hostelSavedMsg')
    );
  };

  const handleSelectService = (step: ArchJourneyStep, rect: DOMRect | null) => {
    const runNav = () => {
      if (step === 'scam') {
        onOpenScamDetector();
      } else if (step === 'eligibility') {
        if (primaryExplorationScheme) {
          onOpenScheme(primaryExplorationScheme.schemeId, 'why');
        } else {
          onOpenLookup();
        }
      } else if (step === 'documents') {
        onOpenDocuments();
      } else {
        onOpenLookup();
      }
    };

    if (onStartTubeTransition) {
      onStartTubeTransition(step, rect, runNav);
    } else {
      runNav();
    }
  };

  const ease = [0.2, 0.8, 0.2, 1] as const;
  const enter = shouldReduceMotion
    ? { initial: false as const }
    : {
        initial: { opacity: 0, y: 6 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.2, ease },
      };

  const pick = (en: string, hi: string, pa: string) => (lang === 'hi' ? hi : lang === 'pa' ? pa : en);

  const matchCount = matches.length;
  const docsNeededCount = new Set(
    matches.flatMap((s) => s.documents.filter((d) => d.status === 'needed').map((d) => d.id))
  ).size;
  const docCount = oneDocOpportunities.length;

  const headline = isGuestPublic
    ? pick(
        'Find government schemes, with the official rule behind each one.',
        'सरकारी योजनाएँ खोजें, हर एक के पीछे के आधिकारिक नियम के साथ।',
        'ਸਰਕਾਰੀ ਯੋਜਨਾਵਾਂ ਲੱਭੋ, ਹਰ ਇੱਕ ਦੇ ਪਿੱਛੇ ਦੇ ਅਧਿਕਾਰਤ ਨਿਯਮ ਨਾਲ।'
      )
    : matchCount === 0
      ? pick('No schemes match your details yet.', 'अभी कोई योजना आपके विवरण से मेल नहीं खाती।', 'ਹਾਲੇ ਕੋਈ ਯੋਜਨਾ ਤੁਹਾਡੇ ਵੇਰਵੇ ਨਾਲ ਮੇਲ ਨਹੀਂ ਖਾਂਦੀ।')
      : matchCount === 1
        ? pick('1 scheme matches your details.', '1 योजना आपके विवरण से मेल खाती है।', '1 ਯੋਜਨਾ ਤੁਹਾਡੇ ਵੇਰਵੇ ਨਾਲ ਮੇਲ ਖਾਂਦੀ ਹੈ।')
        : pick(
            `${matchCount} schemes match your details.`,
            `${matchCount} योजनाएँ आपके विवरण से मेल खाती हैं।`,
            `${matchCount} ਯੋਜਨਾਵਾਂ ਤੁਹਾਡੇ ਵੇਰਵੇ ਨਾਲ ਮੇਲ ਖਾਂਦੀਆਂ ਹਨ।`
          );

  const lede = pick(
    'Each result was checked against the official rules and links to the government page it comes from.',
    'हर परिणाम आधिकारिक नियमों से जाँचा गया है और उसके सरकारी पेज से जुड़ा है।',
    'ਹਰ ਨਤੀਜਾ ਅਧਿਕਾਰਤ ਨਿਯਮਾਂ ਨਾਲ ਜਾਂਚਿਆ ਗਿਆ ਹੈ ਅਤੇ ਉਸਦੇ ਸਰਕਾਰੀ ਪੰਨੇ ਨਾਲ ਜੁੜਿਆ ਹੈ।'
  );

  const serviceDescriptions: Record<ArchJourneyStep, string> = {
    eligibility: pick(
      'See the exact rule each match is based on.',
      'हर परिणाम किस नियम पर आधारित है, देखें।',
      'ਹਰ ਨਤੀਜਾ ਕਿਸ ਨਿਯਮ ਤੇ ਆਧਾਰਿਤ ਹੈ, ਦੇਖੋ।'
    ),
    documents: pick(
      'Your checklist, and where to get each paper.',
      'आपकी सूची, और हर काग़ज़ कहाँ से बनवाएँ।',
      'ਤੁਹਾਡੀ ਸੂਚੀ, ਅਤੇ ਹਰ ਕਾਗ਼ਜ਼ ਕਿੱਥੋਂ ਬਣਵਾਉਣਾ ਹੈ।'
    ),
    explore: pick(
      'Look up any scheme by name or category.',
      'नाम या श्रेणी से कोई भी योजना खोजें।',
      'ਨਾਂ ਜਾਂ ਸ਼੍ਰੇਣੀ ਨਾਲ ਕੋਈ ਵੀ ਯੋਜਨਾ ਖੋਜੋ।'
    ),
    scam: pick(
      'Check a link or message before you pay or share an OTP.',
      'पैसे देने या OTP बताने से पहले लिंक या संदेश जाँचें।',
      'ਪੈਸੇ ਦੇਣ ਜਾਂ OTP ਦੱਸਣ ਤੋਂ ਪਹਿਲਾਂ ਲਿੰਕ ਜਾਂ ਸੁਨੇਹਾ ਜਾਂਚੋ।'
    ),
  };

  const neededFor = (name: string) => pick(`Needed for ${name}`, `${name} के लिए ज़रूरी`, `${name} ਲਈ ਲੋੜੀਂਦਾ`);

  return (
    <div className="dash" aria-busy={isLoading} data-tour-anchor="mobile-matches">
      {/* Temporary profile strip, only when checking for someone else */}
      {isTemporaryProfile && (
        <div className="dash-temp-strip">
          <p style={{ margin: 0 }}>
            <strong style={{ color: 'var(--needs-info)' }}>
              {t(lang, 'checkingFor')} {profile.fullName}.
            </strong>{' '}
            <span style={{ color: 'var(--ink-secondary)' }}>{t(lang, 'temporaryBannerDesc')}</span>{' '}
            {excludedPmUsp && (
              <button
                type="button"
                className="btn-quiet-link"
                style={{ minHeight: '28px', color: 'var(--error)' }}
                onClick={() => onOpenScheme(excludedPmUsp.schemeId, 'why')}
              >
                {t(lang, 'resultChangeTitle')}
              </button>
            )}
          </p>
          {onReturnToMyself && (
            <button type="button" className="btn btn-secondary whole-details-mini-btn" onClick={onReturnToMyself}>
              <RotateCcw size={15} aria-hidden="true" />
              <span>{t(lang, 'returnToMeShort')}</span>
            </button>
          )}
        </div>
      )}

      <div className="dash-layout">
        <div className="dash-main">
          {/* For returning users with matches, lead immediately with their results & next step */}
          {!isGuestPublic && matches.length > 0 && (
            <section className="panel dash-intro" aria-label={t(lang, 'govSchemesHeading')}>
              <div className="dash-intro-text">
                <p className="dash-household">
                  {pick('Results for', 'परिणाम:', 'ਨਤੀਜੇ:')} <strong>{profile.fullName}</strong>
                  <button type="button" className="btn-quiet-link" onClick={onEditProfile}>
                    {t(lang, 'editProfileLink')}
                  </button>
                </p>
                <EnterHeadline text={headline} play={playEntrance} />
                <motion.p
                  className="dash-lede"
                  initial={playEntrance ? { opacity: 0, y: 12 } : false}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.52, delay: 0.36, ease: [0.22, 1, 0.36, 1] }}
                >
                  {lede}
                </motion.p>
              </div>
              <ProgressTracker
                lang={lang}
                play={playEntrance}
                matchCount={matchCount}
                docsNeeded={docsNeededCount}
                onEditProfile={onEditProfile}
                onOpenDocuments={onOpenDocuments}
                onOpenFirstScheme={() =>
                  primaryExplorationScheme && onOpenScheme(primaryExplorationScheme.schemeId, 'apply')
                }
              />
            </section>
          )}

          {/* Mobile-first Starting Discovery Card */}
          <section className="panel discovery-card" aria-labelledby="discovery-heading">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <h2 id="discovery-heading" className="discovery-heading">
                  {pick('What do you need help with?', 'आपको किस चीज़ में मदद चाहिए?', 'ਤੁਹਾਨੂੰ ਕਿਸ ਚੀਜ਼ ਵਿੱਚ ਮਦਦ ਚਾਹੀਦੀ ਹੈ?')}
                </h2>
                <p style={{ margin: '4px 0 0', color: 'var(--ink-secondary)', fontSize: '0.95rem' }}>
                  {pick('Find government support you may qualify for.', 'सरकारी सहायता खोजें जिसके लिए आप पात्र हो सकते हैं।', 'ਸਰਕਾਰੀ ਸਹਾਇਤਾ ਲੱਭੋ ਜਿਸ ਲਈ ਤੁਸੀਂ ਯੋਗ ਹੋ ਸਕਦੇ ਹੋ।')}
                </p>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => (onSelectNeed ? onSelectNeed(selectedNeed) : onOpenLookup())}
                >
                  <Search size={16} aria-hidden="true" />
                  <span>{pick('Find support', 'सहायता खोजें', 'ਸਹਾਇਤਾ ਲੱਭੋ')}</span>
                </button>
                {isGuestPublic && onRequireSignIn && (
                  <button type="button" className="btn btn-secondary" onClick={onRequireSignIn}>
                    {pick('Sign in to save', 'सहेजने के लिए साइन इन करें', 'ਸੁਰੱਖਿਅਤ ਕਰਨ ਲਈ ਸਾਈਨ ਇਨ ਕਰੋ')}
                  </button>
                )}
              </div>
            </div>

            <div className="need-chips" role="group" aria-label={pick('Help categories', 'मदद की श्रेणियाँ', 'ਮਦਦ ਦੀਆਂ ਸ਼੍ਰੇਣੀਆਂ')}>
              {HELP_NEEDS.map((need) => {
                const active = selectedNeed === need.id;
                const Icon =
                  need.id === 'education'
                    ? BookOpen
                    : need.id === 'health'
                      ? HeartPulse
                      : need.id === 'work'
                        ? Briefcase
                        : need.id === 'farming'
                          ? Sprout
                          : HeartHandshake;
                return (
                  <button
                    key={need.id}
                    type="button"
                    className={active ? 'need-chip need-chip--active' : 'need-chip'}
                    aria-pressed={active}
                    onClick={() => (onSelectNeed ? onSelectNeed(need.id) : onOpenLookup())}
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span>{need.label[lang]}</span>
                  </button>
                );
              })}
              <button
                type="button"
                className={selectedNeed === 'all' ? 'need-chip need-chip--active' : 'need-chip'}
                aria-pressed={selectedNeed === 'all'}
                onClick={() => (onSelectNeed ? onSelectNeed('all') : onOpenLookup())}
              >
                <Search size={16} aria-hidden="true" />
                <span>{pick('Explore all', 'सभी देखें', 'ਸਭ ਵੇਖੋ')}</span>
              </button>
            </div>

            <div className="location-bank-grid">
              <div>
                <label htmlFor="start-country" className="field-label" style={{ display: 'block', marginBottom: '4px' }}>
                  {pick('Country', 'देश', 'ਦੇਸ਼')}
                </label>
                <select
                  id="start-country"
                  className="field-input"
                  style={{ width: '100%' }}
                  value={selectedCountry}
                  onChange={(e) => {
                    onChangeCountry?.(e.target.value);
                    onCheckUnsupportedCountry?.(null);
                  }}
                >
                  {(meta?.countries?.filter((c) => c.covered) ?? [{ code: 'IN', name: 'India', covered: true, states: {} }]).map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn-quiet-link"
                  style={{ fontSize: '0.8rem', padding: '2px 0' }}
                  onClick={() => setShowCountryCheck((v) => !v)}
                >
                  {pick('Looking for another country?', 'किसी और देश के लिए देख रहे हैं?', 'ਕਿਸੇ ਹੋਰ ਦੇਸ਼ ਲਈ ਵੇਖ ਰਹੇ ਹੋ?')}
                </button>
              </div>

              <div>
                <label htmlFor="start-state" className="field-label" style={{ display: 'block', marginBottom: '4px' }}>
                  {pick('State / Region', 'राज्य / क्षेत्र', 'ਰਾਜ / ਖੇਤਰ')}
                </label>
                <select
                  id="start-state"
                  className="field-input"
                  style={{ width: '100%' }}
                  value={selectedState}
                  onChange={(e) => onChangeState?.(e.target.value)}
                >
                  <option value="">{pick('All India (National schemes)', 'पूरा भारत (राष्ट्रीय योजनाएँ)', 'ਪੂਰਾ ਭਾਰਤ (ਰਾਸ਼ਟਰੀ ਯੋਜਨਾਵਾਂ)')}</option>
                  {Object.entries(
                    meta?.countries?.find((c) => c.code === selectedCountry)?.states ?? meta?.states ?? {}
                  )
                    .sort(([, a], [, b]) => a.localeCompare(b))
                    .map(([code, label]) => (
                      <option key={code} value={code}>
                        {label}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label htmlFor="start-bank" className="field-label" style={{ display: 'block', marginBottom: '4px' }}>
                  {pick('My bank (optional)', 'मेरा बैंक (वैकल्पिक)', 'ਮੇਰਾ ਬੈਂਕ (ਵਿਕਲਪਿਕ)')}
                </label>
                <select
                  id="start-bank"
                  className="field-input"
                  style={{ width: '100%' }}
                  value={selectedBank}
                  onChange={(e) => onChangeBank?.(e.target.value)}
                >
                  <option value="">{pick('No bank selected', 'कोई बैंक नहीं चुना', 'ਕੋਈ ਬੈਂਕ ਨਹੀਂ ਚੁਣਿਆ')}</option>
                  {(meta?.institutions ?? []).map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.kind ? `${inst.name} (${inst.kind.replace(/_/g, ' ').toLowerCase()})` : inst.name}
                    </option>
                  ))}
                </select>
                {selectedBank && (
                  <p style={{ margin: '4px 0 0', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                    {pick(
                      'Bank filter shows which government schemes use a bank branch as an application channel. FairShare has no bank partnership or paid promotion.',
                      'बैंक फ़िल्टर दिखाता है कि किन सरकारी योजनाओं में बैंक शाखा आवेदन माध्यम है। FairShare का किसी बैंक से भुगतान या साझेदारी नहीं है।',
                      'ਬੈਂਕ ਫਿਲਟਰ ਦਿਖਾਉਂਦਾ ਹੈ ਕਿ ਕਿਹੜੀਆਂ ਸਰਕਾਰੀ ਸਕੀਮਾਂ ਵਿੱਚ ਬੈਂਕ ਸ਼ਾਖਾ ਅਰਜ਼ੀ ਦਾ ਸਾਧਨ ਹੈ। FairShare ਦੀ ਕਿਸੇ ਬੈਂਕ ਨਾਲ ਭੁਗਤਾਨ-ਅਧਾਰਤ ਸਾਂਝੇਦਾਰੀ ਨਹੀਂ ਹੈ।'
                    )}
                  </p>
                )}
              </div>
            </div>

            {showCountryCheck && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const val = countryCheckInput.trim();
                  if (val) onCheckUnsupportedCountry?.(val);
                }}
                style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}
              >
                <label htmlFor="unsupported-country-input" className="visually-hidden">
                  {pick('Country name or code', 'देश का नाम या कोड', 'ਦੇਸ਼ ਦਾ ਨਾਮ ਜਾਂ ਕੋਡ')}
                </label>
                <input
                  id="unsupported-country-input"
                  type="text"
                  className="field-input"
                  style={{ flex: '1 1 200px' }}
                  placeholder={pick('Enter country (e.g. Nepal, US)', 'देश लिखें (जैसे Nepal, US)', 'ਦੇਸ਼ ਲਿਖੋ (ਜਿਵੇਂ Nepal, US)')}
                  value={countryCheckInput}
                  onChange={(e) => setCountryCheckInput(e.target.value)}
                />
                <button type="submit" className="btn btn-secondary">
                  {pick('Check coverage', 'कवरेज जाँचें', 'ਕਵਰੇਜ ਜਾਂਚੋ')}
                </button>
              </form>
            )}

            {unsupportedCountry && (
              <div role="status" className="surface-panel" style={{ padding: '12px 14px', background: 'var(--bg-attention-tint)' }}>
                <strong>
                  {pick(
                    `FairShare currently covers India only. No scheme coverage is available for "${unsupportedCountry}".`,
                    `FairShare अभी केवल भारत को कवर करता है। "${unsupportedCountry}" के लिए कोई योजना उपलब्ध नहीं है।`,
                    `FairShare ਹਾਲੇ ਸਿਰਫ਼ ਭਾਰਤ ਨੂੰ ਕਵਰ ਕਰਦਾ ਹੈ। "${unsupportedCountry}" ਲਈ ਕੋਈ ਸਕੀਮ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।`
                  )}
                </strong>
              </div>
            )}

            <form
              className="saathi-ask-bar"
              onSubmit={(e) => {
                e.preventDefault();
                const q = saathiDraft.trim();
                if (!q) {
                  onOpenSaathi(primaryExplorationScheme);
                  return;
                }
                setSaathiDraft('');
                if (onAskSaathiText) {
                  onAskSaathiText(q, primaryExplorationScheme);
                } else {
                  onOpenSaathi(primaryExplorationScheme);
                }
              }}
            >
              <label htmlFor="start-saathi-question" className="visually-hidden">
                {pick('Ask Saathi a question', 'साथी से सवाल पूछें', 'ਸਾਥੀ ਨੂੰ ਸਵਾਲ ਪੁੱਛੋ')}
              </label>
              <input
                id="start-saathi-question"
                type="search"
                className="field-input"
                placeholder={pick('Ask Saathi a question (e.g. Which scheme helps farmers?)', 'साथी से पूछें (जैसे किसानों के लिए कौन सी योजना है?)', 'ਸਾਥੀ ਨੂੰ ਪੁੱਛੋ (ਜਿਵੇਂ ਕਿਸਾਨਾਂ ਲਈ ਕਿਹੜੀ ਸਕੀਮ ਹੈ?)')}
                value={saathiDraft}
                onChange={(e) => setSaathiDraft(e.target.value)}
              />
              <button type="submit" className="btn btn-primary">
                <MessageCircle size={16} aria-hidden="true" />
                <span>{pick('Ask Saathi', 'साथी से पूछें', 'ਸਾਥੀ ਨੂੰ ਪੁੱਛੋ')}</span>
              </button>
            </form>
          </section>

          {/* Worth checking now — omitted completely when no qualifying item exists */}
          {worthCheckingNow.length > 0 && (
            <section className="panel worth-checking-panel" aria-labelledby="worth-checking-heading">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Clock size={18} aria-hidden="true" color="var(--accent-marigold)" />
                <h2 id="worth-checking-heading" className="standard-scheme-title" style={{ margin: 0 }}>
                  {pick('Worth checking now', 'अभी जाँचने योग्य', 'ਹੁਣ ਜਾਂਚਣਯੋਗ')}
                </h2>
              </div>
              <ul className="worth-checking-list">
                {worthCheckingNow.map((item) => (
                  <li key={item.id} className="worth-checking-item">
                    <div>
                      <strong>{item.name}</strong>
                      <p style={{ margin: '2px 0 0', fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
                        {item.reason}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => onOpenScheme(item.id, 'apply')}
                    >
                      {pick('Open scheme', 'योजना खोलें', 'ਸਕੀਮ ਖੋਲ੍ਹੋ')}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Plain-language summary (shown below discovery when guest or 0 matches) */}
          {(isGuestPublic || matches.length === 0) && (
            <section className="panel dash-intro" aria-label={t(lang, 'govSchemesHeading')}>
              <div className="dash-intro-text">
                {!isGuestPublic && (
                  <p className="dash-household">
                    {pick('Results for', 'परिणाम:', 'ਨਤੀਜੇ:')} <strong>{profile.fullName}</strong>
                    <button type="button" className="btn-quiet-link" onClick={onEditProfile}>
                      {t(lang, 'editProfileLink')}
                    </button>
                  </p>
                )}
                <EnterHeadline text={headline} play={playEntrance} />
                <motion.p
                  className="dash-lede"
                  initial={playEntrance ? { opacity: 0, y: 12 } : false}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.52, delay: 0.36, ease: [0.22, 1, 0.36, 1] }}
                >
                  {lede}
                </motion.p>
              </div>
              {!isGuestPublic && (
                <ProgressTracker
                  lang={lang}
                  play={playEntrance}
                  matchCount={matchCount}
                  docsNeeded={docsNeededCount}
                  onEditProfile={onEditProfile}
                  onOpenDocuments={onOpenDocuments}
                  onOpenFirstScheme={() =>
                    primaryExplorationScheme && onOpenScheme(primaryExplorationScheme.schemeId, 'apply')
                  }
                />
              )}
            </section>
          )}

          {/* Focus mode: opening an item gives it the whole column and hides the other list */}
          <div className="dash-columns" data-stage-position={focusPosition}>
            <section
              className="dash-pane panel"
              aria-label={t(lang, 'likedSchemesHeading')}
              aria-hidden={focusPosition === 'left' ? true : undefined}
            >
              <div className="panel-head">
                <h2 className="dash-section-title">{t(lang, 'likedSchemesHeading')}</h2>
                {!activeLiked && matchCount > displayedLiked.length && (
                  <button type="button" className="panel-link" onClick={onOpenLookup}>
                    {pick(`See all ${matchCount}`, `सभी ${matchCount} देखें`, `ਸਾਰੀਆਂ ${matchCount} ਦੇਖੋ`)}
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                )}
              </div>

              {activeLiked ? (
                <motion.div key={`liked-${activeLiked.schemeId}`} className="theater-expanded-panel" {...enter}>
                  <div>
                    <button
                      type="button"
                      className="back-link"
                      onClick={() => setSelectedLikedId(null)}
                    >
                      <ArrowLeft size={15} aria-hidden="true" />
                      <span>{t(lang, 'backToStageCenter')}</span>
                    </button>
                  </div>

                  <article className="theater-expanded-card">
                    <p className="record-kicker">{getText(activeLiked.ministryOrDepartment, lang)}</p>
                    <h3 className="theater-expanded-title">{getText(activeLiked.title, lang)}</h3>
                    <p className="record-benefit">{getText(activeLiked.benefitSummary, lang)}</p>
                    <p className="theater-detail-copy">{getText(activeLiked.whyMatchedOneLine, lang)}</p>

                    <dl className="record">
                      <div>
                        <dt>{t(lang, 'statusEligibility')}</dt>
                        <dd
                          style={{
                            color: eligibleToConfirmIds.has(activeLiked.schemeId)
                              ? 'var(--needs-info)'
                              : 'var(--eligible)',
                            fontWeight: 600,
                          }}
                        >
                          {eligibleToConfirmIds.has(activeLiked.schemeId)
                            ? 'Confirm conditions with office'
                            : `${t(lang, 'statusEligibilityMatch')} (${activeLiked.conditions.filter((c) => c.status === 'satisfied').length}/${activeLiked.conditions.length})`}
                        </dd>
                      </div>
                      {getText(activeLiked.windowDetail, lang) && (
                        <div>
                          <dt>{t(lang, 'statusWindow')}</dt>
                          <dd>{getText(activeLiked.windowDetail, lang)}</dd>
                        </div>
                      )}
                      <div>
                        <dt>{t(lang, 'statusExistingBenefit')}</dt>
                        <dd>{getText(activeLiked.compatibilityDetail, lang)}</dd>
                      </div>
                    </dl>

                    <ul className="theater-check-list">
                      {activeLiked.conditions.map((cond) => (
                        <li key={cond.id}>
                          <Check size={16} aria-hidden="true" style={{ color: 'var(--eligible)', flexShrink: 0 }} />
                          <span>{getText(cond.label, lang)}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="theater-expanded-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => onOpenScheme(activeLiked.schemeId, 'why')}
                      >
                        <span>{t(lang, 'wholeDetailsBtn')}</span>
                      </button>
                      <button
                        type="button"
                        className="btn-quiet-link"
                        onClick={() => onOpenScheme(activeLiked.schemeId, 'need')}
                      >
                        {t(lang, 'docChecklistLink')} (
                        {activeLiked.documents.filter((d) => d.status === 'needed').length} needed)
                      </button>
                    </div>
                  </article>
                </motion.div>
              ) : matches.length === 0 ? (
                <div className="theater-empty-note">
                  <p style={{ fontWeight: 600, color: 'var(--ink-primary)', marginBottom: '4px' }}>
                    {t(lang, 'emptyMatchesTitle')}
                  </p>
                  <p style={{ marginBottom: '12px' }}>{t(lang, 'emptyMatchesBody')}</p>
                  <button type="button" className="btn btn-primary whole-details-mini-btn" onClick={onEditProfile}>
                    {t(lang, 'editProfileLink')}
                  </button>
                </div>
              ) : (
                <div className="theater-card-stack">
                  {displayedLiked.map((scheme) => {
                    const needsConfirm = eligibleToConfirmIds.has(scheme.schemeId);
                    return (
                      <button
                        key={scheme.schemeId}
                        type="button"
                        className="theater-card"
                        onClick={() => {
                          setSelectedOneDocId(null);
                          setSelectedLikedId(scheme.schemeId);
                        }}
                      >
                        <span className="theater-card-title">
                          {getText(scheme.shortTitle ?? scheme.title, lang)}
                          {scheme.shortCode && <span className="theater-card-code">{scheme.shortCode}</span>}
                        </span>
                        <span className="theater-card-context">
                          {getText(scheme.homeReasonOneLine ?? scheme.whyMatchedOneLine, lang)}
                        </span>
                        <span className={needsConfirm ? 'row-status row-status--confirm' : 'row-status'}>
                          {needsConfirm
                            ? pick('Confirm with office', 'कार्यालय से पुष्टि करें', 'ਦਫ਼ਤਰ ਤੋਂ ਪੁਸ਼ਟੀ ਕਰੋ')
                            : t(lang, 'statusEligibilityMatch')}
                        </span>
                      </button>
                    );
                  })}

                  {showHostelQuestion && (
                    <div className="inline-question" aria-label={t(lang, 'hostelInlineQuestion')}>
                      <p style={{ fontWeight: 600, marginBottom: '10px' }}>{t(lang, 'hostelInlineQuestion')}</p>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-secondary whole-details-mini-btn" onClick={() => handleHostelPick(true)}>
                          {t(lang, 'yesLabel')}
                        </button>
                        <button type="button" className="btn btn-secondary whole-details-mini-btn" onClick={() => handleHostelPick(false)}>
                          {t(lang, 'noLabel')}
                        </button>
                        <button type="button" className="btn btn-ghost whole-details-mini-btn" onClick={() => handleHostelPick('unsure')}>
                          {t(lang, 'imNotSureLabel')}
                        </button>
                      </div>
                    </div>
                  )}

                  {hostelSavedNote && !showHostelQuestion && (
                    <p
                      role="status"
                      aria-live="polite"
                      style={{ margin: '8px 0 0', fontSize: '0.95rem', color: apiError ? 'var(--error)' : 'var(--eligible)' }}
                    >
                      {apiError ? `${t(lang, 'apiErrorTitle')}: ${apiError}` : hostelSavedNote}
                      {apiError && lastHostelChoice !== null && (
                        <button
                          type="button"
                          className="btn-quiet-link"
                          style={{ marginLeft: '8px', minHeight: '28px' }}
                          onClick={() => handleHostelPick(lastHostelChoice)}
                        >
                          {t(lang, 'retryApi')}
                        </button>
                      )}
                    </p>
                  )}
                </div>
              )}
            </section>

            <section
              className="dash-pane panel"
              aria-label={t(lang, 'oneDocAwayHeading')}
              aria-hidden={focusPosition === 'right' ? true : undefined}
            >
              <div className="panel-head">
                <h2 className="dash-section-title">{t(lang, 'oneDocAwayHeading')}</h2>
                {!activeOneDoc && (
                  <button type="button" className="panel-link" onClick={onOpenDocuments}>
                    {pick('Open checklist', 'सूची खोलें', 'ਸੂਚੀ ਖੋਲ੍ਹੋ')}
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                )}
              </div>
              <p className="dash-section-sub">
                {docCount === 0
                  ? pick(
                      'All required proofs for your active schemes are marked ready.',
                      'आपके सभी आवश्यक दस्तावेज़ तैयार चिह्नित हैं।',
                      'ਤੁਹਾਡੇ ਸਾਰੇ ਲੋੜੀਂਦੇ ਦਸਤਾਵੇਜ਼ ਤਿਆਰ ਹਨ।'
                    )
                  : pick(
                      'Get one of these and another scheme opens up for you.',
                      'इनमें से एक बनवाइए और आपके लिए एक और योजना खुल जाएगी।',
                      'ਇਨ੍ਹਾਂ ਵਿੱਚੋਂ ਇੱਕ ਬਣਵਾਓ ਅਤੇ ਤੁਹਾਡੇ ਲਈ ਇੱਕ ਹੋਰ ਯੋਜਨਾ ਖੁੱਲ੍ਹ ਜਾਵੇਗੀ।'
                    )}
              </p>

              {activeOneDoc ? (
                <motion.div key={`doc-${activeOneDoc.doc.id}`} className="theater-expanded-panel" {...enter}>
                  <div>
                    <button
                      type="button"
                      className="back-link"
                      onClick={() => setSelectedOneDocId(null)}
                    >
                      <ArrowLeft size={15} aria-hidden="true" />
                      <span>{t(lang, 'backToStageCenter')}</span>
                    </button>
                  </div>

                  <article className="theater-expanded-card">
                    <p className="record-kicker">{t(lang, 'aboutThisDocHeading')}</p>
                    <h3 className="theater-expanded-title">{getText(activeOneDoc.doc.name, lang)}</h3>
                    <p className="theater-detail-copy">{getText(activeOneDoc.doc.purpose, lang)}</p>

                    <dl className="record">
                      <div>
                        <dt>{pick('Issued by', 'जारीकर्ता', 'ਜਾਰੀ ਕਰਤਾ')}</dt>
                        <dd>{getText(activeOneDoc.doc.issuingAuthority, lang)}</dd>
                      </div>
                      {activeOneDoc.doc.acceptedAlternatives && activeOneDoc.doc.acceptedAlternatives.length > 0 && (
                        <div>
                          <dt>{t(lang, 'docsAlternativesHeading')}</dt>
                          <dd>{activeOneDoc.doc.acceptedAlternatives.map((a) => getText(a, lang)).join(', ')}</dd>
                        </div>
                      )}
                    </dl>

                    <h4 className="record-subhead">{t(lang, 'docOfficialSteps')}</h4>
                    <ol className="record-steps">
                      {activeOneDoc.doc.officialSteps.map((step, i) => (
                        <li key={i}>{getText(step, lang)}</li>
                      ))}
                    </ol>

                    <h4 className="record-subhead">
                      {t(lang, 'schemesUnlockedHeading')} &amp; {t(lang, 'advantagesHeading')}
                    </h4>
                    <ul className="record-unlocks">
                      {activeOneDoc.linkedSchemes.map((s) => (
                        <li key={s.schemeId}>
                          <strong>{getText(s.title, lang)}</strong>
                          <span className="record-unlock-benefit">{getText(s.benefitSummary, lang)}</span>
                          <span className="record-unlock-note">{getText(s.compatibilityDetail, lang)}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="theater-expanded-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() =>
                          onOpenScheme(
                            activeOneDoc.linkedSchemes[0]?.schemeId ?? 'pmayg-rural-housing',
                            'need',
                            activeOneDoc.doc.id
                          )
                        }
                      >
                        <span>{t(lang, 'howToGetDocBtn')}</span>
                      </button>
                      {activeOneDoc.linkedSchemes[0] && (
                        <button
                          type="button"
                          className="btn-quiet-link"
                          onClick={() => onOpenScheme(activeOneDoc.linkedSchemes[0].schemeId, 'why')}
                        >
                          {t(lang, 'wholeDetailsBtn')}
                        </button>
                      )}
                    </div>
                  </article>
                </motion.div>
              ) : (
                docCount > 0 && (
                  <div className="theater-card-stack theater-card-stack--checklist">
                    {oneDocOpportunities.slice(0, 3).map((item) => {
                      const firstScheme = item.linkedSchemes[0];
                      return (
                        <button
                          key={item.doc.id}
                          type="button"
                          className="theater-card theater-card--doc"
                          onClick={() => {
                            setSelectedLikedId(null);
                            setSelectedOneDocId(item.doc.id);
                          }}
                        >
                          <span className="doc-box" aria-hidden="true" />
                          <span className="theater-card-title">{getText(item.doc.name, lang)}</span>
                          <span className="theater-card-context">
                            {firstScheme
                              ? neededFor(getText(firstScheme.shortTitle ?? firstScheme.title, lang))
                              : getText(item.doc.purpose, lang)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )
              )}
            </section>
          </div>
        </div>

        {/* Common tasks and help, each in its own area */}
        <aside className="dash-side">
          <section className="panel tasks-panel" aria-labelledby="dash-tasks-title">
            <h2 id="dash-tasks-title" className="dash-section-title">
              {pick('Common tasks', 'आम काम', 'ਆਮ ਕੰਮ')}
            </h2>
            <ul className="task-list">
              {SERVICE_STEPS.map((service) => (
                <li key={service.id} className="task-row">
                  <span className="task-head">
                    <span className="task-icon" aria-hidden="true">
                      <ServiceIcon step={service.id} />
                    </span>
                    <button
                      type="button"
                      className="task-link arch-tube-btn"
                      aria-describedby={`svc-desc-${service.id}`}
                      onClick={(e) => handleSelectService(service.id, e.currentTarget.getBoundingClientRect())}
                    >
                      {t(lang, service.labelKey)}
                    </button>
                    <ChevronRight size={18} className="task-chevron" aria-hidden="true" />
                  </span>
                  <span id={`svc-desc-${service.id}`} className="task-desc">
                    {serviceDescriptions[service.id]}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
