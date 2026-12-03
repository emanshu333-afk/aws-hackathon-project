import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CreditCard, Database, Download, HelpCircle, KeyRound, Shield, Trash2 } from 'lucide-react';
import type { CitizenProfile, DataMode, Language, SystemMeta, TextScale } from '../types/yojana';
import type { BackendUser, MetaResponse, NotificationPreferenceItem } from '../types/backend';
import { describeApiError, fairshareApi } from '../lib/fairshareApi';
import { t } from '../i18n/translations';

interface SettingsViewProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  textScale: TextScale;
  onChangeTextScale: (scale: TextScale) => void;
  mode?: DataMode;
  authenticated?: boolean;
  isDemoSession?: boolean;
  backendUser?: BackendUser | null;
  backendMeta?: MetaResponse | null;
  activeProfile: CitizenProfile;
  readyDocIds: Set<string>;
  meta?: SystemMeta;
  onReplayTour: (triggerEl: HTMLElement | null) => void;
  onDeleteSessionData: () => Promise<void> | void;
  onAccountUpdated?: (user: BackendUser) => void;
  onPasswordChanged?: () => void;
  onOpenPricing?: () => void;
}

export function SettingsView({
  lang,
  onChangeLang,
  textScale,
  onChangeTextScale,
  mode = 'demo',
  authenticated = false,
  isDemoSession = true,
  backendUser = null,
  backendMeta = null,
  activeProfile,
  readyDocIds,
  meta,
  onReplayTour,
  onDeleteSessionData,
  onAccountUpdated,
  onPasswordChanged,
  onOpenPricing,
}: SettingsViewProps) {
  const [holdProgress, setHoldProgress] = useState(0);
  const [deletedBanner, setDeletedBanner] = useState(false);
  const intervalRef = useRef<number | null>(null);

  const [displayNameDraft, setDisplayNameDraft] = useState(backendUser?.name ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [accountMsg, setAccountMsg] = useState<string | null>(null);
  const [accountErr, setAccountErr] = useState<string | null>(null);

  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferenceItem[]>([]);
  const [prefsMsg, setPrefsMsg] = useState<string | null>(null);

  const isLiveCitizen = mode === 'api' && authenticated && !isDemoSession;

  useEffect(() => {
    setDisplayNameDraft(backendUser?.name ?? '');
  }, [backendUser?.name]);

  const loadPreferences = useCallback(async () => {
    if (!isLiveCitizen) return;
    try {
      const res = await fairshareApi.me.notifications.preferences();
      setNotifPrefs(res.types ?? []);
    } catch {
      // ignore cleanly if endpoint disabled
    }
  }, [isLiveCitizen]);

  useEffect(() => {
    void loadPreferences();
  }, [loadPreferences]);

  const triggerDelete = async () => {
    await onDeleteSessionData();
    setDeletedBanner(true);
  };

  const startHold = () => {
    if (intervalRef.current) return;
    const startedAt = Date.now();
    intervalRef.current = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - startedAt) / 1500) * 100);
      setHoldProgress(pct);
      if (pct >= 100) {
        stopHold();
        void triggerDelete();
      }
    }, 40);
  };

  const stopHold = () => {
    if (intervalRef.current) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setHoldProgress(0);
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccountMsg(null);
    setAccountErr(null);
    try {
      const updated = await fairshareApi.account.rename(displayNameDraft.trim());
      onAccountUpdated?.(updated);
      setAccountMsg('Account display name updated.');
    } catch (err) {
      setAccountErr(describeApiError(err).text);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccountMsg(null);
    setAccountErr(null);
    try {
      await fairshareApi.account.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setAccountMsg('Password updated — signing out active sessions.');
      onPasswordChanged?.();
    } catch (err) {
      setAccountErr(describeApiError(err).text);
    }
  };

  const handleToggleNotifType = async (type: string) => {
    setPrefsMsg(null);
    const nextDisabled = notifPrefs
      .map((p) => (p.type === type ? { ...p, enabled: !p.enabled } : p))
      .filter((p) => !p.enabled && p.canDisable)
      .map((p) => p.type);
    try {
      const updated = await fairshareApi.me.notifications.setDisabledTypes(nextDisabled);
      setNotifPrefs(updated.types ?? []);
      setPrefsMsg('Notification preferences saved.');
    } catch (err) {
      setPrefsMsg(describeApiError(err).text);
    }
  };

  const handleExport = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      product: 'FairShare',
      profileSummary: {
        fullName: activeProfile.fullName,
        stateCode: activeProfile.stateCode,
        educationStage: activeProfile.educationStage,
        isTemporary: activeProfile.isTemporary,
      },
      readyDocumentIds: Array.from(readyDocIds),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fairshare-session-export.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ maxWidth: '780px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <header>
        <h1 className="page-heading" style={{ marginBottom: '4px' }}>
          {t(lang, 'settingsHeading')}
        </h1>
      </header>

      {/* Language & Text Size */}
      <section className="surface-panel" style={{ padding: '20px', display: 'grid', gap: '18px' }}>
        <div>
          <div className="field-label" style={{ marginBottom: '8px' }}>
            {t(lang, 'chooseLanguageLabel')}
          </div>
          <div className="lang-toggle" role="group" aria-label={t(lang, 'chooseLanguageLabel')}>
            <button type="button" aria-pressed={lang === 'en'} onClick={() => onChangeLang('en')}>
              {t(lang, 'langEnglish')}
            </button>
            <button type="button" aria-pressed={lang === 'hi'} onClick={() => onChangeLang('hi')}>
              {t(lang, 'langHindi')}
            </button>
            <button type="button" aria-pressed={lang === 'pa'} onClick={() => onChangeLang('pa')}>
              {t(lang, 'langPunjabi')}
            </button>
          </div>
        </div>

        <div>
          <div className="field-label" style={{ marginBottom: '8px' }}>
            {t(lang, 'settingsTextSizeLabel')}
          </div>
          <div className="lang-toggle" role="group" aria-label={t(lang, 'settingsTextSizeLabel')}>
            {(['md', 'lg', 'xl'] as const).map((sc) => (
              <button
                key={sc}
                type="button"
                aria-pressed={textScale === sc}
                onClick={() => onChangeTextScale(sc)}
              >
                {sc === 'md' ? 'A' : sc === 'lg' ? 'A+' : 'A++'}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={(e) => onReplayTour(e.currentTarget)}
          >
            <HelpCircle size={17} aria-hidden="true" />
            <span>{t(lang, 'replayTour')}</span>
          </button>
          {onOpenPricing && (
            <button type="button" className="btn btn-secondary" onClick={onOpenPricing}>
              <CreditCard size={16} aria-hidden="true" />
              <span>Plans &amp; subscription</span>
            </button>
          )}
        </div>
      </section>

      {/* Account Name & Password (Live Citizen Only) */}
      {isLiveCitizen && backendUser && (
        <section className="surface-panel" style={{ padding: '20px', display: 'grid', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <KeyRound size={18} aria-hidden="true" />
            <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: 0 }}>
              Account Settings (
              <a
                href={`mailto:${backendUser.email}`}
                style={{ color: 'var(--neel)', textDecoration: 'underline' }}
              >
                {backendUser.email}
              </a>
              )
            </h2>
          </div>

          {accountMsg && <div role="status" className="badge badge-sage">{accountMsg}</div>}
          {accountErr && <div role="alert" className="badge badge-danger">{accountErr}</div>}

          <form onSubmit={handleRenameSubmit} style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'flex-end' }}>
            <div style={{ flex: '1 1 220px' }}>
              <label htmlFor="acc-name-input" className="field-label" style={{ display: 'block', marginBottom: '4px' }}>
                Display name
              </label>
              <input
                id="acc-name-input"
                type="text"
                className="field-input"
                style={{ width: '100%' }}
                value={displayNameDraft}
                onChange={(e) => setDisplayNameDraft(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn btn-secondary">Save name</button>
          </form>

          <form onSubmit={handlePasswordSubmit} style={{ display: 'grid', gap: '10px', maxWidth: '420px' }}>
            <div className="field-group" style={{ marginBottom: 0 }}>
              <label htmlFor="cur-pw-input" className="field-label">Current password</label>
              <input
                id="cur-pw-input"
                type="password"
                autoComplete="current-password"
                className="field-input"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div className="field-group" style={{ marginBottom: 0 }}>
              <label htmlFor="new-pw-input" className="field-label">New password (12–128 chars)</label>
              <input
                id="new-pw-input"
                type="password"
                autoComplete="new-password"
                className="field-input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn btn-secondary" style={{ width: 'fit-content' }}>
              Change password (signs out all sessions)
            </button>
          </form>
        </section>
      )}

      {/* Notification Preferences (Live Citizen Only; hides switch when canDisable === false) */}
      {isLiveCitizen && notifPrefs.length > 0 && (
        <section className="surface-panel" style={{ padding: '20px', display: 'grid', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Bell size={18} aria-hidden="true" />
            <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: 0 }}>
              Notification Preferences
            </h2>
          </div>
          {prefsMsg && <div role="status" className="badge badge-sage">{prefsMsg}</div>}
          <div style={{ display: 'grid', gap: '8px' }}>
            {notifPrefs.map((pref) => (
              <div key={pref.type} className="compact-scheme-row" style={{ padding: '10px 14px' }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{pref.type.replace(/_/g, ' ')}</div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                    {pref.description}
                  </div>
                </div>
                {pref.canDisable ? (
                  <button
                    type="button"
                    className={pref.enabled ? 'btn btn-secondary' : 'btn btn-ghost'}
                    style={{ minHeight: '36px' }}
                    aria-pressed={pref.enabled}
                    onClick={() => void handleToggleNotifType(pref.type)}
                  >
                    {pref.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                ) : (
                  <span className="badge badge-neutral">Always on</span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* What we store + Export + Hold/Keyboard Delete */}
      <section className="surface-panel" style={{ padding: '20px', display: 'grid', gap: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Shield size={18} aria-hidden="true" />
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: 0 }}>
            {t(lang, 'settingsWhatWeStoreTitle')}
          </h2>
        </div>
        <p className="readable-copy" style={{ fontSize: '0.94rem', color: 'var(--ink-secondary)', marginBottom: 0 }}>
          {isLiveCitizen
            ? 'Your profile facts are encrypted on the FairShare backend, and your access token stays strictly in memory. You can erase all citizen profile, family, document, and notification data below while keeping your login account.'
            : t(lang, 'settingsWhatWeStoreBody')}
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
          <button type="button" className="btn btn-secondary" onClick={handleExport}>
            <Download size={16} aria-hidden="true" />
            <span>{t(lang, 'settingsExportBtn')}</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            style={{
              borderColor: 'var(--error)',
              color: 'var(--error)',
              background: `linear-gradient(90deg, var(--bg-danger-tint) ${holdProgress}%, transparent ${holdProgress}%)`,
            }}
            onPointerDown={startHold}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
          >
            <Trash2 size={16} aria-hidden="true" />
            <span>{t(lang, 'settingsDeleteBtn')}</span>
          </button>

          <button
            type="button"
            className="btn btn-ghost"
            style={{ color: 'var(--error)' }}
            onClick={() => void triggerDelete()}
          >
            {t(lang, 'settingsDeleteKeyboardBtn')}
          </button>
        </div>

        {deletedBanner && (
          <div role="status" className="badge badge-sage" style={{ padding: '8px 12px' }}>
            {t(lang, 'settingsDeletedNotice')}
          </div>
        )}
      </section>

      {/* About Data & Source Diagnostics */}
      <section className="surface-panel" style={{ padding: '20px', display: 'grid', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Database size={18} aria-hidden="true" />
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: 0 }}>
            {lang === 'hi'
              ? 'डेटा स्रोत एवं प्रणाली विवरण'
              : lang === 'pa'
                ? 'ਡਾਟਾ ਸਰੋਤ ਅਤੇ ਸਿਸਟਮ ਵੇਰਵਾ'
                : 'About data & source policy'}
          </h2>
        </div>
        <dl style={{ margin: 0, display: 'grid', gap: '10px', fontSize: '0.92rem' }}>
          <div>
            <dt style={{ fontWeight: 600, color: 'var(--ink-secondary)' }}>Official domain allowlist</dt>
            <dd style={{ margin: '2px 0 0' }}>HTTPS `.gov.in` and `.nic.in` portals only</dd>
          </div>
          {backendMeta && (
            <>
              <div>
                <dt style={{ fontWeight: 600, color: 'var(--ink-secondary)' }}>Backend billing provider</dt>
                <dd style={{ margin: '2px 0 0' }}>
                  {backendMeta.billing.provider} ({backendMeta.billing.sandbox ? 'Sandbox simulation enabled' : 'Production'}) · {backendMeta.billing.currency}
                </dd>
              </div>
              <div>
                <dt style={{ fontWeight: 600, color: 'var(--ink-secondary)' }}>AI &amp; translation integrations</dt>
                <dd style={{ margin: '2px 0 0' }}>
                  AI explanations: {backendMeta.integrations.ai ? 'Enabled' : 'Disabled (verified templates active)'}
                  {backendMeta.integrations.translation
                    ? ` · Translation: ${backendMeta.integrations.translation.map((tr) => `${tr.name} (${tr.available ? 'ready' : 'unavailable'})`).join(', ')}`
                    : ''}
                </dd>
              </div>
            </>
          )}
          {meta && (
            <>
              <div>
                <dt style={{ fontWeight: 600, color: 'var(--ink-secondary)' }}>Verified schemes in catalogue</dt>
                <dd style={{ margin: '2px 0 0' }}>{meta.totalVerifiedSchemes} schemes</dd>
              </div>
              <div>
                <dt style={{ fontWeight: 600, color: 'var(--ink-secondary)' }}>Last catalogue sync</dt>
                <dd style={{ margin: '2px 0 0' }}>{meta.lastSyncIso.slice(0, 10)}</dd>
              </div>
            </>
          )}
        </dl>
      </section>
    </div>
  );
}
