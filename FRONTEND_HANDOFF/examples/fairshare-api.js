// FairShare API client — drop-in for the product frontend (browser or Node 18+, no dependencies).
//
// Verified against the real backend by backend/tests/handoff-client.test.js (runs in `npm test`).
//
// Usage:
//   import { createFairShareClient } from "./fairshare-api.js";
//   const api = createFairShareClient({ baseUrl: "http://localhost:5000" });
//   await api.auth.login({ email, password });
//   const dash = await api.me.dashboard();
//
// Conventions handled for you:
//   - Every response is { success, message, data } — methods return `data`.
//   - Errors throw FairShareApiError { status, code, message, errors[], requestId }.
//   - Access tokens last 15 minutes. On a 401 the client calls POST /auth/refresh once (the refresh
//     token is an httpOnly cookie, so requests use credentials: "include") and retries.
//   - POST /auth/* requires the header X-Requested-With: tech4society (CSRF guard) — always sent.

/** @typedef {{ status: number, code: string, message: string, errors: Array<{field:string,message:string}>, requestId?: string }} ApiErrorShape */

export class FairShareApiError extends Error {
  constructor({ status, code, message, errors = [], requestId }) {
    super(message);
    this.name = "FairShareApiError";
    Object.assign(this, { status, code, errors, requestId });
  }
}

const newKey = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`).replace(/[^A-Za-z0-9-]/g, "");

/**
 * @param {{ baseUrl?: string, accessToken?: string|null, onTokenChange?: (token: string|null) => void, fetchImpl?: typeof fetch }} [options]
 */
export function createFairShareClient({ baseUrl = "http://localhost:5000", accessToken = null, onTokenChange = () => {}, fetchImpl = globalThis.fetch.bind(globalThis) } = {}) {
  const root = baseUrl.replace(/\/$/, "") + "/api/v1";
  let token = accessToken;
  const setToken = (t) => {
    token = t;
    onTokenChange(t);
  };

  async function request(method, path, { body, auth = true, headers = {}, raw = false, form = null, retry = true, query } = {}) {
    const qs = query ? "?" + new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, String(v)])).toString() : "";
    const res = await fetchImpl(root + path + (qs === "?" ? "" : qs), {
      method,
      credentials: "include", // needed for the refresh-token cookie on /auth/*
      headers: {
        ...(form ? {} : { "Content-Type": "application/json" }),
        "X-Requested-With": "tech4society",
        ...(auth && token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    if (res.status === 401 && auth && retry && token) {
      if (await refresh().then(() => true, () => false)) return request(method, path, { body, auth, headers, raw, form, retry: false, query });
    }
    if (raw) {
      if (!res.ok) throw await toError(res);
      return res;
    }
    if (!res.ok) throw await toError(res);
    const json = await res.json();
    return json.data;
  }
  async function toError(res) {
    const json = await res.json().catch(() => ({}));
    return new FairShareApiError({ status: res.status, code: json.code ?? "HTTP_ERROR", message: json.message ?? `HTTP ${res.status}`, errors: json.errors ?? [], requestId: json.requestId ?? res.headers.get("X-Request-Id") ?? undefined });
  }
  async function refresh() {
    const data = await request("POST", "/auth/refresh", { auth: false, retry: false });
    setToken(data.accessToken);
    return data;
  }

  const get = (p, o) => request("GET", p, o);
  const post = (p, body, o = {}) => request("POST", p, { ...o, body });
  const patch = (p, body) => request("PATCH", p, { body });
  const put = (p, body) => request("PUT", p, { body });
  const del = (p) => request("DELETE", p);
  const enc = encodeURIComponent;

  return {
    get accessToken() {
      return token;
    },
    setAccessToken: setToken,

    // ---------------- Public
    root: () => get("/", { auth: false }),
    meta: () => get("/meta", { auth: false }), // languages, profile field catalog (questions/enums), states, feature flags, billing mode
    schemes: {
      list: ({ category, search } = {}) => get("/schemes", { auth: false, query: { category, search } }),
      get: (id) => get(`/schemes/${enc(id)}`, { auth: false }),
      checkFreshness: (id) => post(`/schemes/${enc(id)}/freshness`, undefined, { auth: false }),
      openData: (id) => get(`/schemes/${enc(id)}/open-data`, { auth: false }),
    },
    checkEligibilityAnonymously: (facts) => post("/eligibility/check", { facts }, { auth: false }),
    scamCheck: ({ message, language = "en", schemeId } = {}) => post("/tools/scam-check", { message, language, ...(schemeId ? { schemeId } : {}) }, { auth: false }),
    plans: () => get("/billing/plans", { auth: false }),

    // ---------------- Auth (refresh token = httpOnly cookie; access token kept in memory)
    auth: {
      register: async ({ name, email, password }) => {
        const d = await post("/auth/register", { name, email, password }, { auth: false });
        setToken(d.accessToken);
        return d;
      },
      login: async ({ email, password }) => {
        const d = await post("/auth/login", { email, password }, { auth: false });
        setToken(d.accessToken);
        return d;
      },
      refresh,
      logout: async () => {
        await post("/auth/logout", undefined, { auth: false });
        setToken(null);
      },
    },
    account: {
      get: () => get("/users/me"),
      rename: (name) => patch("/users/me", { name }),
      changePassword: (currentPassword, newPassword) => patch("/users/me/password", { currentPassword, newPassword }), // ends all sessions
    },

    // ---------------- Citizen (/me)
    me: {
      profile: {
        get: () => get("/me/profile"),
        update: ({ facts, language, onboardingCompleted, phone } = {}) => patch("/me/profile", { facts: facts ?? {}, ...(language ? { language } : {}), ...(onboardingCompleted !== undefined ? { onboardingCompleted } : {}), ...(phone !== undefined ? { phone } : {}) }),
        replace: ({ facts, language } = {}) => put("/me/profile", { facts: facts ?? {}, ...(language ? { language } : {}) }),
        deleteAllData: () => del("/me/profile"),
        nextQuestions: () => get("/me/profile/questions"),
      },
      onboarding: {
        get: (lang) => get("/me/onboarding", { query: { lang } }),
        complete: (language) => post("/me/onboarding/complete", language ? { language } : {}),
        skip: () => post("/me/onboarding/skip", {}),
        restart: () => post("/me/onboarding/restart", {}),
      },
      dashboard: () => get("/me/dashboard"),
      eligibility: {
        list: () => get("/me/eligibility"),
        get: (schemeId) => get(`/me/eligibility/${enc(schemeId)}`),
        simulate: (schemeId, changes) => post(`/me/eligibility/${enc(schemeId)}/simulate`, { changes }), // correctable facts only (422 NOT_CORRECTABLE otherwise)
        issueReceipt: (schemeId, { referenceDate, includeAnswers = false } = {}) => post(`/me/eligibility/${enc(schemeId)}/receipt`, { ...(referenceDate ? { referenceDate } : {}), includeAnswers }),
        receipts: () => get("/me/receipts"),
        receipt: (id, includeAnswers = false) => get(`/me/receipts/${enc(id)}`, { query: { includeAnswers } }),
      },
      barriers: () => get("/me/barriers"),
      compatibility: (schemeIds) => get("/me/compatibility", { query: { schemes: schemeIds?.join(",") } }),
      conflicts: () => get("/me/conflicts"),
      portfolio: () => get("/me/portfolio"),
      /** Plus only (402 PLUS_REQUIRED on Free). Returns a Blob (text/markdown). */
      downloadPortfolioReport: async () => (await request("GET", "/me/portfolio/report", { raw: true })).blob(),
      documentPlan: (constraints) => (constraints ? post("/me/pathfinder", constraints) : get("/me/pathfinder")),
      documents: {
        list: () => get("/me/documents"),
        checklist: () => get("/me/documents/checklist"),
        declare: (docType, held) => post("/me/documents/declare", { docType, held }),
        /** @param {Blob|File} file PDF/JPEG/PNG, max UPLOAD_MAX_MB */
        upload: (file, { consentToAi = false, docType } = {}) => {
          const form = new FormData();
          form.append("file", file);
          form.append("consentToAi", String(consentToAi));
          if (docType) form.append("docType", docType);
          return request("POST", "/me/documents/upload", { form });
        },
        confirmExtraction: (id, { docType, applyFields = [] } = {}) => post(`/me/documents/extractions/${enc(id)}/confirm`, { ...(docType ? { docType } : {}), applyFields }),
        discardExtraction: (id) => del(`/me/documents/extractions/${enc(id)}`),
        discrepancies: () => get("/me/documents/discrepancies"),
      },
      saved: {
        list: () => get("/me/saved"),
        add: (schemeId) => put(`/me/saved/${enc(schemeId)}`),
        remove: (schemeId) => del(`/me/saved/${enc(schemeId)}`),
      },
      applications: {
        list: () => get("/me/applications"),
        track: ({ schemeId, status = "PLANNING", notes }) => post("/me/applications", { schemeId, status, ...(notes ? { notes } : {}) }),
        update: (id, { status, notes } = {}) => patch(`/me/applications/${enc(id)}`, { ...(status ? { status } : {}), ...(notes !== undefined ? { notes } : {}) }),
      },
      notifications: {
        list: ({ unread, type, limit } = {}) => get("/me/notifications", { query: { unread, type, limit } }),
        unreadCount: () => get("/me/notifications/unread-count"),
        popup: () => get("/me/notifications/popup"),
        markRead: (id) => post(`/me/notifications/${enc(id)}/read`),
        markAllRead: () => post("/me/notifications/read-all"),
        preferences: () => get("/me/notification-preferences"),
        setDisabledTypes: (disabledTypes) => put("/me/notification-preferences", { disabledTypes }),
      },
      assistant: {
        /** Pass the same idempotencyKey when retrying so the request is never charged twice. */
        chat: ({ message, language = "en", history = [], memberId } = {}, { idempotencyKey = newKey() } = {}) => post("/me/assistant/chat", { message, language, history, ...(memberId ? { memberId } : {}) }, { headers: { "Idempotency-Key": idempotencyKey } }),
        tour: (lang) => get("/me/assistant/tour", { query: { lang } }),
        translate: (texts, language) => post("/me/translate", { texts, language }),
      },
      family: {
        list: () => get("/me/family"),
        /** consent: { memberConsented: true } for adults, { guardianConfirmed: true } for children */
        add: ({ relationship, displayName, facts = {}, enrolments = [], inheritHousehold = true, consent }) => post("/me/family", { relationship, ...(displayName ? { displayName } : {}), facts, enrolments, inheritHousehold, consent }),
        get: (id) => get(`/me/family/${enc(id)}`),
        update: (id, changes) => patch(`/me/family/${enc(id)}`, changes),
        remove: (id) => del(`/me/family/${enc(id)}`),
        eligibility: (id) => get(`/me/family/${enc(id)}/eligibility`),
        conflicts: (id) => get(`/me/family/${enc(id)}/conflicts`),
        portfolio: (id) => get(`/me/family/${enc(id)}/portfolio`),
        householdPlan: () => get("/me/household/plan"), // Plus only
      },
      billing: {
        status: () => get("/me/billing"), // plan, entitlements, subscription, usage, plans
        usage: () => get("/me/billing/usage"),
        history: () => get("/me/billing/history"),
        /** Creates a PENDING order. Never treat this as activation — poll status() after the provider confirms. */
        checkout: ({ planId = "plus", interval = "monthly", idempotencyKey = newKey() } = {}) => post("/me/billing/checkout", { planId, interval, idempotencyKey }),
        /** SANDBOX ONLY (refused in production): simulate the provider's signed webhook. */
        sandboxComplete: (orderId, outcome = "success") => post(`/me/billing/sandbox/orders/${enc(orderId)}/complete`, { outcome }),
        cancel: () => post("/me/billing/cancel"),
        resume: () => post("/me/billing/resume"),
      },
    },
  };
}
