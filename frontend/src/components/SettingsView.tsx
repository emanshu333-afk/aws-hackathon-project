import { useRef, useState } from 'react';
import { Download, HelpCircle, Shield, Trash2 } from 'lucide-react';
import type { CitizenProfile, Language, TextScale } from '../types/yojana';
import { t } from '../i18n/translations';

interface SettingsViewProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  textScale: TextScale;
  onChangeTextScale: (scale: TextScale) => void;
  activeProfile: CitizenProfile;
  readyDocIds: Set<string>;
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
    <div style={{ maxWidth: '780px', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <header>
        <h1 className="editorial-heading" style={{ fontSize: '1.75rem', marginBottom: '0.3rem' }}>
          {t(lang, 'settingsHeading')}
        </h1>
      </header>

      {/* Language & Text Size */}
      <section className="folded-sheet" style={{ padding: '1.25rem', display: 'grid', gap: '1.1rem' }}>
        <div>
          <div className="field-label" style={{ marginBottom: '0.45rem' }}>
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
          <div className="field-label" style={{ marginBottom: '0.45rem' }}>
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
            {t(lang, 'replayTour')}
          </button>
        </div>
      </section>

      {/* What we store + Export + Hold/Keyboard Delete */}
      <section className="folded-sheet" style={{ padding: '1.25rem', display: 'grid', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Shield size={18} aria-hidden="true" />
          <h2 style={{ fontSize: '1.08rem', marginBottom: 0 }}>
            {t(lang, 'settingsWhatWeStoreTitle')}
          </h2>
        </div>
        <p style={{ fontSize: '0.94rem', color: 'var(--ink-secondary)', marginBottom: 0 }}>
          {t(lang, 'settingsWhatWeStoreBody')}
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
          <button type="button" className="btn btn-secondary" onClick={handleExport}>
            <Download size={16} aria-hidden="true" />
            {t(lang, 'settingsExportBtn')}
          </button>

          {/* Hold-to-confirm button + accessible keyboard alternative */}
          <button
            type="button"
            className="btn btn-ghost"
            style={{
              borderColor: 'var(--error)',
              color: 'var(--ink-danger)',
              background: `linear-gradient(90deg, var(--bg-danger-tint) ${holdProgress}%, transparent ${holdProgress}%)`,
            }}
            onPointerDown={startHold}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
          >
            <Trash2 size={16} aria-hidden="true" />
            {t(lang, 'settingsDeleteBtn')}
          </button>

          <button
            type="button"
            className="btn btn-ghost"
            style={{ borderColor: 'var(--error)', color: 'var(--ink-danger)' }}
            onClick={() => {
              onDeleteSessionData();
              setDeletedBanner(true);
            }}
          >
            {t(lang, 'settingsDeleteKeyboardBtn')}
          </button>
        </div>

        {deletedBanner && (
          <div role="status" className="badge badge-sage" style={{ padding: '0.55rem 0.75rem' }}>
            {t(lang, 'settingsDeletedNotice')}
          </div>
        )}
      </section>
    </div>
  );
}
