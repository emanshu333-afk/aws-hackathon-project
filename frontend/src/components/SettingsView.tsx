import { useRef, useState } from 'react';
import { Database, Download, HelpCircle, Shield, Trash2 } from 'lucide-react';
import type { CitizenProfile, Language, SystemMeta, TextScale } from '../types/yojana';
import { t } from '../i18n/translations';

interface SettingsViewProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  textScale: TextScale;
  onChangeTextScale: (scale: TextScale) => void;
  activeProfile: CitizenProfile;
  readyDocIds: Set<string>;
  meta?: SystemMeta;
  onReplayTour: (triggerEl: HTMLElement | null) => void;
  onDeleteSessionData: () => void;
}

export function SettingsView({
  lang,
  onChangeLang,
  textScale,
  onChangeTextScale,
  activeProfile,
  readyDocIds,
  meta,
  onReplayTour,
  onDeleteSessionData,
}: SettingsViewProps) {
  const [holdProgress, setHoldProgress] = useState(0);
  const [deletedBanner, setDeletedBanner] = useState(false);
  const intervalRef = useRef<number | null>(null);

  const startHold = () => {
    if (intervalRef.current) return;
    const startedAt = Date.now();
    intervalRef.current = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - startedAt) / 1500) * 100);
      setHoldProgress(pct);
      if (pct >= 100) {
        stopHold();
        onDeleteSessionData();
        setDeletedBanner(true);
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

        <div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={(e) => onReplayTour(e.currentTarget)}
          >
            <HelpCircle size={17} aria-hidden="true" />
            <span>{t(lang, 'replayTour')}</span>
          </button>
        </div>
      </section>

      {/* What we store + Export + Hold/Keyboard Delete */}
      <section className="surface-panel" style={{ padding: '20px', display: 'grid', gap: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Shield size={18} aria-hidden="true" />
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: 0 }}>
            {t(lang, 'settingsWhatWeStoreTitle')}
          </h2>
        </div>
        <p className="readable-copy" style={{ fontSize: '0.94rem', color: 'var(--ink-secondary)', marginBottom: 0 }}>
          {t(lang, 'settingsWhatWeStoreBody')}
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
            onClick={() => {
              onDeleteSessionData();
              setDeletedBanner(true);
            }}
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

      {/* About Data & Source Diagnostics (Moved off citizen homepage footer) */}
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
