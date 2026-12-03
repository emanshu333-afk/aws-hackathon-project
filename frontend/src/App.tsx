import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  DEMO_PROFILES,
  REVIEW_QUEUE_FIXTURES,
  SYSTEM_META_FIXTURE,
} from './data/fixtures';
import {
  ApiUnavailableError,
  evaluateRecommendations,
} from './services/yojanaApi';
import {
  describeApiError,
  FairShareApiError,
  fairshareApi,
} from './lib/fairshareApi';
import {
  adaptAnonymousCheckToRecommendations,
  adaptDashboardAndCatalogueToRecommendations,
  mapBackendProfileToUi,
} from './utils/backendAdapter';
import {
  loadSeenPopupSchemes,
  pickNextUnseenSuggestion,
  saveSeenPopupSchemes,
} from './utils/schemeSuggestions';
import type {
  ApplicationRecord,
  BackendUser,
  BillingStatusResponse,
  CatalogEntry,
  DashboardResponse,
  DocumentChecklistResponse,
  DocumentValidityItem,
  MetaResponse,
  NewlyEligibleItem,
  ProfileClarification,
  ProfileQuestionItem,
  SchemesListResponse,
} from './types/backend';
import type { HelpNeedId } from './utils/discovery';
import type {
  AuthSession,
  CitizenProfile,
  DataMode,
  Language,
  RecommendationsResponse,
  SchemeRecommendation,
  TextScale,
} from './types/yojana';
import { AppShell, type ActiveRoute } from './components/AppShell';
import { SignInScreen } from './components/SignInScreen';
import { DashboardView } from './components/DashboardView';
import { DocumentPathView } from './components/DocumentPathView';
import { EvidenceSheet, type EvidenceTab } from './components/EvidenceSheet';
import { SettingsView } from './components/SettingsView';
import {
  ArchPortalOverlay,
  type PortalTransitionPayload,
} from './components/ArchPortalOverlay';
import type { ArchJourneyStep } from './utils/archGeometry';

const OnboardingTour = lazy(() =>
  import('./components/OnboardingTour').then((m) => ({ default: m.OnboardingTour }))
);
const ProfileDrawer = lazy(() =>
  import('./components/ProfileDrawer').then((m) => ({ default: m.ProfileDrawer }))
);
const DirectLookupView = lazy(() =>
  import('./components/DirectLookupView').then((m) => ({ default: m.DirectLookupView }))
);
const DesignLabView = lazy(() =>
  import('./components/DesignLabView').then((m) => ({ default: m.DesignLabView }))
);
const RuleReviewView = lazy(() =>
  import('./components/RuleReviewView').then((m) => ({ default: m.RuleReviewView }))
);
const ScamDetectorView = lazy(() =>
  import('./components/ScamDetectorView').then((m) => ({ default: m.ScamDetectorView }))
);
const PortfolioView = lazy(() =>
  import('./components/PortfolioView').then((m) => ({ default: m.PortfolioView }))
);
const FamilyView = lazy(() =>
  import('./components/FamilyView').then((m) => ({ default: m.FamilyView }))
);
const NotificationsView = lazy(() =>
  import('./components/NotificationsView').then((m) => ({ default: m.NotificationsView }))
);
const PricingCheckoutView = lazy(() =>
  import('./components/PricingCheckoutView').then((m) => ({ default: m.PricingCheckoutView }))
);
const NewlyEligibleDialog = lazy(() =>
  import('./components/NewlyEligibleDialog').then((m) => ({ default: m.NewlyEligibleDialog }))
);
const CommandPalette = lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
const SaathiDrawer = lazy(() =>
  import('./components/SaathiDrawer').then((m) => ({ default: m.SaathiDrawer }))
);
const LiveCatalogPanel = lazy(() =>
  import('./components/LiveCatalogPanel').then((m) => ({ default: m.LiveCatalogPanel }))
);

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

function readDefaultMode(): DataMode {
  if (import.meta.env.VITE_DEFAULT_MODE === 'demo') return 'demo';
  if (import.meta.env.VITE_DEFAULT_MODE === 'api') return 'api';
  if (import.meta.env.MODE === 'test') return 'demo';
  return 'api';
}

interface HashLocationState {
  screen: 'signin' | 'app';
  route: ActiveRoute;
  schemeId: string | null;
  tab: EvidenceTab;
  docId: string | null;
}

const PUBLIC_API_ROUTES = new Set<ActiveRoute>([
  'lookup',
  'saathi',
  'scam-detector',
  'pricing',
  'design-lab',
  'not-found',
]);

const ROUTE_META: Record<ActiveRoute, { title: string; description: string }> = {
  matches: {
    title: 'FairShare — Dashboard & Scheme Matches',
    description: 'View government schemes you qualify for, backed by official .gov.in and .nic.in rules.',
  },
  lookup: {
    title: 'Find Schemes — FairShare',
    description: 'Search and filter central and state government schemes with verified official citations.',
  },
  documents: {
    title: 'My Documents — FairShare',
    description: 'Track required documents, verify readiness, and upload supporting records privately.',
  },
  portfolio: {
    title: 'My Benefits & Conflicts — FairShare',
    description: 'Inspect compatible benefits, conflict rules, and household benefit totals.',
  },
  saathi: {
    title: 'Saathi AI Assistant — FairShare',
    description: 'Ask Saathi about scheme eligibility, documents, and official application steps.',
  },
  'scam-detector': {
    title: 'Scam Scheme Detector — FairShare',
    description: 'Verify forwarded scheme links and messages against official .gov.in and .nic.in portals.',
  },
  notifications: {
    title: 'Alerts — FairShare',
    description: 'Track scheme rule changes, deadlines, and eligibility updates.',
  },
  pricing: {
    title: 'Plans & Pro — FairShare',
    description: 'Compare FairShare Free and FairShare Plus plans for families and higher AI limits.',
  },
  profile: {
    title: 'My Profile — FairShare',
    description: 'Update your household, income, occupation, and state details for accurate scheme matching.',
  },
  family: {
    title: 'Family Profiles — FairShare',
    description: 'Manage household members and check scheme eligibility across your family.',
  },
  settings: {
    title: 'Settings & Sources — FairShare',
    description: 'Manage language, text size, data mode, and official government source details.',
  },
  'design-lab': {
    title: 'Design Lab — FairShare',
    description: 'Inspect FairShare typography, tokens, and accessibility contrast.',
  },
  review: {
    title: 'Rule Review Queue — FairShare',
    description: 'Audit and approve extracted scheme eligibility rules against official citations.',
  },
  'not-found': {
    title: 'Page Not Found (404) — FairShare',
    description: 'The requested FairShare page could not be found. Return to your dashboard or search schemes.',
  },
};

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
    rawTab === 'need' || rawTab === 'apply' || rawTab === 'comments' ? rawTab : 'why';
  const rawRoute = params.get('route');

  let route: ActiveRoute = 'matches';
  if (path === '/design-lab' || rawRoute === 'design-lab') route = 'design-lab';
  else if (path === '/review' || rawRoute === 'review') route = 'review';
  else if (path === '/settings' || rawRoute === 'settings') route = 'settings';
  else if (path === '/saathi' || rawRoute === 'saathi') route = 'saathi';
  else if (rawRoute === 'scam-detector') route = 'scam-detector';
  else if (rawRoute === 'documents') route = 'documents';
  else if (rawRoute === 'lookup') route = 'lookup';
  else if (rawRoute === 'profile') route = 'profile';
  else if (rawRoute === 'portfolio') route = 'portfolio';
  else if (rawRoute === 'family') route = 'family';
  else if (rawRoute === 'notifications') route = 'notifications';
  else if (rawRoute === 'pricing') route = 'pricing';
  else if (rawRoute === 'matches') route = 'matches';
  else if ((path && path !== '' && path !== '/index.html') || rawRoute) route = 'not-found';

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
  const [mode, setMode] = useState<DataMode>(readDefaultMode);

  const [loc, setLoc] = useState<HashLocationState>(() => parseLocation());
  const [publicGuestBrowsing, setPublicGuestBrowsing] = useState(true);
  const [selectedCountry, setSelectedCountry] = useState<string>('IN');
  const [unsupportedCountry, setUnsupportedCountry] = useState<string | null>(() => {
    try {
      const hash = window.location.hash.replace(/^#/, '');
      const c = new URLSearchParams(hash).get('country');
      return c && c.toUpperCase() !== 'IN' ? c : null;
    } catch {
      return null;
    }
  });
  const [selectedState, setSelectedState] = useState<string>('');
  const [selectedBank, setSelectedBank] = useState<string>('');
  const [selectedNeed, setSelectedNeed] = useState<HelpNeedId>('all');
  const [catalogItems, setCatalogItems] = useState<CatalogEntry[]>([]);
  const [saathiPendingPrompt, setSaathiPendingPrompt] = useState<{ id: string; text: string } | null>(null);

  const [session, setSession] = useState<AuthSession>(() =>
    readDefaultMode() === 'demo'
      ? {
          authenticated: true,
          isDemoSession: true,
          accountId: 'demo-meera-01',
          displayName: "Meera's household",
          authLabel: {
            en: 'Demo profile',
            hi: 'डेमो प्रोफ़ाइल',
            pa: 'ਡੈਮੋ ਪ੍ਰੋਫ਼ਾਈਲ',
          },
        }
      : {
          authenticated: false,
          isDemoSession: false,
          accountId: 'guest',
          displayName: 'Citizen',
          authLabel: {
            en: 'Live Backend API',
            hi: 'लाइव बैकएंड API',
            pa: 'ਲਾਈਵ ਬੈਕਐਂਡ API',
          },
        }
  );
  const [isRestoringAuth, setIsRestoringAuth] = useState(() => readDefaultMode() === 'api');
  const [backendReachable, setBackendReachable] = useState<boolean | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authFieldErrors, setAuthFieldErrors] = useState<Record<string, string>>({});
  const [isAuthSubmitting, setIsAuthSubmitting] = useState(false);

  // Live Backend State
  const [backendUser, setBackendUser] = useState<BackendUser | null>(null);
  const [backendMeta, setBackendMeta] = useState<MetaResponse | null>(null);
  const [schemesList, setSchemesList] = useState<SchemesListResponse | null>(null);
  const [backendDashboard, setBackendDashboard] = useState<DashboardResponse | null>(null);
  const [backendProfileFacts, setBackendProfileFacts] = useState<Record<string, unknown>>({});
  const [backendProfileFields, setBackendProfileFields] = useState<MetaResponse['fields']>({});
  const [backendClarifications, setBackendClarifications] = useState<ProfileClarification[]>([]);
  const [backendDocValidity, setBackendDocValidity] = useState<DocumentValidityItem[]>([]);
  const [nextQuestions, setNextQuestions] = useState<ProfileQuestionItem[]>([]);
  const [backendChecklist, setBackendChecklist] = useState<DocumentChecklistResponse | null>(null);
  const [backendApplications, setBackendApplications] = useState<ApplicationRecord[]>([]);
  const [billingStatus, setBillingStatus] = useState<BillingStatusResponse | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState<number>(0);
  const [newlyEligiblePopupItems, setNewlyEligiblePopupItems] = useState<NewlyEligibleItem[]>([]);
  const [anonRecommendations, setAnonRecommendations] = useState<RecommendationsResponse | null>(null);

  // Demo & Common UI Profile State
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
  const [popupEligibleFallbackAllowed, setPopupEligibleFallbackAllowed] = useState(false);
  const [seenPopupSchemeIds, setSeenPopupSchemeIds] = useState<Set<string>>(() => new Set());

  const popupAccountKey = session.accountId || (mode === 'api' ? 'api-user' : 'demo');

  useEffect(() => {
    setSeenPopupSchemeIds(loadSeenPopupSchemes(popupAccountKey));
  }, [popupAccountKey]);

  const markPopupSchemeSeen = useCallback(
    (schemeId: string, notificationId?: string) => {
      setSeenPopupSchemeIds((prev) => {
        if (prev.has(schemeId)) return prev;
        const next = new Set(prev);
        next.add(schemeId);
        saveSeenPopupSchemes(popupAccountKey, next);
        return next;
      });
      setNewlyEligiblePopupItems((prev) => prev.filter((item) => item.schemeId !== schemeId));
      if (mode === 'api' && notificationId) {
        void fairshareApi.me.notifications.markRead(notificationId).catch(() => {});
        setUnreadNotifications((n) => Math.max(0, n - 1));
      }
    },
    [popupAccountKey, mode],
  );

  const [recommendations, setRecommendations] =
    useState<RecommendationsResponse | null>(null);
  const [isLoadingRecs, setIsLoadingRecs] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const [tourOpen, setTourOpen] = useState(false);
  const [tourReturnFocus, setTourReturnFocus] = useState<HTMLElement | null>(null);

  const [cmdOpen, setCmdOpen] = useState(false);
  const [saathiOpen, setSaathiOpen] = useState(false);
  const [saathiReturnRoute, setSaathiReturnRoute] = useState<ActiveRoute>('matches');
  const [saathiFocusedScheme, setSaathiFocusedScheme] =
    useState<SchemeRecommendation | null>(null);
  const [saathiMemberId, setSaathiMemberId] = useState('');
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

  useEffect(() => {
    const meta =
      loc.screen === 'signin'
        ? {
            title: 'Sign in — FairShare',
            description:
              'Sign in to FairShare to discover government schemes you qualify for, inspect official citations, and manage your document checklist.',
          }
        : ROUTE_META[loc.route] ?? ROUTE_META.matches;
    document.title = meta.title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) {
      descEl.setAttribute('content', meta.description);
    }
  }, [loc.screen, loc.route]);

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
      }, 260);

      const cleanTimer = window.setTimeout(() => {
        setPortalTransition(null);
      }, 420);

      portalTimersRef.current = [navTimer, cleanTimer];
    },
    [clearPortalTimers, shouldReduceMotion]
  );

  const navigate = useCallback((next: HashLocationState) => {
    setLoc(next);
    writeHashLocation(next);
  }, []);

  const loadBackendSessionData = useCallback(async () => {
    setIsLoadingRecs(true);
    setApiError(null);
    try {
      const [userRes, profileRes, qRes, dashRes, ckRes, savedRes, appsRes, bilRes, notifCount, popupRes, onboardingRes] =
        await Promise.all([
          fairshareApi.account.get(),
          fairshareApi.me.profile.get(),
          fairshareApi.me.profile.nextQuestions().catch(() => ({ questions: [] })),
          fairshareApi.me.dashboard(),
          fairshareApi.me.documents.checklist().catch(() => null),
          fairshareApi.me.saved.list().catch(() => []),
          fairshareApi.me.applications.list().catch(() => []),
          fairshareApi.me.billing.status().catch(() => null),
          fairshareApi.me.notifications.unreadCount().catch(() => ({ unread: 0 })),
          fairshareApi.me.notifications.popup().catch(() => ({ show: false, items: [] })),
          fairshareApi.me.onboarding.get().catch(() => null),
        ]);

      setBackendUser(userRes);
      setSession({
        authenticated: true,
        isDemoSession: false,
        accountId: userRes.id,
        displayName: userRes.name,
        authLabel: {
          en: 'Live Backend API',
          hi: 'लाइव बैकएंड API',
          pa: 'ਲਾਈਵ ਬੈਕਐਂਡ API',
        },
      });

      const uiProfile = mapBackendProfileToUi(profileRes, userRes.name, userRes.id);
      setMyProfile(uiProfile);
      setBackendProfileFacts(profileRes.profile ?? {});
      if (profileRes.fields) setBackendProfileFields(profileRes.fields);
      setBackendClarifications(profileRes.clarifications ?? dashRes.clarifications ?? []);
      setBackendDocValidity(profileRes.documentValidity ?? []);
      setNextQuestions(qRes.questions ?? []);
      setBackendDashboard(dashRes);
      setBackendChecklist(ckRes);
      setBackendApplications(appsRes);
      setBillingStatus(bilRes);
      setUnreadNotifications(notifCount.unread ?? dashRes.summary?.unreadNotifications ?? 0);

      const savedIds = new Set(
        savedRes.map((s) => s.schemeId || s.id || '').filter(Boolean)
      );
      setMyLikedIds(savedIds);

      if (ckRes?.checklist) {
        setMyReadyDocs(
          new Set(ckRes.checklist.filter((c) => c.status === 'AVAILABLE').map((c) => c.docType))
        );
      }

      if (popupRes?.show && popupRes.items?.length > 0) {
        setNewlyEligiblePopupItems(popupRes.items);
        setPopupEligibleFallbackAllowed(true);
        setNewlyEligibleDismissed(false);
      }

      if (onboardingRes?.show && !onboardingRes.completedAt) {
        setTourOpen(true);
      }
    } catch (err) {
      setApiError(describeApiError(err).text);
    } finally {
      setIsLoadingRecs(false);
    }
  }, []);

  // Boot Effect: in API mode load /meta, /schemes, and try cookie auth.refresh()
  useEffect(() => {
    if (mode !== 'api') {
      setIsRestoringAuth(false);
      return;
    }

    let cancelled = false;
    setIsRestoringAuth(true);
    setApiError(null);

    void Promise.all([
      fairshareApi.meta().then((m) => {
        if (!cancelled) {
          setBackendMeta(m);
          setBackendReachable(true);
        }
        return m;
      }),
      fairshareApi.schemes.list().then((s) => {
        if (!cancelled) {
          setSchemesList(s);
          setBackendReachable(true);
          // Load optional unverified catalog items after primary matches/schemes settle.
          void fairshareApi.catalog
            .list({ page: 1, pageSize: 20 })
            .then((cat) => {
              if (!cancelled) setCatalogItems(cat.items ?? []);
            })
            .catch(() => {});
        }
        return s;
      }),
    ]).catch((err) => {
      if (!cancelled) {
        setBackendReachable(false);
        setApiError(describeApiError(err).text);
      }
    });

    void fairshareApi.auth
      .refresh()
      .then(async () => {
        if (cancelled) return;
        setBackendReachable(true);
        await loadBackendSessionData();
      })
      .catch(() => {
        if (cancelled) return;
        setSession((prev) => ({
          ...prev,
          authenticated: false,
          isDemoSession: false,
        }));
      })
      .finally(() => {
        if (!cancelled) setIsRestoringAuth(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mode, loadBackendSessionData]);

  // 60s + focus notification badge polling for signed-in citizen
  useEffect(() => {
    if (mode !== 'api' || !session.authenticated || session.isDemoSession) return;
    const poll = () => {
      void fairshareApi.me.notifications
        .unreadCount()
        .then((r) => setUnreadNotifications(r.unread))
        .catch(() => {});
    };
    const timer = window.setInterval(poll, 60_000);
    window.addEventListener('focus', poll);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', poll);
    };
  }, [mode, session.authenticated, session.isDemoSession]);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage failures
    }
  }, [lang]);

  const handleChangeLang = (nextLang: Language) => {
    setLang(nextLang);
    if (mode === 'api' && session.authenticated && !session.isDemoSession) {
      void fairshareApi.me.profile
        .update({ language: nextLang })
        .catch(() => {});
    }
  };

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

  // Recompute Demo Recommendations OR adapt live Backend Data cleanly
  const loadRecommendations = useCallback(async () => {
    if (mode === 'api') {
      if (isTemporaryProfile && anonRecommendations) {
        setRecommendations(anonRecommendations);
        return;
      }
      if (session.authenticated && !session.isDemoSession) {
        if (backendDashboard) {
          setRecommendations(
            adaptDashboardAndCatalogueToRecommendations({
              dashboard: backendDashboard,
              schemesList,
              checklist: backendChecklist,
              profileId: session.accountId,
            })
          );
        }
        return;
      }
      if (schemesList) {
        setRecommendations(
          adaptDashboardAndCatalogueToRecommendations({
            dashboard: null,
            schemesList,
            checklist: null,
            profileId: 'public-guest',
          })
        );
      }
      return;
    }

    setIsLoadingRecs(true);
    setApiError(null);
    try {
      const res = await evaluateRecommendations({
        mode: 'demo',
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
  }, [
    mode,
    isTemporaryProfile,
    anonRecommendations,
    session.authenticated,
    session.isDemoSession,
    session.accountId,
    backendDashboard,
    schemesList,
    backendChecklist,
    activeProfile,
    activeReadyDocs,
    activeAckEvents,
    birthdaySimActive,
  ]);

  useEffect(() => {
    void loadRecommendations();
  }, [loadRecommendations]);

  const handleToggleDocReady = async (docId: string) => {
    if (mode === 'api' && session.authenticated && !session.isDemoSession) {
      const nextHeld = !myReadyDocs.has(docId);
      try {
        const res = await fairshareApi.me.documents.declare(docId, nextHeld);
        if (res.newlyEligible?.length > 0) {
          setNewlyEligiblePopupItems(res.newlyEligible);
          setPopupEligibleFallbackAllowed(true);
          setNewlyEligibleDismissed(false);
        }
        await loadBackendSessionData();
      } catch (err) {
        setApiError(describeApiError(err).text);
      }
      return;
    }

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

  const handleToggleLikeScheme = async (schemeId: string) => {
    if (mode === 'api' && session.authenticated && !session.isDemoSession) {
      const currentlyLiked = myLikedIds.has(schemeId);
      try {
        if (currentlyLiked) {
          await fairshareApi.me.saved.remove(schemeId);
          setMyLikedIds((prev) => {
            const next = new Set(prev);
            next.delete(schemeId);
            return next;
          });
        } else {
          await fairshareApi.me.saved.add(schemeId);
          setMyLikedIds((prev) => new Set(prev).add(schemeId));
        }
      } catch (err) {
        setApiError(describeApiError(err).text);
      }
      return;
    }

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

  const handleTrackApplication = async (
    schemeId: string,
    status: ApplicationRecord['status']
  ) => {
    const existing = backendApplications.find((a) => a.schemeId === schemeId);
    if (existing) {
      await fairshareApi.me.applications.update(existing.id, { status });
    } else {
      await fairshareApi.me.applications.track({ schemeId, status });
    }
    await loadBackendSessionData();
  };

  const handleSaveBackendProfile = async (factsPatch: Record<string, unknown>) => {
    const res = await fairshareApi.me.profile.update({
      facts: factsPatch,
      language: lang,
    });
    if (res.popup && res.newlyEligible?.length > 0) {
      setNewlyEligiblePopupItems(res.newlyEligible);
      setPopupEligibleFallbackAllowed(true);
      setNewlyEligibleDismissed(false);
    } else if (factsPatch && Object.keys(factsPatch).length > 0) {
      setPopupEligibleFallbackAllowed(true);
      setNewlyEligibleDismissed(false);
    }
    await loadBackendSessionData();
    navigate({
      screen: 'app',
      route: 'matches',
      schemeId: null,
      tab: 'why',
      docId: null,
    });
  };

  const handleRunAnonymousEligibility = async (facts: Record<string, unknown>) => {
    const res = await fairshareApi.checkEligibilityAnonymously(facts);
    const adapted = adaptAnonymousCheckToRecommendations(res, schemesList);
    setAnonRecommendations(adapted);
    navigate({
      screen: 'app',
      route: 'matches',
      schemeId: null,
      tab: 'why',
      docId: null,
    });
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
    if (mode === 'api') {
      setTempProfile({
        ...DEMO_PROFILES.priya_other_scholarship,
        fullName: 'Anonymous check',
        isTemporary: true,
      });
      setAnonRecommendations(null);
      navigate({
        screen: 'app',
        route: 'profile',
        schemeId: null,
        tab: 'why',
        docId: null,
      });
      return;
    }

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
    setAnonRecommendations(null);
    navigate({
      screen: 'app',
      route: 'matches',
      schemeId: null,
      tab: 'why',
      docId: null,
    });
  };

  const handleDeleteSessionData = async () => {
    if (mode === 'api' && session.authenticated && !session.isDemoSession) {
      await fairshareApi.me.profile.deleteAllData();
      await loadBackendSessionData();
      return;
    }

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
    if (mode === 'api' && session.authenticated && !session.isDemoSession) {
      if (completed) {
        void fairshareApi.me.onboarding.complete(lang).catch(() => {});
      } else {
        void fairshareApi.me.onboarding.skip(lang).catch(() => {});
      }
      return;
    }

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
    setAuthFieldErrors({});
    try {
      await fairshareApi.auth.login({ email: identifier, password: passcode });
      setBackendReachable(true);
      setMode('api');
      setPublicGuestBrowsing(false);
      await loadBackendSessionData();
      navigate({
        screen: 'app',
        route: 'matches',
        schemeId: null,
        tab: 'why',
        docId: null,
      });
    } catch (err) {
      const desc = describeApiError(err);
      setAuthError(desc.text);
      if (desc.fields) setAuthFieldErrors(desc.fields);
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const handleAttemptGoogleSignIn = async (credential: string) => {
    setIsAuthSubmitting(true);
    setAuthError(null);
    setAuthFieldErrors({});
    try {
      await fairshareApi.auth.googleLogin(credential);
      setBackendReachable(true);
      setMode('api');
      setPublicGuestBrowsing(false);
      await loadBackendSessionData();
      navigate({
        screen: 'app',
        route: 'matches',
        schemeId: null,
        tab: 'why',
        docId: null,
      });
    } catch (err) {
      if (err instanceof FairShareApiError) {
        if (err.code === 'ACCOUNT_LINK_REQUIRED') {
          setAuthError('An account with this email already exists. Please sign in with your password.');
          return;
        }
        if (err.status === 401) {
          setAuthError('Google sign-in could not be verified. Please try signing in again.');
          return;
        }
        if (err.status === 503) {
          setAuthError('Google sign-in is temporarily unavailable. You can still sign in with your password.');
          return;
        }
      }
      setAuthError(describeApiError(err).text);
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const handleAttemptBackendRegister = async (
    name: string,
    email: string,
    password: string
  ) => {
    setIsAuthSubmitting(true);
    setAuthError(null);
    setAuthFieldErrors({});
    try {
      await fairshareApi.auth.register({ name, email, password });
      setBackendReachable(true);
      setMode('api');
      setPublicGuestBrowsing(false);
      await loadBackendSessionData();
      navigate({
        screen: 'app',
        route: 'profile',
        schemeId: null,
        tab: 'why',
        docId: null,
      });
    } catch (err) {
      const desc = describeApiError(err);
      setAuthError(desc.text);
      if (desc.fields) setAuthFieldErrors(desc.fields);
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const displayHighlights = backendDashboard?.worthCheckingNow?.flatMap(item => {
    const scheme = schemesList?.items.find(s => s.id === item.schemeId);
    if (!scheme) return [];
    return [{ id: scheme.id, name: scheme.name, sourceUrl: item.citation?.url ?? scheme.sourceUrl,
      closingDate: item.reason === 'DEADLINE_APPROACHING' ? item.date : null,
      reason: item.reason === 'DEADLINE_APPROACHING' ? 'Application deadline approaching' : 'Newly matched to your profile' }];
  }) ?? schemesList?.worthCheckingNow ?? [];

  const handleSignOut = async () => {
    if (mode === 'api' && session.authenticated && !session.isDemoSession) {
      await fairshareApi.auth.logout();
    }
    setBackendUser(null);
    setBackendDashboard(null);
    setRecommendations(null);
    setBackendProfileFacts({});
    setBackendClarifications([]);
    setBackendDocValidity([]);
    setNextQuestions([]);
    setBackendChecklist(null);
    setBackendApplications([]);
    setNewlyEligiblePopupItems([]);
    setAnonRecommendations(null);
    setBillingStatus(null);
    setUnreadNotifications(0);
    setSelectedBank('');
    setSelectedNeed('all');
    try {
      window.sessionStorage.removeItem('fairshare_lookup_query');
      window.sessionStorage.removeItem('fairshare_lookup_scroll');
      window.sessionStorage.removeItem('fairshare_saathi_greeted');
    } catch {
      // ignore storage errors
    }
    setPublicGuestBrowsing(false);
    try {
      window.sessionStorage.removeItem('fs-catalog-filters-v1');
    } catch {
      /* ignore */
    }
    setSession({
      authenticated: false,
      isDemoSession: false,
      accountId: 'guest',
      displayName: 'Citizen',
      authLabel: {
        en: 'Live Backend API',
        hi: 'लाइव बैकएंड API',
        pa: 'ਲਾਈਵ ਬੈਕਐਂਡ API',
      },
    });
    navigate({
      screen: 'signin',
      route: 'matches',
      schemeId: null,
      tab: 'why',
      docId: null,
    });
  };

  const isPublicRouteActive =
    mode === 'api' &&
    !session.authenticated &&
    (publicGuestBrowsing || PUBLIC_API_ROUTES.has(loc.route) || Boolean(loc.schemeId));

  if (isRestoringAuth) {
    return (
      <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '24px' }}>
        <section className="surface-panel" style={{ padding: '24px 28px' }} aria-busy="true">
          <p style={{ margin: 0, fontWeight: 600 }}>Connecting to FairShare…</p>
        </section>
      </main>
    );
  }

  if (loc.screen === 'signin' || (!session.authenticated && !isPublicRouteActive)) {
    return (
      <SignInScreen
        lang={lang}
        onChangeLang={handleChangeLang}
        mode={mode}
        onChangeMode={setMode}
        authError={authError}
        authFieldErrors={authFieldErrors}
        isSubmitting={isAuthSubmitting}
        backendReachable={backendReachable}
        onAttemptBackendSignIn={handleAttemptBackendSignIn}
        onAttemptBackendRegister={handleAttemptBackendRegister}
        onAttemptGoogleSignIn={handleAttemptGoogleSignIn}
        onBrowsePublicTools={() => {
          setMode('api');
          setPublicGuestBrowsing(true);
          navigate({
            screen: 'app',
            route: 'lookup',
            schemeId: null,
            tab: 'why',
            docId: null,
          });
        }}
        onStartDemoSession={() => {
          setMode('demo');
          setApiError(null);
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

  const demoNewlyEligibleScheme =
    mode === 'demo' && birthdaySimActive && !newlyEligibleDismissed
      ? recommendations?.matches.find(
          (s) =>
            s.matchEvent?.type === 'birthday_age_transition' &&
            !s.matchEvent.acknowledged &&
            !seenPopupSchemeIds.has(s.schemeId)
        ) ??
        recommendations?.matches.find((s) => !seenPopupSchemeIds.has(s.schemeId)) ??
        null
      : null;

  const backendEligibleCandidates = (backendDashboard?.eligible ?? []).map((item) => ({
    schemeId: item.id,
    name: item.name,
    reason: item.description,
  }));
  const backendPopupFirst =
    mode === 'api' && !newlyEligibleDismissed
      ? pickNextUnseenSuggestion(
          newlyEligiblePopupItems,
          backendEligibleCandidates,
          seenPopupSchemeIds,
          popupEligibleFallbackAllowed || newlyEligiblePopupItems.length > 0,
        )
      : null;
  const backendPopupTitle = backendPopupFirst?.name ?? backendPopupFirst?.title ?? backendPopupFirst?.schemeId ?? '';
  const backendPopupReason = backendPopupFirst?.reason ?? backendPopupFirst?.body ?? 'Unlocked scheme';
  const backendNewlyEligibleScheme: SchemeRecommendation | null =
    mode === 'api' && !newlyEligibleDismissed && backendPopupFirst
      ? {
          ...(allSchemes.find((s) => s.schemeId === backendPopupFirst.schemeId) ?? {
            schemeId: backendPopupFirst.schemeId,
            title: { en: backendPopupTitle, hi: backendPopupTitle },
            ministryOrDepartment: { en: 'Government of India', hi: 'भारत सरकार' },
            benefitSummary: { en: backendPopupReason, hi: '' },
            eligible: true,
            recommendable: true,
            whyMatchedOneLine: { en: backendPopupReason, hi: '' },
            windowStatus: 'unconfirmed',
            windowDetail: { en: 'Check official site', hi: 'आधिकारिक साइट देखें' },
            documentReadiness: 'unconfirmed',
            existingBenefitCompatibility: 'unconfirmed',
            compatibilityDetail: { en: '', hi: '' },
            officialSourceTitle: { en: backendPopupTitle, hi: backendPopupTitle },
            officialSourceUrl: 'https://www.myscheme.gov.in/',
            applyDestinationName: { en: 'Open the scheme for its official application route', hi: 'आधिकारिक आवेदन मार्ग के लिए योजना खोलें' },
            applyDestinationUrl: '',
            freshness: {
              lastVerifiedByReviewer: null,
              lastChecked: null,
              sourceChangeDetected: false,
              latestCheckUnavailable: false,
              reviewStatus: 'verified',
            },
            conditions: [],
            documents: [],
            guideAnswers: [],
          }),
          matchEvent: {
            id: `newly-${backendPopupFirst.schemeId}`,
            schemeId: backendPopupFirst.schemeId,
            type: 'new_since_last_check',
            acknowledged: false,
            changedCondition: {
              en: 'You now meet all modelled official eligibility rules for this scheme.',
              hi: 'आप अब इस योजना की सभी आधिकारिक पात्रता शर्तों को पूरा करते हैं।',
            },
          },
        }
      : null;

  const newlyEligibleScheme = backendNewlyEligibleScheme ?? demoNewlyEligibleScheme;

  const aggregatedDocuments =
    recommendations?.matches.flatMap((s) => s.documents) ??
    recommendations?.nonRecommendableSchemes[0]?.documents ??
    [];
  const uniqueDocuments = Array.from(
    new Map(aggregatedDocuments.map((d) => [d.id, d])).values()
  );

  const needsInfoSchemeIds = new Set(
    (backendDashboard?.needsMoreInformation ?? []).map((s) => s.id)
  );
  const eligibleToConfirmIds = new Set(
    (backendDashboard?.eligibleToConfirm ?? []).map((s) => s.id)
  );
  const mergedMetaFields: MetaResponse['fields'] = {
    ...(backendMeta?.fields ?? {}),
    ...(backendProfileFields ?? {}),
  };

  return (
    <>
      <AppShell
        lang={lang}
        onChangeLang={handleChangeLang}
        mode={mode}
        onChangeMode={setMode}
        authenticated={session.authenticated}
        isDemoSession={session.isDemoSession}
        planName={billingStatus?.planName ?? null}
        unreadNotifications={unreadNotifications}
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
          if (mode === 'api' && session.authenticated && !session.isDemoSession) {
            void fairshareApi.me.onboarding.restart(lang).catch(() => {});
          }
          setTourOpen(true);
        }}
        onOpenCommandPalette={() => setCmdOpen(true)}
        onOpenSaathi={() => {
          if (loc.route !== 'saathi') setSaathiReturnRoute(loc.route);
          setSaathiMemberId('');
          setSaathiFocusedScheme(openScheme ?? recommendations?.matches[0] ?? null);
          setSaathiOpen(false);
          navigate({ screen: 'app', route: 'saathi', schemeId: null, tab: 'why', docId: null });
        }}
        saathiOpen={saathiOpen}
        hasActiveScheme={Boolean(openScheme)}
        selectedState={selectedState}
        hasUnconfirmedCondition={Boolean(
          openScheme?.conditions.some((c) => c.status === 'unconfirmed') ||
            recommendations?.nonRecommendableSchemes.some((s) =>
              s.conditions.some((c) => c.status === 'unconfirmed')
            )
        )}
        onSignOut={() => void handleSignOut()}
      >
        <AnimatePresence initial={false}>
          <motion.div
            key={openScheme ? `scheme-${openScheme.schemeId}` : `route-${loc.route}`}
            className={!openScheme && loc.route !== 'matches' && loc.route !== 'saathi' ? 'page-surface' : undefined}
            style={!openScheme && loc.route === 'saathi' ? { flex: '1 1 0', minHeight: 0, display: 'flex', flexDirection: 'column' } : undefined}
            initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.22, ease: [0.2, 0, 0, 1] }}
          >
          <Suspense fallback={<div style={{ minHeight: '220px' }} aria-busy="true" />}>
          {openScheme ? (
            <EvidenceSheet
              lang={lang}
              mode={mode}
              authenticated={session.authenticated}
              isDemoSession={session.isDemoSession}
              uploadMaxMb={backendMeta?.uploadMaxMb ?? 5}
              scheme={openScheme}
              profile={activeProfile}
              isLiked={activeLikedIds.has(openScheme.schemeId)}
              applicationRecord={
                backendApplications.find((a) => a.schemeId === openScheme.schemeId) ?? null
              }
              checklist={backendChecklist}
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
              onToggleLikeScheme={(id) => void handleToggleLikeScheme(id)}
              onTrackApplication={handleTrackApplication}
              onRefreshBackend={loadBackendSessionData}
              onToggleDocReady={(docId) => void handleToggleDocReady(docId)}
              onConfirmExtractedValue={handleConfirmExtractedValue}
              onAcknowledgeEvent={handleAcknowledgeEvent}
              onAskAboutScheme={(target) => {
                if (loc.route !== 'saathi') setSaathiReturnRoute(loc.route);
                setSaathiMemberId('');
                setSaathiFocusedScheme(target);
                setSaathiOpen(false);
                navigate({ screen: 'app', route: 'saathi', schemeId: null, tab: 'why', docId: null });
              }}
            />
          ) : loc.route === 'saathi' ? (
            <SaathiDrawer
              key={['page', session.authenticated, activeProfile.id, saathiMemberId].join('|')}
              open
              variant="page"
              lang={lang}
              mode={mode}
              authenticated={session.authenticated}
              isDemoSession={session.isDemoSession}
              profile={activeProfile}
              recommendations={recommendations}
              focusedScheme={saathiFocusedScheme}
              initialMemberId={saathiMemberId}
              pendingPrompt={saathiPendingPrompt}
              onPendingPromptConsumed={() => setSaathiPendingPrompt(null)}
              onOpenProfile={() =>
                navigate({ screen: 'app', route: 'profile', schemeId: null, tab: 'why', docId: null })
              }
              onOpenPricing={() =>
                navigate({
                  screen: 'app',
                  route: 'pricing',
                  schemeId: null,
                  tab: 'why',
                  docId: null,
                })
              }
              onBillingUpdated={setBillingStatus}
              onClose={() =>
                navigate({
                  screen: 'app',
                  route: saathiReturnRoute === 'saathi' ? 'matches' : saathiReturnRoute,
                  schemeId: null,
                  tab: 'why',
                  docId: null,
                })
              }
              onOpenScheme={(schemeId, tab = 'why', docId) =>
                navigate({
                  screen: 'app',
                  route: 'saathi',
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
          ) : loc.route === 'not-found' ? (
            <section className="not-found-card" aria-labelledby="not-found-heading">
              <span className="not-found-code">404</span>
              <h1 id="not-found-heading" className="editorial-heading" style={{ fontSize: '1.75rem', margin: 0 }}>
                {lang === 'hi'
                  ? 'यह पृष्ठ उपलब्ध नहीं है'
                  : lang === 'pa'
                    ? 'ਇਹ ਪੰਨਾ ਉਪਲਬਧ ਨਹੀਂ ਹੈ'
                    : 'Page not found'}
              </h1>
              <p style={{ margin: 0, color: 'var(--ink-secondary)', maxWidth: '42ch' }}>
                {lang === 'hi'
                  ? 'आप जिस लिंक या मार्ग पर गए हैं वह मौजूद नहीं है। नीचे दिए गए विकल्पों से वापस जाएँ।'
                  : lang === 'pa'
                    ? 'ਜਿਸ ਲਿੰਕ ਜਾਂ ਰਸਤੇ ਤੇ ਤੁਸੀਂ ਗਏ ਹੋ ਉਹ ਮੌਜੂਦ ਨਹੀਂ ਹੈ। ਹੇਠਾਂ ਦਿੱਤੇ ਵਿਕਲਪਾਂ ਨਾਲ ਵਾਪਸ ਜਾਓ।'
                    : 'The link or route you visited does not exist. Return to your dashboard, browse schemes, or ask Saathi.'}
              </p>
              <div className="not-found-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => navigate({ screen: 'app', route: 'matches', schemeId: null, tab: 'why', docId: null })}
                >
                  {lang === 'hi' ? 'डैशबोर्ड पर जाएँ' : lang === 'pa' ? 'ਡੈਸ਼ਬੋਰਡ ਤੇ ਜਾਓ' : 'Go to Dashboard'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => navigate({ screen: 'app', route: 'lookup', schemeId: null, tab: 'why', docId: null })}
                >
                  {lang === 'hi' ? 'योजनाएँ खोजें' : lang === 'pa' ? 'ਸਕੀਮਾਂ ਖੋਜੋ' : 'Find schemes'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => navigate({ screen: 'app', route: 'saathi', schemeId: null, tab: 'why', docId: null })}
                >
                  {lang === 'hi' ? 'साथी AI से पूछें' : lang === 'pa' ? 'ਸਾਥੀ AI ਨੂੰ ਪੁੱਛੋ' : 'Ask Saathi AI'}
                </button>
              </div>
            </section>
          ) : loc.route === 'design-lab' ? (
            <DesignLabView
              lang={lang}
              onChangeLang={handleChangeLang}
              textScale={textScale}
              onChangeTextScale={setTextScale}
            />
          ) : loc.route === 'review' ? (
            <RuleReviewView
              lang={lang}
              mode={mode}
              userRole={backendUser?.role ?? 'USER'}
              initialQueue={REVIEW_QUEUE_FIXTURES}
            />
          ) : loc.route === 'settings' ? (
            <SettingsView
              lang={lang}
              onChangeLang={handleChangeLang}
              textScale={textScale}
              onChangeTextScale={setTextScale}
              mode={mode}
              authenticated={session.authenticated}
              isDemoSession={session.isDemoSession}
              backendUser={backendUser}
              backendMeta={backendMeta}
              activeProfile={activeProfile}
              readyDocIds={activeReadyDocs}
              meta={
                schemesList
                  ? {
                      totalVerifiedSchemes: schemesList.total,
                      lastSyncIso: new Date().toISOString(),
                    }
                  : SYSTEM_META_FIXTURE
              }
              onReplayTour={(el) => {
                setTourReturnFocus(el);
                setTourOpen(true);
              }}
              onDeleteSessionData={handleDeleteSessionData}
              onAccountUpdated={(user) => {
                setBackendUser(user);
                setSession((prev) => ({ ...prev, displayName: user.name }));
              }}
              onPasswordChanged={() => void handleSignOut()}
              onOpenPricing={() =>
                navigate({
                  screen: 'app',
                  route: 'pricing',
                  schemeId: null,
                  tab: 'why',
                  docId: null,
                })
              }
            />
          ) : loc.route === 'portfolio' ? (
            <PortfolioView
              lang={lang}
              mode={mode}
              authenticated={session.authenticated}
              isDemoSession={session.isDemoSession}
              initialExistingBenefits={
                Array.isArray(backendProfileFacts.existingBenefits)
                  ? (backendProfileFacts.existingBenefits as string[])
                  : []
              }
              onUpdateExistingBenefits={(next) =>
                handleSaveBackendProfile({ existingBenefits: next })
              }
              onBack={() =>
                navigate({
                  screen: 'app',
                  route: 'matches',
                  schemeId: null,
                  tab: 'why',
                  docId: null,
                })
              }
              onOpenScheme={(schemeId, tab = 'why') =>
                navigate({
                  screen: 'app',
                  route: 'portfolio',
                  schemeId,
                  tab,
                  docId: null,
                })
              }
              onOpenPricing={() =>
                navigate({
                  screen: 'app',
                  route: 'pricing',
                  schemeId: null,
                  tab: 'why',
                  docId: null,
                })
              }
              onRequireSignIn={() =>
                navigate({
                  screen: 'signin',
                  route: 'matches',
                  schemeId: null,
                  tab: 'why',
                  docId: null,
                })
              }
            />
          ) : loc.route === 'family' ? (
            <FamilyView
              lang={lang}
              mode={mode}
              authenticated={session.authenticated}
              isDemoSession={session.isDemoSession}
              onBack={() =>
                navigate({
                  screen: 'app',
                  route: 'matches',
                  schemeId: null,
                  tab: 'why',
                  docId: null,
                })
              }
              onOpenPricing={() =>
                navigate({
                  screen: 'app',
                  route: 'pricing',
                  schemeId: null,
                  tab: 'why',
                  docId: null,
                })
              }
              onOpenSaathiForMember={(memberId) => {
                if (loc.route !== 'saathi') setSaathiReturnRoute(loc.route);
                setSaathiMemberId(memberId);
                setSaathiFocusedScheme(recommendations?.matches[0] ?? null);
                setSaathiOpen(false);
                navigate({ screen: 'app', route: 'saathi', schemeId: null, tab: 'why', docId: null });
              }}
              onRequireSignIn={() =>
                navigate({
                  screen: 'signin',
                  route: 'matches',
                  schemeId: null,
                  tab: 'why',
                  docId: null,
                })
              }
            />
          ) : loc.route === 'notifications' ? (
            <NotificationsView
              lang={lang}
              mode={mode}
              authenticated={session.authenticated}
              isDemoSession={session.isDemoSession}
              onBack={() =>
                navigate({
                  screen: 'app',
                  route: 'matches',
                  schemeId: null,
                  tab: 'why',
                  docId: null,
                })
              }
              onOpenScheme={(schemeId) =>
                navigate({
                  screen: 'app',
                  route: 'notifications',
                  schemeId,
                  tab: 'why',
                  docId: null,
                })
              }
              onOpenSettings={() =>
                navigate({
                  screen: 'app',
                  route: 'settings',
                  schemeId: null,
                  tab: 'why',
                  docId: null,
                })
              }
              onUnreadCountChange={setUnreadNotifications}
              onOpenExplore={() =>
                navigate({ screen: 'app', route: 'lookup', schemeId: null, tab: 'why', docId: null })
              }
              onRequireSignIn={() =>
                navigate({
                  screen: 'signin',
                  route: 'matches',
                  schemeId: null,
                  tab: 'why',
                  docId: null,
                })
              }
            />
          ) : loc.route === 'pricing' ? (
            <PricingCheckoutView
              lang={lang}
              mode={mode}
              authenticated={session.authenticated}
              isDemoSession={session.isDemoSession}
              meta={backendMeta}
              onBillingUpdated={setBillingStatus}
              onBack={() =>
                navigate({
                  screen: 'app',
                  route: 'matches',
                  schemeId: null,
                  tab: 'why',
                  docId: null,
                })
              }
              onRequireSignIn={() =>
                navigate({
                  screen: 'signin',
                  route: 'matches',
                  schemeId: null,
                  tab: 'why',
                  docId: null,
                })
              }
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
                mode={mode}
                authenticated={session.authenticated}
                isDemoSession={session.isDemoSession}
                allowUpload
                uploadMaxMb={backendMeta?.uploadMaxMb ?? 5}
                documentValidity={backendDocValidity}
                documents={uniqueDocuments}
                profile={activeProfile}
                onToggleDocReady={(docId) => void handleToggleDocReady(docId)}
                onConfirmExtractedValue={handleConfirmExtractedValue}
                onRefreshBackend={loadBackendSessionData}
              />
            </div>
          ) : loc.route === 'scam-detector' ? (
            <ScamDetectorView
              lang={lang}
              mode={mode}
              schemesList={schemesList?.items ?? []}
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
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <DirectLookupView
              lang={lang}
              mode={mode}
              authenticated={session.authenticated}
              isDemoSession={session.isDemoSession}
              apiError={apiError}
              recommendations={recommendations}
              backendSchemes={schemesList?.items ?? []}
              catalogItems={catalogItems}
              worthCheckingNow={displayHighlights}
              meta={backendMeta}
              selectedState={selectedState}
              onChangeState={setSelectedState}
              selectedBank={selectedBank}
              onChangeBank={setSelectedBank}
              selectedNeed={selectedNeed}
              onChangeNeed={setSelectedNeed}
              needsInfoSchemeIds={needsInfoSchemeIds}
              eligibleToConfirmIds={eligibleToConfirmIds}
              likedSchemeIds={activeLikedIds}
              onToggleLikeScheme={(id) => void handleToggleLikeScheme(id)}
              onStartAnonymousCheck={handleStartSomeoneElse}
              onAskSaathiText={(question, scheme) => {
                if (loc.route !== 'saathi') setSaathiReturnRoute(loc.route);
                setSaathiFocusedScheme(scheme ?? null);
                setSaathiMemberId('');
                setSaathiPendingPrompt({ id: `ask-${Date.now()}`, text: question });
                setSaathiOpen(false);
                navigate({ screen: 'app', route: 'saathi', schemeId: null, tab: 'why', docId: null });
              }}
              onRetryApi={() => void fairshareApi.schemes.list().then((s) => { setSchemesList(s); setBackendReachable(true); setApiError(null); }).catch((e) => setApiError(describeApiError(e).text))}
              onSwitchToDemo={() => {
                setMode('demo');
                setApiError(null);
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
              }}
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
            {mode === 'api' && (
              <LiveCatalogPanel
                lang={lang}
                defaultState={typeof backendProfileFacts.state === 'string' ? backendProfileFacts.state : null}
                onOpenVerifiedScheme={(schemeId) =>
                  navigate({ screen: 'app', route: 'lookup', schemeId, tab: 'why', docId: null })
                }
              />
            )}
            </div>
          ) : loc.route === 'profile' ? (
            <ProfileDrawer
              lang={lang}
              mode={mode}
              authenticated={session.authenticated}
              isDemoSession={session.isDemoSession}
              profile={activeProfile}
              backendProfileFacts={backendProfileFacts}
              metaFields={mergedMetaFields}
              nextQuestions={nextQuestions}
              clarifications={backendClarifications}
              documentValidity={backendDocValidity}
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
              onSaveBackendProfile={handleSaveBackendProfile}
              onRunAnonymousEligibility={handleRunAnonymousEligibility}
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
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <DashboardView
              lang={lang}
              mode={mode}
              authenticated={session.authenticated}
              isDemoSession={session.isDemoSession}
              eligibleToConfirmIds={eligibleToConfirmIds}
              profile={activeProfile}
              isTemporaryProfile={isTemporaryProfile}
              recommendations={recommendations}
              likedSchemeIds={activeLikedIds}
              onToggleLikeScheme={(id) => void handleToggleLikeScheme(id)}
              isLoading={isLoadingRecs}
              apiError={apiError}
              hostelPromptDismissed={activeHostelDismissed}
              activePortalStep={portalTransition?.step ?? null}
              onStartTubeTransition={startTubeTransition}
              meta={backendMeta}
              selectedCountry={selectedCountry}
              onChangeCountry={setSelectedCountry}
              unsupportedCountry={unsupportedCountry}
              onCheckUnsupportedCountry={setUnsupportedCountry}
              selectedState={selectedState}
              onChangeState={setSelectedState}
              selectedBank={selectedBank}
              onChangeBank={setSelectedBank}
              selectedNeed={selectedNeed}
              onSelectNeed={(need) => {
                setSelectedNeed(need);
                navigate({
                  screen: 'app',
                  route: 'lookup',
                  schemeId: null,
                  tab: 'why',
                  docId: null,
                });
              }}
              worthCheckingNow={displayHighlights}
              onAskSaathiText={(question, scheme) => {
                if (loc.route !== 'saathi') setSaathiReturnRoute(loc.route);
                setSaathiFocusedScheme(scheme ?? null);
                setSaathiMemberId('');
                setSaathiPendingPrompt({ id: `ask-${Date.now()}`, text: question });
                setSaathiOpen(false);
                navigate({ screen: 'app', route: 'saathi', schemeId: null, tab: 'why', docId: null });
              }}
              onRetryApi={() =>
                mode === 'api' && session.authenticated && !session.isDemoSession
                  ? void loadBackendSessionData()
                  : void loadRecommendations()
              }
              onSwitchToDemo={() => {
                setMode('demo');
                setApiError(null);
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
              }}
              onRequireSignIn={() =>
                navigate({
                  screen: 'signin',
                  route: 'matches',
                  schemeId: null,
                  tab: 'why',
                  docId: null,
                })
              }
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
                if (loc.route !== 'saathi') setSaathiReturnRoute(loc.route);
                setSaathiMemberId('');
                setSaathiFocusedScheme(target ?? recommendations?.matches[0] ?? null);
                setSaathiOpen(false);
                navigate({ screen: 'app', route: 'saathi', schemeId: null, tab: 'why', docId: null });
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
            </div>
          )}
          </Suspense>
          </motion.div>
        </AnimatePresence>
      </AppShell>

      <ArchPortalOverlay lang={lang} transition={portalTransition} />

      <Suspense fallback={null}>
        {tourOpen && (
          <OnboardingTour
            open={tourOpen}
            lang={lang}
            onClose={handleTourClose}
            returnFocusTo={tourReturnFocus}
          />
        )}

        {cmdOpen && (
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
        )}

        {saathiOpen && (
          <SaathiDrawer
            key={[session.authenticated, activeProfile.id, saathiMemberId].join("|")}
            open={saathiOpen}
            lang={lang}
            mode={mode}
            authenticated={session.authenticated}
            isDemoSession={session.isDemoSession}
            profile={activeProfile}
            recommendations={recommendations}
            focusedScheme={saathiFocusedScheme}
            initialMemberId={saathiMemberId}
            pendingPrompt={saathiPendingPrompt}
            onPendingPromptConsumed={() => setSaathiPendingPrompt(null)}
            onOpenProfile={() => {
              setSaathiOpen(false);
              navigate({ screen: 'app', route: 'profile', schemeId: null, tab: 'why', docId: null });
            }}
            onOpenPricing={() =>
              navigate({
                screen: 'app',
                route: 'pricing',
                schemeId: null,
                tab: 'why',
                docId: null,
              })
            }
            onBillingUpdated={setBillingStatus}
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
        )}

        {Boolean(newlyEligibleScheme) && (
          <NewlyEligibleDialog
            open={Boolean(newlyEligibleScheme)}
            lang={lang}
            scheme={newlyEligibleScheme}
            onSeeHowToApply={(schemeId) => {
              markPopupSchemeSeen(schemeId, backendPopupFirst?.id);
              setNewlyEligibleDismissed(true);
              navigate({
                screen: 'app',
                route: 'matches',
                schemeId,
                tab: 'apply',
                docId: null,
              });
            }}
            onRemindLater={() => {
              if (newlyEligibleScheme) {
                markPopupSchemeSeen(newlyEligibleScheme.schemeId, backendPopupFirst?.id);
              }
              setNewlyEligibleDismissed(true);
            }}
          />
        )}
      </Suspense>
    </>
  );
}
export default App;
