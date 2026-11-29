import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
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
  const [showPasscode, setShowPasscode] = useState(false);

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

        {/* Right: Sign in & Demo preview */}
        <div className="signin-panel">
          <section aria-labelledby="backend-auth-heading">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.5rem',
                flexWrap: 'wrap',
                marginBottom: '12px',
              }}
            >
              <h2 id="backend-auth-heading" style={{ fontSize: '1.22rem', marginBottom: 0 }}>
                {t(lang, 'signInBackendTitle')}
              </h2>
              {backendReachable !== null && (
                <span className={backendReachable ? 'badge badge-sage' : 'badge badge-neutral'} style={{ fontSize: '0.76rem' }}>
                  <span
                    aria-hidden="true"
                    style={{
                      width: '7px',
                      height: '7px',
                      borderRadius: '999px',
                      background: backendReachable ? 'var(--eligible)' : 'var(--ink-muted)',
                    }}
                  />
                  <span>{backendReachable ? 'Live server connected' : 'Server offline'}</span>
                </span>
              )}
            </div>

            {onAttemptBackendRegister && (
              <div
                className="lang-toggle signin-auth-tabs"
                role="tablist"
                aria-label="Authentication mode"
                style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr', marginBottom: '12px' }}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={authTab === 'login'}
                  aria-pressed={authTab === 'login'}
                  onClick={() => setAuthTab('login')}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authTab === 'register'}
                  aria-pressed={authTab === 'register'}
                  onClick={() => setAuthTab('register')}
                >
                  Create account
                </button>
              </div>
            )}

            <p
              style={{
                fontSize: '0.88rem',
                color: 'var(--ink-secondary)',
                marginBottom: '16px',
                lineHeight: 1.45,
              }}
            >
              {backendReachable === true
                ? authTab === 'register'
                  ? 'Create a citizen account with FairShare to save your profile, documents, and plan.'
                  : 'Sign in with your email or mobile identifier to load your live matches and documents.'
                : backendReachable === false
                  ? 'FairShare backend server is not reachable right now. Start the backend server or use Demo Mode below.'
                  : t(lang, 'signInBackendUnavailableNote')}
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
                <div className="password-input-wrap">
                  <input
                    id="auth-passcode"
                    name="passcode"
                    type={showPasscode ? 'text' : 'password'}
                    autoComplete={authTab === 'register' ? 'new-password' : 'current-password'}
                    className="field-input"
                    style={{ paddingRight: '44px' }}
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    aria-label={showPasscode ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPasscode((prev) => !prev)}
                  >
                    {showPasscode ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                  </button>
                </div>
                {authTab === 'register' && (
                  <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                    Passcode must be 12–128 characters.
                  </span>
                )}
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
                className="btn btn-primary"
                style={{ width: '100%', minHeight: '48px', fontSize: '1rem' }}
                disabled={isSubmitting}
              >
                <span>
                  {isSubmitting
                    ? '...'
                    : authTab === 'register'
                      ? 'Create account via backend'
                      : t(lang, 'signInSubmit')}
                </span>
                {!isSubmitting && <ArrowRight size={17} className="btn-arrow-glide" aria-hidden="true" />}
              </button>
            </form>
          </section>

          <div className="signin-divider" aria-hidden="true">
            {lang === 'hi' ? 'या' : lang === 'pa' ? 'ਜਾਂ' : 'or'}
          </div>

          <section aria-labelledby="demo-session-heading" className="signin-demo-box">
            <h2 id="demo-session-heading" style={{ fontSize: '1.05rem', marginBottom: '4px' }}>
              {t(lang, 'modeDemo')}
            </h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginBottom: '12px' }}>
              {t(lang, 'demoSessionNote')}
            </p>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ width: '100%', minHeight: '44px' }}
              onClick={() => {
                onChangeMode('demo');
                onStartDemoSession();
              }}
            >
              <span>{t(lang, 'demoSessionButton')}</span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </section>

          {onBrowsePublicTools && (
            <button
              type="button"
              className="btn-quiet-link"
              style={{ marginTop: '0.9rem', width: '100%', justifyContent: 'center', textAlign: 'center' }}
              onClick={onBrowsePublicTools}
            >
              Browse schemes, scam check and pricing without signing in
            </button>
          )}
        </div>
      </motion.main>
    </div>
  );
}
