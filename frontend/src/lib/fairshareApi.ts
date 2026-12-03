// FairShare API v1 Client — strict implementation of FRONTEND_HANDOFF/examples/fairshare-api.js
// Keeps the access token strictly in memory (never localStorage), attaches X-Requested-With: tech4society,
// sends credentials: "include" for httpOnly refresh cookie, and transparently attempts one refresh on 401.

import type {
  CatalogEntry,
  CatalogFacetsResponse,
  CatalogListResponse,
  CatalogStatusResponse,
  AnonymousEligibilityResponse,
  ApiFieldError,
  ApiRootInfo,
  ApplicationRecord,
  AssistantChatResponse,
  AuthResponse,
  BackendProfileResponse,
  BackendUser,
  BarriersResponse,
  BillingCheckoutResponse,
  BillingHistoryResponse,
  BillingPlansResponse,
  BillingSandboxCompleteResponse,
  BillingStatusResponse,
  BillingUsageResponse,
  CompatibilityResponse,
  ConflictsResponse,
  DashboardResponse,
  DecisionReceipt,
  DocumentChecklistResponse,
  DocumentDiscrepanciesResponse,
  DocumentExtractionResponse,
  DocumentViewResponse,
  DocumentsListResponse,
  EligibilityDetailResponse,
  EligibilitySimulateResponse,
  FamilyEligibilityResponse,
  FamilyListResponse,
  FamilyMemberSummary,
  GoogleAuthConfigResponse,
  HouseholdPlanResponse,
  MetaResponse,
  NewlyEligibleItem,
  NotificationItem,
  NotificationPreferencesResponse,
  OnboardingResponse,
  PathfinderResponse,
  PortfolioCompareResponse,
  SchemeCommentItem,
  SchemeCommentsResponse,
  PortfolioResponse,
  ProfileQuestionItem,
  ProfileUpdateResponse,
  RefreshResponse,
  ScamCheckResponse,
  SchemeDetailResponse,
  SchemesListResponse,
} from '../types/backend';

const requestTimes: number[] = [];
function countDevelopmentRequest() {
  const now = Date.now();
  while (requestTimes.length && requestTimes[0] <= now - 60_000) requestTimes.shift();
  requestTimes.push(now);
  if (requestTimes.length === 101) console.warn('FairShare sent over 100 requests from this tab within a minute.');
}

function retryDelay(header: string | null) {
  if (!header) return undefined;
  const ms = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now();
  return Number.isFinite(ms) ? Math.max(0, ms) : undefined;
}

export class FairShareApiError extends Error {
  retryAfterMs?: number;
  status: number;
  code: string;
  errors: ApiFieldError[];
  requestId?: string;

  constructor({
    status,
    code,
    message,
    retryAfterMs,
    errors = [],
    requestId,
  }: {
    status: number;
    code: string;
    message: string;
    retryAfterMs?: number;
    errors?: ApiFieldError[];
    requestId?: string;
  }) {
    super(message);
    this.name = 'FairShareApiError';
    this.retryAfterMs = retryAfterMs;
    this.status = status;
    this.code = code;
    this.errors = errors;
    this.requestId = requestId;
  }
}

/**
 * Backend default AI failover budget (Gemini -> Groq openai/gpt-oss-20b) is 22s;
 * allow >= 30s (35s) client budget before aborting so failover can finish.
 */
export const ASSISTANT_CHAT_TIMEOUT_MS = 35_000;

export function generateIdempotencyKey(): string {
  const raw =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return raw.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
}

export function resolveBackendOrigin(): string {
  const explicitOrigin = import.meta.env?.VITE_API_ORIGIN as string | undefined;
  if (explicitOrigin && explicitOrigin.trim()) {
    return explicitOrigin.trim().replace(/\/+$/, '');
  }
  const baseV1 = import.meta.env?.VITE_API_BASE_URL as string | undefined;
  if (baseV1 && baseV1.trim()) {
    return baseV1
      .trim()
      .replace(/\/+$/, '')
      .replace(/\/api\/v1$/, '');
  }
  return 'http://localhost:5187';
}

export interface FairShareClientOptions {
  baseUrl?: string;
  accessToken?: string | null;
  onTokenChange?: (token: string | null) => void;
  onAuthExpired?: () => void;
  fetchImpl?: typeof fetch;
}

export function createFairShareClient({
  baseUrl = resolveBackendOrigin(),
  accessToken = null,
  onTokenChange = () => {},
  onAuthExpired = () => {},
  fetchImpl,
}: FairShareClientOptions = {}) {
  let currentBase = baseUrl.replace(/\/+$/, '');
  let token: string | null = accessToken;
  let inflightRefresh: Promise<RefreshResponse> | null = null;

  const setToken = (t: string | null) => {
    token = t;
    onTokenChange(t);
  };

  async function toError(res: Response): Promise<FairShareApiError> {
    const json = (await res.json().catch(() => ({}))) as {
      code?: string;
      message?: string;
      errors?: ApiFieldError[];
      requestId?: string;
    };
    return new FairShareApiError({
      retryAfterMs: retryDelay(res.headers.get("Retry-After")),
      status: res.status,
      code: json.code ?? 'HTTP_ERROR',
      message: json.message ?? `HTTP ${res.status}`,
      errors: Array.isArray(json.errors) ? json.errors : [],
      requestId: json.requestId ?? res.headers.get('X-Request-Id') ?? undefined,
    });
  }

  async function refresh(): Promise<RefreshResponse> {
    if (inflightRefresh) return inflightRefresh;
    inflightRefresh = (async () => {
      try {
        const data = await request<RefreshResponse>('POST', '/auth/refresh', {
          auth: false,
          retry: false,
        });
        setToken(data.accessToken);
        return data;
      } catch (err) {
        setToken(null);
        throw err;
      } finally {
        inflightRefresh = null;
      }
    })();
    return inflightRefresh;
  }

  async function request<T>(
    method: string,
    path: string,
    {
      body,
      auth = true,
      headers = {},
      raw = false,
      form = null,
      retry = true,
      query,
      absoluteRoot = false,
      timeoutMs,
    }: {
      body?: unknown;
      auth?: boolean;
      headers?: Record<string, string>;
      raw?: boolean;
      form?: FormData | null;
      retry?: boolean;
      query?: Record<string, string | number | boolean | undefined | null>;
      absoluteRoot?: boolean;
      timeoutMs?: number;
    } = {}
  ): Promise<T> {
    const apiRoot = absoluteRoot ? currentBase : `${currentBase}/api/v1`;
    const entries = query
      ? Object.entries(query)
          .filter(([, v]) => v !== undefined && v !== null && v !== '')
          .map(([k, v]) => [k, String(v)])
      : [];
    const qs = entries.length > 0 ? `?${new URLSearchParams(entries).toString()}` : '';

    const reqHeaders: Record<string, string> = {
      ...(form ? {} : { 'Content-Type': 'application/json' }),
      'X-Requested-With': 'tech4society',
      ...(auth && token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    };

    const activeFetch = fetchImpl ?? globalThis.fetch.bind(globalThis);
    const controller =
      typeof AbortController !== 'undefined' && timeoutMs && timeoutMs > 0
        ? new AbortController()
        : null;
    const timer = controller
      ? globalThis.setTimeout(() => controller.abort(), timeoutMs)
      : null;

    let res: Response;
    try {
      if (import.meta.env.DEV) countDevelopmentRequest();
      res = await activeFetch(`${apiRoot}${path}${qs}`, {
        method,
        credentials: 'include',
        headers: reqHeaders,
        body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
        ...(controller ? { signal: controller.signal } : {}),
      });
    } finally {
      if (timer !== null) {
        globalThis.clearTimeout(timer);
      }
    }

    if (res.status === 401 && auth && retry && token) {
      const refreshed = await refresh().then(
        () => true,
        () => false
      );
      if (refreshed) {
        return request<T>(method, path, {
          body,
          auth,
          headers,
          raw,
          form,
          retry: false,
          query,
          absoluteRoot,
          timeoutMs,
        });
      }
      onAuthExpired();
    }

    if (raw) {
      if (!res.ok) throw await toError(res);
      return res as unknown as T;
    }

    if (!res.ok) throw await toError(res);

    const json = (await res.json()) as {
      success?: boolean;
      message?: string;
      data?: T;
    };
    return (json.data !== undefined ? json.data : json) as T;
  }

  const get = <T>(
    p: string,
    o?: Parameters<typeof request>[2]
  ): Promise<T> => request<T>('GET', p, o);
  const post = <T>(
    p: string,
    body?: unknown,
    o: Parameters<typeof request>[2] = {}
  ): Promise<T> => request<T>('POST', p, { ...o, body });
  const patch = <T>(
    p: string,
    body?: unknown,
    o: Parameters<typeof request>[2] = {}
  ): Promise<T> => request<T>('PATCH', p, { ...o, body });
  const put = <T>(
    p: string,
    body?: unknown,
    o: Parameters<typeof request>[2] = {}
  ): Promise<T> => request<T>('PUT', p, { ...o, body });
  const del = <T>(
    p: string,
    o: Parameters<typeof request>[2] = {}
  ): Promise<T> => request<T>('DELETE', p, o);
  const enc = encodeURIComponent;

  return {
    get baseUrl() {
      return currentBase;
    },
    setBaseUrl(nextBase: string) {
      currentBase = nextBase.replace(/\/+$/, '');
    },
    get accessToken() {
      return token;
    },
    setAccessToken: setToken,

    // ---------------- Health & Public
    ready: () => get<{ status: string }>('/ready', { auth: false, absoluteRoot: true }),
    health: () => get<{ status: string }>('/health', { auth: false }),
    root: () => get<ApiRootInfo>('/', { auth: false }),
    meta: () => get<MetaResponse>('/meta', { auth: false }),

    schemes: {
      list: ({ category, search }: { category?: string; search?: string } = {}) =>
        get<SchemesListResponse>('/schemes', { auth: false, query: { category, search } }),
      get: (id: string) => get<SchemeDetailResponse>(`/schemes/${enc(id)}`, { auth: false }),
      checkFreshness: (id: string) =>
        post<{
          schemeId?: string;
          sourceStatus?: string;
          sourceCheckedAt?: string;
          sourceChangedAt?: string | null;
          reviewRequired?: boolean;
          status?: string;
          message?: string;
        }>(`/schemes/${enc(id)}/freshness`, undefined, { auth: false }),
      openData: (id: string) =>
        get<unknown>(`/schemes/${enc(id)}/open-data`, { auth: false }),
      comments: {
        list: (id: string) =>
          get<SchemeCommentsResponse>(`/schemes/${enc(id)}/comments`, { auth: false, retry: false }),
        create: (id: string, body: string) =>
          post<{ comment: SchemeCommentItem }>(`/schemes/${enc(id)}/comments`, { body }),
        remove: (id: string, commentId: string) =>
          del<{ deleted: boolean }>(`/schemes/${enc(id)}/comments/${enc(commentId)}`),
      },
    },

    /** Live government catalogue (synchronised from official registers; served from the database). */
    catalog: {
      list: (q: { country?: string; need?: string; bank?: string; search?: string; level?: string; state?: string; category?: string; page?: number; pageSize?: number; new?: boolean; all?: boolean } = {}) =>
        get<CatalogListResponse>("/catalog", { auth: false, query: { country: q.country || undefined, need: q.need || undefined, bank: q.bank || undefined, search: q.search || undefined, level: q.level || undefined, state: q.state || undefined, category: q.category || undefined, page: q.page, pageSize: q.pageSize, new: q.new ? "true" : undefined, all: q.all ? "true" : undefined } }),
      status: () => get<CatalogStatusResponse>("/catalog/status", { auth: false }),
      facets: (country?: string) => get<CatalogFacetsResponse>("/catalog/facets", { auth: false, query: { country: country || undefined } }),
      get: (id: string) => get<CatalogEntry>(`/catalog/${enc(id)}`, { auth: false }),
    },

    checkEligibilityAnonymously: (facts: Record<string, unknown>) =>
      post<AnonymousEligibilityResponse>('/eligibility/check', { facts }, { auth: false }),

    scamCheck: ({
      message,
      language = 'en',
      schemeId,
    }: {
      message: string;
      language?: string;
      schemeId?: string;
    }) =>
      post<ScamCheckResponse>(
        '/tools/scam-check',
        { message, language, ...(schemeId ? { schemeId } : {}) },
        { auth: false }
      ),

    plans: () => get<BillingPlansResponse>('/billing/plans', { auth: false }),

    // ---------------- Auth & Account
    auth: {
      register: async ({
        name,
        email,
        password,
      }: {
        name: string;
        email: string;
        password: string;
      }) => {
        const d = await post<AuthResponse>(
          '/auth/register',
          { name, email, password },
          { auth: false }
        );
        setToken(d.accessToken);
        return d;
      },
      login: async ({ email, password }: { email: string; password: string }) => {
        const d = await post<AuthResponse>(
          '/auth/login',
          { email, password },
          { auth: false }
        );
        setToken(d.accessToken);
        return d;
      },
      googleConfig: () =>
        get<GoogleAuthConfigResponse>('/auth/google/config', { auth: false, retry: false }),
      googleLogin: async (credential: string) => {
        const d = await post<AuthResponse>(
          '/auth/google',
          { credential },
          { auth: false, retry: false }
        );
        setToken(d.accessToken);
        return d;
      },
      refresh,
      logout: async () => {
        try {
          await post<unknown>('/auth/logout', undefined, { auth: false, retry: false });
        } finally {
          setToken(null);
        }
      },
    },

    account: {
      get: () => get<BackendUser>('/users/me'),
      rename: (name: string) => patch<BackendUser>('/users/me', { name }),
      changePassword: (currentPassword: string, newPassword: string) =>
        patch<unknown>('/users/me/password', { currentPassword, newPassword }),
    },

    // ---------------- Citizen (/me)
    me: {
      profile: {
        get: () => get<BackendProfileResponse>('/me/profile'),
        update: ({
          facts,
          language,
          onboardingCompleted,
          phone,
        }: {
          facts?: Record<string, unknown>;
          language?: string;
          onboardingCompleted?: boolean;
          phone?: string | null;
        } = {}) =>
          patch<ProfileUpdateResponse>('/me/profile', {
            facts: facts ?? {},
            ...(language ? { language } : {}),
            ...(onboardingCompleted !== undefined ? { onboardingCompleted } : {}),
            ...(phone !== undefined ? { phone } : {}),
          }),
        replace: ({
          facts,
          language,
        }: {
          facts?: Record<string, unknown>;
          language?: string;
        } = {}) =>
          put<ProfileUpdateResponse>('/me/profile', {
            facts: facts ?? {},
            ...(language ? { language } : {}),
          }),
        deleteAllData: () => del<unknown>('/me/profile'),
        nextQuestions: () => get<{ questions: ProfileQuestionItem[] }>('/me/profile/questions'),
      },

      onboarding: {
        get: (lang?: string) => get<OnboardingResponse>('/me/onboarding', { query: { lang } }),
        complete: (language?: string) =>
          post<unknown>('/me/onboarding/complete', language ? { language } : {}),
        skip: (language?: string) =>
          post<unknown>('/me/onboarding/skip', language ? { language } : {}),
        restart: (language?: string) =>
          post<unknown>('/me/onboarding/restart', language ? { language } : {}),
      },

      dashboard: () => get<DashboardResponse>('/me/dashboard'),

      eligibility: {
        list: () =>
          get<
            Array<{
              schemeId: string;
              name: string;
              status: string;
              documentReadiness: string;
              becomesEligibleOn: string | null;
            }>
          >('/me/eligibility'),
        get: (schemeId: string) =>
          get<EligibilityDetailResponse>(`/me/eligibility/${enc(schemeId)}`),
        simulate: (schemeId: string, changes: Record<string, unknown>) =>
          post<EligibilitySimulateResponse>(`/me/eligibility/${enc(schemeId)}/simulate`, {
            changes,
          }),
        issueReceipt: (
          schemeId: string,
          {
            referenceDate,
            includeAnswers = false,
          }: { referenceDate?: string; includeAnswers?: boolean } = {}
        ) =>
          post<DecisionReceipt>(`/me/eligibility/${enc(schemeId)}/receipt`, {
            ...(referenceDate ? { referenceDate } : {}),
            includeAnswers,
          }),
        receipts: () => get<DecisionReceipt[]>('/me/receipts'),
        receipt: (id: string, includeAnswers = false) =>
          get<DecisionReceipt>(`/me/receipts/${enc(id)}`, { query: { includeAnswers } }),
      },

      barriers: () => get<BarriersResponse>('/me/barriers'),
      compatibility: (schemeIds?: string[]) =>
        get<CompatibilityResponse>('/me/compatibility', {
          query: { schemes: schemeIds && schemeIds.length > 0 ? schemeIds.join(',') : undefined },
        }),
      conflicts: () => get<ConflictsResponse>('/me/conflicts'),
      portfolio: () => get<PortfolioResponse>('/me/portfolio'),
      portfolioCompare: (body: {
        schemeIds: string[];
        existingBenefits?: string[];
        language?: string;
        memberId?: string;
      }) => post<PortfolioCompareResponse>('/me/portfolio/compare', body),
      downloadPortfolioReport: async (): Promise<Blob> => {
        const res = await request<Response>('GET', '/me/portfolio/report', { raw: true });
        return res.blob();
      },
      documentPlan: (constraints?: {
        budgetInr?: number | null;
        allowUnknownCostWithBudget?: boolean;
      }) => (constraints ? post<PathfinderResponse>('/me/pathfinder', constraints) : get<PathfinderResponse>('/me/pathfinder')),

      documents: {
        list: () => get<DocumentsListResponse>('/me/documents'),
        checklist: () => get<DocumentChecklistResponse>('/me/documents/checklist'),
        declare: (docType: string, held: boolean) =>
          post<{ documents: string[]; newlyEligible: NewlyEligibleItem[] }>(
            '/me/documents/declare',
            { docType, held }
          ),
        upload: (
          file: File | Blob,
          { consentToAi = false, storeFile = false, docType }: { consentToAi?: boolean; storeFile?: boolean; docType?: string } = {}
        ) => {
          const form = new FormData();
          form.append('file', file);
          form.append('consentToAi', String(consentToAi));
          if (storeFile) form.append('storeFile', 'true');
          if (docType) form.append('docType', docType);
          return request<DocumentExtractionResponse>('POST', '/me/documents/upload', { form });
        },
        view: (docType: string) => get<DocumentViewResponse>(`/me/documents/${enc(docType)}/view`),
        remove: (docType: string) => del<{ deleted: boolean; docType: string }>(`/me/documents/${enc(docType)}`),
        confirmExtraction: (
          id: string,
          { docType, applyFields = [] }: { docType?: string; applyFields?: string[] } = {}
        ) =>
            post<{docType: string; appliedFields: string[]; addedToDocuments: boolean}>(`/me/documents/extractions/${enc(id)}/confirm`, {
            ...(docType ? { docType } : {}),
            applyFields,
          }),
        discardExtraction: (id: string) => del<unknown>(`/me/documents/extractions/${enc(id)}`),
        discrepancies: () => get<DocumentDiscrepanciesResponse>('/me/documents/discrepancies'),
      },

      saved: {
        list: () =>
          get<Array<{ schemeId: string; id?: string; name?: string }>>('/me/saved'),
        add: (schemeId: string) => put<unknown>(`/me/saved/${enc(schemeId)}`),
        remove: (schemeId: string) => del<unknown>(`/me/saved/${enc(schemeId)}`),
      },

      applications: {
        list: () => get<ApplicationRecord[]>('/me/applications'),
        track: ({
          schemeId,
          status = 'PLANNING',
          notes,
        }: {
          schemeId: string;
          status?: ApplicationRecord['status'];
          notes?: string;
        }) =>
          post<ApplicationRecord>('/me/applications', {
            schemeId,
            status,
            ...(notes ? { notes } : {}),
          }),
        update: (
          id: string,
          { status, notes }: { status?: ApplicationRecord['status']; notes?: string } = {}
        ) =>
          patch<ApplicationRecord>(`/me/applications/${enc(id)}`, {
            ...(status ? { status } : {}),
            ...(notes !== undefined ? { notes } : {}),
          }),
      },

      notifications: {
        list: ({
          unread,
          type,
          limit,
        }: { unread?: boolean; type?: string; limit?: number } = {}) =>
          get<NotificationItem[]>('/me/notifications', {
            query: { unread, type, limit },
          }),
        unreadCount: () => get<{ unread: number }>('/me/notifications/unread-count'),
        popup: () =>
          get<{ show: boolean; items: NewlyEligibleItem[] }>('/me/notifications/popup'),
        markRead: (id: string) => post<unknown>(`/me/notifications/${enc(id)}/read`),
        markAllRead: () => post<unknown>('/me/notifications/read-all'),
        preferences: () => get<NotificationPreferencesResponse>('/me/notification-preferences'),
        setDisabledTypes: (disabledTypes: string[]) =>
          put<NotificationPreferencesResponse>('/me/notification-preferences', {
            disabledTypes,
          }),
      },

      assistant: {
        chat: (
          {
            message,
            language = 'en',
            history = [],
            memberId,
          }: {
            message: string;
            language?: string;
            history?: Array<{ role: 'user' | 'assistant'; text: string }>;
            memberId?: string;
          },
          {
            idempotencyKey = generateIdempotencyKey(),
            timeoutMs = ASSISTANT_CHAT_TIMEOUT_MS,
          }: { idempotencyKey?: string; timeoutMs?: number } = {}
        ) =>
          post<AssistantChatResponse>(
            '/me/assistant/chat',
            {
              message,
              language,
              history: history.slice(-6),
              ...(memberId ? { memberId } : {}),
            },
            { headers: { 'Idempotency-Key': idempotencyKey }, timeoutMs }
          ),
        tour: (lang?: string) => get<unknown>('/me/assistant/tour', { query: { lang } }),
        translate: (texts: string[], language: string) =>
          post<{ translations?: string[]; texts?: string[] }>('/me/translate', {
            texts,
            language,
          }),
      },

      family: {
        list: () => get<FamilyListResponse>('/me/family'),
        add: ({
          relationship,
          displayName,
          facts = {},
          enrolments = [],
          inheritHousehold = true,
          consent,
        }: {
          relationship: FamilyMemberSummary['relationship'];
          displayName?: string;
          facts?: Record<string, unknown>;
          enrolments?: Array<{ schemeId: string; status: string }>;
          inheritHousehold?: boolean;
          consent: { memberConsented: true } | { guardianConfirmed: true };
        }) =>
          post<FamilyMemberSummary>('/me/family', {
            relationship,
            ...(displayName ? { displayName } : {}),
            facts,
            enrolments,
            inheritHousehold,
            consent,
          }),
        get: (id: string) => get<FamilyMemberSummary>(`/me/family/${enc(id)}`),
        update: (
          id: string,
          changes: Partial<Pick<FamilyMemberSummary, 'displayName' | 'facts' | 'enrolments' | 'inheritHousehold'>>
        ) =>
          patch<FamilyMemberSummary & { newlyEligible?: NewlyEligibleItem[] }>(
            `/me/family/${enc(id)}`,
            changes
          ),
        remove: (id: string) => del<unknown>(`/me/family/${enc(id)}`),
        eligibility: (id: string) =>
          get<FamilyEligibilityResponse>(`/me/family/${enc(id)}/eligibility`),
        conflicts: (id: string) => get<ConflictsResponse>(`/me/family/${enc(id)}/conflicts`),
        portfolio: (id: string) => get<PortfolioResponse>(`/me/family/${enc(id)}/portfolio`),
        householdPlan: () => get<HouseholdPlanResponse>('/me/household/plan'),
      },

      billing: {
        status: () => get<BillingStatusResponse>('/me/billing'),
        usage: () => get<BillingUsageResponse>('/me/billing/usage'),
        history: () => get<BillingHistoryResponse>('/me/billing/history'),
        checkout: ({
          planId = 'plus',
          interval = 'monthly',
          idempotencyKey = generateIdempotencyKey(),
        }: {
          planId?: string;
          interval?: 'monthly' | 'yearly';
          idempotencyKey?: string;
        } = {}) =>
          post<BillingCheckoutResponse>('/me/billing/checkout', {
            planId,
            interval,
            idempotencyKey,
          }),
        sandboxComplete: (orderId: string, outcome: 'success' | 'failure' | 'refund' = 'success') =>
          post<BillingSandboxCompleteResponse>(
            `/me/billing/sandbox/orders/${enc(orderId)}/complete`,
            { outcome }
          ),
        cancel: () => post<BillingStatusResponse>('/me/billing/cancel'),
        resume: () => post<BillingStatusResponse>('/me/billing/resume'),
      },
    },

    // ---------------- Admin (role ADMIN)
    admin: {
      reviewQueue: () => get<unknown>('/admin/review-queue'),
      ruleVersion: (id: string) => get<unknown>(`/admin/rule-versions/${enc(id)}`),
      approveRuleVersion: (id: string, notes?: string) =>
        post<unknown>(`/admin/rule-versions/${enc(id)}/approve`, notes ? { notes } : {}),
      rejectRuleVersion: (id: string, notes?: string) =>
        post<unknown>(`/admin/rule-versions/${enc(id)}/reject`, notes ? { notes } : {}),
      humanVerifyRuleVersion: (id: string, notes?: string) =>
        post<unknown>(`/admin/rule-versions/${enc(id)}/human-verify`, notes ? { notes } : {}),
      humanReviewQueue: () => get<unknown>('/admin/human-review-queue'),
      sourceReviewTasks: () => get<unknown>('/admin/source-review-tasks'),
    },
  };
}

export type FairShareClient = ReturnType<typeof createFairShareClient>;

export const fairshareApi = createFairShareClient();

// ---------------- Shared display & error helpers (from examples/usage-examples.js)
export function describeApiError(e: unknown): {
  text: string;
  upgrade?: boolean;
  rateLimited?: boolean;
  unavailable?: boolean;
  fields?: Record<string, string>;
  requestId?: string;
} {
  if (
    typeof e === 'object' &&
    e !== null &&
    'name' in e &&
    (e as { name?: unknown }).name === 'AbortError'
  ) {
    return {
      text: 'The assistant request timed out while waiting for provider failover. You can retry safely without losing quota.',
      unavailable: true,
    };
  }
  if (!(e instanceof FairShareApiError)) {
    return {
      text: 'Could not reach the FairShare backend server. Please check that it is running and retry.',
      unavailable: true,
    };
  }
  if (e.code === 'ACCOUNT_LINK_REQUIRED') {
    return {
      text: 'An account with this email already exists. Sign in with your email and password above (automatic account linking is disabled).',
      requestId: e.requestId,
    };
  }
  if (e.status === 402) {
    return { text: e.message, upgrade: true, requestId: e.requestId };
  }
  if (e.status === 429) {
    return { text: 'Too many requests — please wait a moment and try again.', rateLimited: true, requestId: e.requestId };
  }
  if (e.status === 503) {
    return {
      text: e.message || 'This service is temporarily unavailable. Please try again shortly.',
      unavailable: true,
      requestId: e.requestId,
    };
  }
  if (e.status === 400 && e.errors.length > 0) {
    return {
      text: e.message,
      fields: Object.fromEntries(e.errors.map((x) => [x.field, x.message])),
      requestId: e.requestId,
    };
  }
  return {
    text: e.requestId ? `${e.message} (Reference: ${e.requestId})` : e.message,
    requestId: e.requestId,
  };
}

export const inrFormat = (n: number): string => `₹${Number(n).toLocaleString('en-IN')}`;

export function formatBenefitRange({
  minInr,
  maxInr,
  certain,
}: {
  minInr: number;
  maxInr: number;
  certain: boolean;
}): string {
  if (certain || minInr === maxInr) return inrFormat(minInr);
  return `${inrFormat(minInr)}–${inrFormat(maxInr)} (combinability not stated officially)`;
}

export function windowStatusLabel(windowStatus?: string | null): string {
  if (windowStatus === 'OPEN') return 'Applications open';
  if (windowStatus === 'CLOSED') return 'Applications closed';
  return '';
}

export const SCAM_BADGE_MAP: Record<
  ScamCheckResponse['result'],
  { tone: 'sage' | 'neutral' | 'danger'; heading: string }
> = {
  CHECKED_CLAIMS_SUPPORTED: {
    tone: 'sage',
    heading: 'Claims match official evidence (sender not verified)',
  },
  UNVERIFIED: {
    tone: 'neutral',
    heading: 'Could not verify — use official channels',
  },
  SUSPICIOUS: {
    tone: 'danger',
    heading: 'Suspicious — do not pay or share OTPs',
  },
  CONTRADICTED: {
    tone: 'danger',
    heading: 'Contradicts official information',
  },
};

export const ASSISTANT_MODE_LABELS: Record<string, string> = {
  verified_template: 'Verified official guide',
  ai: 'Saathi AI (Gemini, checked against official text)',
  verified_template_plan_limit: 'Daily AI limit reached — verified answer',
  verified_template_after_rejection: 'AI claim rejected — verified answer',
  fallback: 'AI unavailable — verified answer',
};

/**
 * Applies the backend-computed assistant quota snapshot onto BillingStatusResponse
 * without ever estimating or charging usage on the client.
 */
export function applyQuotaSnapshot(
  prev: BillingStatusResponse | null,
  quota: NonNullable<AssistantChatResponse['quota']>
): BillingStatusResponse {
  if (prev) {
    return {
      ...prev,
      planId: quota.planId || prev.planId,
      usage: {
        ...prev.usage,
        resetsAt: quota.resetsAt || prev.usage.resetsAt,
        features: {
          aiAssistant: {
            ...prev.usage.features.aiAssistant,
            used: quota.used,
            limit: quota.limit,
            remaining: quota.remaining,
          },
        },
      },
    };
  }
  return {
    planId: quota.planId || 'free',
    planName: quota.planId === 'plus' ? 'FairShare Plus' : 'FairShare Free',
    entitlements: {
      aiAssistantDaily: quota.limit,
      familyMembers: quota.planId === 'plus' ? 6 : 1,
      advancedPortfolio: quota.planId === 'plus',
      householdPlanning: quota.planId === 'plus',
      reportExport: quota.planId === 'plus',
    },
    subscription: null,
    usage: {
      planId: quota.planId || 'free',
      period: '',
      resetsAt: quota.resetsAt || '',
      features: {
        aiAssistant: {
          used: quota.used,
          limit: quota.limit,
          remaining: quota.remaining,
          unit: 'AI explanations/day',
          note: 'Verified answers stay unlimited',
        },
      },
    },
  };
}

export function summarizeAssistantQuota(
  quota?: AssistantChatResponse['quota'] | null
): string | null {
  if (!quota) return null;
  // Credits are exact multiples of 0.5 (the server accounts in integer half-credit units).
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  const cost = quota.cost ?? (quota.charged ? 1 : 0);
  return `Credits: ${fmt(quota.used)}/${fmt(quota.limit)} used (${fmt(quota.remaining)} left) · ${
    quota.charged ? `${fmt(cost)} credit charged` : 'No credit charged'
  }`;
}
