import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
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
  onAttemptBackendRegister?: (name: string, email: string, password: string) => Promise<void>;
  onBrowsePublicTools?: () => void;
  backendReachable?: boolean | null;
  authError: string | null;
  authFieldErrors?: Record<string, string>;
  isSubmitting: boolean;
}

export function SignInScreen({
  lang,
  onChangeLang,
  onChangeMode,
  onStartDemoSession,
  onAttemptBackendSignIn,
  onAttemptBackendRegister,
  onBrowsePublicTools,
  backendReachable = null,
  authError,
  authFieldErrors = {},
  isSubmitting,
}: SignInScreenProps) {
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [passcode, setPasscode] = useState('');

  const shouldReduceMotion = useReducedMotion();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (authTab === 'register' && onAttemptBackendRegister) {
      void onAttemptBackendRegister(fullName.trim(), identifier.trim(), passcode);
    } else {
      void onAttemptBackendSignIn(identifier.trim(), passcode);
    }
  };

  const pick = (en: string, hi: string, pa: string) => (lang === 'hi' ? hi : lang === 'pa' ? pa : en);

  const steps = [
    {
      title: pick('Tell us about your household', 'अपने परिवार के बारे में बताइए', 'ਆਪਣੇ ਪਰਿਵਾਰ ਬਾਰੇ ਦੱਸੋ'),
      detail: pick(
        'Age, income, occupation and where you live.',
        'उम्र, आय, काम और आप कहाँ रहते हैं।',
        'ਉਮਰ, ਆਮਦਨ, ਕੰਮ ਅਤੇ ਤੁਸੀਂ ਕਿੱਥੇ ਰਹਿੰਦੇ ਹੋ।'
      ),
    },
    {
      title: pick('We check the official rules', 'हम आधिकारिक नियम जाँचते हैं', 'ਅਸੀਂ ਅਧਿਕਾਰਤ ਨਿਯਮ ਜਾਂਚਦੇ ਹਾਂ'),
      detail: pick(
        "Each scheme's published conditions are checked one by one. AI does not decide who qualifies.",
        'हर योजना की प्रकाशित शर्तें एक-एक करके जाँची जाती हैं। कौन पात्र है, यह AI तय नहीं करता।',
        'ਹਰ ਯੋਜਨਾ ਦੀਆਂ ਪ੍ਰਕਾਸ਼ਿਤ ਸ਼ਰਤਾਂ ਇੱਕ-ਇੱਕ ਕਰਕੇ ਜਾਂਚੀਆਂ ਜਾਂਦੀਆਂ ਹਨ। ਕੌਣ ਯੋਗ ਹੈ, ਇਹ AI ਤੈਅ ਨਹੀਂ ਕਰਦਾ।'
      ),
    },
    {
      title: pick('You get a list and a checklist', 'आपको सूची और दस्तावेज़ों की जाँच-सूची मिलती है', 'ਤੁਹਾਨੂੰ ਸੂਚੀ ਅਤੇ ਦਸਤਾਵੇਜ਼ਾਂ ਦੀ ਜਾਂਚ-ਸੂਚੀ ਮਿਲਦੀ ਹੈ'),
      detail: pick(
        'The schemes you match, the documents to prepare and where to apply, each linked to its government page.',
        'मेल खाने वाली योजनाएँ, तैयार करने वाले दस्तावेज़ और आवेदन कहाँ करें, हर एक उसके सरकारी पेज से जुड़ा।',
        'ਮੇਲ ਖਾਂਦੀਆਂ ਯੋਜਨਾਵਾਂ, ਤਿਆਰ ਕਰਨ ਵਾਲੇ ਦਸਤਾਵੇਜ਼ ਅਤੇ ਅਰਜ਼ੀ ਕਿੱਥੇ ਦੇਣੀ ਹੈ, ਹਰ ਇੱਕ ਉਸਦੇ ਸਰਕਾਰੀ ਪੰਨੇ ਨਾਲ ਜੁੜਿਆ।'
      ),
    },
  ];

  const ease = [0.2, 0.8, 0.2, 1] as const;

  return (
    <div className="signin">
      {/* The one orchestrated moment: the tricolour draws in once */}
      <motion.div
        className="tricolour"
        aria-hidden="true"
        initial={shouldReduceMotion ? false : { scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.25, ease }}
      >
        <span />
        <span />
        <span />
      </motion.div>

      <header className="signin-bar">
        <div className="signin-bar-inner">
          <BrandMark lang={lang} showTagline />
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span className="visually-hidden" id="signin-lang-label">
              {t(lang, 'chooseLanguageLabel')}
            </span>
            <div className="lang-toggle" role="group" aria-labelledby="signin-lang-label">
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
        </div>
      </header>

      <motion.main
        className="signin-main"
        initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.2, delay: shouldReduceMotion ? 0 : 0.05, ease }}
      >
        {/* Left: what this is */}
        <div>
          <h1 className="page-heading" style={{ marginBottom: '16px', maxWidth: '18ch' }}>
            {t(lang, 'signInHeading')}
          </h1>
          <p className="signin-lede">{t(lang, 'signInSubheading')}</p>

          <h2 className="signin-steps-title">{pick('How it works', 'यह कैसे काम करता है', 'ਇਹ ਕਿਵੇਂ ਕੰਮ ਕਰਦਾ ਹੈ')}</h2>
          <ol className="signin-steps">
            {steps.map((s) => (
              <li key={s.title}>
                <strong>{s.title}</strong>
                <p>{s.detail}</p>
              </li>
            ))}
          </ol>
        </div>

        {/* Right: start */}
        <div className="signin-panel">
          <section aria-labelledby="demo-session-heading">
            <h2 id="demo-session-heading" style={{ fontSize: '1.15rem', marginBottom: '6px' }}>
              {t(lang, 'modeDemo')}
            </h2>
            <p style={{ fontSize: '0.94rem', color: 'var(--ink-secondary)', marginBottom: '16px' }}>
              {t(lang, 'demoSessionNote')}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', minHeight: '52px', fontSize: '1.02rem' }}
              onClick={() => {
                onChangeMode('demo');
                onStartDemoSession();
              }}
            >
              <span>{t(lang, 'demoSessionButton')}</span>
              <ArrowRight size={18} className="btn-arrow-glide" aria-hidden="true" />
            </button>
          </section>

          <div className="signin-divider" aria-hidden="true">
            {lang === 'hi' ? 'या' : lang === 'pa' ? 'ਜਾਂ' : 'or'}
          </div>

          <section aria-labelledby="backend-auth-heading">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.5rem',
                flexWrap: 'wrap',
                marginBottom: '6px',
              }}
            >
              <h2 id="backend-auth-heading" style={{ fontSize: '1.15rem', marginBottom: 0 }}>
                {t(lang, 'signInBackendTitle')}
              </h2>
              {onAttemptBackendRegister && (
                <div className="lang-toggle" role="tablist" aria-label="Authentication mode">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authTab === 'login'}
                    aria-pressed={authTab === 'login'}
                    style={{ minHeight: '32px', padding: '0.2rem 0.65rem', fontSize: '0.86rem' }}
                    onClick={() => setAuthTab('login')}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authTab === 'register'}
                    aria-pressed={authTab === 'register'}
                    style={{ minHeight: '32px', padding: '0.2rem 0.65rem', fontSize: '0.86rem' }}
                    onClick={() => setAuthTab('register')}
                  >
                    Create account
                  </button>
                </div>
              )}
            </div>
            <p
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
                fontSize: '0.9rem',
                color: backendReachable === false ? 'var(--needs-info)' : 'var(--ink-muted)',
                marginBottom: '16px',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '999px',
                  marginTop: '0.5em',
                  flexShrink: 0,
                  background:
                    backendReachable === true
                      ? 'var(--eligible)'
                      : backendReachable === false
                        ? 'var(--needs-info)'
                        : 'var(--border-strong)',
                }}
              />
              <span>
                {backendReachable === true
                  ? authTab === 'register'
                    ? 'Create an account with FairShare backend (password must be 12–128 characters).'
                    : 'FairShare backend is online. Sign in to load your live matches, documents, and plan.'
                  : backendReachable === false
                    ? 'FairShare backend server is not reachable right now. Start the backend server or use Demo Mode above.'
                    : t(lang, 'signInBackendUnavailableNote')}
              </span>
            </p>
            <form onSubmit={handleSubmit}>
              {authTab === 'register' && (
                <div className="field-group" style={{ marginBottom: '0.9rem' }}>
                  <label htmlFor="auth-name" className="field-label">
                    Full name
                  </label>
                  <input
                    id="auth-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    className="field-input"
                    placeholder="Asha Devi"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                  {authFieldErrors.name && (
                    <span role="alert" className="field-error">{authFieldErrors.name}</span>
                  )}
                </div>
              )}
              <div className="field-group" style={{ marginBottom: '0.9rem' }}>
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
                {authFieldErrors.email && (
                  <span role="alert" className="field-error">{authFieldErrors.email}</span>
                )}
              </div>
              <div className="field-group" style={{ marginBottom: '1.1rem' }}>
                <label htmlFor="auth-passcode" className="field-label">
                  {t(lang, 'signInPasswordLabel')}
                </label>
                <input
                  id="auth-passcode"
                  name="passcode"
                  type="password"
                  autoComplete={authTab === 'register' ? 'new-password' : 'current-password'}
                  className="field-input"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  required
                />
                {authFieldErrors.password && (
                  <span role="alert" className="field-error">{authFieldErrors.password}</span>
                )}
              </div>
              {authError && (
                <div
                  role="alert"
                  className="badge badge-danger"
                  style={{ display: 'block', marginBottom: '0.9rem', padding: '0.6rem 0.75rem' }}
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
                {isSubmitting
                  ? '...'
                  : authTab === 'register'
                    ? 'Create account via backend'
                    : t(lang, 'signInSubmit')}
              </button>
            </form>

            {onBrowsePublicTools && (
              <button
                type="button"
                className="btn-quiet-link"
                style={{ marginTop: '0.75rem', width: '100%', justifyContent: 'center', textAlign: 'center' }}
                onClick={onBrowsePublicTools}
              >
                Browse schemes, scam check and pricing without signing in
              </button>
            )}
          </section>
        </div>
      </motion.main>
    </div>
  );
}
