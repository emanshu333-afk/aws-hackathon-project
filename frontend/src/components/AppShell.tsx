import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import * as Dialog from '@radix-ui/react-dialog';
import { motion, useReducedMotion } from 'motion/react';
import {
  Bell,
  Check,
  ChevronDown,
  CreditCard,
  FileCheck2,
  Globe,
  HelpCircle,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  MessageCircle,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  UserCog,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { CitizenProfile, DataMode, Language } from '../types/yojana';
import { t } from '../i18n/translations';
import { BrandMark } from './BrandMark';
import { SaathiCompanion } from './SaathiCompanion';

export type ActiveRoute =
  | 'matches'
  | 'documents'
  | 'lookup'
  | 'saathi'
  | 'scam-detector'
  | 'portfolio'
  | 'family'
  | 'notifications'
  | 'pricing'
  | 'profile'
  | 'settings'
  | 'design-lab'
  | 'review'
  | 'not-found';

interface AppShellProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  mode: DataMode;
  onChangeMode: (mode: DataMode) => void;
  authenticated?: boolean;
  isDemoSession?: boolean;
  planName?: string | null;
  unreadNotifications?: number;
  activeRoute: ActiveRoute;
  fullBleedStage?: boolean;
  onNavigate: (route: ActiveRoute) => void;
  activeProfile: CitizenProfile;
  isTemporaryProfile: boolean;
  onStartSomeoneElse: () => void;
  onReturnToMyself: () => void;
  onSwitchDemoCitizen?: (scenarioKey: 'meera_household' | 'aarav_myself') => void;
  onReplayTour: (triggerEl: HTMLElement | null) => void;
  onOpenCommandPalette: () => void;
  onOpenSaathi: () => void;
  saathiOpen?: boolean;
  hasActiveScheme?: boolean;
  selectedState?: string;
  hasUnconfirmedCondition?: boolean;
  onSignOut: () => void;
  children: ReactNode;
}

const LANG_NATIVE_LABELS: Record<Language, string> = {
  en: 'English',
  hi: 'हिन्दी',
  pa: 'ਪੰਜਾਬੀ',
};

type L3 = Record<Language, string>;

interface NavItem {
  id: ActiveRoute;
  label: L3;
  short: L3;
  icon: ReactNode;
  group: 'main' | 'tools';
  tourAnchor?: string;
}

const NAV: NavItem[] = [
  {
    id: 'matches',
    label: { en: 'Dashboard', hi: 'डैशबोर्ड', pa: 'ਡੈਸ਼ਬੋਰਡ' },
    short: { en: 'Home', hi: 'होम', pa: 'ਹੋਮ' },
    icon: <LayoutDashboard size={20} aria-hidden="true" />,
    group: 'main',
    tourAnchor: 'matches',
  },
  {
    id: 'lookup',
    label: { en: 'Find schemes', hi: 'योजनाएँ खोजें', pa: 'ਯੋਜਨਾਵਾਂ ਖੋਜੋ' },
    short: { en: 'Find', hi: 'खोजें', pa: 'ਖੋਜੋ' },
    icon: <Search size={20} aria-hidden="true" />,
    group: 'main',
  },
  {
    id: 'documents',
    label: { en: 'My documents', hi: 'मेरे दस्तावेज़', pa: 'ਮੇਰੇ ਦਸਤਾਵੇਜ਼' },
    short: { en: 'Documents', hi: 'दस्तावेज़', pa: 'ਦਸਤਾਵੇਜ਼' },
    icon: <FileCheck2 size={20} aria-hidden="true" />,
    group: 'main',
    tourAnchor: 'documents',
  },
  {
    id: 'portfolio',
    label: { en: 'My benefits', hi: 'मेरे लाभ', pa: 'ਮੇਰੇ ਲਾਭ' },
    short: { en: 'Benefits', hi: 'लाभ', pa: 'ਲਾਭ' },
    icon: <Wallet size={20} aria-hidden="true" />,
    group: 'main',
  },
  {
    id: 'saathi',
    label: { en: 'Saathi AI', hi: 'साथी AI', pa: 'ਸਾਥੀ AI' },
    short: { en: 'Saathi', hi: 'साथी', pa: 'ਸਾਥੀ' },
    icon: <MessageCircle size={20} aria-hidden="true" />,
    group: 'tools',
  },
  {
    id: 'scam-detector',
    label: { en: 'Scam check', hi: 'धोखाधड़ी जाँच', pa: 'ਧੋਖਾਧੜੀ ਜਾਂਚ' },
    short: { en: 'Scam check', hi: 'धोखाधड़ी', pa: 'ਧੋਖਾਧੜੀ' },
    icon: <ShieldAlert size={20} aria-hidden="true" />,
    group: 'tools',
  },
  {
    id: 'notifications',
    label: { en: 'Alerts', hi: 'सूचनाएँ', pa: 'ਸੂਚਨਾਵਾਂ' },
    short: { en: 'Alerts', hi: 'सूचनाएँ', pa: 'ਸੂਚਨਾਵਾਂ' },
    icon: <Bell size={20} aria-hidden="true" />,
    group: 'tools',
  },
  {
    id: 'pricing',
    label: { en: 'Plans & Pro', hi: 'प्लान व प्रो', pa: 'ਪਲਾਨ ਅਤੇ ਪ੍ਰੋ' },
    short: { en: 'Plans', hi: 'प्लान', pa: 'ਪਲਾਨ' },
    icon: <CreditCard size={20} aria-hidden="true" />,
    group: 'tools',
  },
];

/** Phone bottom bar: the three most used places, Saathi, and "More" for the rest. */
const BOTTOM: ActiveRoute[] = ['matches', 'lookup', 'documents', 'portfolio'];

export function AppShell({
  lang,
  onChangeLang,
  mode,
  onChangeMode,
  authenticated = true,
  isDemoSession = mode === 'demo',
  planName = null,
  unreadNotifications = 0,
  activeRoute,
  fullBleedStage = false,
  onNavigate,
  activeProfile,
  isTemporaryProfile,
  onStartSomeoneElse,
  onReturnToMyself,
  onSwitchDemoCitizen,
  onReplayTour,
  onOpenCommandPalette,
  onOpenSaathi,
  saathiOpen = false,
  hasActiveScheme = false,
  selectedState = '',
  hasUnconfirmedCondition = false,
  onSignOut,
  children,
}: AppShellProps) {
  const reduce = useReducedMotion();
  const [moreOpen, setMoreOpen] = useState(false);
  void onChangeMode;
  void onOpenCommandPalette;
  void fullBleedStage;

  const isLiveCitizen = mode === 'api' && authenticated && !isDemoSession;
  const isGuestApi = mode === 'api' && !authenticated;
  const firstName = isGuestApi
    ? 'Guest'
    : activeProfile.fullName.split("'")[0]?.split(' ')[0] || activeProfile.fullName;

  const go = (route: ActiveRoute) => {
    setMoreOpen(false);
    onNavigate(route);
  };

  const badge = (item: NavItem) =>
    item.id === 'notifications' && unreadNotifications > 0 ? (
      <span className="nav-count" aria-label={`${unreadNotifications} unread`}>
        {unreadNotifications}
      </span>
    ) : null;

  const renderSideItem = (item: NavItem) => {
    const active = activeRoute === item.id;
    return (
      <li key={item.id}>
        <button
          type="button"
          className={active ? 'side-link side-link--on' : 'side-link'}
          aria-current={active ? 'page' : undefined}
          data-tour-anchor={item.tourAnchor}
          onClick={() => go(item.id)}
        >
          {active && (
            <motion.span
              layoutId="side-active"
              className="side-link-bg"
              transition={reduce ? { duration: 0 } : { duration: 0.24, ease: [0.65, 0, 0.35, 1] }}
            />
          )}
          <span className="side-link-icon">{item.icon}</span>
          <span className="side-link-label">{item.label[lang]}</span>
          {badge(item)}
        </button>
      </li>
    );
  };

  const groupTitle = {
    main: { en: 'Your schemes', hi: 'आपकी योजनाएँ', pa: 'ਤੁਹਾਡੀਆਂ ਯੋਜਨਾਵਾਂ' },
    tools: { en: 'Tools and help', hi: 'साधन और मदद', pa: 'ਸਾਧਨ ਅਤੇ ਮਦਦ' },
  };
  const moreLabel = { en: 'More', hi: 'और', pa: 'ਹੋਰ' }[lang];
  const moreIsCurrent = !BOTTOM.includes(activeRoute) && NAV.some((n) => n.id === activeRoute);

  return (
    <div
      className={[
        'app-shell',
        saathiOpen ? 'app-shell--saathi-open' : '',
        activeRoute === 'saathi' ? 'app-shell--saathi' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <a href="#main-content" className="skip-link">
        {t(lang, 'skipToContent')}
      </a>

      <div className="tricolour app-tricolour" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>

      {/* Desktop sidebar: every feature has its own place */}
      <aside
        className="side-nav"
        aria-label={lang === 'hi' ? 'मुख्य नेविगेशन' : lang === 'pa' ? 'ਮੁੱਖ ਨੇਵੀਗੇਸ਼ਨ' : 'Primary navigation'}
      >
        <button type="button" className="side-brand" onClick={() => go('matches')} aria-label="FairShare">
          <BrandMark lang={lang} compact />
        </button>
        <nav className="side-groups" aria-label={lang === 'hi' ? 'अनुभाग' : lang === 'pa' ? 'ਭਾਗ' : 'Sections'}>
          {(['main', 'tools'] as const).map((group) => (
            <div key={group} className="side-group">
              <p className="side-group-title">{groupTitle[group][lang]}</p>
              <ul>{NAV.filter((n) => n.group === group).map(renderSideItem)}</ul>
            </div>
          ))}
        </nav>
      </aside>

      <div className="app-main">
        <header className="top-bar">
          <div className="top-bar-inner">
            <button type="button" className="top-brand" onClick={() => go('matches')} aria-label="FairShare">
              <BrandMark lang={lang} compact />
            </button>

            {activeRoute !== 'lookup' && (
              <button type="button" className="top-search" onClick={() => go('lookup')}>
                <Search size={18} aria-hidden="true" />
                <span>
                  {lang === 'hi' ? 'नाम से योजना खोजें' : lang === 'pa' ? 'ਨਾਂ ਨਾਲ ਯੋਜਨਾ ਖੋਜੋ' : 'Search schemes by name'}
                </span>
              </button>
            )}

            <div className="top-nav-utilities">
              {isTemporaryProfile && (
                <button type="button" className="btn btn-primary whole-details-mini-btn" onClick={onReturnToMyself}>
                  <RotateCcw size={15} aria-hidden="true" />
                  <span>{t(lang, 'returnToMeShort')}</span>
                </button>
              )}

              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <button type="button" className="nav-pill-btn" title={t(lang, 'chooseLanguageLabel')}>
                    <Globe size={16} className="mobile-hide-icon" aria-hidden="true" />
                    <span>{LANG_NATIVE_LABELS[lang]}</span>
                    <ChevronDown size={16} aria-hidden="true" />
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content className="dropdown-content" align="end" sideOffset={6}>
                    {(['en', 'hi', 'pa'] as const).map((code) => (
                      <DropdownMenu.Item key={code} className="dropdown-item" onSelect={() => onChangeLang(code)}>
                        <span>{LANG_NATIVE_LABELS[code]}</span>
                        {lang === code && <Check size={16} aria-label="Selected" style={{ color: 'var(--eligible)' }} />}
                      </DropdownMenu.Item>
                    ))}
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>

              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <button type="button" className="nav-pill-btn account-btn">
                    <span className="account-initial" aria-hidden="true">
                      {firstName.charAt(0).toUpperCase()}
                    </span>
                    <span className="account-name">
                      {isTemporaryProfile ? `${t(lang, 'checkingFor')} ${firstName}` : firstName}
                    </span>
                    {mode === 'demo' && !isTemporaryProfile && (
                      <span className="desktop-only account-tag">{t(lang, 'demoProfileTag')}</span>
                    )}
                    {isLiveCitizen && planName && !isTemporaryProfile && (
                      <span className="desktop-only account-tag">{planName}</span>
                    )}
                    <ChevronDown size={16} aria-hidden="true" />
                  </button>
                </DropdownMenu.Trigger>

                <DropdownMenu.Portal>
                  <DropdownMenu.Content className="dropdown-content" align="end" sideOffset={6}>
                    <div className="dropdown-head">
                      <strong>{isGuestApi ? 'Public guest access' : activeProfile.fullName}</strong>
                      <span>{mode === 'demo' ? t(lang, 'demoProfileTag') : planName || t(lang, 'modeApi')}</span>
                    </div>
                    <DropdownMenu.Separator className="dropdown-separator" />
                    {isTemporaryProfile && (
                      <DropdownMenu.Item className="dropdown-item" onSelect={onReturnToMyself}>
                        <span className="dropdown-row">
                          <RotateCcw size={16} aria-hidden="true" />
                          {t(lang, 'returnToMyProfile')}
                        </span>
                      </DropdownMenu.Item>
                    )}
                    {mode === 'demo' && onSwitchDemoCitizen && !isTemporaryProfile && (
                      <DropdownMenu.Item
                        className="dropdown-item"
                        onSelect={() =>
                          onSwitchDemoCitizen(
                            activeProfile.scenarioId === 'meera_household' ? 'aarav_myself' : 'meera_household'
                          )
                        }
                      >
                        <span className="dropdown-row">
                          <Users size={16} aria-hidden="true" />
                          {activeProfile.scenarioId === 'meera_household'
                            ? t(lang, 'switchDemoStudent')
                            : t(lang, 'switchDemoHousehold')}
                        </span>
                      </DropdownMenu.Item>
                    )}
                    <DropdownMenu.Item className="dropdown-item" onSelect={onStartSomeoneElse}>
                      <span className="dropdown-row">
                        <UserPlus size={16} aria-hidden="true" />
                        {t(lang, 'checkForSomeoneElse')}
                      </span>
                    </DropdownMenu.Item>
                    {(isLiveCitizen || mode === 'demo') && (
                      <DropdownMenu.Item className="dropdown-item" onSelect={() => go('profile')}>
                        <span className="dropdown-row">
                          <UserCog size={16} aria-hidden="true" />
                          {t(lang, 'navProfile')}
                        </span>
                      </DropdownMenu.Item>
                    )}
                    <DropdownMenu.Separator className="dropdown-separator" />
                    <DropdownMenu.Item className="dropdown-item" onSelect={() => go('pricing')}>
                      <span className="dropdown-row">
                        <CreditCard size={16} aria-hidden="true" />
                        {lang === 'hi' ? 'प्लान व प्रो (Plus)' : lang === 'pa' ? 'ਪਲਾਨ ਅਤੇ ਪ੍ਰੋ (Plus)' : 'Plans & Pro (Plus)'}
                      </span>
                    </DropdownMenu.Item>
                    <DropdownMenu.Item className="dropdown-item" onSelect={(e) => onReplayTour(e.target as HTMLElement)}>
                      <span className="dropdown-row">
                        <HelpCircle size={16} aria-hidden="true" />
                        {t(lang, 'replayTour')}
                      </span>
                    </DropdownMenu.Item>
                    <DropdownMenu.Item className="dropdown-item" onSelect={() => go('settings')}>
                      <span className="dropdown-row">
                        <Settings size={16} aria-hidden="true" />
                        {t(lang, 'navSettings')}
                      </span>
                    </DropdownMenu.Item>
                    <DropdownMenu.Separator className="dropdown-separator" />
                    <DropdownMenu.Item className="dropdown-item" onSelect={onSignOut}>
                      <span className="dropdown-row">
                        {isGuestApi ? <LogIn size={16} aria-hidden="true" /> : <LogOut size={16} aria-hidden="true" />}
                        {isGuestApi ? 'Sign in or create account' : t(lang, 'signOut')}
                      </span>
                    </DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            </div>
          </div>
        </header>

        <div className={activeRoute === 'saathi' ? 'app-scroll-region app-scroll-region--locked' : 'app-scroll-region'}>
          <main
            id="main-content"
            className={activeRoute === 'saathi' ? 'content-stage content-stage--saathi' : 'content-stage'}
            tabIndex={-1}
          >
            {activeRoute !== 'saathi' && (
              <SaathiCompanion
                lang={lang}
                activeRoute={activeRoute}
                hasActiveScheme={hasActiveScheme}
                selectedState={selectedState}
                hasUnconfirmedCondition={hasUnconfirmedCondition}
                onOpenSaathi={onOpenSaathi}
              />
            )}
            {children}
          </main>

          {activeRoute !== 'saathi' && (
            <footer className="app-footer">
              <div className="app-footer-meta">
                <span>© {new Date().getFullYear()} FairShare</span>
                <span aria-hidden="true">·</span>
                <span>
                  {mode === 'demo' ? `${t(lang, 'demoProfileTag')}, ${t(lang, 'modeDemo')}` : `${planName || t(lang, 'modeApi')}`}
                </span>
              </div>
              <nav className="app-footer-links" aria-label="Footer navigation">
                <button type="button" className="btn-quiet-link" onClick={() => go('lookup')}>
                  {lang === 'hi' ? 'योजनाएँ' : lang === 'pa' ? 'ਸਕੀਮਾਂ' : 'Schemes'}
                </button>
                <button type="button" className="btn-quiet-link" onClick={() => go('saathi')}>
                  {lang === 'hi' ? 'साथी AI' : lang === 'pa' ? 'ਸਾਥੀ AI' : 'Saathi AI'}
                </button>
                <button type="button" className="btn-quiet-link" onClick={() => go('scam-detector')}>
                  {lang === 'hi' ? 'धोखाधड़ी जाँच' : lang === 'pa' ? 'ਧੋਖਾਧੜੀ ਜਾਂਚ' : 'Scam check'}
                </button>
                <button type="button" className="btn-quiet-link" onClick={() => go('pricing')}>
                  {lang === 'hi' ? 'प्लान' : lang === 'pa' ? 'ਪਲਾਨ' : 'Plans'}
                </button>
                <button type="button" className="btn-quiet-link" onClick={() => go('settings')}>
                  {lang === 'hi' ? 'डेटा व स्रोत विवरण' : lang === 'pa' ? 'ਡਾਟਾ ਅਤੇ ਸਰੋਤ ਵੇਰਵਾ' : 'About data & sources'}
                </button>
              </nav>
            </footer>
          )}
        </div>
      </div>

      {/* Saathi shortcut: the same place on every page except the dedicated Saathi page */}
      {activeRoute !== 'saathi' && (
        <motion.button
          type="button"
          className="saathi-fab"
          onClick={onOpenSaathi}
          initial={reduce ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.4, ease: [0.22, 1, 0.36, 1] }}
        >
          <MessageCircle size={20} aria-hidden="true" />
          <span>{t(lang, 'archOpenChatbot')}</span>
        </motion.button>
      )}

      {/* Phone bottom bar */}
      <nav
        className="mobile-bottom-nav"
        aria-label={lang === 'hi' ? 'मोबाइल नेविगेशन' : lang === 'pa' ? 'ਮੋਬਾਈਲ ਨੇਵੀਗੇਸ਼ਨ' : 'Mobile navigation'}
      >
        {BOTTOM.map((id) => {
          const item = NAV.find((n) => n.id === id)!;
          return (
            <button key={id} type="button" aria-current={activeRoute === id ? 'page' : undefined} onClick={() => go(id)}>
              {item.icon}
              <span>{item.short[lang]}</span>
            </button>
          );
        })}
        <Dialog.Root open={moreOpen} onOpenChange={setMoreOpen}>
          <Dialog.Trigger asChild>
            <button type="button" aria-current={moreIsCurrent ? 'page' : undefined}>
              <Menu size={20} aria-hidden="true" />
              <span>{moreLabel}</span>
            </button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="sheet-overlay" />
            <Dialog.Content className="sheet">
              <div className="sheet-head">
                <Dialog.Title className="sheet-title">{moreLabel}</Dialog.Title>
                <Dialog.Close asChild>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={lang === 'hi' ? 'बंद करें' : lang === 'pa' ? 'ਬੰਦ ਕਰੋ' : 'Close'}
                  >
                    <X size={20} aria-hidden="true" />
                  </button>
                </Dialog.Close>
              </div>
              <Dialog.Description className="visually-hidden">All sections of FairShare</Dialog.Description>
              <ul className="sheet-list">
                {NAV.filter((n) => !BOTTOM.includes(n.id)).map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={activeRoute === item.id ? 'side-link side-link--on' : 'side-link'}
                      aria-current={activeRoute === item.id ? 'page' : undefined}
                      onClick={() => go(item.id)}
                    >
                      <span className="side-link-icon">{item.icon}</span>
                      <span className="side-link-label">{item.label[lang]}</span>
                      {badge(item)}
                    </button>
                  </li>
                ))}
              </ul>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </nav>
    </div>
  );
}
