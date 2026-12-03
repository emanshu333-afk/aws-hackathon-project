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
  disabled?: boolean;
  configOverride?: GoogleAuthConfigResponse | null;
  onCredential: (credential: string) => Promise<void> | void;
  onScriptError?: () => void;
}

export function GoogleSignInButton({
  disabled = false,
  configOverride,
  onCredential,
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

  if (!config?.enabled || !config.clientId) {
    return null;
  }

  return (
    <div
      style={{
        marginTop: '0.9rem',
        paddingTop: '0.9rem',
        borderTop: '1px solid rgba(255, 255, 255, 0.14)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '0.5rem',
        opacity: disabled ? 0.6 : 1,
        pointerEvents: disabled ? 'none' : 'auto',
      }}
      data-google-signin-ready={ready ? 'true' : 'false'}
    >
      <div ref={containerRef} aria-label="Sign in with Google" />
    </div>
  );
}
