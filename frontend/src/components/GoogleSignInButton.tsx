import { useEffect, useRef, useState } from 'react';
import { fairshareApi } from '../lib/fairshareApi';
import type { GoogleAuthConfigResponse } from '../types/backend';

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

interface GoogleAccountsId {
  initialize: (options: {
    client_id: string;
    callback: (response: { credential?: string }) => void;
    auto_select?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      width?: number;
    }
  ) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

let gisLoadPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Browser environment required'));
  }
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In script')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Failed to load Google Sign-In script'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

interface GoogleSignInButtonProps {
  lang?: 'en' | 'hi' | 'pa';
  disabled?: boolean;
  configOverride?: GoogleAuthConfigResponse | null;
  showFallback?: boolean;
  onCredential: (credential: string) => Promise<void> | void;
  onUnavailableClick?: () => void;
  onScriptError?: () => void;
}

function GoogleLogoMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.64v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.9z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.02c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.12A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.27V6.61H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l3.99-3.12z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l3.99 3.12c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}

export function GoogleSignInButton({
  lang = 'en',
  disabled = false,
  configOverride,
  showFallback = false,
  onCredential,
  onUnavailableClick,
  onScriptError,
}: GoogleSignInButtonProps) {
  const [config, setConfig] = useState<GoogleAuthConfigResponse | null>(configOverride ?? null);
  const [ready, setReady] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const onCredentialRef = useRef(onCredential);
  onCredentialRef.current = onCredential;

  useEffect(() => {
    if (configOverride !== undefined) {
      setConfig(configOverride);
      return;
    }
    let cancelled = false;
    void fairshareApi.auth
      .googleConfig()
      .then((res) => {
        if (!cancelled) setConfig(res);
      })
      .catch(() => {
        if (!cancelled) setConfig({ enabled: false, clientId: null });
      });
    return () => {
      cancelled = true;
    };
  }, [configOverride]);

  useEffect(() => {
    if (!config?.enabled || !config.clientId) return;
    let cancelled = false;
    const clientId = config.clientId;

    void loadGoogleIdentityScript()
      .then(() => {
        if (cancelled || !containerRef.current) return;
        const gid = window.google?.accounts?.id;
        if (!gid) return;
        containerRef.current.innerHTML = '';
        gid.initialize({
          client_id: clientId,
          auto_select: false,
          callback: (response) => {
            if (response?.credential) {
              void onCredentialRef.current(response.credential);
            }
          },
        });
        gid.renderButton(containerRef.current, {
          theme: 'outline',
          size: 'large',
          text: 'signin_with',
          shape: 'pill',
          width: 320,
        });
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) onScriptError?.();
      });

    return () => {
      cancelled = true;
    };
  }, [config?.enabled, config?.clientId, onScriptError]);

  if ((!config?.enabled || !config.clientId) && !showFallback) {
    return null;
  }

  const orLabel =
    lang === 'hi'
      ? 'या Google से जारी रखें'
      : lang === 'pa'
        ? 'ਜਾਂ Google ਨਾਲ ਜਾਰੀ ਰੱਖੋ'
        : 'or continue with Google';

  const buttonLabel =
    lang === 'hi'
      ? 'Google से जारी रखें'
      : lang === 'pa'
        ? 'Google ਨਾਲ ਜਾਰੀ ਰੱਖੋ'
        : 'Continue with Google';

  const gisActive = Boolean(config?.enabled && config.clientId && ready);

  return (
    <div
      style={{
        marginTop: '1rem',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '0.75rem',
        opacity: disabled ? 0.6 : 1,
        pointerEvents: disabled ? 'none' : 'auto',
      }}
      data-google-signin-ready={ready ? 'true' : 'false'}
    >
      <div
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          color: 'var(--ink-muted)',
          fontSize: '0.82rem',
          fontWeight: 500,
        }}
      >
        <span style={{ flex: 1, height: '1px', background: 'var(--border-card)' }} aria-hidden="true" />
        <span>{orLabel}</span>
        <span style={{ flex: 1, height: '1px', background: 'var(--border-card)' }} aria-hidden="true" />
      </div>
      <div
        ref={containerRef}
        aria-label="Sign in with Google"
        style={{
          display: gisActive ? 'flex' : 'none',
          justifyContent: 'center',
          width: '100%',
        }}
      />
      {!gisActive && (
        <button
          type="button"
          className="btn-google-dedicated"
          disabled={disabled}
          onClick={() => onUnavailableClick?.()}
        >
          <GoogleLogoMark />
          <span>{buttonLabel}</span>
        </button>
      )}
    </div>
  );
}
