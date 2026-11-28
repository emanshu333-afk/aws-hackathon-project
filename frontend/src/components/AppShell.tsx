import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  ChevronDown,
  ClipboardCheck,
  Command,
  FileCheck2,
  HelpCircle,
  LayoutList,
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
  onOpenCommandPalette: () => void;
  onSignOut: () => void;
  children: ReactNode;
}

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
  onOpenCommandPalette,
  onSignOut,
  children,
}: AppShellProps) {
  const navItems: Array<{
    id: ActiveRoute;
    label: string;
    icon: ReactNode;
    tourAnchor?: string;
    mobileTab?: boolean;
  }> = [
    {
      id: 'matches',
      label: t(lang, 'navMatches'),
      icon: <LayoutList size={18} aria-hidden="true" />,
      tourAnchor: 'matches',
      mobileTab: true,
    },
    {
      id: 'documents',
      label: t(lang, 'navDocuments'),
      icon: <FileCheck2 size={18} aria-hidden="true" />,
      tourAnchor: 'documents',
      mobileTab: true,
    },
    {
      id: 'lookup',
      label: t(lang, 'navLookup'),
      icon: <SearchCheck size={18} aria-hidden="true" />,
      mobileTab: true,
    },
    {
      id: 'profile',
      label: t(lang, 'navProfile'),
      icon: <UserCog size={18} aria-hidden="true" />,
      mobileTab: true,
    },
    {
      id: 'settings',
      label: t(lang, 'navSettings'),
      icon: <Settings size={18} aria-hidden="true" />,
    },
    {
      id: 'design-lab',
      label: t(lang, 'navDesignLab'),
      icon: <Palette size={18} aria-hidden="true" />,
    },
    {
      id: 'review',
      label: t(lang, 'navReview'),
      icon: <ClipboardCheck size={18} aria-hidden="true" />,
    },
  ];

  const activeNameLabel = isTemporaryProfile
    ? `${activeProfile.fullName} (${t(lang, 'temporaryBadge')})`
    : `${t(lang, 'myselfLabel')} — ${activeProfile.fullName}`;

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        {t(lang, 'skipToContent')}
      </a>

      {/* Slim Desktop Navigation Rail */}
      <aside className="nav-rail" aria-label={t(lang, 'brandName')}>
        <BrandMark lang={lang} />

        <nav aria-label={lang === 'hi' ? 'मुख्य नेविगेशन' : lang === 'pa' ? 'ਮੁੱਖ ਨੇਵੀਗੇਸ਼ਨ' : 'Primary navigation'}>
          <ul className="rail-nav-list">
            {navItems.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="rail-nav-btn"
                  data-tour-anchor={item.tourAnchor}
                  aria-current={activeRoute === item.id ? 'page' : undefined}
                  onClick={() => onNavigate(item.id)}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div
          style={{
            marginTop: 'auto',
            paddingTop: '1rem',
            borderTop: '1px solid var(--border-rule)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.45rem',
          }}
        >
          <button
            type="button"
            className="btn btn-ghost"
            style={{ justifyContent: 'flex-start', width: '100%' }}
            onClick={(e) => onReplayTour(e.currentTarget)}
          >
            <HelpCircle size={17} aria-hidden="true" />
            <span>{t(lang, 'replayTour')}</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ justifyContent: 'flex-start', width: '100%' }}
            onClick={onSignOut}
          >
            <span>{t(lang, 'signOut')}</span>
          </button>
          <div
            style={{
              fontSize: '0.75rem',
              color: 'var(--ink-muted)',
              padding: '0.35rem 0.4rem 0',
              borderTop: '1px dashed var(--border-rule)',
            }}
          >
            {meta.totalVerifiedSchemes} schemes verified · sync {meta.lastSyncIso.slice(0, 10)}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="main-column">
        <header className="top-utility-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <div className="mobile-brand-inline">
              <BrandMark lang={lang} compact />
            </div>

            {/* "Checking for: Myself ▾" Radix Dropdown */}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  className={
                    isTemporaryProfile ? 'btn btn-marigold' : 'btn btn-secondary'
                  }
                  aria-label={`${t(lang, 'checkingFor')} ${activeNameLabel}`}
                >
                  <span>
                    {t(lang, 'checkingFor')}{' '}
                    <strong>{activeNameLabel}</strong>
                  </span>
                  <ChevronDown size={16} aria-hidden="true" />
                </button>
              </DropdownMenu.Trigger>

              <DropdownMenu.Portal>
                <DropdownMenu.Content className="dropdown-content" align="start" sideOffset={6}>
                  <DropdownMenu.Item
                    className="dropdown-item"
                    onSelect={onReturnToMyself}
                  >
                    <span>{t(lang, 'returnToMyProfile')}</span>
                    {!isTemporaryProfile && (
                      <span className="badge badge-sage">✓</span>
                    )}
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    className="dropdown-item"
                    onSelect={onStartSomeoneElse}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                      <UserPlus size={16} aria-hidden="true" />
                      {t(lang, 'checkForSomeoneElse')}
                    </span>
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>

            {isTemporaryProfile && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={onReturnToMyself}
              >
                <RotateCcw size={16} aria-hidden="true" />
                <span>{t(lang, 'returnToMyProfile')}</span>
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ fontSize: '0.82rem', minHeight: '38px', padding: '0.3rem 0.65rem' }}
              onClick={onOpenCommandPalette}
              title={t(lang, 'quickJumpLabel')}
            >
              <Command size={15} aria-hidden="true" />
              <span>K</span>
            </button>

            <button
              type="button"
              className="btn btn-ghost"
              style={{ fontSize: '0.82rem', minHeight: '38px', padding: '0.3rem 0.65rem' }}
              onClick={() => onChangeMode(mode === 'demo' ? 'api' : 'demo')}
              title={mode === 'demo' ? t(lang, 'switchToApi') : t(lang, 'switchToDemo')}
            >
              <span
                className={mode === 'demo' ? 'badge badge-marigold' : 'badge badge-sage'}
              >
                {mode === 'demo' ? t(lang, 'modeDemo') : t(lang, 'modeApi')}
              </span>
            </button>

            <button
              type="button"
              className="btn btn-ghost mobile-brand-inline"
              style={{ minHeight: '38px', padding: '0.3rem 0.65rem' }}
              aria-label={t(lang, 'replayTour')}
              onClick={(e) => onReplayTour(e.currentTarget)}
            >
              <HelpCircle size={18} aria-hidden="true" />
            </button>

            {/* Persistent Tri-Script Language Switcher */}
            <div
              className="lang-toggle"
              role="group"
              aria-label={t(lang, 'chooseLanguageLabel')}
            >
              <button
                type="button"
                aria-pressed={lang === 'en'}
                onClick={() => onChangeLang('en')}
              >
                {t(lang, 'langEnglish')}
              </button>
              <button
                type="button"
                aria-pressed={lang === 'hi'}
                onClick={() => onChangeLang('hi')}
              >
                {t(lang, 'langHindi')}
              </button>
              <button
                type="button"
                aria-pressed={lang === 'pa'}
                onClick={() => onChangeLang('pa')}
              >
                {t(lang, 'langPunjabi')}
              </button>
            </div>
          </div>
        </header>

        <main id="main-content" className="content-stage" tabIndex={-1}>
          {children}
        </main>
      </div>

      {/* Compact Mobile Bottom Navigation */}
      <nav
        className="mobile-bottom-nav"
        aria-label={lang === 'hi' ? 'मोबाइल नेविगेशन' : lang === 'pa' ? 'ਮੋਬਾਈਲ ਨੇਵੀਗੇਸ਼ਨ' : 'Mobile navigation'}
      >
        {navItems
          .filter((item) => item.mobileTab)
          .map((item) => (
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
