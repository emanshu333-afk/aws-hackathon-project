import { useCallback, useEffect, useRef, useState } from 'react';
import { sanitizeGovUrl } from '../utils/urlPolicy';
import { ExternalLink, RefreshCw, Search, ShieldCheck, Database, AlertTriangle } from 'lucide-react';
import { fairshareApi, describeApiError } from '../lib/fairshareApi';
import type { CatalogEntry, CatalogListResponse, CatalogStatusResponse } from '../types/backend';
import type { Language } from '../types/yojana';

/**
 * Live government catalogue: schemes synchronised from official registers (data.gov.in OGD API).
 * Everything shown comes from GET /catalog and GET /catalog/status — never fixtures. Discovered
 * entries carry an explicit "eligibility verification pending" label; they are browsable only.
 */
interface LiveCatalogPanelProps {
  lang: Language;
  /** Citizen's State code (from the profile), used as the default State filter. */
  defaultState?: string | null;
  /** Open a curated scheme that has verified rules. */
  onOpenVerifiedScheme?: (schemeId: string) => void;
  compact?: boolean;
}

// Inferred catalogue categories (backend inferCategories); '' = all.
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

const STATE_LABELS: Record<string, string> = { TN: 'Tamil Nadu' };

const L = {
  en: {
    title: 'Live government catalogue',
    sub: 'Schemes found in official government registers. Browse everything; eligibility is checked only for schemes whose rules FairShare has verified.',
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
    pending: 'Eligibility verification pending',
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
    sub: 'सरकारी रजिस्टरों में मिली योजनाएँ। सब देख सकते हैं; पात्रता केवल उन योजनाओं की जाँची जाती है जिनके नियम FairShare ने सत्यापित किए हैं।',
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
    sub: 'ਸਰਕਾਰੀ ਰਜਿਸਟਰਾਂ ਵਿੱਚ ਮਿਲੀਆਂ ਸਕੀਮਾਂ। ਸਭ ਵੇਖ ਸਕਦੇ ਹੋ; ਯੋਗਤਾ ਸਿਰਫ਼ ਉਹਨਾਂ ਸਕੀਮਾਂ ਦੀ ਜਾਂਚੀ ਜਾਂਦੀ ਹੈ ਜਿਨ੍ਹਾਂ ਦੇ ਨਿਯਮ FairShare ਨੇ ਪ੍ਰਮਾਣਿਤ ਕੀਤੇ ਹਨ।',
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

/** Status strip: last sync, source, counts, cached vs refreshing, failures. Reusable on the dashboard. */
export function CatalogSyncStatus({ lang, status, error }: { lang: Language; status: CatalogStatusResponse | null; error?: string | null }) {
  const T = L[lang] ?? L.en;
  if (error) {
    return (
      <p role="status" style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'var(--ink-danger)', margin: 0, fontSize: '0.9rem' }}>
        <AlertTriangle size={16} aria-hidden /> {T.error}
      </p>
    );
  }
  if (!status) return <p role="status" style={{ margin: 0, color: 'var(--ink-muted)', fontSize: '0.9rem' }}>…</p>;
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
  const verified = entry.eligibility === 'VERIFIED_RULES_AVAILABLE' && entry.linkedSchemeId;
  const applicationUrl = sanitizeGovUrl(entry.application.url);
  return (
    <article className="fs-catalog-card surface-panel">
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
        <span className="badge badge-neutral">{entry.level === 'STATE' ? `${T.state}: ${STATE_LABELS[entry.state ?? ''] ?? entry.state}` : T.central}</span>
        <span className={`badge ${verified ? 'badge-sage' : 'badge-marigold'}`} title={entry.eligibilityNote}>
          {verified ? (
            <>
              <ShieldCheck size={12} aria-hidden /> {T.verifiedRules}
            </>
          ) : (
            T.pending
          )}
        </span>
      </div>
      <h3 className="fs-catalog-name">{entry.name}</h3>
      {entry.ministry && <p className="fs-catalog-meta">{entry.ministry}</p>}
      <p className="fs-catalog-meta">
        {T.listedIn}: {entry.sourceTitle}
        <br />
        {T.publisherUpdated}: {fmtDate(entry.sourcePublishedAt, lang)} · {T.discoveredOn}: {fmtDate(entry.discoveredAt, lang)}
      </p>
      <p className="fs-catalog-meta" style={{ fontStyle: 'italic' }}>{entry.application.url ? entry.application.note : T.noApply}</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 'auto' }}>
        <a className="btn btn-secondary" href={entry.sourceUrl} target="_blank" rel="noopener noreferrer">
          {T.officialSource} <ExternalLink size={14} aria-hidden />
        </a>
        {applicationUrl && (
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
  const [status, setStatus] = useState<CatalogStatusResponse | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [data, setData] = useState<CatalogListResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState<'' | 'CENTRAL' | 'STATE'>('');
  const [state, setState] = useState<string>(defaultState ?? '');
  const [category, setCategory] = useState<string>('');
  const [includeAdmin, setIncludeAdmin] = useState(false);
  const [page, setPage] = useState(1);
  const reqId = useRef(0);

  const loadStatus = useCallback(() => {
    fairshareApi.catalog
      .status()
      .then((s) => {
        setStatus(s);
        setStatusError(null);
      })
      .catch((e) => setStatusError(describeApiError(e).text));
  }, []);

  const load = useCallback(() => {
    const id = ++reqId.current;
    setLoading(true);
    fairshareApi.catalog
      .list({ search: search.trim() || undefined, level: level || undefined, state: state || undefined, category: category || undefined, page, pageSize: compact ? 6 : 20, all: includeAdmin })
      .then((r) => {
        if (id !== reqId.current) return;
        setData(r);
        setError(null);
      })
      .catch((e) => id === reqId.current && setError(describeApiError(e).text))
      .finally(() => id === reqId.current && setLoading(false));
  }, [search, level, state, category, page, includeAdmin, compact]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  // Debounce search typing; immediate for filters/pages.
  useEffect(() => {
    const t = window.setTimeout(load, search ? 300 : 0);
    return () => window.clearTimeout(t);
  }, [load, search]);

  // While a sync is running, poll the status (not the source) every 15 s.
  useEffect(() => {
    if (!status?.refreshing) return;
    const t = window.setInterval(loadStatus, 15000);
    return () => window.clearInterval(t);
  }, [status?.refreshing, loadStatus]);

  return (
    <section className="panel fs-catalog" aria-labelledby="fs-live-catalog-title">
      <header style={{ marginBottom: 12 }}>
        <h2 id="fs-live-catalog-title" className="dash-section-title">{T.title}</h2>
        <p className="dash-section-sub">{T.sub}</p>
        <CatalogSyncStatus lang={lang} status={status} error={statusError} />
      </header>

      <div className="fs-catalog-filters">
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
        <select aria-label={T.all} value={level} onChange={(e) => { setLevel(e.target.value as '' | 'CENTRAL' | 'STATE'); setPage(1); }}>
          <option value="">{T.all}</option>
          <option value="CENTRAL">{T.central}</option>
          <option value="STATE">{T.state}</option>
        </select>
        <select aria-label="Category" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
          {CATEGORY_OPTIONS.map(([value, en, hi, pa]) => (
            <option key={value} value={value}>{lang === 'hi' ? hi : lang === 'pa' ? pa : en}</option>
          ))}
        </select>
        <select aria-label={T.state} value={state} onChange={(e) => { setState(e.target.value); setPage(1); }}>
          <option value="">{T.state}: —</option>
          {Object.entries(STATE_LABELS).map(([code, name]) => (
            <option key={code} value={code}>{name}</option>
          ))}
          {defaultState && !STATE_LABELS[defaultState] && <option value={defaultState}>{defaultState}</option>}
        </select>
        {!compact && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', color: 'var(--ink-secondary)' }}>
            <input type="checkbox" checked={includeAdmin} onChange={(e) => { setIncludeAdmin(e.target.checked); setPage(1); }} />
            {T.showAdmin}
          </label>
        )}
      </div>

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
