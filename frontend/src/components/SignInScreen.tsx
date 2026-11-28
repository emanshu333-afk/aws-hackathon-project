import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  FileCheck2,
  GitMerge,
  Globe,
  ShieldCheck,
} from 'lucide-react';
import type { DataMode, Language } from '../types/yojana';
import { t } from '../i18n/translations';
import { BrandMark } from './BrandMark';
import { EligibilityStamp } from './FairShareMotifs';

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
  const [activePillar, setActivePillar] = useState<'rules' | 'stacking' | 'citations'>('rules');
  const shouldReduceMotion = useReducedMotion();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (authTab === 'register' && onAttemptBackendRegister) {
      void onAttemptBackendRegister(fullName.trim(), identifier.trim(), passcode);
    } else {
      void onAttemptBackendSignIn(identifier.trim(), passcode);
    }
  };

  const pillars: Array<{
    id: 'rules' | 'stacking' | 'citations';
    label: string;
    title: string;
    detail: string;
    proofTag: string;
  }> = [
    {
      id: 'rules',
      label:
        lang === 'hi'
          ? '1. नियम इंजन'
          : lang === 'pa'
            ? '1. ਨਿਯਮ ਇੰਜਣ'
            : '1. Deterministic Engine',
      title:
        lang === 'hi'
          ? 'AI पात्रता तय नहीं करता — संरचित नियम तय करते हैं'
          : lang === 'pa'
            ? 'AI ਯੋਗਤਾ ਤੈਅ ਨਹੀਂ ਕਰਦਾ — ਨਿਯਮ ਇੰਜਣ ਕਰਦਾ ਹੈ'
            : 'Rules decide eligibility. AI only explains.',
      detail:
        lang === 'hi'
          ? 'प्रत्येक आयु, आय व अंक सीमा .gov.in परिपत्र से सटीक रूप से जाँची जाती है; अपात्र योजनाएँ अनुशंसा में नहीं आतीं।'
          : lang === 'pa'
            ? 'ਹਰ ਉਮਰ, ਆਮਦਨ ਤੇ ਅੰਕ ਸ਼ਰਤ .gov.in ਸਰੋਤ ਤੋਂ ਜਾਂਚੀ ਜਾਂਦੀ ਹੈ; ਅਯੋਗ ਯੋਜਨਾਵਾਂ ਸਿਫ਼ਾਰਸ਼ ਵਿੱਚ ਨਹੀਂ ਆਉਂਦੀਆਂ।'
            : 'Every age, income, and percentile threshold evaluates deterministically against reviewed .gov.in rules. Ineligible schemes never clutter your feed.',
      proofTag: 'annualFamilyIncomeInr <= 450000',
    },
    {
      id: 'stacking',
      label:
        lang === 'hi'
          ? '2. सह-पात्रता व दस्तावेज़'
          : lang === 'pa'
            ? '2. ਸਹਿ-ਯੋਗਤਾ ਤੇ ਦਸਤਾਵੇਜ਼'
            : '2. Stacking & Doc Path',
      title:
        lang === 'hi'
          ? 'वर्तमान योजनाओं के साथ नई योजना की संगतता जाँचें'
          : lang === 'pa'
            ? 'ਮੌਜੂਦਾ ਯੋਜਨਾਵਾਂ ਨਾਲ ਨਵੀਂ ਯੋਜਨਾ ਦੀ ਅਨੁਕੂਲਤਾ'
            : 'Know what stacks + how to get missing proofs.',
      detail:
        lang === 'hi'
          ? 'बताता है कि आपकी वर्तमान छात्रवृत्ति के साथ दूसरी योजना मान्य है या नहीं, और छूटे हुए प्रमाणपत्र कहाँ से बनवाएँ।'
          : lang === 'pa'
            ? 'ਦੱਸਦਾ ਹੈ ਕਿ ਤੁਹਾਡੇ ਮੌਜੂਦਾ ਵਜ਼ੀਫ਼ੇ ਨਾਲ ਦੂਜੀ ਯੋਜਨਾ ਮਿਲ ਸਕਦੀ ਹੈ ਜਾਂ ਨਹੀਂ, ਅਤੇ ਗੁੰਮ ਦਸਤਾਵੇਜ਼ ਕਿੱਥੋਂ ਬਣਵਾਉਣੇ ਹਨ।'
            : 'Maps your active vs applied-for benefits to prevent false exclusions, and guides you office-by-office to obtain missing certificates.',
      proofTag: 'existingBenefitCompatibility: allowed | prohibited',
    },
    {
      id: 'citations',
      label:
        lang === 'hi'
          ? '3. उद्धरण या मौन'
          : lang === 'pa'
            ? '3. ਹਵਾਲਾ ਜਾਂ ਚੁੱਪ'
            : '3. Citations or Silence',
      title:
        lang === 'hi'
          ? 'हर उत्तर में .gov.in लिंक — वरना स्पष्ट "स्रोत में नहीं मिला"'
          : lang === 'pa'
            ? 'ਹਰ ਜਵਾਬ ਵਿੱਚ .gov.in ਲਿੰਕ — ਨਹੀਂ ਤਾਂ "ਸਰੋਤ ਵਿੱਚ ਨਹੀਂ ਮਿਲਿਆ"'
            : 'Every Saathi answer links to .gov.in or stays silent.',
      detail:
        lang === 'hi'
          ? 'मूल सरकारी वाक्य अक्षरशः सुरक्षित रहते हैं, और लाइव ताज़गी जाँच पोर्टल अपडेट होते ही सतर्क करती है।'
          : lang === 'pa'
            ? 'ਅਸਲ ਸਰਕਾਰੀ ਵਾਕ ਇੰਨ-ਬਿੰਨ ਸੁਰੱਖਿਅਤ ਰਹਿੰਦੇ ਹਨ, ਅਤੇ ਲਾਈਵ ਤਾਜ਼ਗੀ ਜਾਂਚ ਪੋਰਟਲ ਅੱਪਡੇਟ ਤੇ ਸੁਚੇਤ ਕਰਦੀ ਹੈ।'
            : 'Preserves verbatim official sentences alongside live .gov.in page freshness comparison—zero hallucinated advice.',
      proofTag: 'domainAllowlist: *.gov.in | *.nic.in',
    },
  ];

  const activePillarObj = pillars.find((p) => p.id === activePillar) ?? pillars[0];

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--bg-canvas)',
        padding: 'clamp(1.25rem, 4vw, 2.5rem) clamp(1rem, 3vw, 2rem)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <motion.main
        initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.4, ease: [0.22, 1, 0.36, 1] }}
        style={{ width: '100%', maxWidth: '1140px' }}
      >
        {/* Top Bar with Language Selector BEFORE onboarding */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            marginBottom: '2.25rem',
          }}
        >
          <BrandMark lang={lang} animated showTagline />
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <Globe size={16} aria-hidden="true" color="var(--ink-secondary)" />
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

        {/* Asymmetrical Editorial Showcase + Sign-In Folded Sheet */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: '2rem',
            alignItems: 'start',
          }}
        >
          {/* Left: Kinetic Hero + Live Proof Specimen + 3-Pillar Architecture */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.8rem', flexWrap: 'wrap' }}>
                <span className="badge badge-sage">
                  <ShieldCheck size={12} aria-hidden="true" />
                  .gov.in &amp; .nic.in Verified Catalogue
                </span>
                <span className="badge badge-neutral">EN · हिन्दी · ਪੰਜਾਬੀ</span>
              </div>

              <h1
                className="page-heading"
                style={{
                  marginBottom: '0.85rem',
                }}
              >
                {t(lang, 'signInHeading')}
              </h1>

              <p
                style={{
                  fontSize: '1.05rem',
                  color: 'var(--ink-secondary)',
                  maxWidth: '54ch',
                  marginBottom: 0,
                }}
              >
                {t(lang, 'signInSubheading')}
              </p>
            </div>

            {/* Live Deterministic Proof Specimen Card */}
            <div
              className="featured-match-card"
              style={{
                padding: '20px 22px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span className="eyebrow">Live Rule Proof Specimen · PM-USP CSSS</span>
                <EligibilityStamp lang={lang} verdict="eligible" animateKey={lang} />
              </div>

              <div style={{ display: 'grid', gap: '6px', fontSize: '0.9rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={15} color="var(--eligible)" aria-hidden="true" />
                  <span>Class XII Percentile: 86th &gt; 80th cut-off</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={15} color="var(--eligible)" aria-hidden="true" />
                  <span>Parental Income: ₹2.80L &lt;= ₹4.50L</span>
                </div>
              </div>
            </div>

            {/* Interactive 3-Pillar Architecture Switcher */}
            <div className="surface-panel" style={{ padding: '18px 20px' }}>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '0.4rem',
                  marginBottom: '0.9rem',
                }}
              >
                {pillars.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={activePillar === p.id ? 'btn btn-primary' : 'btn btn-ghost'}
                    style={{ minHeight: '34px', padding: '0.28rem 0.72rem', fontSize: '0.8rem' }}
                    onClick={() => setActivePillar(p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={activePillarObj.id}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -6 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.16 }}
                  style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}
                >
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '9px',
                      background: 'var(--bg-sage)',
                      color: 'var(--ink-primary)',
                      display: 'grid',
                      placeItems: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {activePillar === 'rules' ? (
                      <FileCheck2 size={18} aria-hidden="true" />
                    ) : activePillar === 'stacking' ? (
                      <GitMerge size={18} aria-hidden="true" />
                    ) : (
                      <Bot size={18} aria-hidden="true" />
                    )}
                  </div>
                  <div>
                    <div style={{ fontWeight: 750, fontSize: '0.96rem', marginBottom: '0.25rem' }}>
                      {activePillarObj.title}
                    </div>
                    <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', marginBottom: '0.5rem' }}>
                      {activePillarObj.detail}
                    </p>
                    <code
                      className="mono"
                      style={{
                        display: 'inline-block',
                        fontSize: '0.74rem',
                        padding: '0.2rem 0.55rem',
                        borderRadius: '6px',
                        background: 'var(--paper-2)',
                        color: 'var(--ink-primary)',
                      }}
                    >
                      {activePillarObj.proofTag}
                    </code>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Right: Session & Auth Panel */}
          <div
            className="surface-panel"
            style={{
              padding: 'clamp(1.3rem, 3vw, 1.9rem)',
              display: 'flex',
              flexDirection: 'column',
              gap: '1.25rem',
            }}
          >
            {/* Explicitly Labelled Demo Citizen Session */}
            <section
              aria-labelledby="demo-session-heading"
              style={{
                background: 'var(--bg-canvas)',
                border: '1px solid var(--border-rule)',
                borderTop: '3px solid var(--accent-primary)',
                borderRadius: 'var(--radius-md)',
                padding: '1.2rem',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  marginBottom: '0.45rem',
                }}
              >
                <ShieldCheck size={18} aria-hidden="true" color="var(--eligible)" />
                <h2
                  id="demo-session-heading"
                  style={{ fontSize: '1.02rem', marginBottom: 0 }}
                >
                  {t(lang, 'modeDemo')}
                </h2>
              </div>
              <p
                style={{
                  fontSize: '0.88rem',
                  color: 'var(--ink-secondary)',
                  marginBottom: '1rem',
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
                <span>{t(lang, 'demoSessionButton')}</span>
                <ArrowRight size={17} className="btn-arrow-glide" aria-hidden="true" />
              </button>
            </section>

            {/* Real Backend Authentication Form */}
            <section
              aria-labelledby="backend-auth-heading"
              style={{
                background: 'var(--bg-surface-warm)',
                border: '1px solid var(--border-rule)',
                borderRadius: 'var(--radius-md)',
                padding: '1.2rem',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.5rem',
                  flexWrap: 'wrap',
                  marginBottom: '0.4rem',
                }}
              >
                <h2
                  id="backend-auth-heading"
                  style={{ fontSize: '1rem', marginBottom: 0 }}
                >
                  {t(lang, 'signInBackendTitle')}
                </h2>
                {onAttemptBackendRegister && (
                  <div className="lang-toggle" role="tablist" aria-label="Authentication mode">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authTab === 'login'}
                      aria-pressed={authTab === 'login'}
                      style={{ minHeight: '30px', padding: '0.2rem 0.6rem', fontSize: '0.78rem' }}
                      onClick={() => setAuthTab('login')}
                    >
                      Sign in
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authTab === 'register'}
                      aria-pressed={authTab === 'register'}
                      style={{ minHeight: '30px', padding: '0.2rem 0.6rem', fontSize: '0.78rem' }}
                      onClick={() => setAuthTab('register')}
                    >
                      Create account
                    </button>
                  </div>
                )}
              </div>
              <p
                style={{
                  fontSize: '0.83rem',
                  color: 'var(--ink-muted)',
                  marginBottom: '0.9rem',
                }}
              >
                {backendReachable === true
                  ? authTab === 'register'
                    ? 'Create an account with FairShare backend (password must be 12–128 characters).'
                    : 'FairShare backend is online. Sign in to load your live matches, documents, and plan.'
                  : backendReachable === false
                    ? 'FairShare backend server is not reachable right now. Start the backend server or use Demo Mode above.'
                    : t(lang, 'signInBackendUnavailableNote')}
              </p>
              <form onSubmit={handleSubmit}>
                {authTab === 'register' && (
                  <div className="field-group" style={{ marginBottom: '0.85rem' }}>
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
                  {authFieldErrors.email && (
                    <span role="alert" className="field-error">{authFieldErrors.email}</span>
                  )}
                </div>
                <div className="field-group" style={{ marginBottom: '0.95rem' }}>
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
                    style={{
                      display: 'block',
                      borderRadius: 'var(--radius-sm)',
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
                  style={{ marginTop: '0.75rem', width: '100%', justifyContent: 'center', fontSize: '0.86rem' }}
                  onClick={onBrowsePublicTools}
                >
                  Browse public tools without signing in (Schemes · Scam Check · Pricing)
                </button>
              )}
            </section>
          </div>
        </div>
      </motion.main>
    </div>
  );
}
