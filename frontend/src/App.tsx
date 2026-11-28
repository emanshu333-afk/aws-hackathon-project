import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  DEMO_PROFILES,
  REVIEW_QUEUE_FIXTURES,
  SYSTEM_META_FIXTURE,
} from './data/fixtures';
import {
  ApiUnavailableError,
  evaluateRecommendations,
  signInCitizen,
} from './services/yojanaApi';
import type {
  AuthSession,
  CitizenProfile,
  DataMode,
  Language,
  RecommendationsResponse,
  SchemeRecommendation,
  TextScale,
} from './types/yojana';
import { t } from './i18n/translations';
import { AppShell, type ActiveRoute } from './components/AppShell';
import { SignInScreen } from './components/SignInScreen';
import { OnboardingTour } from './components/OnboardingTour';
import { DashboardView } from './components/DashboardView';
import { EvidenceSheet, type EvidenceTab } from './components/EvidenceSheet';
import { DocumentPathView } from './components/DocumentPathView';
import { ProfileDrawer } from './components/ProfileDrawer';
import { DirectLookupView } from './components/DirectLookupView';
import { DesignLabView } from './components/DesignLabView';
import { SettingsView } from './components/SettingsView';
import { RuleReviewView } from './components/RuleReviewView';
import { ScamDetectorView } from './components/ScamDetectorView';
import {
  ArchPortalOverlay,
  type PortalTransitionPayload,
} from './components/ArchPortalOverlay';
import type { ArchJourneyStep } from './utils/archGeometry';
import { NewlyEligibleDialog } from './components/NewlyEligibleDialog';
import { CommandPalette } from './components/CommandPalette';
import { SaathiDrawer } from './components/SaathiDrawer';

const LANG_STORAGE_KEY = 'fairshare_lang';
const TEXT_SCALE_KEY = 'fairshare_text_scale';

function readInitialLang(): Language {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'hi' || saved === 'pa') return saved;
    return 'en';
  } catch {
    return 'en';
  }
}

function readInitialTextScale(): TextScale {
  try {
    const saved = window.localStorage.getItem(TEXT_SCALE_KEY);
    if (saved === 'lg' || saved === 'xl') return saved;
    return 'md';
  } catch {
    return 'md';
  }
}

interface HashLocationState {
  screen: 'signin' | 'app';
  route: ActiveRoute;
  schemeId: string | null;
  tab: EvidenceTab;
  docId: string | null;
}

function parseLocation(): HashLocationState {
  const path = window.location.pathname.replace(/\/+$/, '');
  const hash = window.location.hash.replace(/^#/, '');
  const params = new URLSearchParams(hash);
  if (params.get('screen') === 'signin') {
    return { screen: 'signin', route: 'matches', schemeId: null, tab: 'why', docId: null };
  }
  const schemeId = params.get('scheme');
  const rawTab = params.get('tab');
  const tab: EvidenceTab =
    rawTab === 'need' || rawTab === 'apply' ? rawTab : 'why';
  const rawRoute = params.get('route');

  let route: ActiveRoute = 'matches';
  if (path === '/design-lab' || rawRoute === 'design-lab') route = 'design-lab';
  else if (path === '/review' || rawRoute === 'review') route = 'review';
  else if (path === '/settings' || rawRoute === 'settings') route = 'settings';
  else if (rawRoute === 'scam-detector') route = 'scam-detector';
  else if (rawRoute === 'documents') route = 'documents';
  else if (rawRoute === 'lookup') route = 'lookup';
  else if (rawRoute === 'profile') route = 'profile';

  const docId = params.get('doc');
  return { screen: 'app', route, schemeId, tab, docId };
}

function writeHashLocation(state: HashLocationState) {
  const params = new URLSearchParams();
  if (state.screen === 'signin') {
    params.set('screen', 'signin');
  } else if (state.schemeId) {
    params.set('scheme', state.schemeId);
    params.set('tab', state.tab);
    if (state.docId) params.set('doc', state.docId);
  } else {
    params.set('route', state.route);
  }
  const nextHash = `#${params.toString()}`;
  const targetUrl = `/${nextHash}`;
  if (window.location.pathname !== '/' || window.location.hash !== nextHash) {
    window.history.pushState(null, '', targetUrl);
  }
}

export function App() {
  const shouldReduceMotion = useReducedMotion();
  const [lang, setLang] = useState<Language>(readInitialLang);
  const [textScale, setTextScale] = useState<TextScale>(readInitialTextScale);
  const [mode, setMode] = useState<DataMode>(
    import.meta.env.VITE_DEFAULT_MODE === 'api' ? 'api' : 'demo'
  );

  const [loc, setLoc] = useState<HashLocationState>(() => parseLocation());

  const [session, setSession] = useState<AuthSession>({
    authenticated: true,
    isDemoSession: true,
    accountId: 'demo-meera-01',
    displayName: "Meera's household",
    authLabel: {
      en: 'Demo profile',
      hi: 'डेमो प्रोफ़ाइल',
      pa: 'ਡੈਮੋ ਪ੍ਰੋਫ਼ਾਈਲ',
    },
  });
  const [authError, setAuthError] = useState<string | null>(null);
  const [isAuthSubmitting, setIsAuthSubmitting] = useState(false);

  const [myProfile, setMyProfile] = useState<CitizenProfile>(DEMO_PROFILES.meera_household);
  const [myReadyDocs, setMyReadyDocs] = useState<Set<string>>(
    () => new Set(['doc-class12-marksheet'])
  );
  const [myLikedIds, setMyLikedIds] = useState<Set<string>>(
    () => new Set(['pmayg-rural-housing', 'pm-kisan-income-support', 'pm-usp-csss'])
  );
  const [myAckEvents, setMyAckEvents] = useState<Set<string>>(() => new Set());
  const [myHostelDismissed, setMyHostelDismissed] = useState(false);

  const [tempProfile, setTempProfile] = useState<CitizenProfile | null>(null);
  const [tempReadyDocs, setTempReadyDocs] = useState<Set<string>>(() => new Set());
  const [tempLikedIds, setTempLikedIds] = useState<Set<string>>(
    () => new Set(['pmayg-rural-housing', 'pm-kisan-income-support', 'pm-usp-csss'])
  );
  const [tempAckEvents, setTempAckEvents] = useState<Set<string>>(() => new Set());
  const [tempHostelDismissed, setTempHostelDismissed] = useState(false);

  const isTemporaryProfile = tempProfile !== null;
  const activeProfile = tempProfile ?? myProfile;
  const activeReadyDocs = isTemporaryProfile ? tempReadyDocs : myReadyDocs;
  const activeLikedIds = isTemporaryProfile ? tempLikedIds : myLikedIds;
  const activeAckEvents = isTemporaryProfile ? tempAckEvents : myAckEvents;
  const activeHostelDismissed = isTemporaryProfile
    ? tempHostelDismissed
    : myHostelDismissed;

  const [birthdaySimActive, setBirthdaySimActive] = useState(false);
  const [newlyEligibleDismissed, setNewlyEligibleDismissed] = useState(false);

  const [recommendations, setRecommendations] =
    useState<RecommendationsResponse | null>(null);
  const [isLoadingRecs, setIsLoadingRecs] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const [tourOpen, setTourOpen] = useState(false);
  const [tourReturnFocus, setTourReturnFocus] = useState<HTMLElement | null>(null);

  const [cmdOpen, setCmdOpen] = useState(false);
  const [saathiOpen, setSaathiOpen] = useState(false);
  const [saathiFocusedScheme, setSaathiFocusedScheme] =
    useState<SchemeRecommendation | null>(null);
  const [portalTransition, setPortalTransition] =
    useState<PortalTransitionPayload | null>(null);
  const portalTimersRef = useRef<number[]>([]);

  const clearPortalTimers = useCallback(() => {
    for (const id of portalTimersRef.current) {
      window.clearTimeout(id);
    }
    portalTimersRef.current = [];
  }, []);

  useEffect(() => clearPortalTimers, [clearPortalTimers]);

  const startTubeTransition = useCallback(
    (step: ArchJourneyStep, rect: DOMRect | null, executeNavigation: () => void) => {
      clearPortalTimers();
      if (shouldReduceMotion || !rect || rect.width <= 0 || rect.height <= 0) {
        setPortalTransition(null);
        executeNavigation();
        return;
      }

      setPortalTransition({
        step,
        svgRect: {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
        },
        phase: 'zooming',
      });

      const navTimer = window.setTimeout(() => {
        executeNavigation();
        setPortalTransition((prev) =>
          prev && prev.step === step ? { ...prev, phase: 'settling' } : prev
        );
      }, 500);

      const cleanTimer = window.setTimeout(() => {
        setPortalTransition(null);
      }, 760);

      portalTimersRef.current = [navTimer, cleanTimer];
    },
    [clearPortalTimers, shouldReduceMotion]
  );

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage failures
    }
  }, [lang]);

  useEffect(() => {
    document.documentElement.dataset.textScale = textScale;
    try {
      window.localStorage.setItem(TEXT_SCALE_KEY, textScale);
    } catch {
      // Ignore storage failures
    }
  }, [textScale]);

  useEffect(() => {
    const onNavChange = () => {
      setLoc(parseLocation());
    };
    window.addEventListener('hashchange', onNavChange);
    window.addEventListener('popstate', onNavChange);
    return () => {
      window.removeEventListener('hashchange', onNavChange);
      window.removeEventListener('popstate', onNavChange);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const loadRecommendations = useCallback(async () => {
    setIsLoadingRecs(true);
    setApiError(null);
    try {
      const res = await evaluateRecommendations({
        mode,
        profile: activeProfile,
        readyDocIds: activeReadyDocs,
        acknowledgedEvents: activeAckEvents,
        birthdaySimulationActive: birthdaySimActive,
      });
      setRecommendations(res);
    } catch (err) {
      if (err instanceof ApiUnavailableError) {
        setApiError(err.message);
      } else {
        setApiError('Unexpected service error');
      }
    } finally {
      setIsLoadingRecs(false);
    }
  }, [mode, activeProfile, activeReadyDocs, activeAckEvents, birthdaySimActive]);

  useEffect(() => {
    if (session.authenticated && loc.screen === 'app') {
      void loadRecommendations();
    }
  }, [session.authenticated, loc.screen, loadRecommendations]);

  const navigate = (next: HashLocationState) => {
    setLoc(next);
    writeHashLocation(next);
  };

  const handleToggleDocReady = (docId: string) => {
    const updater = (prev: Set<string>) => {
      const next = new Set(prev);
      if (next.has(docId)) next.delete(docId);
      else next.add(docId);
      return next;
    };
    if (isTemporaryProfile) {
      setTempReadyDocs(updater);
    } else {
      setMyReadyDocs(updater);
    }
  };

  const handleToggleLikeScheme = (schemeId: string) => {
    const updater = (prev: Set<string>) => {
      const next = new Set(prev);
      if (next.has(schemeId)) next.delete(schemeId);
      else next.add(schemeId);
      return next;
    };
    if (isTemporaryProfile) {
      setTempLikedIds(updater);
    } else {
      setMyLikedIds(updater);
    }
  };

  const handleConfirmExtractedValue = (
    field: 'annualFamilyIncomeInr' | 'class12Percentile',
    value: number
  ) => {
    const updateProfile = (prev: CitizenProfile): CitizenProfile => ({
      ...prev,
      [field]: value,
      factProvenance: {
        ...prev.factProvenance,
        [field]: 'extracted_confirmed',
      },
    });
    if (isTemporaryProfile) {
      setTempProfile((prev) => (prev ? updateProfile(prev) : prev));
    } else {
      setMyProfile(updateProfile);
    }
  };

  const handleAnswerHostel = (answer: boolean | 'unsure') => {
    if (answer === 'unsure') {
      if (isTemporaryProfile) setTempHostelDismissed(true);
      else setMyHostelDismissed(true);
      return;
    }
    const update = (prev: CitizenProfile): CitizenProfile => ({
      ...prev,
      isHosteller: answer,
      factProvenance: { ...prev.factProvenance, isHosteller: 'self_reported' },
    });
    if (isTemporaryProfile) {
      setTempProfile((prev) => (prev ? update(prev) : prev));
    } else {
      setMyProfile(update);
    }
  };

  const handleAcknowledgeEvent = (eventId: string) => {
    if (isTemporaryProfile) {
      setTempAckEvents((prev) => new Set(prev).add(eventId));
    } else {
      setMyAckEvents((prev) => new Set(prev).add(eventId));
    }
  };

  const handleStartSomeoneElse = () => {
    setTempProfile({ ...DEMO_PROFILES.priya_other_scholarship });
    setTempReadyDocs(new Set());
    setTempAckEvents(new Set());
    setTempHostelDismissed(false);
    navigate({
      screen: 'app',
      route: 'matches',
      schemeId: null,
      tab: 'why',
      docId: null,
    });
  };

  const handleReturnToMyself = () => {
    setTempProfile(null);
    navigate({
      screen: 'app',
      route: 'matches',
      schemeId: null,
      tab: 'why',
      docId: null,
    });
  };

  const handleDeleteSessionData = () => {
    setTempProfile(null);
    setTempReadyDocs(new Set());
    setTempAckEvents(new Set());
    setMyProfile(DEMO_PROFILES.meera_household);
    setMyReadyDocs(new Set(['doc-class12-marksheet']));
    setMyAckEvents(new Set());
    setMyHostelDismissed(false);
    setBirthdaySimActive(false);
    setNewlyEligibleDismissed(false);
  };

  const handleSwitchDemoCitizen = (scenarioKey: 'meera_household' | 'aarav_myself') => {
    const nextProfile = DEMO_PROFILES[scenarioKey];
    if (!nextProfile) return;
    setTempProfile(null);
    setMyProfile(nextProfile);
    setSession({
      authenticated: true,
      isDemoSession: true,
      accountId: scenarioKey === 'meera_household' ? 'demo-meera-01' : 'demo-aarav-01',
      displayName: nextProfile.fullName,
      authLabel: {
        en: 'Demo profile',
        hi: 'डेमो प्रोफ़ाइल',
        pa: 'ਡੈਮੋ ਪ੍ਰੋਫ਼ਾਈਲ',
      },
    });
    navigate({
      screen: 'app',
      route: 'matches',
      schemeId: null,
      tab: 'why',
      docId: null,
    });
  };

  const handleTourClose = (completed: boolean) => {
    setTourOpen(false);
    if (completed) {
      try {
        window.localStorage.setItem(`fairshare_tour_done_${session.accountId}`, '1');
      } catch {
        // ignore
      }
    }
  };

  const handleAttemptBackendSignIn = async (
    identifier: string,
    passcode: string
  ) => {
    setIsAuthSubmitting(true);
    setAuthError(null);
    try {
      const nextSession = await signInCitizen('api', { identifier, passcode });
      setMode('api');
      setSession(nextSession);
      navigate({
        screen: 'app',
        route: 'matches',
        schemeId: null,
        tab: 'why',
        docId: null,
      });
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? `${t(lang, 'apiErrorTitle')}: ${err.message}`
          : t(lang, 'apiErrorTitle')
      );
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  if (!session.authenticated || loc.screen === 'signin') {
    return (
      <SignInScreen
        lang={lang}
        onChangeLang={setLang}
        mode={mode}
        onChangeMode={setMode}
        authError={authError}
        isSubmitting={isAuthSubmitting}
        onAttemptBackendSignIn={handleAttemptBackendSignIn}
        onStartDemoSession={() => {
          setMode('demo');
          setSession({
            authenticated: true,
            isDemoSession: true,
            accountId: 'demo-meera-01',
            displayName: "Meera's household",
            authLabel: {
              en: 'Demo profile',
              hi: 'डेमो प्रोफ़ाइल',
              pa: 'ਡੈਮੋ ਪ੍ਰੋਫ਼ਾਈਲ',
            },
          });
          navigate({
            screen: 'app',
            route: 'matches',
            schemeId: null,
            tab: 'why',
            docId: null,
          });
          try {
            const done = window.localStorage.getItem('fairshare_tour_done_demo-aarav-01');
            if (!done) setTourOpen(true);
          } catch {
            setTourOpen(true);
          }
        }}
      />
    );
  }

  const allSchemes = recommendations
    ? [...recommendations.matches, ...recommendations.nonRecommendableSchemes]
    : [];

  const openScheme = loc.schemeId
    ? allSchemes.find((s) => s.schemeId === loc.schemeId) ?? null
    : null;

  const newlyEligibleScheme =
    birthdaySimActive && !newlyEligibleDismissed
      ? recommendations?.matches.find(
          (s) =>
            s.matchEvent?.type === 'birthday_age_transition' &&
            !s.matchEvent.acknowledged
        ) ?? null
      : null;

  const aggregatedDocuments =
    recommendations?.matches.flatMap((s) => s.documents) ??
    recommendations?.nonRecommendableSchemes[0]?.documents ??
    [];
  const uniqueDocuments = Array.from(
    new Map(aggregatedDocuments.map((d) => [d.id, d])).values()
  );

  return (
    <>
      <AppShell
        lang={lang}
        onChangeLang={setLang}
        mode={mode}
        onChangeMode={setMode}
        activeRoute={loc.route}
        fullBleedStage={loc.route === 'matches' && !openScheme}
        onNavigate={(route) =>
          navigate({
            screen: 'app',
            route,
            schemeId: null,
            tab: 'why',
            docId: null,
          })
        }
        activeProfile={activeProfile}
        isTemporaryProfile={isTemporaryProfile}
        onStartSomeoneElse={handleStartSomeoneElse}
        onReturnToMyself={handleReturnToMyself}
        onSwitchDemoCitizen={handleSwitchDemoCitizen}
        onReplayTour={(el) => {
          setTourReturnFocus(el);
          setTourOpen(true);
        }}
        onOpenCommandPalette={() => setCmdOpen(true)}
        onOpenSaathi={() => {
          setSaathiFocusedScheme(openScheme ?? recommendations?.matches[0] ?? null);
          setSaathiOpen(true);
        }}
        onSignOut={() =>
          navigate({
            screen: 'signin',
            route: 'matches',
            schemeId: null,
            tab: 'why',
            docId: null,
          })
        }
      >
        <motion.div
          key={openScheme ? `scheme-${openScheme.schemeId}` : `route-${loc.route}`}
          initial={shouldReduceMotion ? false : { opacity: 0.72, scale: 0.985, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}
        >
          {openScheme ? (
          <EvidenceSheet
            lang={lang}
            scheme={openScheme}
            profile={activeProfile}
            initialTab={loc.tab}
            initialDocId={loc.docId}
            onBack={() =>
              navigate({
                screen: 'app',
                route: loc.route,
                schemeId: null,
                tab: 'why',
                docId: null,
              })
            }
            onToggleDocReady={handleToggleDocReady}
            onConfirmExtractedValue={handleConfirmExtractedValue}
            onAcknowledgeEvent={handleAcknowledgeEvent}
            onAskAboutScheme={(target) => {
              setSaathiFocusedScheme(target);
              setSaathiOpen(true);
            }}
          />
        ) : loc.route === 'design-lab' ? (
          <DesignLabView
            lang={lang}
            onChangeLang={setLang}
            textScale={textScale}
            onChangeTextScale={setTextScale}
          />
        ) : loc.route === 'review' ? (
          <RuleReviewView lang={lang} initialQueue={REVIEW_QUEUE_FIXTURES} />
        ) : loc.route === 'settings' ? (
          <SettingsView
            lang={lang}
            onChangeLang={setLang}
            textScale={textScale}
            onChangeTextScale={setTextScale}
            activeProfile={activeProfile}
            readyDocIds={activeReadyDocs}
            meta={SYSTEM_META_FIXTURE}
            onReplayTour={(el) => {
              setTourReturnFocus(el);
              setTourOpen(true);
            }}
            onDeleteSessionData={handleDeleteSessionData}
          />
        ) : loc.route === 'documents' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
            <header style={{ paddingBottom: '0.75rem', borderBottom: '1px solid var(--border-rule)' }}>
              <h1 className="editorial-heading" style={{ fontSize: 'clamp(1.6rem, 2.8vw, 2.1rem)', marginBottom: '0.25rem' }}>
                {lang === 'hi'
                  ? 'मेरे दस्तावेज़'
                  : lang === 'pa'
                    ? 'ਮੇਰੇ ਦਸਤਾਵੇਜ਼'
                    : 'My documents'}
              </h1>
              <p style={{ color: 'var(--ink-secondary)', marginBottom: 0 }}>
                {lang === 'hi'
                  ? 'सक्रिय प्रोफ़ाइल की योजनाओं के लिए आवश्यक दस्तावेज़ और प्राप्त करने के चरण।'
                  : lang === 'pa'
                    ? 'ਸਰਗਰਮ ਪ੍ਰੋਫ਼ਾਈਲ ਦੀਆਂ ਯੋਜਨਾਵਾਂ ਲਈ ਲੋੜੀਂਦੇ ਦਸਤਾਵੇਜ਼ ਅਤੇ ਪ੍ਰਾਪਤੀ ਦੇ ਕਦਮ।'
                    : 'Required proofs, accepted alternatives, and step-by-step official paths for the active profile.'}
              </p>
            </header>
            <DocumentPathView
              lang={lang}
              documents={uniqueDocuments}
              profile={activeProfile}
              onToggleDocReady={handleToggleDocReady}
              onConfirmExtractedValue={handleConfirmExtractedValue}
            />
          </div>
        ) : loc.route === 'scam-detector' ? (
          <ScamDetectorView
            lang={lang}
            onBack={() =>
              navigate({
                screen: 'app',
                route: 'matches',
                schemeId: null,
                tab: 'why',
                docId: null,
              })
            }
          />
        ) : loc.route === 'lookup' ? (
          <DirectLookupView
            lang={lang}
            recommendations={recommendations}
            likedSchemeIds={activeLikedIds}
            onToggleLikeScheme={handleToggleLikeScheme}
            onOpenScheme={(schemeId, tab = 'why') =>
              navigate({
                screen: 'app',
                route: 'lookup',
                schemeId,
                tab,
                docId: null,
              })
            }
          />
        ) : loc.route === 'profile' ? (
          <ProfileDrawer
            lang={lang}
            mode={mode}
            profile={activeProfile}
            isTemporaryProfile={isTemporaryProfile}
            birthdaySimulationActive={birthdaySimActive}
            onToggleBirthdaySimulation={() => {
              setBirthdaySimActive((v) => !v);
              setNewlyEligibleDismissed(false);
            }}
            onSaveProfile={(updated) => {
              if (isTemporaryProfile) {
                setTempProfile(updated);
              } else {
                setMyProfile(updated);
              }
              navigate({
                screen: 'app',
                route: 'matches',
                schemeId: null,
                tab: 'why',
                docId: null,
              });
            }}
            onLoadScenario={(scenarioKey) => {
              const preset = DEMO_PROFILES[scenarioKey];
              if (preset) {
                setTempProfile({ ...preset });
                setTempReadyDocs(new Set());
                setTempAckEvents(new Set());
              }
            }}
          />
        ) : (
          <DashboardView
            lang={lang}
            profile={activeProfile}
            isTemporaryProfile={isTemporaryProfile}
            recommendations={recommendations}
            likedSchemeIds={activeLikedIds}
            onToggleLikeScheme={handleToggleLikeScheme}
            isLoading={isLoadingRecs}
            apiError={apiError}
            hostelPromptDismissed={activeHostelDismissed}
            activePortalStep={portalTransition?.step ?? null}
            onStartTubeTransition={startTubeTransition}
            onRetryApi={() => void loadRecommendations()}
            onSwitchToDemo={() => {
              setMode('demo');
              setApiError(null);
            }}
            onReturnToMyself={handleReturnToMyself}
            onSwitchDemoCitizen={handleSwitchDemoCitizen}
            onOpenScheme={(schemeId, tab = 'why', docId) =>
              navigate({
                screen: 'app',
                route: 'matches',
                schemeId,
                tab,
                docId: docId ?? null,
              })
            }
            onOpenDocuments={() =>
              navigate({
                screen: 'app',
                route: 'documents',
                schemeId: null,
                tab: 'why',
                docId: null,
              })
            }
            onOpenLookup={() =>
              navigate({
                screen: 'app',
                route: 'lookup',
                schemeId: null,
                tab: 'why',
                docId: null,
              })
            }
            onOpenScamDetector={() =>
              navigate({
                screen: 'app',
                route: 'scam-detector',
                schemeId: null,
                tab: 'why',
                docId: null,
              })
            }
            onOpenSaathi={(target) => {
              setSaathiFocusedScheme(target ?? recommendations?.matches[0] ?? null);
              setSaathiOpen(true);
            }}
            onEditProfile={() =>
              navigate({
                screen: 'app',
                route: 'profile',
                schemeId: null,
                tab: 'why',
                docId: null,
              })
            }
            onAnswerHostel={handleAnswerHostel}
          />
        )}
        </motion.div>
      </AppShell>

      <ArchPortalOverlay lang={lang} transition={portalTransition} />

      <OnboardingTour
        open={tourOpen}
        lang={lang}
        onClose={handleTourClose}
        returnFocusTo={tourReturnFocus}
      />

      <CommandPalette
        open={cmdOpen}
        lang={lang}
        schemes={allSchemes}
        onClose={() => setCmdOpen(false)}
        onSelectRoute={(route) =>
          navigate({
            screen: 'app',
            route,
            schemeId: null,
            tab: 'why',
            docId: null,
          })
        }
        onSelectScheme={(schemeId) =>
          navigate({
            screen: 'app',
            route: loc.route,
            schemeId,
            tab: 'why',
            docId: null,
          })
        }
      />

      <SaathiDrawer
        open={saathiOpen}
        lang={lang}
        profile={activeProfile}
        recommendations={recommendations}
        focusedScheme={saathiFocusedScheme}
        onClose={() => setSaathiOpen(false)}
        onOpenScheme={(schemeId, tab = 'why', docId) =>
          navigate({
            screen: 'app',
            route: loc.route,
            schemeId,
            tab,
            docId: docId ?? null,
          })
        }
        onStartTour={() => {
          navigate({
            screen: 'app',
            route: 'matches',
            schemeId: null,
            tab: 'why',
            docId: null,
          });
          setTourOpen(true);
        }}
      />

      <NewlyEligibleDialog
        open={Boolean(newlyEligibleScheme)}
        lang={lang}
        scheme={newlyEligibleScheme}
        onSeeHowToApply={(schemeId) => {
          setNewlyEligibleDismissed(true);
          navigate({
            screen: 'app',
            route: 'matches',
            schemeId,
            tab: 'apply',
            docId: null,
          });
        }}
        onRemindLater={() => setNewlyEligibleDismissed(true)}
      />
    </>
  );
}
export default App;
