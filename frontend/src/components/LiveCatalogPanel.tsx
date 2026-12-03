import { useCallback, useEffect, useRef, useState } from 'react';
import { sanitizeOfficialUrl } from '../utils/urlPolicy';
import { ExternalLink, RefreshCw, Search, ShieldCheck, Database, AlertTriangle, Globe } from 'lucide-react';
import { fairshareApi, describeApiError } from '../lib/fairshareApi';
import type { CatalogEntry, CatalogFacetsResponse, CatalogListResponse, CatalogStatusResponse } from '../types/backend';
import type { Language } from '../types/yojana';

/**
 * Live government catalogue: India registers (data.gov.in) + UK GOV.UK Content API browse-only pilot.
 * Everything shown comes from stored database records via GET /catalog and GET /catalog/status.
 */
interface LiveCatalogPanelProps {
  lang: Language;
  /** Citizen's State code (from the profile), used as the default State filter for India. */
  defaultState?: string | null;
  /** Open a curated scheme that has verified rules. */
  onOpenVerifiedScheme?: (schemeId: string) => void;
  compact?: boolean;
}

const CATEGORY_OPTIONS: Array<[string, string, string, string]> = [
  ['', 'All categories', 'सभी श्रेणियाँ', 'ਸਾਰੀਆਂ ਸ਼੍ਰੇਣੀਆਂ'],
  ['agriculture', 'Agriculture', 'कृषि', 'ਖੇਤੀਬਾੜੀ'],
  ['education', 'Education', 'शिक्षा', 'ਸਿੱਖਿਆ'],
  ['health', 'Healthcare', 'स्वास्थ्य', 'ਸਿਹਤ'],
  ['employment', 'Employment', 'रोज़गार', 'ਰੁਜ਼ਗਾਰ'],
  ['housing', 'Housing', 'आवास', 'ਰਿਹਾਇਸ਼'],
  ['women', 'Women', 'महिला', 'ਔਰਤਾਂ'],
  ['children', 'Child welfare', 'बाल कल्याण', 'ਬਾਲ ਭਲਾਈ'],
  ['social-welfare', 'Social welfare & pension', 'समाज कल्याण व पेंशन', 'ਸਮਾਜ ਭਲਾਈ ਤੇ ਪੈਨਸ਼ਨ'],
  ['entrepreneurship', 'Business & credit', 'व्यापार व ऋण', 'ਕਾਰੋਬਾਰ ਤੇ ਕਰਜ਼ਾ'],
  ['rural', 'Rural', 'ग्रामीण', 'ਪੇਂਡੂ'],
  ['energy', 'Energy', 'ऊर्जा', 'ਊਰਜਾ'],
  ['infrastructure', 'Infrastructure', 'बुनियादी ढाँचा', 'ਬੁਨਿਆਦੀ ਢਾਂਚਾ'],
];

const NEED_LABELS: Record<string, string> = {
  education: 'Need: Education',
  health: 'Need: Health & Insurance',
  work: 'Need: Work & Skills',
  farming: 'Need: Farming',
  family: 'Need: Family Support',
  banking: 'Need: Banking',
  housing: 'Need: Housing',
};

const STATE_LABELS: Record<string, string> = { TN: 'Tamil Nadu' };

const L = {
  en: {
    title: 'Live government catalogue',
    sub: 'Schemes found in official government registers and pilots. Browse everything; eligibility is computed only for verified Indian scheme rules.',
    lastSync: 'Last successful sync',
    never: 'Not synchronised yet',
    source: 'Source',
    cached: 'Served from stored catalogue',
    refreshing: 'Refresh in progress',
    failed: 'Last sync attempt failed — showing the last successful data',
    discovered: 'discovered',
    verified: 'with verified eligibility rules',
    search: 'Search schemes by name or ministry',
    all: 'All levels',
    central: 'Central',
    state: 'State',
    pending: 'Explore this scheme — eligibility assessment unavailable.',
    browseOnly: 'Browse-only GOV.UK guide — eligibility assessment unavailable.',
    verifiedRules: 'Verified rules available',
    officialSource: 'Official source',
    listedIn: 'Listed in',
    publisherUpdated: 'Publisher updated',
    discoveredOn: 'Found by FairShare',
    noApply: 'No application link in the official register',
    prev: 'Previous',
    next: 'Next',
    page: 'Page',
    of: 'of',
    empty: 'No schemes match these filters.',
    error: 'Could not load the live catalogue.',
    retry: 'Retry',
    open: 'Open verified scheme',
    showAdmin: 'Include administrative budget programmes',
    notConnected: 'Not connected',
  },
  hi: {
    title: 'लाइव सरकारी योजना सूची',
    sub: 'सरकारी रजिस्टरों व पायलट स्रोतों से प्राप्त योजनाएँ। सब देख सकते हैं; पात्रता केवल सत्यापित भारतीय नियमों पर आधारित है।',
    lastSync: 'अंतिम सफल सिंक',
    never: 'अभी सिंक नहीं हुआ',
    source: 'स्रोत',
    cached: 'संग्रहीत सूची से',
    refreshing: 'रीफ़्रेश जारी है',
    failed: 'पिछला सिंक प्रयास विफल — अंतिम सफल डेटा दिखाया जा रहा है',
    discovered: 'खोजी गईं',
    verified: 'सत्यापित पात्रता नियमों वाली',
    search: 'नाम या मंत्रालय से खोजें',
    all: 'सभी स्तर',
    central: 'केंद्र',
    state: 'राज्य',
    pending: 'पात्रता सत्यापन लंबित',
    browseOnly: 'केवल देखने के लिए (GOV.UK)',
    verifiedRules: 'सत्यापित नियम उपलब्ध',
    officialSource: 'सरकारी स्रोत',
    listedIn: 'सूची',
    publisherUpdated: 'प्रकाशक ने अपडेट किया',
    discoveredOn: 'FairShare को मिली',
    noApply: 'सरकारी रजिस्टर में आवेदन लिंक नहीं है',
    prev: 'पिछला',
    next: 'अगला',
    page: 'पृष्ठ',
    of: 'में से',
    empty: 'इन फ़िल्टर से कोई योजना नहीं मिली।',
    error: 'लाइव सूची लोड नहीं हो सकी।',
    retry: 'फिर से कोशिश करें',
    open: 'सत्यापित योजना खोलें',
    showAdmin: 'प्रशासनिक बजट कार्यक्रम भी दिखाएँ',
    notConnected: 'जुड़ा नहीं',
  },
  pa: {
    title: 'ਲਾਈਵ ਸਰਕਾਰੀ ਸਕੀਮ ਸੂਚੀ',
    sub: 'ਸਰਕਾਰੀ ਰਜਿਸਟਰਾਂ ਅਤੇ ਪਾਇਲਟ ਸਰੋਤਾਂ ਤੋਂ ਸਕੀਮਾਂ। ਸਭ ਵੇਖ ਸਕਦੇ ਹੋ; ਯੋਗਤਾ ਸਿਰਫ਼ ਪ੍ਰਮਾਣਿਤ ਭਾਰਤੀ ਨਿਯਮਾਂ ਲਈ ਹੈ।',
    lastSync: 'ਆਖਰੀ ਸਫਲ ਸਿੰਕ',
    never: 'ਹਾਲੇ ਸਿੰਕ ਨਹੀਂ ਹੋਇਆ',
    source: 'ਸਰੋਤ',
    cached: 'ਸਟੋਰ ਕੀਤੀ ਸੂਚੀ ਤੋਂ',
    refreshing: 'ਰੀਫ੍ਰੈਸ਼ ਜਾਰੀ ਹੈ',
    failed: 'ਪਿਛਲੀ ਸਿੰਕ ਕੋਸ਼ਿਸ਼ ਅਸਫਲ — ਆਖਰੀ ਸਫਲ ਡੇਟਾ ਦਿਖਾਇਆ ਜਾ ਰਿਹਾ ਹੈ',
    discovered: 'ਲੱਭੀਆਂ',
    verified: 'ਪ੍ਰਮਾਣਿਤ ਯੋਗਤਾ ਨਿਯਮਾਂ ਵਾਲੀਆਂ',
    search: 'ਨਾਮ ਜਾਂ ਮੰਤਰਾਲੇ ਨਾਲ ਖੋਜੋ',
    all: 'ਸਾਰੇ ਪੱਧਰ',
    central: 'ਕੇਂਦਰ',
    state: 'ਰਾਜ',
    pending: 'ਯੋਗਤਾ ਪ੍ਰਮਾਣਿਕਤਾ ਬਾਕੀ',
    browseOnly: 'ਸਿਰਫ਼ ਵੇਖਣ ਲਈ (GOV.UK)',
    verifiedRules: 'ਪ੍ਰਮਾਣਿਤ ਨਿਯਮ ਉਪਲਬਧ',
    officialSource: 'ਸਰਕਾਰੀ ਸਰੋਤ',
    listedIn: 'ਸੂਚੀ',
    publisherUpdated: 'ਪ੍ਰਕਾਸ਼ਕ ਨੇ ਅੱਪਡੇਟ ਕੀਤਾ',
    discoveredOn: 'FairShare ਨੂੰ ਮਿਲੀ',
    noApply: 'ਸਰਕਾਰੀ ਰਜਿਸਟਰ ਵਿੱਚ ਅਰਜ਼ੀ ਲਿੰਕ ਨਹੀਂ ਹੈ',
    prev: 'ਪਿਛਲਾ',
    next: 'ਅਗਲਾ',
    page: 'ਪੰਨਾ',
    of: 'ਵਿੱਚੋਂ',
    empty: 'ਇਹਨਾਂ ਫਿਲਟਰਾਂ ਨਾਲ ਕੋਈ ਸਕੀਮ ਨਹੀਂ ਮਿਲੀ।',
    error: 'ਲਾਈਵ ਸੂਚੀ ਲੋਡ ਨਹੀਂ ਹੋ ਸਕੀ।',
    retry: 'ਮੁੜ ਕੋਸ਼ਿਸ਼ ਕਰੋ',
    open: 'ਪ੍ਰਮਾਣਿਤ ਸਕੀਮ ਖੋਲ੍ਹੋ',
    showAdmin: 'ਪ੍ਰਸ਼ਾਸਕੀ ਬਜਟ ਪ੍ਰੋਗਰਾਮ ਵੀ ਦਿਖਾਓ',
    notConnected: 'ਜੁੜਿਆ ਨਹੀਂ',
  },
} as const;

function fmtDate(iso: string | null | undefined, lang: Language, withTime = false) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const locale = lang === 'hi' ? 'hi-IN' : lang === 'pa' ? 'pa-IN' : 'en-IN';
  return d.toLocaleString(locale, withTime ? { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' } : { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });
}

export function CatalogSyncStatus({ lang, status, country = 'IN', error }: { lang: Language; status: CatalogStatusResponse | null; country?: string; error?: string | null }) {
  const T = L[lang] ?? L.en;
  if (error) {
    return (
      <p role="status" style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'var(--ink-danger)', margin: 0, fontSize: '0.9rem' }}>
        <AlertTriangle size={16} aria-hidden /> {T.error}
      </p>
    );
  }
  if (!status) return <p role="status" style={{ margin: 0, color: 'var(--ink-muted)', fontSize: '0.9rem' }}>…</p>;
  if (country === 'GB') {
    const uk = status.pilots?.GB;
    const ukFailed = uk?.lastAttempt?.status === 'FAILED';
    return (
      <div className="fs-sync-strip" role="status" aria-live="polite">
        <span className="fs-sync-item">
          <Globe size={15} aria-hidden />
          <strong>{uk?.counts.listed ?? 0}</strong> UK official guides · <strong>0</strong> eligibility rules (browse-only pilot)
        </span>
        <span className="fs-sync-item">
          {T.lastSync}: <strong>{uk?.lastSuccessfulSyncAt ? fmtDate(uk.lastSuccessfulSyncAt, lang, true) : T.never}</strong>
        </span>
        <span className="fs-sync-item">
          {T.source}: <a href="https://www.gov.uk/" target="_blank" rel="noopener noreferrer">GOV.UK Content API <ExternalLink size={12} aria-hidden /></a>
        </span>
        <span className={`badge ${uk?.refreshing ? 'badge-marigold' : ukFailed ? 'badge-danger' : 'badge-neutral'}`}>
          {uk?.refreshing ? T.refreshing : ukFailed ? T.failed : T.cached}
        </span>
      </div>
    );
  }

  const failed = status.lastAttempt && status.lastAttempt.status === 'FAILED';
  return (
    <div className="fs-sync-strip" role="status" aria-live="polite">
      <span className="fs-sync-item">
        <Database size={15} aria-hidden />
        <strong>{status.counts.citizenFacing.toLocaleString('en-IN')}</strong>&nbsp;{T.discovered} ·{' '}
        <strong>{status.counts.verifiedEligibilityRules}</strong>&nbsp;{T.verified}
      </span>
      <span className="fs-sync-item">
        {T.lastSync}: <strong>{status.lastSuccessfulSyncAt ? fmtDate(status.lastSuccessfulSyncAt, lang, true) : T.never}</strong>
      </span>
      <span className="fs-sync-item">
        {T.source}:{' '}
        <a href="https://www.data.gov.in/" target="_blank" rel="noopener noreferrer">
          data.gov.in <ExternalLink size={12} aria-hidden />
        </a>
      </span>
      <span className={`badge ${status.refreshing ? 'badge-marigold' : failed ? 'badge-danger' : 'badge-neutral'}`}>
        {status.refreshing ? (
          <>
            <RefreshCw size={12} aria-hidden className="fs-spin" /> {T.refreshing}
          </>
        ) : failed ? (
          T.failed
        ) : (
          T.cached
        )}
      </span>
    </div>
  );
}

function CatalogCard({ entry, lang, onOpenVerifiedScheme }: { entry: CatalogEntry; lang: Language; onOpenVerifiedScheme?: (id: string) => void }) {
  const T = L[lang] ?? L.en;
  const entryCountry = entry.country ?? 'IN';
  const verified = entryCountry === 'IN' && entry.eligibility === 'VERIFIED_RULES_AVAILABLE' && entry.linkedSchemeId;
  const isUkBrowse = entryCountry === 'GB' || entry.eligibility === 'BROWSE_ONLY';
  const applicationUrl = sanitizeOfficialUrl(entry.application.url, entryCountry);
  const sourceUrl = sanitizeOfficialUrl(entry.sourceUrl, entryCountry);

  return (
    <article className="fs-catalog-card surface-panel">
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
        <span className="badge badge-neutral">
          {isUkBrowse ? 'United Kingdom · GOV.UK' : entry.level === 'STATE' ? `${T.state}: ${STATE_LABELS[entry.state ?? ''] ?? entry.state}` : T.central}
        </span>
        <span className={`badge ${verified ? 'badge-sage' : isUkBrowse ? 'badge-neutral' : 'badge-marigold'}`} title={entry.eligibilityNote}>
          {verified ? (
            <>
              <ShieldCheck size={12} aria-hidden /> {T.verifiedRules}
            </>
          ) : isUkBrowse ? (
            T.browseOnly
          ) : (
            T.pending
          )}
        </span>
      </div>
      <h3 className="fs-catalog-name">{entry.name}</h3>
      {entry.ministry && <p className="fs-catalog-meta">{entry.ministry}</p>}
      {entry.description && isUkBrowse && <p className="fs-catalog-meta">{entry.description}</p>}
      <p className="fs-catalog-meta">
        {T.listedIn}: {entry.sourceTitle}
        <br />
        {T.publisherUpdated}: {fmtDate(entry.sourcePublishedAt, lang)} · {T.discoveredOn}: {fmtDate(entry.discoveredAt, lang)}
      </p>
      <p className="fs-catalog-meta" style={{ fontStyle: 'italic' }}>{entry.application.url ? entry.application.note : T.noApply}</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 'auto' }}>
        {sourceUrl && (
          <a className="btn btn-secondary" href={sourceUrl} target="_blank" rel="noopener noreferrer">
            {T.officialSource} <ExternalLink size={14} aria-hidden />
          </a>
        )}
        {applicationUrl && applicationUrl !== sourceUrl && (
          <a className="btn btn-secondary" href={applicationUrl} target="_blank" rel="noopener noreferrer">
            {entry.application.mode === 'CLOSED' ? 'Read closing notice' : entry.application.mode === 'REGISTRATION_ENTRY' ? 'Official registration portal' : 'Official instructions'} <ExternalLink size={14} aria-hidden />
          </a>
        )}
        {verified && onOpenVerifiedScheme && (
          <button type="button" className="btn btn-primary" onClick={() => onOpenVerifiedScheme(entry.linkedSchemeId!)}>
            {T.open}
          </button>
        )}
      </div>
    </article>
  );
}

export function LiveCatalogPanel({ lang, defaultState = null, onOpenVerifiedScheme, compact = false }: LiveCatalogPanelProps) {
  const T = L[lang] ?? L.en;
  const FILTER_KEY = 'fs-catalog-filters-v1';
  const [saved] = useState<{
    country?: 'IN' | 'GB';
    search?: string;
    level?: '' | 'CENTRAL' | 'STATE';
    state?: string;
    category?: string;
    need?: string;
    bank?: string;
    includeAdmin?: boolean;
    page?: number;
  }>(() => {
    try {
      const raw = window.sessionStorage.getItem(FILTER_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [country, setCountry] = useState<'IN' | 'GB'>(saved.country === 'GB' ? 'GB' : 'IN');
  const [facets, setFacets] = useState<CatalogFacetsResponse | null>(null);
  const [status, setStatus] = useState<CatalogStatusResponse | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [data, setData] = useState<CatalogListResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState(saved.search ?? '');
  const [level, setLevel] = useState<'' | 'CENTRAL' | 'STATE'>(saved.level ?? '');
  const [state, setState] = useState<string>(saved.state ?? defaultState ?? '');
  const [category, setCategory] = useState<string>(saved.category ?? '');
  const [need, setNeed] = useState<string>(saved.need ?? '');
  const [bank, setBank] = useState<string>(saved.bank ?? '');
  const [includeAdmin, setIncludeAdmin] = useState(Boolean(saved.includeAdmin));
  const [page, setPage] = useState(saved.page && saved.page > 0 ? saved.page : 1);
  const reqId = useRef(0);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        FILTER_KEY,
        JSON.stringify({ country, search, level, state, category, need, bank, includeAdmin, page })
      );
    } catch {
      /* private mode */
    }
  }, [country, search, level, state, category, need, bank, includeAdmin, page]);

  const hasActiveFilters = Boolean(country !== 'IN' || search || level || (state && state !== (defaultState ?? '')) || category || need || bank || includeAdmin);
  const clearFilters = () => {
    setCountry('IN');
    setSearch('');
    setLevel('');
    setState(defaultState ?? '');
    setCategory('');
    setNeed('');
    setBank('');
    setIncludeAdmin(false);
    setPage(1);
    try {
      window.sessionStorage.removeItem(FILTER_KEY);
    } catch {
      /* ignore */
    }
  };

  const loadStatus = useCallback(() => {
    fairshareApi.catalog
      .status()
      .then((s) => {
        setStatus(s);
        setStatusError(null);
      })
      .catch((e) => setStatusError(describeApiError(e).text));
  }, []);

  useEffect(() => {
    fairshareApi.catalog.facets(country).then(setFacets).catch(() => {});
  }, [country]);

  const load = useCallback(() => {
    const id = ++reqId.current;
    setLoading(true);
    fairshareApi.catalog
      .list({
        country,
        need: need || undefined,
        bank: country === 'IN' ? (bank || undefined) : undefined,
        search: search.trim() || undefined,
        level: country === 'IN' ? (level || undefined) : undefined,
        state: country === 'IN' ? (state || undefined) : undefined,
        category: category || undefined,
        page,
        pageSize: compact ? 6 : 20,
        all: includeAdmin,
      })
      .then((r) => {
        if (id !== reqId.current) return;
        setData(r);
        setError(null);
      })
      .catch((e) => id === reqId.current && setError(describeApiError(e).text))
      .finally(() => id === reqId.current && setLoading(false));
  }, [country, need, bank, search, level, state, category, page, includeAdmin, compact]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    const t = window.setTimeout(load, search ? 300 : 0);
    return () => window.clearTimeout(t);
  }, [load, search]);

  useEffect(() => {
    if (!status?.refreshing) return;
    const t = window.setInterval(loadStatus, 15000);
    return () => window.clearInterval(t);
  }, [status?.refreshing, loadStatus]);

  const bankChannelItems = (data?.verified ?? []).filter((v) => v.bankChannel);

  return (
    <section className="panel fs-catalog" aria-labelledby="fs-live-catalog-title">
      <header style={{ marginBottom: 12 }}>
        <h2 id="fs-live-catalog-title" className="dash-section-title">{T.title}</h2>
        <p className="dash-section-sub">{T.sub}</p>
        <CatalogSyncStatus lang={lang} status={status} country={country} error={statusError} />
      </header>

      <div className="fs-catalog-filters">
        <select
          aria-label="Country"
          value={country}
          onChange={(e) => {
            const next = e.target.value as 'IN' | 'GB';
            setCountry(next);
            if (next === 'GB') {
              setState('');
              setBank('');
              setLevel('');
            }
            setPage(1);
          }}
        >
          {(facets?.countries ?? [
            { code: 'IN', name: 'India' },
            { code: 'GB', name: 'United Kingdom (Browse-only pilot)' },
          ]).map((c) => (
            <option key={c.code} value={c.code}>{c.name}</option>
          ))}
        </select>

        <label className="fs-catalog-search">
          <Search size={16} aria-hidden />
          <span className="visually-hidden">{T.search}</span>
          <input
            type="search"
            value={search}
            placeholder={T.search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </label>

        <select aria-label="Need" value={need} onChange={(e) => { setNeed(e.target.value); setPage(1); }}>
          <option value="">All needs</option>
          {(facets?.needs ?? Object.keys(NEED_LABELS)).map((n) => (
            <option key={n} value={n}>{NEED_LABELS[n] ?? `Need: ${n}`}</option>
          ))}
        </select>

        <select aria-label="Category" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
          {CATEGORY_OPTIONS.map(([value, en, hi, pa]) => (
            <option key={value} value={value}>{lang === 'hi' ? hi : lang === 'pa' ? pa : en}</option>
          ))}
        </select>

        {country === 'IN' && (
          <>
            <select aria-label={T.all} value={level} onChange={(e) => { setLevel(e.target.value as '' | 'CENTRAL' | 'STATE'); setPage(1); }}>
              <option value="">{T.all}</option>
              <option value="CENTRAL">{T.central}</option>
              <option value="STATE">{T.state}</option>
            </select>
            <select aria-label={T.state} value={state} onChange={(e) => { setState(e.target.value); setPage(1); }}>
              <option value="">{T.state}: —</option>
              {Object.entries(STATE_LABELS).map(([code, name]) => (
                <option key={code} value={code}>{name}</option>
              ))}
              {defaultState && !STATE_LABELS[defaultState] && <option value={defaultState}>{defaultState}</option>}
            </select>
            {(facets?.banks?.length ?? 0) > 0 && (
              <select aria-label="Bank branch channel (general citation only)" value={bank} onChange={(e) => { setBank(e.target.value); setPage(1); }}>
                <option value="">Bank channel: Any / Not filtered</option>
                {facets!.banks!.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            )}
          </>
        )}

        {!compact && country === 'IN' && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', color: 'var(--ink-secondary)' }}>
            <input type="checkbox" checked={includeAdmin} onChange={(e) => { setIncludeAdmin(e.target.checked); setPage(1); }} />
            {T.showAdmin}
          </label>
        )}
        {hasActiveFilters && (
          <button type="button" className="btn btn-ghost" style={{ minHeight: 36, fontSize: '0.84rem' }} onClick={clearFilters}>
            Clear filters
          </button>
        )}
      </div>

      {country === 'GB' && (
        <p role="note" className="surface-panel" style={{ padding: '10px 14px', fontSize: '0.86rem', color: 'var(--ink-secondary)', marginBottom: 12 }}>
          United Kingdom (GOV.UK Content API) pilot: entries are browse-only official pages and are not evaluated by FairShare’s eligibility engine. Visa and immigration processing is not included.
        </p>
      )}

      {country === 'IN' && bank && bankChannelItems.length > 0 && (
        <div className="surface-panel" style={{ padding: '10px 14px', marginBottom: 12, fontSize: '0.86rem' }}>
          {bankChannelItems.map((item) => (
            <div key={item.id}>
              <strong>{item.name}:</strong> Ask your branch about this scheme (general official any-branch procedure — no bank partnership or branch-specific availability is implied).{' '}
              {item.bankChannel?.citation?.url && (
                <a href={sanitizeOfficialUrl(item.bankChannel.citation.url, 'IN') ?? '#'} target="_blank" rel="noopener noreferrer">
                  Source <ExternalLink size={12} aria-hidden />
                </a>
              )}
            </div>
          ))}
        </div>
      )}

      {error ? (
        <div role="alert" className="surface-panel" style={{ padding: 16 }}>
          <p style={{ marginTop: 0 }}>{T.error} ({error})</p>
          <button type="button" className="btn btn-secondary" onClick={load}>{T.retry}</button>
        </div>
      ) : !data ? (
        <p role="status" aria-busy="true" style={{ color: 'var(--ink-muted)' }}>…</p>
      ) : data.items.length === 0 ? (
        <p role="status" style={{ color: 'var(--ink-secondary)' }}>{T.empty}</p>
      ) : (
        <div className="fs-catalog-grid" aria-busy={loading}>
          {data.items.map((entry) => (
            <CatalogCard key={entry.id} entry={entry} lang={lang} onOpenVerifiedScheme={onOpenVerifiedScheme} />
          ))}
        </div>
      )}

      {data && data.pages > 1 && (
        <nav className="fs-catalog-pager" aria-label="Pagination">
          <button type="button" className="btn btn-ghost" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>{T.prev}</button>
          <span>
            {T.page} {data.page} {T.of} {data.pages} · {data.total.toLocaleString('en-IN')}
          </span>
          <button type="button" className="btn btn-ghost" disabled={page >= data.pages || loading} onClick={() => setPage((p) => p + 1)}>{T.next}</button>
        </nav>
      )}

      {!compact && status?.notConnected?.length ? (
        <details style={{ marginTop: 12, fontSize: '0.85rem', color: 'var(--ink-secondary)' }}>
          <summary>{T.notConnected}: {status.notConnected.length}</summary>
          <ul>
            {status.notConnected.map((n) => (
              <li key={n.source}><strong>{n.source}</strong> — {n.reason}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
