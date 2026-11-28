import { evaluateDemoRecommendations } from '../data/fixtures';
import type {
  AuthSession,
  CitizenProfile,
  DataMode,
  RecommendationsResponse,
  SchemeRecommendation,
} from '../types/yojana';

const API_BASE =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

export class ApiUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApiUnavailableError';
  }
}

export interface ServiceEvaluateOptions {
  mode: DataMode;
  profile: CitizenProfile;
  readyDocIds: Set<string>;
  acknowledgedEvents: Set<string>;
  birthdaySimulationActive: boolean;
  simulateSlowMs?: number;
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new ApiUnavailableError(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } catch (err) {
    throw new ApiUnavailableError(
      err instanceof Error ? err.message : 'Network error'
    );
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function signInCitizen(
  mode: DataMode,
  credentials?: { identifier: string; passcode: string }
): Promise<AuthSession> {
  if (mode === 'demo') {
    return {
      authenticated: true,
      isDemoSession: true,
      accountId: 'demo-aarav-01',
      displayName: 'Aarav Sharma',
      authLabel: {
        en: 'Demo Citizen Session (Synthetic)',
        hi: 'डेमो नागरिक सत्र (कृत्रिम प्रोफ़ाइल)',
      },
    };
  }
  return fetchJson<AuthSession>('/auth/session', {
    method: 'POST',
    body: JSON.stringify(credentials ?? {}),
  });
}

export async function evaluateRecommendations(
  opts: ServiceEvaluateOptions
): Promise<RecommendationsResponse> {
  if (opts.simulateSlowMs && opts.simulateSlowMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, opts.simulateSlowMs));
  }
  if (opts.mode === 'demo') {
    return evaluateDemoRecommendations(
      opts.profile,
      opts.readyDocIds,
      opts.acknowledgedEvents,
      opts.birthdaySimulationActive
    );
  }
  return fetchJson<RecommendationsResponse>('/recommendations/evaluate', {
    method: 'POST',
    body: JSON.stringify({
      profile: opts.profile,
      readyDocumentIds: Array.from(opts.readyDocIds),
      acknowledgedEventIds: Array.from(opts.acknowledgedEvents),
    }),
  });
}

export async function getSchemeDetail(
  mode: DataMode,
  schemeId: string,
  opts: Omit<ServiceEvaluateOptions, 'mode'>
): Promise<SchemeRecommendation | null> {
  const result = await evaluateRecommendations({ mode, ...opts });
  return (
    result.matches.find((s) => s.schemeId === schemeId) ??
    result.nonRecommendableSchemes.find((s) => s.schemeId === schemeId) ??
    null
  );
}
