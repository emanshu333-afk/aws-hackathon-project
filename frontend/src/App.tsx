import { useCallback, useEffect, useState } from 'react';
import { HelpCircle, LogIn } from 'lucide-react';
import { DEMO_PROFILES } from './data/fixtures';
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

const LANG_STORAGE_KEY = 'yojana_saathi_lang';

function readInitialLang(): Language {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    return saved === 'hi' ? 'hi' : 'en';
  } catch {
    return 'en';
  }
}

interface HashLocationState {
  screen: 'signin' | 'app';
  route: ActiveRoute;
  schemeId: string | null;
  tab: EvidenceTab;
  docId: string | null;
}

function parseHashLocation(): HashLocationState {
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
  const route: ActiveRoute =
    rawRoute === 'documents' || rawRoute === 'lookup' || rawRoute === 'profile'
      ? rawRoute
      : 'matches';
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
  if (window.location.hash !== nextHash) {
    window.history.pushState(null, '', nextHash);
  }
}

export function App() {
  const [lang, setLang] = useState<Language>(readInitialLang);
  const [mode, setMode] = useState<DataMode>(
    import.meta.env.VITE_DEFAULT_MODE === 'api' ? 'api' : 'demo'
  );

  // Start directly on an explicitly labelled Demo Citizen Session unless #screen=signin is active,
  // so the citizen dashboard is immediately reviewable while Screen 1 remains 1-click accessible.
  const [loc, setLoc] = useState<HashLocationState>(() => parseHashLocation());

  const [session, setSession] = useState<AuthSession>({
    authenticated: true,
    isDemoSession: true,
    accountId: 'demo-aarav-01',
    displayName: 'Aarav Sharma',
    authLabel: {
      en: 'Demo Citizen Session (Synthetic)',
      hi: 'डेमो नागरिक सत्र (कृत्रिम प्रोफ़ाइल)',
    },
  });
  const [authError, setAuthError] = useState<string | null>(null);
  const [isAuthSubmitting, setIsAuthSubmitting] = useState(false);

  // Isolated state for "Myself" vs temporary "Someone else"
  const [myProfile, setMyProfile] = useState<CitizenProfile>(DEMO_PROFILES.aarav_myself);
  const [myReadyDocs, setMyReadyDocs] = useState<Set<string>>(
    () => new Set(['doc-class12-marksheet'])
  );
  const [myAckEvents, setMyAckEvents] = useState<Set<string>>(() => new Set());

  const [tempProfile, setTempProfile] = useState<CitizenProfile | null>(null);
  const [tempReadyDocs, setTempReadyDocs] = useState<Set<string>>(() => new Set());
  const [tempAckEvents, setTempAckEvents] = useState<Set<string>>(() => new Set());

  const isTemporaryProfile = tempProfile !== null;
  const activeProfile = tempProfile ?? myProfile;
  const activeReadyDocs = isTemporaryProfile ? tempReadyDocs : myReadyDocs;
  const activeAckEvents = isTemporaryProfile ? tempAckEvents : myAckEvents;

  const [birthdaySimActive, setBirthdaySimActive] = useState(false);
  const [recommendations, setRecommendations] =
    useState<RecommendationsResponse | null>(null);
  const [isLoadingRecs, setIsLoadingRecs] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  // Tour state (persisted per account)
  const [tourOpen, setTourOpen] = useState(false);
  const [tourReturnFocus, setTourReturnFocus] = useState<HTMLElement | null>(null);
  const [showWelcomeGuideStrip, setShowWelcomeGuideStrip] = useState(() => {
    try {
      return !window.localStorage.getItem(`yojana_tour_done_demo-aarav-01`);
    } catch {
      return true;
    }
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage failures
    }
  }, [lang]);

  useEffect(() => {
    const onHashChange = () => {
      setLoc(parseHashLocation());
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('popstate', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('popstate', onHashChange);
    };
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

  const handleTourClose = (completed: boolean) => {
    setTourOpen(false);
    if (completed) {
      setShowWelcomeGuideStrip(false);
      try {
        window.localStorage.setItem(`yojana_tour_done_${session.accountId}`, '1');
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
            accountId: 'demo-aarav-01',
            displayName: 'Aarav Sharma',
            authLabel: {
              en: 'Demo Citizen Session (Synthetic)',
              hi: 'डेमो नागरिक सत्र (कृत्रिम प्रोफ़ाइल)',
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
            const done = window.localStorage.getItem('yojana_tour_done_demo-aarav-01');
            if (!done) setTourOpen(true);
          } catch {
            setTourOpen(true);
          }
        }}
      />
    );
  }

  const openScheme = loc.schemeId
    ? recommendations?.matches.find((s) => s.schemeId === loc.schemeId) ??
      recommendations?.nonRecommendableSchemes.find(
        (s) => s.schemeId === loc.schemeId
      ) ??
      null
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
        onReplayTour={(el) => {
          setTourReturnFocus(el);
          setTourOpen(true);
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
        {/* Non-blocking first-login orientation banner */}
        {showWelcomeGuideStrip && !openScheme && loc.route === 'matches' && (
          <div
            role="region"
            aria-label={t(lang, 'replayTour')}
            style={{
              marginBottom: '1.1rem',
              padding: '0.8rem 1rem',
              background: 'var(--bg-sage)',
              border: '1px solid var(--border-strong)',
              borderRadius: 'var(--radius-md)',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.75rem',
            }}
          >
            <div style={{ fontSize: '0.92rem' }}>
              <strong>{session.authLabel[lang]}:</strong>{' '}
              {lang === 'hi'
                ? 'पहली बार उपयोग कर रहे हैं? 3-चरणीय गाइड से मिलान, दस्तावेज़ और आवेदन प्रक्रिया समझें।'
                : 'First time here? Take the 3-step guided tour or switch to Sign-In / language options.'}
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ minHeight: '38px', fontSize: '0.86rem' }}
                onClick={(e) => {
                  setTourReturnFocus(e.currentTarget);
                  setTourOpen(true);
                }}
              >
                <HelpCircle size={15} aria-hidden="true" />
                {t(lang, 'replayTour')}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ minHeight: '38px', fontSize: '0.86rem' }}
                onClick={() =>
                  navigate({
                    screen: 'signin',
                    route: 'matches',
                    schemeId: null,
                    tab: 'why',
                    docId: null,
                  })
                }
              >
                <LogIn size={15} aria-hidden="true" />
                {lang === 'hi' ? 'साइन-इन स्क्रीन' : 'Sign-in screen'}
              </button>
            </div>
          </div>
        )}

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
          />
        ) : loc.route === 'documents' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <header>
              <h1 className="editorial-heading" style={{ fontSize: '1.75rem', marginBottom: '0.25rem' }}>
                {t(lang, 'navDocuments')}
              </h1>
              <p style={{ color: 'var(--ink-secondary)', marginBottom: 0 }}>
                {lang === 'hi'
                  ? 'सक्रिय प्रोफ़ाइल की योजनाओं के लिए आवश्यक दस्तावेज़ और प्राप्त करने के चरण।'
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
        ) : loc.route === 'lookup' ? (
          <DirectLookupView
            lang={lang}
            recommendations={recommendations}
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
            profile={activeProfile}
            isTemporaryProfile={isTemporaryProfile}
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
            isLoading={isLoadingRecs}
            apiError={apiError}
            birthdaySimulationActive={birthdaySimActive}
            onRetryApi={() => void loadRecommendations()}
            onSwitchToDemo={() => {
              setMode('demo');
              setApiError(null);
            }}
            onOpenScheme={(schemeId, tab = 'why', docId) =>
              navigate({
                screen: 'app',
                route: 'matches',
                schemeId,
                tab,
                docId: docId ?? null,
              })
            }
            onEditProfile={() =>
              navigate({
                screen: 'app',
                route: 'profile',
                schemeId: null,
                tab: 'why',
                docId: null,
              })
            }
            onReturnToMyself={handleReturnToMyself}
            onAcknowledgeEvent={handleAcknowledgeEvent}
            onToggleBirthdaySimulation={() => setBirthdaySimActive((v) => !v)}
          />
        )}
      </AppShell>

      <OnboardingTour
        open={tourOpen}
        lang={lang}
        onClose={handleTourClose}
        returnFocusTo={tourReturnFocus}
      />
    </>
  );
}
export default App;
