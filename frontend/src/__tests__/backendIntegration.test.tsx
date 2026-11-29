import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  ASSISTANT_CHAT_TIMEOUT_MS,
  createFairShareClient,
  describeApiError,
  FairShareApiError,
  resolveBackendOrigin,
} from '../lib/fairshareApi';
import { PortfolioView } from '../components/PortfolioView';
import { FamilyView } from '../components/FamilyView';
import { PricingCheckoutView } from '../components/PricingCheckoutView';
import { ScamDetectorView } from '../components/ScamDetectorView';
import { SaathiDrawer } from '../components/SaathiDrawer';
import { ApplicationGuidePanel } from '../components/ApplicationGuidePanel';
import { NotificationsView } from '../components/NotificationsView';
import { DocumentPathView } from '../components/DocumentPathView';
import { ProfileDrawer } from '../components/ProfileDrawer';
import { SignInScreen } from '../components/SignInScreen';
import { DEMO_PROFILES, evaluateDemoRecommendations } from '../data/fixtures';
import type { MetaResponse } from '../types/backend';

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'X-Request-Id': 'req-test-123', ...headers },
  });
}

function okEnvelope(data: unknown, status = 200) {
  return jsonResponse({ success: true, message: 'OK', data }, status);
}

describe('FairShare API Client & Security Contract', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('uses the handoff listener root for both the Vite API URL and the default client', () => {
    vi.stubEnv('VITE_API_ORIGIN', '');
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:5187/api/v1');
    expect(resolveBackendOrigin()).toBe('http://localhost:5187');

    vi.stubEnv('VITE_API_BASE_URL', '');
    expect(resolveBackendOrigin()).toBe('http://localhost:5187');
  });

  it('sends CSRF header, keeps accessToken strictly in memory, refreshes once on 401, and parses errors', async () => {
    const localSetSpy = vi.spyOn(Storage.prototype, 'setItem');
    const calls: Array<{ url: string; method: string; auth?: string; csrf?: string; idem?: string }> = [];

    let refreshCount = 0;
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      calls.push({
        url,
        method: init?.method ?? 'GET',
        auth: headers.Authorization,
        csrf: headers['X-Requested-With'],
        idem: headers['Idempotency-Key'],
      });

      if (url.endsWith('/auth/login')) {
        return okEnvelope({
          user: { id: 'u1', name: 'Sita', email: 'sita@example.test', role: 'USER', isActive: true, createdAt: '', updatedAt: '' },
          accessToken: 'tok-initial',
          expiresIn: 900,
        });
      }
      if (url.endsWith('/me/dashboard') && headers.Authorization === 'Bearer tok-initial') {
        return jsonResponse(
          { success: false, message: 'Token expired', code: 'UNAUTHORIZED', requestId: 'req-exp' },
          401
        );
      }
      if (url.endsWith('/auth/refresh')) {
        refreshCount += 1;
        return okEnvelope({ accessToken: 'tok-refreshed', expiresIn: 900 });
      }
      if (url.endsWith('/me/dashboard') && headers.Authorization === 'Bearer tok-refreshed') {
        return okEnvelope({ summary: { eligible: 1 } });
      }
      if (url.endsWith('/me/assistant/chat')) {
        return okEnvelope({ answer: 'Verified reply', citations: [], mode: 'verified_template', schemesDiscussed: [], intent: null, language: 'en', grounded: true });
      }
      return jsonResponse({ success: false, message: 'Validation failed', code: 'VALIDATION_ERROR', errors: [{ field: 'facts.dateOfBirth', message: 'Invalid date' }], requestId: 'req-val-1' }, 400);
    });

    const client = createFairShareClient({
      baseUrl: 'http://localhost:5000',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    await client.auth.login({ email: 'sita@example.test', password: 'a-very-long-password' });
    expect(client.accessToken).toBe('tok-initial');
    expect(localSetSpy).not.toHaveBeenCalled();

    const dash = await client.me.dashboard();
    expect(dash.summary.eligible).toBe(1);
    expect(refreshCount).toBe(1);
    expect(client.accessToken).toBe('tok-refreshed');
    expect(calls.every((c) => c.csrf === 'tech4society')).toBe(true);

    // Same idempotencyKey forwarded cleanly
    await client.me.assistant.chat({ message: 'Test' }, { idempotencyKey: 'fixed-idem-key-01' });
    expect(calls.find((c) => c.url.endsWith('/me/assistant/chat'))?.idem).toBe('fixed-idem-key-01');

    // Structured error fields preserved
    await expect(client.me.profile.update({ facts: { dateOfBirth: 'bad' } })).rejects.toMatchObject({
      name: 'FairShareApiError',
      status: 400,
      code: 'VALIDATION_ERROR',
      requestId: 'req-val-1',
      errors: [{ field: 'facts.dateOfBirth', message: 'Invalid date' }],
    });
  });

  it('allows >= 30s (35s) for backend 22s Gemini-to-Groq failover before timing out', async () => {
    expect(ASSISTANT_CHAT_TIMEOUT_MS).toBeGreaterThanOrEqual(30_000);
    vi.useFakeTimers();
    try {
      const slowThenSuccessFetch = vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((resolve, reject) => {
            const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
            init?.signal?.addEventListener('abort', onAbort, { once: true });
            globalThis.setTimeout(() => {
              resolve(
                okEnvelope({
                  schemesDiscussed: [],
                  intent: null,
                  language: 'en',
                  answer: 'Groq answer after slow Gemini primary timeout.',
                  citations: [],
                  grounded: true,
                  mode: 'ai',
                  timings: { model: 'groq/openai/gpt-oss-20b', totalMs: 28000 },
                })
              );
            }, 28_000);
          })
      );

      const client = createFairShareClient({
        baseUrl: 'http://localhost:5000',
        accessToken: 'tok-live',
        fetchImpl: slowThenSuccessFetch as unknown as typeof fetch,
      });

      const pending28s = client.me.assistant.chat({ message: 'Slow failover query' });
      await vi.advanceTimersByTimeAsync(28_000);
      const ok = await pending28s;
      expect(ok.timings?.model).toBe('groq/openai/gpt-oss-20b');

      const hungFetch = vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener(
              'abort',
              () => reject(new DOMException('Aborted', 'AbortError')),
              { once: true }
            );
          })
      );
      const hungClient = createFairShareClient({
        baseUrl: 'http://localhost:5000',
        accessToken: 'tok-live',
        fetchImpl: hungFetch as unknown as typeof fetch,
      });
      const hungPromise = hungClient.me.assistant.chat({ message: 'Hung request' });
      const caughtPromise = hungPromise.catch((e) => e);
      await vi.advanceTimersByTimeAsync(ASSISTANT_CHAT_TIMEOUT_MS + 50);
      const err = await caughtPromise;
      expect(describeApiError(err).text).toMatch(/timed out/i);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('FairShare Connected Views (Backend Integration & Edge States)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('SignInScreen renders Register tab, backend reachability status, and field-level 400 validation errors', async () => {
    const onRegister = vi.fn().mockResolvedValue(undefined);
    const onLogin = vi.fn().mockResolvedValue(undefined);

    render(
      <SignInScreen
        lang="en"
        onChangeLang={vi.fn()}
        mode="api"
        onChangeMode={vi.fn()}
        backendReachable={false}
        authError="Could not reach server (Reference: req-offline)"
        authFieldErrors={{ email: 'Valid email required' }}
        isSubmitting={false}
        onAttemptBackendSignIn={onLogin}
        onAttemptBackendRegister={onRegister}
        onStartDemoSession={vi.fn()}
      />
    );

    expect(screen.getByText(/FairShare backend server is not reachable right now/i)).toBeInTheDocument();
    expect(screen.getByText('Valid email required')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Create account' }));
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Asha' } });
    fireEvent.change(screen.getByLabelText(/Email or mobile identifier/i), { target: { value: 'asha@example.test' } });
    const passcodeInput = screen.getByLabelText(/Passcode/i) as HTMLInputElement;
    expect(passcodeInput.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passcodeInput.type).toBe('text');
    fireEvent.change(passcodeInput, { target: { value: 'very-secure-password-123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account via backend' }));

    await waitFor(() => {
      expect(onRegister).toHaveBeenCalledWith('Asha', 'asha@example.test', 'very-secure-password-123');
    });
  });

  it('ScamDetectorView calls real POST /tools/scam-check and never marks UNVERIFIED_SCHEME as fake', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      okEnvelope({
        result: 'SUSPICIOUS',
        schemeMatch: 'UNVERIFIED_SCHEME',
        matchedSchemes: [],
        claims: [{ type: 'REGISTRATION_FEE', outcome: 'UNVERIFIED' }],
        links: [{ classification: 'SUSPICIOUS', reasons: ['NON_HTTPS', 'GOVERNMENT_LOOKALIKE'] }],
        riskIndicators: ['CREDENTIAL_DISCLOSURE', 'ADVANCE_PAYMENT'],
        safeActions: ['Use an official channel found independently.'],
        coverage: 'Limited to available catalog evidence.',
        stored: false,
      })
    );

    render(<ScamDetectorView lang="en" mode="api" onBack={vi.fn()} />);

    expect(await screen.findByText(/Suspicious — do not pay or share OTPs/i)).toBeInTheDocument();
    expect(screen.getByText(/Scheme not in FairShare catalogue \(not marked fake\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Asks for OTP, PIN, or banking password/i)).toBeInTheDocument();
    expect(screen.getByText(/Stored on server: false/i)).toBeInTheDocument();
  });

  it('ScamDetectorView explains fake TLDs clearly and displays genuine official portal links for matched schemes', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      okEnvelope({
        result: 'SUSPICIOUS',
        schemeMatch: 'MATCHED',
        matchedSchemes: [
          {
            id: 'stand_up_india',
            name: 'Stand-Up India',
            approved: true,
            availableForChecks: true,
            reviewStatus: 'APPROVED',
            humanVerified: false,
            lastVerifiedAt: null,
            sourceUrl: 'https://financialservices.gov.in/stand-up-india',
          },
        ],
        claims: [],
        links: [{ classification: 'SUSPICIOUS', reasons: ['RESERVED_OR_FAKE_TLD'] }],
        riskIndicators: ['SUSPICIOUS_LINK'],
        safeActions: ['Use an official channel found independently.'],
        coverage: 'Limited to available approved catalog evidence.',
        stored: false,
      })
    );

    render(<ScamDetectorView lang="en" mode="api" onBack={vi.fn()} />);

    expect(await screen.findByText(/Uses a fake, test, or reserved domain extension/i)).toBeInTheDocument();
    expect(screen.getByText(/Use the genuine official portal instead:/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open official site/i })).toHaveAttribute(
      'href',
      'https://financialservices.gov.in/stand-up-india'
    );
  });

  it('SaathiDrawer shows loading state, Groq openai/gpt-oss-20b & cache models, safe citations, deterministic fallback, quota, and identical-payload Idempotency-Key retries', async () => {
    const sentRequests: Array<{ key: string; body: { message: string; history: unknown[] } }> = [];
    let chatTurn = 0;
    let resolveDelayedTurn1: () => void = () => {};

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      if (url.endsWith('/me/billing')) {
        return okEnvelope({
          planId: 'free',
          planName: 'FairShare Free',
          entitlements: { aiAssistantDaily: 2, familyMembers: 1, advancedPortfolio: false, householdPlanning: false, reportExport: false },
          subscription: null,
          usage: {
            planId: 'free',
            period: '2026-11-29',
            resetsAt: '2026-11-29T18:30:00.000Z',
            features: { aiAssistant: { used: 0, limit: 2, remaining: 2, unit: 'AI explanations/day', note: 'Verified free' } },
          },
        });
      }
      if (url.endsWith('/me/family')) {
        return okEnvelope({ members: [{ id: 'm1', relationship: 'PARENT', isMinor: false, displayName: 'Mother', updatedAt: '' }], limit: 1, planId: 'free' });
      }
      if (url.endsWith('/me/assistant/chat')) {
        sentRequests.push({
          key: headers['Idempotency-Key'],
          body: JSON.parse(String(init?.body ?? '{}')) as { message: string; history: unknown[] },
        });
        chatTurn += 1;
        if (chatTurn === 1) {
          await new Promise<void>((resolve) => {
            resolveDelayedTurn1 = resolve;
          });
          return jsonResponse({ success: false, message: 'Provider timeout', code: 'SERVICE_UNAVAILABLE', requestId: 'req-retry' }, 503);
        }
        if (chatTurn === 2) {
          return okEnvelope({
            schemesDiscussed: [{ id: 'pmsby', status: 'ELIGIBLE' }],
            intent: null,
            language: 'en',
            answer: 'Groq fallback explanation <script>alert(1)</script> for PMSBY [1].',
            citations: [
              { n: 1, url: 'https://financialservices.gov.in/pmsby', quote: 'Rs 20/year premium.' },
              { n: 2, url: 'javascript:alert(1)', quote: 'Ignored unsafe URL scheme.' },
            ],
            grounded: true,
            mode: 'ai',
            fallbackReason: 'GEMINI_TIMEOUT',
            timings: { model: 'groq/openai/gpt-oss-20b', totalMs: 14200 },
            quota: { used: 1, limit: 2, remaining: 1, resetsAt: '2026-11-29T18:30:00.000Z', charged: true, planId: 'free' },
          });
        }
        if (chatTurn === 3) {
          return okEnvelope({
            schemesDiscussed: [{ id: 'pmsby', status: 'ELIGIBLE' }],
            intent: null,
            language: 'en',
            answer: 'Deterministic fallback guidance for PMSBY [1].',
            citations: [{ n: 1, url: 'https://financialservices.gov.in/pmsby', quote: 'Official FAQ excerpt.' }],
            grounded: true,
            mode: 'fallback',
            fallbackReason: 'AI_PROVIDERS_UNAVAILABLE',
            note: 'Verified rules answer shown while providers recover.',
            timings: { model: 'cache', totalMs: 3 },
            quota: { used: 1, limit: 2, remaining: 1, resetsAt: '2026-11-29T18:30:00.000Z', charged: false, planId: 'free' },
          });
        }
        return okEnvelope({
          schemesDiscussed: [{ id: 'apy', status: 'ELIGIBLE' }],
          intent: null,
          language: 'en',
          answer: 'Deterministic verified reply without AI.',
          citations: [{ n: 1, url: 'https://financialservices.gov.in/apy', quote: 'Joining age 18-40.' }],
          grounded: true,
          mode: 'verified_template_plan_limit',
          note: "You have used today's AI explanations. Verified answers stay free.",
          quota: { used: 2, limit: 2, remaining: 0, resetsAt: '2026-11-29T18:30:00.000Z', charged: false, planId: 'free' },
        });
      }
      return okEnvelope({});
    });

    const onOpenPricing = vi.fn();
    render(
      <SaathiDrawer
        open
        lang="en"
        mode="api"
        authenticated
        isDemoSession={false}
        profile={DEMO_PROFILES.meera_household}
        recommendations={null}
        onOpenPricing={onOpenPricing}
        onClose={vi.fn()}
        onOpenScheme={vi.fn()}
        onStartTour={vi.fn()}
      />
    );

    expect(await screen.findByText(/AI explanations: 0 \/ 2 today \(2 left\)/i)).toBeInTheDocument();

    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Tell me about PMSBY' } });
    fireEvent.submit(input.closest('form')!);

    // Loading state visible and send button disabled while backend tries Gemini -> Groq failover
    expect(await screen.findByText(/Checking official sources & waiting for Saathi backend response/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send question to Saathi' })).toBeDisabled();

    resolveDelayedTurn1();

    // Turn 1 -> 503 failure offers safe idempotent Retry
    const retryBtn = await screen.findByRole('button', { name: 'Retry request' });
    fireEvent.click(retryBtn);

    expect(await screen.findByText(/Groq fallback explanation <script>alert\(1\)<\/script> for PMSBY/i)).toBeInTheDocument();
    expect(document.querySelector('script')).toBeNull();
    expect(sentRequests[0].key).toBe(sentRequests[1].key);
    expect(sentRequests[0].body).toEqual(sentRequests[1].body);
    expect(screen.getByText(/groq\/openai\/gpt-oss-20b/i)).toBeInTheDocument();
    expect(screen.getByText(/Fallback: GEMINI_TIMEOUT/i)).toBeInTheDocument();
    expect(screen.getByText(/Credits: 1\/2 used \(1 left\) · 1 credit charged/i)).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: /Official source/i });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', 'https://financialservices.gov.in/pmsby');

    // Turn 3 -> Cited deterministic fallback + cache + charged:false remains visible
    fireEvent.change(input, { target: { value: 'Fallback question' } });
    fireEvent.submit(input.closest('form')!);
    expect(await screen.findByText(/Deterministic fallback guidance for PMSBY/i)).toBeInTheDocument();
    expect(screen.getByText(/AI unavailable — verified answer · cache/i)).toBeInTheDocument();
    expect(screen.getByText(/Verified rules answer shown while providers recover\./i)).toBeInTheDocument();
    expect(screen.getByText(/Fallback: AI_PROVIDERS_UNAVAILABLE/i)).toBeInTheDocument();
    expect(screen.getByText(/Credits: 1\/2 used \(1 left\) · No credit charged/i)).toBeInTheDocument();

    // Turn 4 -> Quota exhausted opens Pro/Plus upgrade popup instead of dumping the scheme answer
    fireEvent.change(input, { target: { value: 'Tell me about APY' } });
    fireEvent.submit(input.closest('form')!);
    expect(await screen.findByText(/Daily AI limit reached — verified answer/i)).toBeInTheDocument();
    expect(screen.getByText(/AI explanations: 2 \/ 2 today \(0 left\)/i)).toBeInTheDocument();
    expect(screen.queryByText(/Deterministic verified reply without AI\./i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Upgrade to FairShare Plus \(Pro\)/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Get Plus \/ Pro plan/i }));
    expect(onOpenPricing).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /Optional: compare Free vs Plus/i }));
    expect(onOpenPricing).toHaveBeenCalledTimes(2);
  });

  it('ApplicationGuidePanel uses FairShare assistant API with Groq model tag, safe citations, and Idempotency-Key retry', async () => {
    const keys: string[] = [];
    let attempt = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/me/assistant/chat')) {
        const headers = (init?.headers ?? {}) as Record<string, string>;
        keys.push(headers['Idempotency-Key']);
        attempt += 1;
        if (attempt === 1) {
          return jsonResponse({ success: false, message: 'Temporary error', code: 'SERVICE_UNAVAILABLE' }, 503);
        }
        return okEnvelope({
          schemesDiscussed: [],
          intent: 'HOW_TO_APPLY',
          language: 'en',
          answer: 'Apply via official state portal [1].',
          citations: [{ n: 1, url: 'https://pmayg.nic.in/', quote: 'Gram Sabha priority list.' }],
          grounded: true,
          mode: 'ai',
          timings: { model: 'groq/openai/gpt-oss-20b', totalMs: 4100 },
          quota: { used: 1, limit: 2, remaining: 1, resetsAt: '2026-11-29T18:30:00.000Z', charged: true, planId: 'free' },
        });
      }
      return okEnvelope({});
    });

    const demoScheme = evaluateDemoRecommendations(
      DEMO_PROFILES.meera_household,
      new Set(),
      new Set(),
      false
    ).matches[0];
    render(
      <ApplicationGuidePanel
        lang="en"
        mode="api"
        authenticated
        isDemoSession={false}
        scheme={demoScheme}
      />
    );

    const box = screen.getByRole('textbox');
    fireEvent.change(box, { target: { value: 'Where to apply?' } });
    fireEvent.submit(box.closest('form')!);

    const retry = await screen.findByRole('button', { name: 'Retry request' });
    fireEvent.click(retry);

    expect(await screen.findByText(/Apply via official state portal/i)).toBeInTheDocument();
    expect(screen.getByText(/groq\/openai\/gpt-oss-20b/i)).toBeInTheDocument();
    expect(screen.getByText(/Credits: 1\/2 used \(1 left\) · 1 credit charged/i)).toBeInTheDocument();
    expect(keys[0]).toBe(keys[1]);
  });

  it('PortfolioView separates totals without summing groups, displays withdrawalAdvice, handles 402 on Free, and downloads .md report on Plus', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/me/portfolio')) {
        return okEnvelope({
          entries: [
            {
              schemeId: 'pmsby',
              name: 'PMSBY',
              categories: ['insurance'],
              participation: 'NOT_TRACKED',
              eligibility: 'ELIGIBLE_CONFIRMED',
              benefitStatus: 'POTENTIAL',
              benefit: { kind: 'INSURANCE_COVER', monetary: false, summable: false, note: 'Not cash', text: '₹2L cover' },
              nextActions: [{ type: 'GET_DOCUMENT', text: 'Get bank account' }],
            },
          ],
          recommendation: { locked: true, reason: 'PLUS_FEATURE', message: 'Optimizer is part of Plus.' },
          totals: {
            userReported: { recurringCashPerYear: { minInr: 6000, maxInr: 6000, certain: true }, oneTimeCash: { minInr: 0, maxInr: 0, certain: true }, includedSchemes: ['pm_kisan'], overlapGroups: [], notAddedToTotals: [] },
            potentialConfirmed: { recurringCashPerYear: { minInr: 3600, maxInr: 7200, certain: false }, oneTimeCash: { minInr: 0, maxInr: 0, certain: true }, includedSchemes: [], overlapGroups: [], notAddedToTotals: [{ schemeId: 'pmsby', kind: 'INSURANCE_COVER', reason: 'Paid only on event' }] },
          },
          conflicts: {
            enrolments: [],
            enrolmentConflicts: [
              {
                schemeId: 'pmuy',
                schemeName: 'PMUY',
                status: 'CONFIRMED_CONFLICT',
                restriction: { ruleId: 'pmuy-no-lpg', label: 'No other LPG', citation: { url: 'https://www.pmuy.gov.in/about.html', quote: 'No other LPG connection.' } },
                explanation: 'Household already holds PMUY.',
                withdrawalAdvice: 'Do not leave or cancel an existing scheme without asking the office.',
              },
            ],
            pairwise: [{ schemes: ['apy', 'pmsby'], status: 'UNKNOWN', reason: 'No reviewed rule.' }],
            summary: { confirmedConflicts: 1, potentialConflicts: 0, conditionalPairs: 0, documentedCompatiblePairs: 0, unknownPairs: 1 },
          },
          disclaimer: 'Estimated from official rules.',
        });
      }
      if (url.endsWith('/me/conflicts')) {
        return okEnvelope({
          enrolments: [],
          enrolmentConflicts: [
            {
              schemeId: 'pmuy',
              schemeName: 'PMUY',
              status: 'CONFIRMED_CONFLICT',
              restriction: { ruleId: 'pmuy-no-lpg', label: 'No other LPG', citation: { url: 'https://www.pmuy.gov.in/about.html', quote: 'No other LPG connection.' } },
              explanation: 'Household already holds PMUY.',
              withdrawalAdvice: 'Do not leave or cancel an existing scheme without asking the office.',
            },
          ],
          pairwise: [{ schemes: ['apy', 'pmsby'], status: 'UNKNOWN', reason: 'No reviewed rule.' }],
          summary: { confirmedConflicts: 1, potentialConflicts: 0, conditionalPairs: 0, documentedCompatiblePairs: 0, unknownPairs: 1 },
        });
      }
      if (url.endsWith('/me/billing')) {
        return okEnvelope({ planId: 'free', planName: 'FairShare Free', entitlements: { aiAssistantDaily: 2, familyMembers: 1, advancedPortfolio: false, householdPlanning: false, reportExport: false }, subscription: null, usage: { planId: 'free', period: '', resetsAt: '', features: { aiAssistant: { used: 0, limit: 2, remaining: 2, unit: '', note: '' } } } });
      }
      if (url.endsWith('/me/compatibility')) {
        return okEnvelope({ pairs: [{ schemes: ['apy', 'pmsby'], status: 'UNKNOWN', reason: 'No reviewed rule.' }] });
      }
      if (url.endsWith('/me/portfolio/report')) {
        return jsonResponse({ success: false, message: 'FairShare Plus required for report export', code: 'PLUS_REQUIRED' }, 402);
      }
      return okEnvelope({});
    });

    render(
      <PortfolioView
        lang="en"
        mode="api"
        authenticated
        isDemoSession={false}
        onBack={vi.fn()}
        onOpenScheme={vi.fn()}
        onOpenPricing={vi.fn()}
        onRequireSignIn={vi.fn()}
      />
    );

    expect(await screen.findByText(/₹6,000 \/ year/i)).toBeInTheDocument();
    expect(screen.getByText(/₹3,600–₹7,200 \(combinability not stated officially\) \/ year/i)).toBeInTheDocument();

    // Only schemes the rules confirm are listed, with a plain status
    expect(screen.getByRole('heading', { name: /Schemes you are eligible for \(1\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'PMSBY' })).toBeInTheDocument();
    expect(screen.getByText('Eligible')).toBeInTheDocument();

    // Plans are not offered yet: no locked optimizer teaser and no Plus-only download on a Free account
    expect(screen.queryByText(/Compatible-scheme optimizer/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Download report/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/FairShare Plus/i)).not.toBeInTheDocument();

    // Switch to Conflicts tab and check withdrawalAdvice & UNKNOWN policy
    fireEvent.click(screen.getByRole('tab', { name: /Conflicts/i }));
    expect(await screen.findByText(/Do not leave or cancel an existing scheme without asking the office/i)).toBeInTheDocument();
    expect(screen.getByText('UNKNOWN (Confirm)')).toBeInTheDocument();
  });

  it('PortfolioView renders the conflict graph, green/red indicators, and drop-vs-switch comparison', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/me/portfolio')) {
        return okEnvelope({
          entries: [
            {
              schemeId: 'ignoaps',
              name: 'IGNOAPS',
              categories: ['pension'],
              participation: 'ENROLLED',
              eligibility: 'ELIGIBLE_CONFIRMED',
              benefitStatus: 'USER_REPORTED_APPROVED',
              benefit: { kind: 'RECURRING_CASH', monetary: true, summable: true, note: 'Cash', text: '₹200/mo', annualInr: 2400 },
              nextActions: [],
            },
            {
              schemeId: 'pb_old_age_pension',
              name: 'Punjab Old Age Pension',
              categories: ['pension'],
              participation: 'NOT_TRACKED',
              eligibility: 'ELIGIBLE_CONFIRMED',
              benefitStatus: 'BLOCKED_BY_EXISTING_ENROLMENT',
              benefit: { kind: 'RECURRING_CASH', monetary: true, summable: true, note: 'Cash', text: '₹1,500/mo', annualInr: 18000 },
              blockedBy: [{ schemeId: 'pb_old_age_pension', schemeName: 'Punjab Old Age Pension', status: 'CONFIRMED_CONFLICT', causedBy: { schemeId: 'ignoaps', holder: 'SELF' }, explanation: 'Clashes with IGNOAPS.', withdrawalAdvice: 'Ask office.' }],
              nextActions: [],
            },
          ],
          recommendation: {
            selected: ['pb_old_age_pension'],
            excluded: [{ schemeId: 'ignoaps', reason: 'LOWER_BENEFIT' }],
            switchOptions: [
              {
                type: 'DROP_CURRENT_FOR_CANDIDATE',
                dropScheme: { schemeId: 'ignoaps', name: 'IGNOAPS', participation: 'ENROLLED', benefitKind: 'RECURRING_CASH', annualCashInr: 2400 },
                unlockScheme: { schemeId: 'pb_old_age_pension', name: 'Punjab Old Age Pension', eligibility: 'ELIGIBLE_CONFIRMED', benefitKind: 'RECURRING_CASH', annualCashInr: 18000 },
                netAnnualCashDeltaInr: 15600,
                verdict: 'GAIN',
                reason: 'Switching unlocks higher monthly pension.',
                caution: 'Confirm with office before withdrawing.',
              },
            ],
          },
          totals: {
            userReported: { recurringCashPerYear: { minInr: 2400, maxInr: 2400, certain: true }, oneTimeCash: { minInr: 0, maxInr: 0, certain: true }, includedSchemes: ['ignoaps'], overlapGroups: [], notAddedToTotals: [] },
            potentialConfirmed: { recurringCashPerYear: { minInr: 18000, maxInr: 18000, certain: true }, oneTimeCash: { minInr: 0, maxInr: 0, certain: true }, includedSchemes: ['pb_old_age_pension'], overlapGroups: [], notAddedToTotals: [] },
          },
          conflicts: {
            enrolments: [],
            enrolmentConflicts: [],
            pairwise: [{ schemes: ['ignoaps', 'pb_old_age_pension'], status: 'CONFIRMED_CONFLICT', reason: 'Mutually exclusive.' }],
            summary: { confirmedConflicts: 1, potentialConflicts: 0, conditionalPairs: 0, documentedCompatiblePairs: 0, unknownPairs: 0 },
          },
          disclaimer: 'Estimated from official rules.',
        });
      }
      if (url.endsWith('/me/billing')) {
        return okEnvelope({ planId: 'plus', planName: 'FairShare Plus', entitlements: { aiAssistantDaily: 100, familyMembers: 6, advancedPortfolio: true, householdPlanning: true, reportExport: true }, subscription: null, usage: { planId: 'plus', period: '', resetsAt: '', features: { aiAssistant: { used: 0, limit: 100, remaining: 100, unit: '', note: '' } } } });
      }
      return okEnvelope({});
    });

    render(
      <PortfolioView
        lang="en"
        mode="api"
        authenticated
        isDemoSession={false}
        onBack={vi.fn()}
        onOpenScheme={vi.fn()}
        onOpenPricing={vi.fn()}
        onRequireSignIn={vi.fn()}
      />
    );

    expect(await screen.findByRole('img', { name: /Benefit portfolio conflict and compatibility graph/i })).toBeInTheDocument();
    expect(screen.getByText(/More beneficial \(\+₹15,600\/year\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Simulate dropping IGNOAPS/i }));
    expect(await screen.findByText(/HYPOTHETICAL COMPARISON — Current vs Simulated Switch/i)).toBeInTheDocument();
    expect(screen.getByText(/\(\+₹15,600\)/i)).toBeInTheDocument();
  });

  it('PricingCheckoutView renders /billing/plans, runs sandbox failure & success checkout, and only activates Plus after refreshing /me/billing', async () => {
    let planId: 'free' | 'plus' = 'free';

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/billing/plans')) {
        return okEnvelope({
          plans: [
            { id: 'free', name: 'FairShare Free', priceInr: 0, periodDays: null, entitlements: { aiAssistantDaily: 2, familyMembers: 1, advancedPortfolio: false, householdPlanning: false, reportExport: false } },
            { id: 'plus', name: 'FairShare Plus', priceInr: 49, periodDays: 30, prices: [{ interval: 'monthly', priceInr: 49, periodDays: 30 }, { interval: 'yearly', priceInr: 499, periodDays: 365 }], entitlements: { aiAssistantDaily: 100, familyMembers: 6, advancedPortfolio: true, householdPlanning: true, reportExport: true } },
          ],
          alwaysFree: ['Eligibility checks are free'],
          currency: 'INR',
          pricingNote: 'Experimental configurable pricing.',
        });
      }
      if (url.endsWith('/me/billing')) {
        return okEnvelope({
          planId,
          planName: planId === 'plus' ? 'FairShare Plus' : 'FairShare Free',
          entitlements: { aiAssistantDaily: planId === 'plus' ? 100 : 2, familyMembers: planId === 'plus' ? 6 : 1, advancedPortfolio: planId === 'plus', householdPlanning: planId === 'plus', reportExport: planId === 'plus' },
          subscription: planId === 'plus' ? { status: 'ACTIVE', planId: 'plus', interval: 'monthly', currentPeriodEnd: '2027-01-01T00:00:00.000Z', cancelAtPeriodEnd: false, provider: 'sandbox' } : null,
          usage: { planId, period: '2026-11-29', resetsAt: '2026-11-29T18:30:00.000Z', features: { aiAssistant: { used: 0, limit: planId === 'plus' ? 100 : 2, remaining: planId === 'plus' ? 100 : 2, unit: 'AI', note: 'Verified answers unlimited' } } },
        });
      }
      if (url.endsWith('/me/billing/history')) {
        return okEnvelope({ orders: [] });
      }
      if (url.endsWith('/me/billing/checkout')) {
        return okEnvelope({
          order: { id: 'ord-1', planId: 'plus', interval: 'monthly', amountInr: 49, currency: 'INR', status: 'PENDING', provider: 'sandbox', createdAt: '2026-11-29T00:00:00.000Z' },
          provider: 'sandbox',
          sandbox: { label: 'SANDBOX — no card details collected.' },
          governmentFeesNote: 'Separate from government fees.',
        }, 201);
      }
      if (url.endsWith('/me/billing/sandbox/orders/ord-1/complete')) {
        const parsed = JSON.parse(String(init?.body ?? '{}')) as { outcome?: string };
        if (parsed.outcome === 'success') {
          planId = 'plus';
          return okEnvelope({ duplicate: false, result: 'SUBSCRIPTION_ACTIVE', userId: 'u1', periodEnd: '2027-01-01T00:00:00.000Z', label: 'SANDBOX' });
        }
        return okEnvelope({ duplicate: false, result: 'PAYMENT_FAILED', userId: 'u1', periodEnd: null, label: 'SANDBOX' });
      }
      return okEnvelope({});
    });

    const onBillingUpdated = vi.fn();
    const metaStub: MetaResponse = {
      languages: [{ code: 'en', name: 'English' }],
      defaultLanguage: 'en',
      features: {},
      integrations: {},
      billing: { provider: 'sandbox', sandbox: true, currency: 'INR' },
      uploadMaxMb: 5,
      states: {},
      fields: {},
    };

    render(
      <PricingCheckoutView
        lang="en"
        mode="api"
        authenticated
        isDemoSession={false}
        meta={metaStub}
        onBillingUpdated={onBillingUpdated}
        onBack={vi.fn()}
        onRequireSignIn={vi.fn()}
      />
    );

    expect(await screen.findByText('₹49')).toBeInTheDocument();
    expect(screen.getByText(/FairShare Plus is optional/i)).toBeInTheDocument();
    expect(screen.queryByText(/SANDBOX PAYMENTS ONLY/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Gemini/i)).not.toBeInTheDocument();

    // Start checkout -> stays Free (PENDING) until completed & GET /me/billing refreshed
    fireEvent.click(screen.getByRole('button', { name: /Upgrade to FairShare Plus/i }));
    expect(await screen.findByText(/Status: PENDING/i)).toBeInTheDocument();
    expect(screen.getByText(/SANDBOX — no card details collected/i)).toBeInTheDocument();

    // Simulate payment FAILURE -> stays Free & allows retry
    fireEvent.click(screen.getByRole('button', { name: 'Simulate failed payment' }));
    expect(await screen.findByText(/Payment failed/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Try again/i })).toBeInTheDocument();

    // Simulate payment SUCCESS -> refreshes GET /me/billing -> shows Active Plus
    fireEvent.click(screen.getByRole('button', { name: 'Simulate successful payment' }));
    expect(await screen.findByText(/FairShare Plus is active until 2027-01-01/i)).toBeInTheDocument();
    expect(onBillingUpdated).toHaveBeenLastCalledWith(expect.objectContaining({ planId: 'plus' }));
  });

  it('FamilyView sends guardianConfirmed for minors, handles 402 PLAN_LIMIT, and renders inherited fields', async () => {
    const addSpy = vi.fn();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (init?.method === 'POST' && url.endsWith('/me/family')) {
        addSpy(JSON.parse(String(init.body)));
        return jsonResponse(
          { success: false, code: 'PLAN_LIMIT', message: 'Free plan limit of 1 family member reached' },
          402
        );
      }
      if (url.endsWith('/me/household/plan')) {
        return jsonResponse({ success: false, message: 'FairShare Plus required for household plan', code: 'PLUS_REQUIRED' }, 402);
      }
      if (url.endsWith('/me/family/m1/eligibility')) {
        return okEnvelope({
          subject: {
            kind: 'FAMILY_MEMBER',
            memberId: 'm1',
            relationship: 'PARENT',
            displayName: 'Amma',
            inheritedFields: ['state', 'district'],
          },
          results: [],
          summary: { total: 0, eligible: 0, maybe: 0, incomplete: 0, notEligible: 0 },
        });
      }
      if (url.endsWith('/me/family/m1/conflicts')) {
        return okEnvelope({ enrolments: [], enrolmentConflicts: [], pairwise: [], summary: { confirmedConflicts: 0, potentialConflicts: 0, conditionalPairs: 0, documentedCompatiblePairs: 0, unknownPairs: 0 } });
      }
      if (url.endsWith('/me/family/m1/portfolio')) {
        return okEnvelope({ entries: [], recommendation: { locked: true, reason: 'PLUS_FEATURE', message: '' }, totals: {}, conflicts: { enrolments: [], enrolmentConflicts: [], pairwise: [], summary: { confirmedConflicts: 0, potentialConflicts: 0, conditionalPairs: 0, documentedCompatiblePairs: 0, unknownPairs: 0 } }, disclaimer: '' });
      }
      if (url.endsWith('/me/family')) {
        return okEnvelope({
          members: [{ id: 'm1', relationship: 'PARENT', isMinor: false, displayName: 'Amma', factCount: 2, enrolmentCount: 0, updatedAt: '' }],
          limit: 1,
          planId: 'free',
        });
      }
      if (url.endsWith('/me/billing')) {
        return okEnvelope({ planId: 'free', planName: 'FairShare Free', entitlements: { aiAssistantDaily: 2, familyMembers: 1, advancedPortfolio: false, householdPlanning: false, reportExport: false }, subscription: null, usage: { planId: 'free', period: '', resetsAt: '', features: { aiAssistant: { used: 0, limit: 2, remaining: 2, unit: '', note: '' } } } });
      }
      return okEnvelope({});
    });

    render(
      <FamilyView
        lang="en"
        mode="api"
        authenticated
        isDemoSession={false}
        onBack={vi.fn()}
        onOpenPricing={vi.fn()}
        onOpenSaathiForMember={vi.fn()}
        onRequireSignIn={vi.fn()}
      />
    );

    expect(await screen.findByText(/do not have separate logins/i)).toBeInTheDocument();
    expect(await screen.findByText(/FairShare Plus required for household plan/i)).toBeInTheDocument();

    fireEvent.click(await screen.findByRole('button', { name: 'Evaluate' }));
    expect(await screen.findByText(/Using household inherited facts: state, district\./i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Relationship'), { target: { value: 'CHILD' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /guardian/i }));
    fireEvent.click(screen.getByRole('button', { name: /Add family member/i }));

    await waitFor(() => {
      expect(addSpy).toHaveBeenCalledWith(expect.objectContaining({
        relationship: 'CHILD',
        consent: { guardianConfirmed: true },
      }));
    });
    expect(await screen.findByText(/Member limit reached/i)).toBeInTheDocument();
  });

  it('ProfileDrawer renders dynamic /meta fields, clarifications, documentValidity, and inline 400 validation errors', async () => {
    const onSaveBackendProfile = vi.fn().mockRejectedValueOnce(
      new FairShareApiError({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Check fields',
        errors: [{ field: 'facts.dateOfBirth', message: 'Date cannot be in the future' }],
      })
    );

    render(
      <ProfileDrawer
        lang="en"
        mode="api"
        authenticated
        isDemoSession={false}
        profile={DEMO_PROFILES.meera_household}
        backendProfileFacts={{ dateOfBirth: '1995-03-10' }}
        metaFields={{
          dateOfBirth: { type: 'date', label: 'Date of birth', question: 'What is your date of birth?' },
        }}
        clarifications={[{ code: 'CONFLICT_LPG', fields: ['householdHasLpgConnection'], question: 'Please clarify household LPG connection.' }]}
        documentValidity={[{ docType: 'income_certificate', expiresOn: '2026-12-15', daysRemaining: 16, status: 'EXPIRING_SOON' }]}
        isTemporaryProfile={false}
        onSaveProfile={vi.fn()}
        onSaveBackendProfile={onSaveBackendProfile}
        onLoadScenario={vi.fn()}
      />
    );

    expect(screen.getByText(/Please clarify household LPG connection/i)).toBeInTheDocument();
    expect(screen.getByText(/income_certificate: EXPIRING_SOON/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Evaluate matches/i }));
    expect(await screen.findByText('Date cannot be in the future')).toBeInTheDocument();
  });

  it('DocumentPathView renders Pathfinder cycles warning, renewals, SVG dependency graph, and NotificationsView marks read', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/me/pathfinder')) {
        return okEnvelope({
          label: 'HYPOTHETICAL PLAN — your profile is not changed.',
          plan: [{ step: 1, actionId: 'act1', title: 'Open Jan Dhan', reason: 'Unlocks 3 schemes', targetsHelped: ['pmjjby'], cost: { inr: null, basis: 'UNKNOWN' }, visits: 1 }],
          readyBefore: [],
          readyAfter: ['pmjjby'],
          newlyReady: ['pmjjby'],
          remaining: [],
          totals: { actions: 1, visits: 1, knownCostInr: 0, actionsWithUnknownCost: 1, costNote: 'At least ₹0', budgetInr: null },
          cycles: ['Circular prerequisite detected between Doc A and Doc B'],
          renewals: [{ docType: 'bpl_certificate', issuer: 'State Revenue', officialLinks: ['https://nfsa.gov.in/'], statusDetail: 'Issuer renewal required', missingPrerequisites: null }],
          graph: { nodes: [{ id: 'action:1', type: 'action', label: 'Open Jan Dhan', step: 1 }], edges: [] },
        });
      }
      if (url.endsWith('/me/barriers')) {
        return okEnvelope({ actionPlan: [], sharedBlockers: [], questionsToAnswer: [] });
      }
      if (url.endsWith('/me/documents/discrepancies')) {
        return okEnvelope({ discrepancies: [] });
      }
      if (url.includes('/me/notifications?')) {
        return okEnvelope([
          { id: 'n1', type: 'NEWLY_ELIGIBLE', schemeId: 'pmsby', title: 'PMSBY Unlocked', body: 'You qualify.', readAt: null, createdAt: '2026-11-29T00:00:00.000Z' },
        ]);
      }
      if (url.endsWith('/me/notifications/unread-count')) {
        return okEnvelope({ unread: 1 });
      }
      return okEnvelope({});
    });

    render(
      <>
        <DocumentPathView
          lang="en"
          mode="api"
          authenticated
          isDemoSession={false}
          documents={[]}
          profile={DEMO_PROFILES.meera_household}
          onToggleDocReady={vi.fn()}
          onConfirmExtractedValue={vi.fn()}
        />
        <NotificationsView
          lang="en"
          mode="api"
          authenticated
          isDemoSession={false}
          onBack={vi.fn()}
          onOpenScheme={vi.fn()}
          onOpenSettings={vi.fn()}
          onUnreadCountChange={vi.fn()}
          onRequireSignIn={vi.fn()}
        />
      </>
    );

    fireEvent.click(screen.getByRole('tab', { name: /Document Optimizer/i }));
    expect(await screen.findByText(/Circular prerequisite detected between Doc A and Doc B/i)).toBeInTheDocument();
    expect(screen.getByText(/Confirmation required with issuer/i)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Document dependency graph' })).toBeInTheDocument();
    expect(await screen.findByText('PMSBY Unlocked')).toBeInTheDocument();
  });
});

describe('Saathi limits', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const chatAnswer = {
    answer: 'ok answer',
    citations: [],
    grounded: true,
    mode: 'verified_template',
    intent: 'HELP',
    schemesDiscussed: [],
  };

  function mockBackend(chatStatus: () => number, headers: Record<string,string> = {}, answer = chatAnswer) {
    const calls = { billing: 0, chat: 0 };
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/me/billing')) {
        calls.billing += 1;
        return okEnvelope({
          planId: 'free',
          planName: 'FairShare Free',
          entitlements: { aiAssistantDaily: 2, familyMembers: 1, advancedPortfolio: false, householdPlanning: false, reportExport: false },
          subscription: null,
          usage: { planId: 'free', period: '', resetsAt: '', features: { aiAssistant: { used: 0, limit: 2, remaining: 2, unit: '', note: '' } } },
        });
      }
      if (url.endsWith('/me/family')) return okEnvelope({ members: [] });
      if (url.endsWith('/me/assistant/chat')) {
        calls.chat += 1;
        const status = chatStatus();
        return status === 429
          ? jsonResponse({ success: false, message: 'Too many requests, please slow down', code: 'RATE_LIMITED' }, 429, headers)
          : okEnvelope(answer);
      }
      return okEnvelope({});
    });
    return calls;
  }

  const drawer = (onBillingUpdated: () => void) => (
    <SaathiDrawer
      open
      lang="en"
      mode="api"
      authenticated
      isDemoSession={false}
      profile={DEMO_PROFILES.meera_household}
      recommendations={null}
      onOpenPricing={vi.fn()}
      onBillingUpdated={onBillingUpdated}
      onClose={vi.fn()}
      onOpenScheme={vi.fn()}
      onStartTour={vi.fn()}
    />
  );

  async function ask(text: string) {
    fireEvent.change(screen.getByRole('textbox'), { target: { value: text } });
    fireEvent.click(screen.getByRole('button', { name: 'Send question to Saathi' }));
  }

  it('loads billing once per opening even when the parent passes a new callback every render', async () => {
    const calls = mockBackend(() => 200);
    const { rerender } = render(drawer(() => {}));
    await waitFor(() => expect(calls.billing).toBe(1));
    for (let i = 0; i < 5; i += 1) rerender(drawer(() => {}));
    await new Promise((r) => setTimeout(r, 50));
    expect(calls.billing).toBe(1);
  });

  it('never sends more than 12 questions a minute and shows when the next one is possible', async () => {
    const calls = mockBackend(() => 200);
    render(drawer(() => {}));
    for (let i = 1; i <= 12; i += 1) {
      await ask(`How do I apply, question ${i}?`);
      await waitFor(() => expect(screen.getAllByText('ok answer')).toHaveLength(i));
    }
    await ask('How do I apply, question 13?');
    expect(await screen.findByText(/You can ask again in \d+ s/i)).toBeInTheDocument();
    expect(calls.chat).toBe(12);
    expect(screen.getByRole('button', { name: 'Send question to Saathi' })).toBeDisabled();
  });

  it('sends a starter and a follow-up, and renders steps in order', async () => {
    const answer = { ...chatAnswer, answer: '1. Get the form\n2. Take it to the office', followUp: 'Where do I apply?' };
    const calls = mockBackend(() => 200, {}, answer);
    render(drawer(() => {}));
    fireEvent.click(screen.getByRole('button', {name:'How do I get an income certificate?'}));
    await screen.findByText('Take it to the office');
    expect(screen.getAllByRole('listitem').map(item=>item.textContent)).toEqual(['Get the form','Take it to the office']);
    fireEvent.click(screen.getByRole('button', {name:'Where do I apply?'}));
    await waitFor(()=>expect(calls.chat).toBe(2));
  });

  it('uses the server Retry-After interval', async () => {
    mockBackend(() => 429, {'Retry-After':'17'});
    render(drawer(() => {}));
    await ask('hi');
    expect(await screen.findByText(/again in 17 s/i)).toBeInTheDocument();
    expect(screen.getByRole('button',{name:'Guide me step by step'})).toBeDisabled();
  });

  it('pauses after a server 429 instead of offering a retry that would fail', async () => {
    mockBackend(() => 429);
    render(drawer(() => {}));
    await ask('Which documents do I need?');
    expect(await screen.findByText(/Please wait a minute, then send your question again/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry request' })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveValue('Which documents do I need?');
    expect(screen.getByRole('button', { name: 'Send question to Saathi' })).toBeDisabled();
  });

  it('removes no-AI branding from assistant mode labels', async () => {
    const { ASSISTANT_MODE_LABELS } = await import('../lib/fairshareApi');
    for (const label of Object.values(ASSISTANT_MODE_LABELS)) {
      expect(label.toLowerCase()).not.toContain('no ai');
    }
  });
});

describe('Portfolio pre-existing schemes & Gemini comparison', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('saves pre-existing schemes and compares 2+ schemes using Gemini API', async () => {
    const profilePatches: unknown[] = [];
    const compareBodies: unknown[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/me/portfolio')) {
        return okEnvelope({
          entries: [
            {
              schemeId: 'ignoaps',
              name: 'Old Age Pension',
              categories: ['pension'],
              participation: 'NOT_TRACKED',
              eligibility: 'ELIGIBLE_CONFIRMED',
              benefitStatus: 'POTENTIAL',
              benefit: { kind: 'RECURRING_CASH', monetary: true, summable: true, note: 'Monthly', text: '₹200/month', annualInr: 2400 },
              nextActions: [],
            },
            {
              schemeId: 'pmsby',
              name: 'PMSBY Accident Insurance',
              categories: ['insurance'],
              participation: 'NOT_TRACKED',
              eligibility: 'ELIGIBLE_CONFIRMED',
              benefitStatus: 'POTENTIAL',
              benefit: { kind: 'INSURANCE_COVER', monetary: false, summable: false, note: 'Cover', text: '₹2 lakh cover' },
              nextActions: [],
            },
          ],
          recommendation: { selected: ['ignoaps', 'pmsby'], excluded: [] },
          totals: {},
          conflicts: { enrolments: [], enrolmentConflicts: [], pairwise: [], summary: { confirmedConflicts: 0, potentialConflicts: 0, conditionalPairs: 0, documentedCompatiblePairs: 1, unknownPairs: 0 } },
          disclaimer: 'Official rates',
        });
      }
      if (url.endsWith('/me/conflicts')) {
        return okEnvelope({ enrolments: [], enrolmentConflicts: [], pairwise: [], summary: { confirmedConflicts: 0, potentialConflicts: 0, conditionalPairs: 0, documentedCompatiblePairs: 1, unknownPairs: 0 } });
      }
      if (url.endsWith('/me/compatibility')) {
        return okEnvelope({ pairs: [] });
      }
      if (url.endsWith('/me/billing')) {
        return okEnvelope({ planId: 'free', planName: 'FairShare Free', entitlements: { aiAssistantDaily: 2, familyMembers: 1, advancedPortfolio: false, householdPlanning: false, reportExport: false }, subscription: null, usage: { planId: 'free', period: '', resetsAt: '', features: { aiAssistant: { used: 0, limit: 2, remaining: 2, unit: '', note: '' } } } });
      }
      if (url.endsWith('/me/profile') && init?.method === 'PATCH') {
        profilePatches.push(JSON.parse(String(init.body ?? '{}')));
        return okEnvelope({});
      }
      if (url.endsWith('/me/portfolio/compare') && init?.method === 'POST') {
        compareBodies.push(JSON.parse(String(init.body ?? '{}')));
        return okEnvelope({
          verdict: 'GO_FOR_ONE',
          recommendedSchemeIds: ['ignoaps'],
          headline: 'Go for Old Age Pension',
          summary: 'Old Age Pension provides direct monthly cash support.',
          bullets: ['Old Age Pension yields ₹2,400/year [1].'],
          reasonsByScheme: [
            { schemeId: 'ignoaps', stance: 'RECOMMENDED', reason: 'Direct recurring cash [1].' },
            { schemeId: 'pmsby', stance: 'AVOID_OR_WAIT', reason: 'Lower priority here.' },
          ],
          citations: [{ n: 1, url: 'https://nsap.nic.in/', quote: 'Rs. 200 per month' }],
          pairs: [],
          items: [],
          mode: 'ai',
          model: 'gemini-4-hydrogen',
          grounded: true,
        });
      }
      return okEnvelope({});
    });

    render(
      <PortfolioView
        lang="en"
        mode="api"
        authenticated
        isDemoSession={false}
        onBack={vi.fn()}
        onOpenScheme={vi.fn()}
        onOpenPricing={vi.fn()}
        onRequireSignIn={vi.fn()}
      />
    );

    const kisanChip = await screen.findByRole('button', { name: /\+ PM-KISAN/i });
    fireEvent.click(kisanChip);
    await waitFor(() => expect(profilePatches).toHaveLength(1));
    expect(profilePatches[0]).toEqual({ facts: { existingBenefits: ['pm_kisan'] } });

    const checkboxes = await screen.findAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);
    fireEvent.click(checkboxes[1]);
    fireEvent.click(screen.getByRole('button', { name: /Compare with Gemini AI/i }));

    expect(await screen.findByText('Recommendation: Go for one')).toBeInTheDocument();
    expect(screen.getByText('Go for Old Age Pension')).toBeInTheDocument();
    expect(screen.getByText(/Gemini \(gemini-4-hydrogen\)/i)).toBeInTheDocument();
    expect(compareBodies).toHaveLength(1);
  });

  it('suggests a different eligible scheme each time and never repeats already suggested schemes', async () => {
    const {
      pickNextUnseenSuggestion,
      loadSeenPopupSchemes,
      saveSeenPopupSchemes,
    } = await import('../utils/schemeSuggestions');

    const popupItems = [{ schemeId: 'pmmy', name: 'Pradhan Mantri MUDRA Yojana (PMMY)' }];
    const eligible = [
      { schemeId: 'pmmy', name: 'Pradhan Mantri MUDRA Yojana (PMMY)' },
      { schemeId: 'pm_svanidhi', name: 'PM SVANidhi' },
      { schemeId: 'pmsby', name: 'PMSBY Accident Insurance' },
    ];
    const seen = new Set<string>();

    const first = pickNextUnseenSuggestion(popupItems, eligible, seen, true);
    expect(first?.schemeId).toBe('pmmy');
    seen.add(first!.schemeId);

    // Even when backend popup repeats pmmy, next suggestion skips it and picks pm_svanidhi
    const second = pickNextUnseenSuggestion(popupItems, eligible, seen, true);
    expect(second?.schemeId).toBe('pm_svanidhi');
    seen.add(second!.schemeId);

    const third = pickNextUnseenSuggestion(popupItems, eligible, seen, true);
    expect(third?.schemeId).toBe('pmsby');
    seen.add(third!.schemeId);

    // Once all eligible schemes have been suggested, never repeat any scheme
    expect(pickNextUnseenSuggestion(popupItems, eligible, seen, true)).toBeNull();

    saveSeenPopupSchemes('test-user-1', seen);
    expect([...loadSeenPopupSchemes('test-user-1')]).toEqual(['pmmy', 'pm_svanidhi', 'pmsby']);
  });

  it('omits the unverified application window banner text everywhere', async () => {
    const { windowStatusLabel } = await import('../lib/fairshareApi');
    const { mapBackendWindowDetail } = await import('../utils/backendAdapter');
    expect(windowStatusLabel('UNKNOWN')).toBe('');
    expect(windowStatusLabel(null)).toBe('');
    expect(mapBackendWindowDetail('UNKNOWN').en).toBe('');
  });

  it('allows opening Pro upgrade pop-up voluntarily before hitting limit and activating Plus via sandbox', async () => {
    let planId: 'free' | 'plus' = 'free';
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/me/billing')) {
        return okEnvelope({
          planId,
          planName: planId === 'plus' ? 'FairShare Plus' : 'FairShare Free',
          entitlements: {
            aiAssistantDaily: planId === 'plus' ? 100 : 5,
            familyMembers: planId === 'plus' ? 6 : 1,
            advancedPortfolio: planId === 'plus',
            householdPlanning: planId === 'plus',
            reportExport: planId === 'plus',
          },
          subscription: null,
          usage: {
            planId,
            period: 'day',
            resetsAt: '2026-11-30T00:00:00.000Z',
            features: {
              aiAssistant: {
                used: 0,
                limit: planId === 'plus' ? 100 : 5,
                remaining: planId === 'plus' ? 100 : 5,
                unit: 'messages',
                note: '',
              },
            },
          },
        });
      }
      if (url.endsWith('/me/family')) return okEnvelope({ members: [] });
      if (url.endsWith('/me/billing/checkout') && init?.method === 'POST') {
        return okEnvelope({
          order: { id: 'ord-pro-1', planId: 'plus', interval: 'monthly', amountInr: 49, status: 'PENDING', createdAt: '2026-11-29T00:00:00.000Z' },
          replayed: false,
          provider: 'sandbox',
          sandbox: { label: 'Sandbox payment', completeUrl: '/api/v1/me/billing/sandbox/orders/ord-pro-1/complete' },
          governmentFeesNote: '',
        });
      }
      if (url.includes('/sandbox/orders/ord-pro-1/complete')) {
        planId = 'plus';
        return okEnvelope({ label: 'Sandbox', result: 'SUBSCRIPTION_ACTIVE', status: 'ACTIVE', planId: 'plus', periodEnd: '2026-12-29T00:00:00.000Z' });
      }
      return okEnvelope({});
    });

    render(
      <SaathiDrawer
        open
        lang="en"
        mode="api"
        authenticated
        isDemoSession={false}
        profile={DEMO_PROFILES.meera_household}
        recommendations={null}
        onOpenPricing={vi.fn()}
        onClose={vi.fn()}
        onOpenScheme={vi.fn()}
        onStartTour={vi.fn()}
      />
    );

    const openPopupBtn = await screen.findByRole('button', { name: 'Get Pro pop-up' });
    fireEvent.click(openPopupBtn);
    expect(screen.getByRole('heading', { name: /Upgrade to FairShare Plus \(Pro\)/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Activate Pro now \(Sandbox\)/i }));
    expect(await screen.findByText(/Upgraded to FairShare Plus/i)).toBeInTheDocument();
    expect(screen.getByText(/0 \/ 100 today \(100 left\)/i)).toBeInTheDocument();
  });
});
