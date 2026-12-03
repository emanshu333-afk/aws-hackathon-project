import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import type { DataMode, Language } from '../types/yojana';
import { fairshareApi } from '../lib/fairshareApi';
import { t } from '../i18n/translations';
import { BrandMark, FairShareEmblem } from './BrandMark';

interface SignInScreenProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  mode: DataMode;
  onChangeMode: (mode: DataMode) => void;
  onStartDemoSession: () => void;
  onAttemptBackendSignIn: (identifier: string, passcode: string) => Promise<void>;
  onAttemptBackendRegister?: (name: string, email: string, password: string) => Promise<void>;
  onAttemptGoogleSignIn?: (credential: string) => Promise<void>;
  onBrowsePublicTools?: () => void;
  backendReachable?: boolean | null;
  authError: string | null;
  authFieldErrors?: Record<string, string>;
  isSubmitting: boolean;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (opts: {
            client_id: string;
            callback: (res: { credential?: string }) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

const PEEPS = [
  '9df39fca-20db-4273-bf7e-488d04a13321',
  '3c8ee64a-67b3-4a2c-84d5-c665c725e7c5',
  '3ccafa92-f479-4885-a6fb-0af92993b7f6',
  '735686b6-9bd5-4ab1-9fe6-59c50b5e2eb0',
  '3f775475-8920-4f55-b7c1-16bf192a0b1f',
  'b56ceaf5-7fb3-40a2-bb1a-d41c547c71ca',
  '4bd0452d-b321-4488-b57a-0c52dc73ceb1',
  '5d3553c5-a46f-4238-bcb5-02ff60b0f907',
  '6669baf9-e6d8-476b-abd4-e3d52517aee8',
].map((id) => `https://floo.design/api/a/${id}.svg`);

const opaquePeepCache = new Map<string, Promise<string>>();

function getOpaquePeepUrl(url: string): Promise<string> {
  const cached = opaquePeepCache.get(url);
  if (cached) return cached;
  if (typeof fetch !== 'function' || typeof Blob === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return Promise.resolve(url);
  }
  const p = fetch(url)
    .then((res) => (res.ok ? res.text() : Promise.reject(new Error('svg fetch failed'))))
    .then((svg) => {
      const solid = svg
        .replace(/fill-opacity\s*=\s*["'][^"']*["']/gi, 'fill-opacity="1"')
        .replace(/stroke-opacity\s*=\s*["'][^"']*["']/gi, 'stroke-opacity="1"')
        .replace(/opacity\s*=\s*["']0?\.\d+["']/gi, 'opacity="1"');
      return URL.createObjectURL(new Blob([solid], { type: 'image/svg+xml' }));
    })
    .catch(() => url);
  opaquePeepCache.set(url, p);
  return p;
}

interface CrowdPerson {
  wrapper: HTMLDivElement;
  element: HTMLDivElement;
  image: HTMLImageElement;
  t: number;
  dir: 1 | -1;
  speed: number;
  x: number;
  depth: number;
}

export function SignInScreen({
  lang,
  onChangeLang,
  onChangeMode: _onChangeMode,
  onStartDemoSession: _onStartDemoSession,
  onAttemptBackendSignIn,
  onAttemptBackendRegister,
  onAttemptGoogleSignIn,
  onBrowsePublicTools: _onBrowsePublicTools,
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
  const [wordIndex, setWordIndex] = useState(0);
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);
  const [googleError, setGoogleError] = useState<string | null>(null);

  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const crowdRef = useRef<HTMLDivElement | null>(null);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (!onAttemptGoogleSignIn || backendReachable === false || typeof fairshareApi.auth?.googleConfig !== 'function') return;
    let active = true;
    Promise.resolve(fairshareApi.auth.googleConfig())
      .then((cfg) => {
        if (active && cfg?.enabled && cfg.clientId) setGoogleClientId(cfg.clientId);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [onAttemptGoogleSignIn, backendReachable]);

  useEffect(() => {
    if (!googleClientId || !onAttemptGoogleSignIn || !googleBtnRef.current) return;
    let cancelled = false;
    const renderGsi = () => {
      const api = window.google?.accounts?.id;
      if (cancelled || !api || !googleBtnRef.current) return;
      api.initialize({
        client_id: googleClientId,
        auto_select: false,
        callback: (res) => {
          if (res.credential) {
            setGoogleError(null);
            void onAttemptGoogleSignIn(res.credential);
          } else {
            setGoogleError('Google sign-in was cancelled.');
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      api.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: 320,
        text: 'signin_with',
      });
    };

    if (window.google?.accounts?.id) {
      renderGsi();
      return () => {
        cancelled = true;
      };
    }

    const existing = document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
    const script = existing ?? document.createElement('script');
    if (!existing) {
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    const onLoad = () => renderGsi();
    const onErr = () => !cancelled && setGoogleError('Could not load Google Sign-In script; use password login above.');
    script.addEventListener('load', onLoad);
    script.addEventListener('error', onErr);
    return () => {
      cancelled = true;
      script.removeEventListener('load', onLoad);
      script.removeEventListener('error', onErr);
    };
  }, [googleClientId, onAttemptGoogleSignIn]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (authTab === 'register' && onAttemptBackendRegister) {
      void onAttemptBackendRegister(fullName.trim(), identifier.trim(), passcode);
    } else {
      void onAttemptBackendSignIn(identifier.trim(), passcode);
    }
  };

  const pick = (en: string, hi: string, pa: string) => (lang === 'hi' ? hi : lang === 'pa' ? pa : en);

  const things = [
    pick('housing support', 'आवास सहायता', 'ਰਿਹਾਇਸ਼ ਸਹਾਇਤਾ'),
    pick('farmer grant', 'किसान सहायता', 'ਕਿਸਾਨ ਸਹਾਇਤਾ'),
    pick('scholarship', 'छात्रवृत्ति', 'ਵਜ਼ੀਫ਼ਾ'),
    pick('health cover', 'स्वास्थ्य बीमा', 'ਸਿਹਤ ਬੀਮਾ'),
    pick('document checklist', 'दस्तावेज़ सूची', 'ਦਸਤਾਵੇਜ਼ ਸੂਚੀ'),
  ];

  useEffect(() => {
    if (shouldReduceMotion) return;
    const timer = window.setInterval(() => {
      setWordIndex((prev) => (prev + 1) % 5);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [shouldReduceMotion]);

  useEffect(() => {
    const crowd = crowdRef.current;
    if (!crowd) return;

    const people: CrowdPerson[] = [];
    let mx = 0;
    let tx = 0;
    let last = performance.now();
    let frame = 0;

    const place = (person: CrowdPerson, anywhere = false) => {
      person.t = 48 + Math.random() * 40;
      const width = 112 + (person.t - 48) * 2.1;
      person.dir = Math.random() < 0.5 ? 1 : -1;
      person.speed = 92 / (10 + Math.random() * 24);
      person.x = anywhere ? -5 + Math.random() * 110 : person.dir > 0 ? -5 : 104;
      person.depth = (person.t - 48) / 40;

      person.wrapper.style.cssText = `
        position:absolute;
        left:0;
        top:${person.t.toFixed(2)}%;
        width:${width.toFixed(1)}px;
        height:${(width * 1.35).toFixed(1)}px;
        z-index:${Math.floor(person.t)};
        will-change:transform;
      `;
      const rawUrl = PEEPS[Math.floor(Math.random() * PEEPS.length)];
      person.image.dataset.peep = rawUrl;
      person.image.src = rawUrl;
      void getOpaquePeepUrl(rawUrl).then((resolved) => {
        if (person.image.isConnected) person.image.src = resolved;
      });
      const backBlur = person.t < 42 ? `blur(${((42 - person.t) * 0.035).toFixed(2)}px) ` : '';
      const stickerShadow = person.t >= 48 ? ' drop-shadow(0 2px 6px rgba(15, 23, 42, 0.16))' : '';
      person.image.style.filter = `${backBlur}contrast(1.65) brightness(1.03)${stickerShadow}`;
      person.image.style.transform = `scaleX(${person.dir})`;
    };

    for (let i = 0; i < 48; i++) {
      const wrapper = document.createElement('div');
      const element = document.createElement('div');
      element.style.cssText = 'width:100%;height:100%;isolation:isolate;will-change:transform;backface-visibility:hidden;';

      const img = document.createElement('img');
      img.alt = '';
      img.draggable = false;
      img.decoding = 'async';
      img.style.cssText = 'display:block;width:100%;height:100%;opacity:1;';

      element.appendChild(img);
      wrapper.appendChild(element);
      crowd.appendChild(wrapper);

      const person: CrowdPerson = {
        wrapper,
        element,
        image: img,
        t: 0,
        dir: 1,
        speed: 0,
        x: 0,
        depth: 0,
      };
      place(person, true);
      people.push(person);
    }

    const handlePointerMove = (event: PointerEvent) => {
      tx = event.clientX / (window.innerWidth || 1) - 0.5;
    };
    window.addEventListener('pointermove', handlePointerMove);

    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      mx += (tx - mx) * 0.06;

      for (const person of people) {
        if (!shouldReduceMotion) {
          person.x += person.dir * person.speed * dt;
          if (person.x > 104 || person.x < -6) {
            place(person);
          }
        }
        person.element.style.transform = `translate3d(calc(-50% + ${person.x.toFixed(2)}vw), -50%, 0)`;
        person.wrapper.style.transform = `translate3d(${(-mx * person.depth * 3).toFixed(2)}vw, 0, 0)`;
      }

      if (!shouldReduceMotion && typeof requestAnimationFrame === 'function') {
        frame = requestAnimationFrame(animate);
      }
    };

    if (!shouldReduceMotion && typeof requestAnimationFrame === 'function') {
      frame = requestAnimationFrame(animate);
    }

    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', handlePointerMove);
      crowd.innerHTML = '';
    };
  }, [lang, shouldReduceMotion]);

  const ease = [0.2, 0.8, 0.2, 1] as const;

  return (
    <div className="signin signin--hero">
      {/* Ambient glowing conic orb */}
      <div className="signin-hero-orb" aria-hidden="true" />

      {/* Top tricolour accent */}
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

      <header className="signin-bar signin-bar--hero">
        <div className="signin-bar-inner">
          <div className="signin-brand-dark">
            <BrandMark lang={lang} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span className="visually-hidden" id="signin-lang-label">
              {t(lang, 'chooseLanguageLabel')}
            </span>
            <div className="lang-toggle lang-toggle--dark lang-toggle--animated" role="group" aria-labelledby="signin-lang-label">
              {([
                { code: 'en', label: t(lang, 'langEnglish') },
                { code: 'hi', label: t(lang, 'langHindi') },
                { code: 'pa', label: t(lang, 'langPunjabi') },
              ] as const).map((item) => {
                const active = lang === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeLang(item.code)}
                  >
                    {active && (
                      <motion.span
                        layoutId="signin-lang-pill"
                        className="lang-toggle-pill"
                        transition={shouldReduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 32 }}
                      />
                    )}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      <motion.main
        className="signin-main signin-main--hero signin-main--centered"
        initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.24, delay: shouldReduceMotion ? 0 : 0.04, ease }}
      >
        {/* Top: Centered Hero Headline + Brand Pill + Smooth Rolling Prompt */}
        <div className="signin-hero-copy signin-hero-copy--centered">
          <div className="signin-brand-pill">
            <FairShareEmblem size={22} />
            <span>FairShare</span>
          </div>

          <h1 className="signin-hero-title">
            {pick('Find support that', 'सरकारी सहायता जो', 'ਸਰਕਾਰੀ ਸਹਾਇਤਾ ਜੋ')}{' '}
            <span className="signin-underline-wrap">
              {pick('actually fits.', 'आपके लिए सही हो।', 'ਤੁਹਾਡੇ ਲਈ ਢੁਕਵੀਂ ਹੋਵੇ।')}
              <svg
                viewBox="0 0 520 22"
                preserveAspectRatio="none"
                className="signin-underline-svg"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="fs-underline-grad" x1="0" x2="1">
                    <stop stopColor="#1F2DE6" />
                    <stop offset="0.52" stopColor="#0F766E" />
                    <stop offset="1" stopColor="#E8792B" />
                  </linearGradient>
                </defs>
                <path
                  pathLength={1}
                  d="M6 14C120 4 300 3 514 12"
                  className={shouldReduceMotion ? 'signin-underline-path is-static' : 'signin-underline-path'}
                />
              </svg>
            </span>
          </h1>

          <p className="signin-hero-sub">
            {pick(
              'Check government schemes you qualify for, with the official rule behind every match.',
              'पात्र सरकारी योजनाओं और उनके आधिकारिक नियमों को एक जगह जाँचें।',
              'ਯੋਗ ਸਰਕਾਰੀ ਸਕੀਮਾਂ ਅਤੇ ਉਨ੍ਹਾਂ ਦੇ ਅਧਿਕਾਰਤ ਨਿਯਮਾਂ ਦੀ ਇੱਕ ਥਾਂ ਜਾਂਚ ਕਰੋ।'
            )}
          </p>

          <div className="signin-typing-pill" aria-hidden="true">
            <span>{pick("Let's check your", 'आइए जाँचें आपकी', 'ਆਓ ਜਾਂਚੀਏ ਤੁਹਾਡੀ')} </span>
            <span className="signin-typing-slot">
              <AnimatePresence mode="wait">
                <motion.b
                  key={wordIndex}
                  className="signin-typing-word"
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? undefined : { opacity: 0, y: -8 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.22, ease }}
                >
                  {things[wordIndex]}
                </motion.b>
              </AnimatePresence>
            </span>
          </div>
        </div>

        {/* Center: Clean Centered Sign-In / Create Account Card */}
        <div className="signin-panel signin-panel--hero signin-panel--centered">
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
              <h2 id="backend-auth-heading" style={{ fontSize: '1.22rem', marginBottom: 0, color: 'var(--ink-primary)' }}>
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
                className="lang-toggle lang-toggle--dark lang-toggle--animated signin-auth-tabs"
                role="tablist"
                aria-label="Authentication mode"
                style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr', marginBottom: '12px' }}
              >
                {(
                  [
                    { id: 'login', label: 'Sign in' },
                    { id: 'register', label: 'Create account' },
                  ] as const
                ).map((tab) => {
                  const active = authTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-pressed={active}
                      onClick={() => setAuthTab(tab.id)}
                    >
                      {active && (
                        <motion.span
                          layoutId="signin-auth-pill"
                          className="lang-toggle-pill"
                          transition={shouldReduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 32 }}
                        />
                      )}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginBottom: '14px', lineHeight: 1.45 }}>
              {backendReachable === false
                ? 'FairShare backend server is not reachable right now. Please try again in a moment.'
                : authTab === 'register'
                  ? 'Save your profile, documents, and scheme checklist.'
                  : 'Sign in to view your saved matches and documents.'}
            </p>

            <form onSubmit={handleSubmit}>
              <AnimatePresence initial={false}>
                {authTab === 'register' && (
                  <motion.div
                    key="auth-name-group"
                    initial={shouldReduceMotion ? false : { opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={shouldReduceMotion ? undefined : { opacity: 0, height: 0 }}
                    transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease }}
                    style={{ overflow: 'hidden' }}
                  >
                    <div className="field-group" style={{ marginBottom: '0.9rem' }}>
                      <label htmlFor="auth-name" className="field-label signin-label-dark">
                        Full name
                      </label>
                      <input
                        id="auth-name"
                        name="name"
                        type="text"
                        autoComplete="name"
                        className="field-input signin-input-dark"
                        placeholder="Asha Devi"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        required
                      />
                      {authFieldErrors.name && (
                        <span role="alert" className="field-error">{authFieldErrors.name}</span>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <div className="field-group" style={{ marginBottom: '0.9rem' }}>
                <label htmlFor="auth-identifier" className="field-label signin-label-dark">
                  {t(lang, 'signInEmailLabel')}
                </label>
                <input
                  id="auth-identifier"
                  name="identifier"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="field-input signin-input-dark"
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
                <label htmlFor="auth-passcode" className="field-label signin-label-dark">
                  {t(lang, 'signInPasswordLabel')}
                </label>
                <div className="password-input-wrap">
                  <input
                    id="auth-passcode"
                    name="passcode"
                    type={showPasscode ? 'text' : 'password'}
                    autoComplete={authTab === 'register' ? 'new-password' : 'current-password'}
                    className="field-input signin-input-dark"
                    style={{ paddingRight: '44px' }}
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle-btn signin-eye-dark"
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
                className="btn signin-submit-hero"
                style={{ width: '100%', minHeight: '48px', fontSize: '1rem' }}
                disabled={isSubmitting}
              >
                <span>
                  {isSubmitting
                    ? '...'
                    : authTab === 'register'
                      ? 'Create account via backend'
                      : pick('Sign in', 'साइन इन करें', 'ਸਾਈਨ ਇਨ ਕਰੋ')}
                </span>
                {!isSubmitting && <ArrowRight size={17} className="btn-arrow-glide" aria-hidden="true" />}
              </button>
            </form>
            {googleClientId && onAttemptGoogleSignIn && (
              <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid var(--border-rule)', display: 'grid', gap: '8px', justifyItems: 'center' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                  {pick('Or continue with Google', 'या Google से साइन इन करें', 'ਜਾਂ Google ਨਾਲ ਸਾਈਨ ਇਨ ਕਰੋ')}
                </span>
                <div ref={googleBtnRef} aria-label="Sign in with Google" />
                {googleError && (
                  <p role="status" style={{ margin: 0, fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                    {googleError}
                  </p>
                )}
              </div>
            )}
          </section>
        </div>
      </motion.main>

      {/* Animated walking crowd */}
      <div ref={crowdRef} className="signin-hero-crowd" aria-hidden="true" />
    </div>
  );
}
