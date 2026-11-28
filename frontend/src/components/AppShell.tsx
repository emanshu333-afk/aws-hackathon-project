import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { motion, useReducedMotion } from 'motion/react';
import {
  Bell,
  Briefcase,
  ChevronDown,
  FileCheck2,
  Globe,
  HelpCircle,
  LayoutList,
  LogIn,
  LogOut,
  RotateCcw,
  SearchCheck,
  Settings,
  Sparkles,
  UserCog,
  UserPlus,
  Users,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { CitizenProfile, DataMode, Language } from '../types/yojana';
import { t } from '../i18n/translations';
import { BrandMark } from './BrandMark';

export type ActiveRoute =
  | 'matches'
  | 'documents'
  | 'lookup'
  | 'scam-detector'
  | 'portfolio'
  | 'family'
  | 'notifications'
  | 'pricing'
  | 'profile'
  | 'settings'
  | 'design-lab'
  | 'review';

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
  onSignOut: () => void;
  children: ReactNode;
}

const LANG_NATIVE_LABELS: Record<Language, string> = {
  en: 'English',
  hi: 'हिन्दी',
  pa: 'ਪੰਜਾਬੀ',
};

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
  onSignOut,
  children,
}: AppShellProps) {
  const shouldReduceMotion = useReducedMotion();
  void onChangeMode;
  void onOpenCommandPalette;
  void onOpenSaathi;

  const isLiveCitizen = mode === 'api' && authenticated && !isDemoSession;
  const isGuestApi = mode === 'api' && !authenticated;

  const primaryNav: Array<{
    id: ActiveRoute;
    label: string;
    mobileLabel: string;
    icon: ReactNode;
    tourAnchor?: string;
  }> = [
    {
      id: 'matches',
      label: t(lang, 'navMatches'),
      mobileLabel: t(lang, 'navMatchesMobile'),
      icon: <LayoutList size={18} aria-hidden="true" />,
      tourAnchor: 'matches',
    },
    {
      id: 'documents',
      label: t(lang, 'navDocuments'),
      mobileLabel: t(lang, 'navDocumentsMobile'),
      icon: <FileCheck2 size={18} aria-hidden="true" />,
      tourAnchor: 'documents',
    },
    {
      id: 'lookup',
      label: t(lang, 'navLookup'),
      mobileLabel: t(lang, 'navLookupMobile'),
      icon: <SearchCheck size={18} aria-hidden="true" />,
    },
  ];

  const firstName = isGuestApi
    ? 'Guest'
    : activeProfile.fullName.split("'")[0]?.split(' ')[0] || activeProfile.fullName;

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        {t(lang, 'skipToContent')}
      </a>

      <header className="top-nav-header">
        <div className="top-nav-inner">
          <button
            type="button"
            onClick={() => onNavigate('matches')}
            style={{
              background: 'none',
              border: 'none',
              padding: '4px 0',
              minHeight: '44px',
              display: 'inline-flex',
              alignItems: 'center',
              textAlign: 'left',
              flexShrink: 0,
            }}
            aria-label="FairShare"
          >
            <BrandMark lang={lang} compact />
          </button>

          <nav
            className="top-nav-links"
            aria-label={
              lang === 'hi'
                ? 'मुख्य नेविगेशन'
                : lang === 'pa'
                  ? 'ਮੁੱਖ ਨੇਵੀਗੇਸ਼ਨ'
                  : 'Primary navigation'
            }
          >
            {primaryNav.map((item) => {
              const isActive = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className="top-nav-link"
                  data-tour-anchor={item.tourAnchor}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onNavigate(item.id)}
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <motion.span
                      layoutId="nav-active-underline"
                      className="top-nav-underline"
                      transition={
                        shouldReduceMotion
                          ? { duration: 0 }
                          : { duration: 0.16, ease: 'easeOut' }
                      }
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="top-nav-utilities">
            {/* Compact Notifications Bell ONLY in authenticated Live API mode */}
            {isLiveCitizen && (
              <button
                type="button"
                className="nav-pill-btn"
                aria-label={`Notifications (${unreadNotifications} unread)`}
                title="Notifications"
                onClick={() => onNavigate('notifications')}
                style={{ position: 'relative' }}
              >
                <Bell size={14} aria-hidden="true" />
                {unreadNotifications > 0 && (
                  <span
                    className="badge badge-marigold"
                    style={{ padding: '0 6px', fontSize: '0.72rem', borderRadius: '999px' }}
                  >
                    {unreadNotifications}
                  </span>
                )}
              </button>
            )}

            {/* Language Pill Switcher */}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  className="nav-pill-btn"
                  title={t(lang, 'chooseLanguageLabel')}
                >
                  <Globe size={14} className="mobile-hide-icon" aria-hidden="true" />
                  <span>{LANG_NATIVE_LABELS[lang]}</span>
                  <ChevronDown size={14} aria-hidden="true" />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content className="dropdown-content" align="end" sideOffset={6}>
                  {(['en', 'hi', 'pa'] as const).map((code) => (
                    <DropdownMenu.Item
                      key={code}
                      className="dropdown-item"
                      onSelect={() => onChangeLang(code)}
                    >
                      <span>{LANG_NATIVE_LABELS[code]}</span>
                      {lang === code && <span className="badge badge-sage">✓</span>}
                    </DropdownMenu.Item>
                  ))}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>

            {/* Persistent Return-to-me ONLY when temporary profile is active */}
            {isTemporaryProfile && (
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '0.4rem 0.9rem', fontSize: '0.88rem' }}
                onClick={onReturnToMyself}
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>{t(lang, 'returnToMeShort')}</span>
              </button>
            )}

            {/* Profile & Workspace Pill Dropdown */}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  className="nav-pill-btn"
                  style={{ whiteSpace: 'nowrap' }}
                >
                  <span>
                    {isTemporaryProfile
                      ? `${t(lang, 'checkingFor')} ${firstName}`
                      : firstName}
                  </span>
                  {mode === 'demo' && !isTemporaryProfile && (
                    <span
                      className="desktop-only"
                      style={{
                        fontSize: '0.84rem',
                        color: 'var(--ink-secondary)',
                        fontWeight: 500,
                      }}
                    >
                      · {t(lang, 'demoProfileTag')}
                    </span>
                  )}
                  {isLiveCitizen && planName && !isTemporaryProfile && (
                    <span
                      className="desktop-only"
                      style={{
                        fontSize: '0.84rem',
                        color: 'var(--ink-secondary)',
                        fontWeight: 500,
                      }}
                    >
                      · {planName}
                    </span>
                  )}
                  <ChevronDown size={14} aria-hidden="true" />
                </button>
              </DropdownMenu.Trigger>

              <DropdownMenu.Portal>
                <DropdownMenu.Content className="dropdown-content" align="end" sideOffset={6}>
                  <div
                    style={{
                      padding: '0.4rem 0.75rem',
                      fontSize: '0.82rem',
                      color: 'var(--ink-muted)',
                    }}
                  >
                    {isGuestApi ? 'Public Guest Access' : activeProfile.fullName} ·{' '}
                    {mode === 'demo' ? t(lang, 'demoProfileTag') : planName || t(lang, 'modeApi')}
                  </div>
                  <DropdownMenu.Separator className="dropdown-separator" />
                  {isTemporaryProfile && (
                    <DropdownMenu.Item
                      className="dropdown-item"
                      onSelect={onReturnToMyself}
                    >
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.45rem',
                          fontWeight: 600,
                        }}
                      >
                        <RotateCcw size={15} aria-hidden="true" />
                        {t(lang, 'returnToMyProfile')}
                      </span>
                    </DropdownMenu.Item>
                  )}
                  {mode === 'demo' && onSwitchDemoCitizen && !isTemporaryProfile && (
                    <DropdownMenu.Item
                      className="dropdown-item"
                      onSelect={() =>
                        onSwitchDemoCitizen(
                          activeProfile.scenarioId === 'meera_household'
                            ? 'aarav_myself'
                            : 'meera_household'
                        )
                      }
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                        <Users size={15} aria-hidden="true" />
                        {activeProfile.scenarioId === 'meera_household'
                          ? t(lang, 'switchDemoStudent')
                          : t(lang, 'switchDemoHousehold')}
                      </span>
                    </DropdownMenu.Item>
                  )}
                  <DropdownMenu.Item
                    className="dropdown-item"
                    onSelect={onStartSomeoneElse}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                      <UserPlus size={15} aria-hidden="true" />
                      {t(lang, 'checkForSomeoneElse')}
                    </span>
                  </DropdownMenu.Item>

                  {isLiveCitizen && (
                    <DropdownMenu.Item
                      className="dropdown-item"
                      onSelect={() => onNavigate('profile')}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                        <UserCog size={15} aria-hidden="true" />
                        {t(lang, 'navProfile')}
                      </span>
                    </DropdownMenu.Item>
                  )}

                  {mode === 'demo' && (
                    <DropdownMenu.Item
                      className="dropdown-item"
                      onSelect={() => onNavigate('profile')}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                        <UserCog size={15} aria-hidden="true" />
                        {t(lang, 'navProfile')}
                      </span>
                    </DropdownMenu.Item>
                  )}

                  <DropdownMenu.Separator className="dropdown-separator" />

                  <DropdownMenu.Item
                    className="dropdown-item"
                    onSelect={() => onNavigate('portfolio')}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                      <Briefcase size={15} aria-hidden="true" />
                      Benefit portfolio &amp; conflicts
                    </span>
                  </DropdownMenu.Item>

                  <DropdownMenu.Item
                    className="dropdown-item"
                    onSelect={() => onNavigate('family')}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                      <Users size={15} aria-hidden="true" />
                      Household &amp; family
                    </span>
                  </DropdownMenu.Item>

                  <DropdownMenu.Item
                    className="dropdown-item"
                    onSelect={() => onNavigate('pricing')}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                      <Sparkles size={15} aria-hidden="true" />
                      FairShare Plus &amp; pricing
                    </span>
                  </DropdownMenu.Item>

                  {isLiveCitizen && (
                    <DropdownMenu.Item
                      className="dropdown-item"
                      onSelect={() => onNavigate('notifications')}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                        <Bell size={15} aria-hidden="true" />
                        Notifications {unreadNotifications > 0 ? `(${unreadNotifications})` : ''}
                      </span>
                    </DropdownMenu.Item>
                  )}

                  <DropdownMenu.Separator className="dropdown-separator" />

                  <DropdownMenu.Item
                    className="dropdown-item"
                    onSelect={(e) => onReplayTour(e.target as HTMLElement)}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                      <HelpCircle size={15} aria-hidden="true" />
                      {t(lang, 'replayTour')}
                    </span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    className="dropdown-item"
                    onSelect={() => onNavigate('settings')}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                      <Settings size={15} aria-hidden="true" />
                      {t(lang, 'navSettings')}
                    </span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Separator className="dropdown-separator" />
                  <DropdownMenu.Item className="dropdown-item" onSelect={onSignOut}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                      {isGuestApi ? <LogIn size={15} aria-hidden="true" /> : <LogOut size={15} aria-hidden="true" />}
                      {isGuestApi ? 'Sign in / Create account' : t(lang, 'signOut')}
                    </span>
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className={fullBleedStage ? 'content-stage content-stage--fullbleed' : 'content-stage'}
        tabIndex={-1}
      >
        {children}
      </main>

      {!fullBleedStage && (
        <footer className="app-footer">
          <span>
            {mode === 'demo'
              ? `${t(lang, 'demoProfileTag')} · ${t(lang, 'modeDemo')}`
              : `${planName || t(lang, 'modeApi')}`}
          </span>
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-quiet-link"
              style={{ minHeight: '44px', fontSize: '0.875rem', color: 'var(--ink-secondary)' }}
              onClick={() => onNavigate('pricing')}
            >
              Plans &amp; pricing
            </button>
            <button
              type="button"
              className="btn-quiet-link"
              style={{ minHeight: '44px', fontSize: '0.875rem', color: 'var(--ink-secondary)' }}
              onClick={() => onNavigate('settings')}
            >
              {lang === 'hi'
                ? 'डेटा व स्रोत विवरण'
                : lang === 'pa'
                  ? 'ਡਾਟਾ ਅਤੇ ਸਰੋਤ ਵੇਰਵਾ'
                  : 'About data & sources'}
            </button>
          </div>
        </footer>
      )}

      {/* Mobile 3-Destination Bottom Navigation */}
      <nav
        className="mobile-bottom-nav"
        aria-label={
          lang === 'hi'
            ? 'मोबाइल नेविगेशन'
            : lang === 'pa'
              ? 'ਮੋਬਾਈਲ ਨੇਵੀਗੇਸ਼ਨ'
              : 'Mobile navigation'
        }
      >
        {primaryNav.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-current={activeRoute === item.id ? 'page' : undefined}
            onClick={() => onNavigate(item.id)}
          >
            {item.icon}
            <span>{item.mobileLabel}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
