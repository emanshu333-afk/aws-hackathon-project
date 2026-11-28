import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  ChevronDown,
  ClipboardCheck,
  FileCheck2,
  Globe,
  HelpCircle,
  LayoutList,
  LogOut,
  Palette,
  RotateCcw,
  SearchCheck,
  Settings,
  UserCog,
  UserPlus,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { CitizenProfile, DataMode, Language, SystemMeta } from '../types/yojana';
import { t } from '../i18n/translations';
import { BrandMark } from './BrandMark';

export type ActiveRoute =
  | 'matches'
  | 'documents'
  | 'lookup'
  | 'profile'
  | 'settings'
  | 'design-lab'
  | 'review';

interface AppShellProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  mode: DataMode;
  onChangeMode: (mode: DataMode) => void;
  activeRoute: ActiveRoute;
  onNavigate: (route: ActiveRoute) => void;
  activeProfile: CitizenProfile;
  isTemporaryProfile: boolean;
  meta: SystemMeta;
  onStartSomeoneElse: () => void;
  onReturnToMyself: () => void;
  onReplayTour: (triggerEl: HTMLElement | null) => void;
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
  activeRoute,
  onNavigate,
  activeProfile,
  isTemporaryProfile,
  meta,
  onStartSomeoneElse,
  onReturnToMyself,
  onReplayTour,
  onSignOut,
  children,
}: AppShellProps) {
  const primaryNav: Array<{
    id: ActiveRoute;
    label: string;
    icon: ReactNode;
    tourAnchor?: string;
  }> = [
    {
      id: 'matches',
      label: t(lang, 'navMatches'),
      icon: <LayoutList size={18} aria-hidden="true" />,
      tourAnchor: 'matches',
    },
    {
      id: 'documents',
      label: t(lang, 'navDocuments'),
      icon: <FileCheck2 size={18} aria-hidden="true" />,
      tourAnchor: 'documents',
    },
    {
      id: 'lookup',
      label: t(lang, 'navLookup'),
      icon: <SearchCheck size={18} aria-hidden="true" />,
    },
  ];

  const firstName = activeProfile.fullName.split(' ')[0] || activeProfile.fullName;

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        {t(lang, 'skipToContent')}
      </a>

      {/* Single Horizontal Header */}
      <header className="top-nav-header">
        <div className="top-nav-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
            <button
              type="button"
              onClick={() => onNavigate('matches')}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                textAlign: 'left',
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
              {primaryNav.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="top-nav-link"
                  data-tour-anchor={item.tourAnchor}
                  aria-current={activeRoute === item.id ? 'page' : undefined}
                  onClick={() => onNavigate(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="top-nav-utilities">
            {/* Language Switcher showing current language in its own script */}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ minHeight: '40px', padding: '0.35rem 0.7rem', fontSize: '0.9rem' }}
                  title={t(lang, 'chooseLanguageLabel')}
                >
                  <Globe size={15} aria-hidden="true" />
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

            {/* Help / Replay Tour */}
            <button
              type="button"
              className="btn btn-ghost desktop-only"
              style={{ minHeight: '40px', padding: '0.35rem 0.7rem', fontSize: '0.9rem' }}
              onClick={(e) => onReplayTour(e.currentTarget)}
            >
              <HelpCircle size={15} aria-hidden="true" />
              <span>{t(lang, 'navHelp')}</span>
            </button>

            {/* Persistent Return-to-me control ONLY when a temporary profile is active */}
            {isTemporaryProfile && (
              <button
                type="button"
                className="btn btn-primary"
                style={{ minHeight: '40px', padding: '0.35rem 0.8rem', fontSize: '0.88rem' }}
                onClick={onReturnToMyself}
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>{t(lang, 'returnToMeShort')}</span>
              </button>
            )}

            {/* Profile Switcher Dropdown (Aarav ▾) */}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  className={
                    isTemporaryProfile ? 'btn btn-marigold' : 'btn btn-secondary'
                  }
                  style={{ minHeight: '40px', padding: '0.35rem 0.75rem', fontSize: '0.9rem' }}
                >
                  <span>
                    {isTemporaryProfile
                      ? `${t(lang, 'checkingFor')} ${firstName}`
                      : firstName}
                  </span>
                  {mode === 'demo' && !isTemporaryProfile && (
                    <span className="desktop-only badge badge-marigold" style={{ fontSize: '0.72rem', padding: '0.1rem 0.4rem' }}>
                      {t(lang, 'demoProfileTag')}
                    </span>
                  )}
                  <ChevronDown size={14} aria-hidden="true" />
                </button>
              </DropdownMenu.Trigger>

              <DropdownMenu.Portal>
                <DropdownMenu.Content className="dropdown-content" align="end" sideOffset={6}>
                  <div style={{ padding: '0.4rem 0.75rem', fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                    {activeProfile.fullName} ·{' '}
                    {mode === 'demo' ? t(lang, 'demoProfileTag') : t(lang, 'modeApi')}
                  </div>
                  <DropdownMenu.Separator className="dropdown-separator" />
                  {isTemporaryProfile && (
                    <DropdownMenu.Item
                      className="dropdown-item"
                      onSelect={onReturnToMyself}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700 }}>
                        <RotateCcw size={15} aria-hidden="true" />
                        {t(lang, 'returnToMyProfile')}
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
                  <DropdownMenu.Item
                    className="dropdown-item"
                    onSelect={() => onNavigate('profile')}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                      <UserCog size={15} aria-hidden="true" />
                      {t(lang, 'navProfile')}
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
                  <DropdownMenu.Item
                    className="dropdown-item"
                    onSelect={(e) => onReplayTour(e.target as HTMLElement)}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                      <HelpCircle size={15} aria-hidden="true" />
                      {t(lang, 'replayTour')}
                    </span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Separator className="dropdown-separator" />
                  <DropdownMenu.Item
                    className="dropdown-item"
                    onSelect={() => onNavigate('design-lab')}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                      <Palette size={15} aria-hidden="true" />
                      {t(lang, 'navDesignLab')}
                    </span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    className="dropdown-item"
                    onSelect={() => onNavigate('review')}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                      <ClipboardCheck size={15} aria-hidden="true" />
                      {t(lang, 'navReview')}
                    </span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    className="dropdown-item"
                    onSelect={() => onChangeMode(mode === 'demo' ? 'api' : 'demo')}
                  >
                    <span>
                      {mode === 'demo' ? t(lang, 'switchToApi') : t(lang, 'switchToDemo')}
                    </span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Separator className="dropdown-separator" />
                  <DropdownMenu.Item
                    className="dropdown-item"
                    onSelect={onSignOut}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                      <LogOut size={15} aria-hidden="true" />
                      {t(lang, 'signOut')}
                    </span>
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        </div>
      </header>

      <main id="main-content" className="content-stage" tabIndex={-1}>
        {children}
      </main>

      <footer className="app-footer">
        <span>
          FairShare · {meta.totalVerifiedSchemes} schemes verified · sync{' '}
          {meta.lastSyncIso.slice(0, 10)}
        </span>
        <span>
          {mode === 'demo' ? t(lang, 'modeDemo') : t(lang, 'modeApi')}
        </span>
      </footer>

      {/* Mobile 3-Tab Bottom Navigation */}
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
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
