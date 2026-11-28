import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import type { DataMode, Language } from '../types/yojana';
import { t } from '../i18n/translations';
import { BrandMark } from './BrandMark';

interface SignInScreenProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  mode: DataMode;
  onChangeMode: (mode: DataMode) => void;
  onStartDemoSession: () => void;
  onAttemptBackendSignIn: (identifier: string, passcode: string) => Promise<void>;
  authError: string | null;
  isSubmitting: boolean;
}

export function SignInScreen({
  lang,
  onChangeLang,
  onChangeMode,
  onStartDemoSession,
  onAttemptBackendSignIn,
  authError,
  isSubmitting,
}: SignInScreenProps) {
  const [identifier, setIdentifier] = useState('');
  const [passcode, setPasscode] = useState('');
  const shouldReduceMotion = useReducedMotion();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void onAttemptBackendSignIn(identifier, passcode);
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--bg-canvas)',
        padding: 'clamp(1.25rem, 4vw, 3rem) 1rem',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <motion.main
        initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.35, ease: 'easeOut' }}
        style={{ width: '100%', maxWidth: '840px' }}
      >
        {/* Header Bar with Language Choice BEFORE Tour */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            marginBottom: '1.75rem',
          }}
        >
          <BrandMark lang={lang} animated showTagline />
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span className="visually-hidden" id="signin-lang-label">
              {t(lang, 'chooseLanguageLabel')}
            </span>
            <div
              className="lang-toggle"
              role="group"
              aria-labelledby="signin-lang-label"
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
        </div>

        {/* Booklet Cover + Auth Options */}
        <div
          className="folded-sheet folded-sheet--accent"
          style={{ padding: 'clamp(1.35rem, 3.5vw, 2.4rem)' }}
        >
          <p className="eyebrow" style={{ marginBottom: '0.5rem' }}>
            FairShare · {t(lang, 'brandTagline')}
          </p>
          <h1
            className="editorial-heading"
            style={{
              fontSize: 'clamp(1.65rem, 3.4vw, 2.35rem)',
              marginBottom: '0.75rem',
            }}
          >
            {t(lang, 'signInHeading')}
          </h1>
          <p
            style={{
              fontSize: '1.03rem',
              color: 'var(--ink-secondary)',
              maxWidth: '62ch',
              marginBottom: '1.75rem',
            }}
          >
            {t(lang, 'signInSubheading')}
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: '1.5rem',
              alignItems: 'start',
            }}
          >
            {/* Explicitly Labelled Demo Citizen Session */}
            <section
              aria-labelledby="demo-session-heading"
              style={{
                background: 'var(--bg-sage)',
                border: '1px solid var(--border-strong)',
                borderRadius: 'var(--radius-md)',
                padding: '1.25rem',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  marginBottom: '0.55rem',
                }}
              >
                <ShieldCheck size={20} aria-hidden="true" />
                <h2
                  id="demo-session-heading"
                  style={{ fontSize: '1.05rem', marginBottom: 0 }}
                >
                  {t(lang, 'modeDemo')}
                </h2>
              </div>
              <p
                style={{
                  fontSize: '0.92rem',
                  color: 'var(--ink-secondary)',
                  marginBottom: '1.1rem',
                }}
              >
                {t(lang, 'demoSessionNote')}
              </p>
              <button
                type="button"
                className="btn btn-primary"
                style={{ width: '100%' }}
                onClick={() => {
                  onChangeMode('demo');
                  onStartDemoSession();
                }}
              >
                {t(lang, 'demoSessionButton')}
                <ArrowRight size={17} aria-hidden="true" />
              </button>
            </section>

            {/* Real Backend Authentication Form */}
            <section
              aria-labelledby="backend-auth-heading"
              style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-rule)',
                borderRadius: 'var(--radius-md)',
                padding: '1.25rem',
              }}
            >
              <h2
                id="backend-auth-heading"
                style={{ fontSize: '1.05rem', marginBottom: '0.4rem' }}
              >
                {t(lang, 'signInBackendTitle')}
              </h2>
              <p
                style={{
                  fontSize: '0.86rem',
                  color: 'var(--ink-muted)',
                  marginBottom: '0.9rem',
                }}
              >
                {t(lang, 'signInBackendUnavailableNote')}
              </p>
              <form onSubmit={handleSubmit}>
                <div className="field-group" style={{ marginBottom: '0.85rem' }}>
                  <label htmlFor="auth-identifier" className="field-label">
                    {t(lang, 'signInEmailLabel')}
                  </label>
                  <input
                    id="auth-identifier"
                    name="identifier"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="field-input"
                    placeholder={t(lang, 'signInEmailPlaceholder')}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    required
                  />
                </div>
                <div className="field-group" style={{ marginBottom: '0.95rem' }}>
                  <label htmlFor="auth-passcode" className="field-label">
                    {t(lang, 'signInPasswordLabel')}
                  </label>
                  <input
                    id="auth-passcode"
                    name="passcode"
                    type="password"
                    autoComplete="current-password"
                    className="field-input"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    required
                  />
                </div>
                {authError && (
                  <div
                    role="alert"
                    className="badge badge-danger"
                    style={{
                      display: 'block',
                      marginBottom: '0.85rem',
                      padding: '0.55rem 0.7rem',
                    }}
                  >
                    {authError}
                  </div>
                )}
                <button
                  type="submit"
                  className="btn btn-secondary"
                  style={{ width: '100%' }}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? '...' : t(lang, 'signInSubmit')}
                </button>
              </form>
            </section>
          </div>
        </div>
      </motion.main>
    </div>
  );
}
