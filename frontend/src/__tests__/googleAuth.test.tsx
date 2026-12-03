import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { SignInScreen } from '../components/SignInScreen';
import { createFairShareClient, FairShareApiError } from '../lib/fairshareApi';

describe('Google Sign-In frontend integration', () => {
  beforeEach(() => {
    delete window.google;
    document.head.querySelectorAll('script[src*="accounts.google.com/gsi/client"]').forEach((el) => el.remove());
  });

  it('hides Google Sign-In button and does not load GIS script when disabled', () => {
    const { container } = render(
      <GoogleSignInButton
        configOverride={{ enabled: false, clientId: null }}
        onCredential={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
    expect(document.querySelector('script[src*="accounts.google.com/gsi/client"]')).toBeNull();
  });

  it('initializes GIS with auto_select: false and forwards credential callback', async () => {
    let capturedCallback: ((resp: { credential?: string }) => void) | undefined;
    const initialize = vi.fn((opts: { client_id: string; auto_select?: boolean; callback: (resp: { credential?: string }) => void }) => {
      capturedCallback = opts.callback;
    });
    const renderButton = vi.fn((el: HTMLElement) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Sign in with Google';
      el.appendChild(btn);
    });
    window.google = { accounts: { id: { initialize, renderButton } } };

    const onCredential = vi.fn();
    render(
      <GoogleSignInButton
        configOverride={{ enabled: true, clientId: 'test-client-id.apps.googleusercontent.com' }}
        onCredential={onCredential}
      />
    );

    await waitFor(() => expect(initialize).toHaveBeenCalledTimes(1));
    expect(initialize).toHaveBeenCalledWith(
      expect.objectContaining({
        client_id: 'test-client-id.apps.googleusercontent.com',
        auto_select: false,
      })
    );
    expect(renderButton).toHaveBeenCalledTimes(1);

    capturedCallback?.({ credential: 'header.payload.sig' });
    expect(onCredential).toHaveBeenCalledWith('header.payload.sig');
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('posts {credential} to /auth/google with X-Requested-With and credentials: include, without retrying', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          data: {
            user: { id: 'u1', name: 'Google User', email: 'g@example.test', role: 'USER', isActive: true, createdAt: '', updatedAt: '' },
            accessToken: 'jwt-access-1',
            expiresIn: 900,
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const api = createFairShareClient({ baseUrl: 'http://localhost:5000', fetchImpl: fetchMock as unknown as typeof fetch });
    const res = await api.auth.googleLogin('google.id.token');
    expect(res.accessToken).toBe('jwt-access-1');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://localhost:5000/api/v1/auth/google');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('include');
    expect((init.headers as Record<string, string>)['X-Requested-With']).toBe('tech4society');
    expect(init.body).toBe(JSON.stringify({ credential: 'google.id.token' }));
  });

  it('switches to password login on ACCOUNT_LINK_REQUIRED and keeps password login available', async () => {
    const initialize = vi.fn((opts: { callback: (resp: { credential?: string }) => void }) => {
      (window as unknown as { __gisCb?: typeof opts.callback }).__gisCb = opts.callback;
    });
    const renderButton = vi.fn((el: HTMLElement) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Google Official Btn';
      btn.onclick = () => (window as unknown as { __gisCb?: (r: { credential: string }) => void }).__gisCb?.({ credential: 'tok.abc.def' });
      el.appendChild(btn);
    });
    window.google = { accounts: { id: { initialize, renderButton } } };

    const onAttemptGoogleSignIn = vi.fn().mockRejectedValue(
      new FairShareApiError({ status: 409, code: 'ACCOUNT_LINK_REQUIRED', message: 'An account with this email already exists.' })
    );

    render(
      <SignInScreen
        lang="en"
        onChangeLang={vi.fn()}
        mode="api"
        onChangeMode={vi.fn()}
        onStartDemoSession={vi.fn()}
        onAttemptBackendSignIn={vi.fn()}
        onAttemptBackendRegister={vi.fn()}
        onAttemptGoogleSignIn={onAttemptGoogleSignIn}
        googleConfigOverride={{ enabled: true, clientId: 'test-client.apps.googleusercontent.com' }}
        authError="An account with this email already exists. Please sign in with your password."
        isSubmitting={false}
      />
    );

    // Switch to register tab first, then trigger Google sign-in collision -> returns to login tab
    fireEvent.click(screen.getByRole('tab', { name: /create account/i }));
    await waitFor(() => expect(screen.getByText('Google Official Btn')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Google Official Btn'));

    await waitFor(() => expect(onAttemptGoogleSignIn).toHaveBeenCalledWith('tok.abc.def'));
    await waitFor(() => expect(screen.getByRole('tab', { name: /sign in/i })).toHaveAttribute('aria-selected', 'true'));
    expect(screen.getByText(/An account with this email already exists/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
  });
});
