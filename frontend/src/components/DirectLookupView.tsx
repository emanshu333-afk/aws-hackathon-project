import { useEffect, useState } from 'react';
import { Clock, Heart, MessageCircle, MessageSquare, Search, Users } from 'lucide-react';
import type { CatalogEntry, MetaResponse, SchemeListItem, WorthCheckingItem } from '../types/backend';
import type {
  DataMode,
  Language,
  RecommendationsResponse,
  SchemeDomainCategory,
  SchemeRecommendation,
} from '../types/yojana';
import { getText } from '../types/yojana';
import { t } from '../i18n/translations';
import { windowStatusLabel } from '../lib/fairshareApi';
import type { EvidenceTab } from './EvidenceSheet';
import {
  getObviousNextAction,
  HELP_NEEDS,
  isSchemeVisibleForRegion,
  matchesHelpNeed,
  type HelpNeedId,
} from '../utils/discovery';

interface DirectLookupViewProps {
  lang: Language;
  mode?: DataMode;
  authenticated?: boolean;
  isDemoSession?: boolean;
  apiError?: string | null;
  recommendations: RecommendationsResponse | null;
  backendSchemes?: SchemeListItem[];
  catalogItems?: CatalogEntry[];
  worthCheckingNow?: WorthCheckingItem[];
  meta?: MetaResponse | null;
  selectedState?: string;
  onChangeState?: (state: string) => void;
  selectedBank?: string;
  onChangeBank?: (bankId: string) => void;
  selectedNeed?: HelpNeedId;
  onChangeNeed?: (need: HelpNeedId) => void;
  needsInfoSchemeIds?: Set<string>;
  eligibleToConfirmIds?: Set<string>;
  likedSchemeIds?: Set<string>;
  onToggleLikeScheme?: (schemeId: string) => void;
  onStartAnonymousCheck?: () => void;
  onRetryApi?: () => void;
  onSwitchToDemo?: () => void;
  onOpenScheme: (schemeId: string, tab?: EvidenceTab) => void;
  onAskSaathiText?: (question: string, scheme?: SchemeRecommendation) => void;
}

const DOMAIN_TABS: Array<{
  id: 'all' | SchemeDomainCategory;
  labelKey:
    | 'catEducation'
    | 'catEmployment'
    | 'catFarming'
    | 'catHousing'
    | 'catHealthcare'
    | 'catSocialWelfare'
    | null;
}> = [
  { id: 'all', labelKey: null },
  { id: 'education', labelKey: 'catEducation' },
  { id: 'employment', labelKey: 'catEmployment' },
  { id: 'farming', labelKey: 'catFarming' },
  { id: 'housing', labelKey: 'catHousing' },
  { id: 'healthcare', labelKey: 'catHealthcare' },
  { id: 'social_welfare', labelKey: 'catSocialWelfare' },
];

export function DirectLookupView({
  lang,
  mode = 'demo',
  authenticated = false,
  isDemoSession = true,
  apiError = null,
  recommendations,
  backendSchemes = [],
  catalogItems = [],
  worthCheckingNow = [],
  meta = null,
  selectedState = '',
  onChangeState,
  selectedBank = '',
  onChangeBank,
  selectedNeed = 'all',
  onChangeNeed,
  needsInfoSchemeIds = new Set(),
  eligibleToConfirmIds = new Set(),
  likedSchemeIds,
  onToggleLikeScheme,
  onStartAnonymousCheck,
  onRetryApi,
  onSwitchToDemo,
  onOpenScheme,
  onAskSaathiText,
}: DirectLookupViewProps) {
  const [query, setQuery] = useState(() => {
    try {
      const urlQ = new URLSearchParams(window.location.search).get('q');
      if (urlQ !== null) return urlQ;
      return window.sessionStorage.getItem('fairshare_lookup_query') ?? '';
    } catch {
      return '';
    }
  });
  const [debouncedQuery, setDebouncedQuery] = useState(query);
  const [filter, setFilter] = useState<'all' | 'eligible' | 'needs_info' | 'excluded'>(() => {
    try {
      const s = new URLSearchParams(window.location.search).get('status');
      if (s === 'eligible' || s === 'needs_info' || s === 'excluded') return s;
    } catch {
      // Ignore URL read failures
    }
    return 'all';
  });
  const [category, setCategory] = useState<string>(() => {
    try {
      return new URLSearchParams(window.location.search).get('cat') || 'all';
    } catch {
      return 'all';
    }
  });
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQuery(query), 200);
    return () => window.clearTimeout(id);
  }, [query]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, filter, category, selectedNeed, selectedState, selectedBank]);

  useEffect(() => {
    try {
      const savedScroll = window.sessionStorage.getItem('fairshare_lookup_scroll');
      if (savedScroll) {
        const y = Number(savedScroll);
        if (Number.isFinite(y) && y > 0) {
          window.requestAnimationFrame(() => window.scrollTo({ top: y, behavior: 'auto' }));
        }
        window.sessionStorage.removeItem('fairshare_lookup_scroll');
      }
    } catch {
      // Ignore scroll restore failures
    }
  }, []);

  useEffect(() => {
    try {
      window.sessionStorage.setItem('fairshare_lookup_query', query);
      const params = new URLSearchParams(window.location.search);
      if (query.trim()) params.set('q', query.trim());
      else params.delete('q');
      if (filter !== 'all') params.set('status', filter);
      else params.delete('status');
      if (category !== 'all') params.set('cat', category);
      else params.delete('cat');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState(null, '', nextUrl);
    } catch {
      // Ignore storage or history failures
    }
  }, [query, filter, category]);

  const openSchemeWithScroll = (schemeId: string, tab?: EvidenceTab) => {
    try {
      window.sessionStorage.setItem('fairshare_lookup_scroll', String(window.scrollY));
    } catch {
      // Ignore storage failures
    }
    onOpenScheme(schemeId, tab);
  };

  if (!recommendations) {
    return (
      <section className="surface-panel" style={{ padding: '24px', maxWidth: '640px' }} role="status">
        <h1 className="standard-scheme-title" style={{ marginBottom: '8px' }}>
          {apiError ? t(lang, 'apiErrorTitle') : (lang === 'hi' ? 'योजना सूची लोड हो रही है…' : lang === 'pa' ? 'ਸਕੀਮ ਸੂਚੀ ਲੋਡ ਹੋ ਰਹੀ ਹੈ…' : 'Loading scheme catalogue…')}
        </h1>
        <p style={{ color: 'var(--ink-secondary)', marginBottom: apiError ? '16px' : 0 }}>
          {apiError
            ? `${t(lang, 'apiErrorBody')} (${apiError})`
            : (lang === 'hi' ? 'प्रकाशित योजनाएँ लाई जा रही हैं…' : lang === 'pa' ? 'ਪ੍ਰਕਾਸ਼ਿਤ ਸਕੀਮਾਂ ਲਿਆਂਦੀਆਂ ਜਾ ਰਹੀਆਂ ਹਨ…' : 'Fetching published schemes…')}
        </p>
        {apiError && (
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {onRetryApi && (
              <button type="button" className="btn btn-primary" onClick={onRetryApi}>
                {t(lang, 'retryApi')}
              </button>
            )}
            {onSwitchToDemo && (
              <button type="button" className="btn btn-secondary" onClick={onSwitchToDemo}>
                {t(lang, 'switchToDemo')}
              </button>
            )}
          </div>
        )}
      </section>
    );
  }

  const isLiveApi = mode === 'api';
  const isSignedInCitizen = isLiveApi && authenticated && !isDemoSession;

  const backendCatsMap = new Map<string, string[]>();
  const backendMetaMap = new Map<string, SchemeListItem>();
  for (const bs of backendSchemes) {
    backendCatsMap.set(bs.id, bs.categories ?? []);
    backendMetaMap.set(bs.id, bs);
  }

  const backendCategories = isLiveApi
    ? Array.from(new Set(backendSchemes.flatMap((s) => s.categories ?? []))).sort()
    : [];

  const all = [
    ...recommendations.matches,
    ...recommendations.nonRecommendableSchemes,
  ];
  const needsInfoCount = all.filter((s) => needsInfoSchemeIds.has(s.schemeId)).length;
  const notEligibleCount = all.filter(
    (s) => !s.eligible && !needsInfoSchemeIds.has(s.schemeId)
  ).length;

  const q = debouncedQuery.trim().toLowerCase();
  const filtered = all.filter((s) => {
    const isNeedsInfo = needsInfoSchemeIds.has(s.schemeId);
    const matchesFilter =
      filter === 'all'
        ? true
        : filter === 'eligible'
          ? s.eligible
          : filter === 'needs_info'
            ? isNeedsInfo
            : !s.eligible && !isNeedsInfo;

    const schemeRawCats = backendCatsMap.get(s.schemeId) ?? [];
    const pubMeta = backendMetaMap.get(s.schemeId);
    const matchesNeed = matchesHelpNeed(selectedNeed, s, schemeRawCats);
    const matchesRegion = isSchemeVisibleForRegion(selectedState, pubMeta);
    const matchesCategory =
      category === 'all'
        ? true
        : isLiveApi && backendCategories.includes(category)
          ? schemeRawCats.includes(category)
          : s.category === category;

    const matchesQuery =
      !q ||
      s.title.en.toLowerCase().includes(q) ||
      s.title.hi.toLowerCase().includes(q) ||
      (s.title.pa?.toLowerCase().includes(q) ?? false) ||
      (s.shortTitle?.en.toLowerCase().includes(q) ?? false) ||
      (s.shortTitle?.hi.toLowerCase().includes(q) ?? false) ||
      (s.shortTitle?.pa?.toLowerCase().includes(q) ?? false) ||
      s.schemeId.toLowerCase().includes(q);
    return matchesFilter && matchesCategory && matchesNeed && matchesRegion && matchesQuery;
  });

  const pick = (en: string, hi: string, pa: string) => (lang === 'hi' ? hi : lang === 'pa' ? pa : en);

  const unverifiedCatalog = catalogItems.filter((c) => {
    if (c.eligibility === 'VERIFIED_RULES_AVAILABLE') return false;
    if (backendMetaMap.has(c.id)) return false;
    if (!isSchemeVisibleForRegion(selectedState, c)) return false;
    if (q && !`${c.name} ${c.ministry ?? ''} ${c.state ?? ''}`.toLowerCase().includes(q)) return false;
    if (selectedNeed !== 'all') {
      const needCats = HELP_NEEDS.find((n) => n.id === selectedNeed)?.categories ?? [];
      const catMatch = (c.categories ?? []).some((cat) => needCats.includes(cat.toLowerCase()));
      if (!catMatch) return false;
    }
    return true;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 className="page-heading" style={{ marginBottom: '6px' }}>
            {lang === 'hi'
              ? 'योजना खोजें'
              : lang === 'pa'
                ? 'ਯੋਜਨਾ ਲੱਭੋ'
                : 'Find a scheme'}
          </h1>
          <p className="readable-copy" style={{ color: 'var(--ink-secondary)', marginBottom: 0 }}>
            {t(lang, 'directLookupSubheading')}
          </p>
        </div>

        {onStartAnonymousCheck && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onStartAnonymousCheck}
          >
            <Users size={15} aria-hidden="true" />
            <span>{t(lang, 'checkForSomeoneElse')}</span>
          </button>
        )}
      </header>

      {/* Need, Region & My Bank Filters */}
      {(isLiveApi || meta) && (
      <div className="panel" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div className="need-chips" role="group" aria-label={pick('What do you need help with?', 'आपको किस चीज़ में मदद चाहिए?', 'ਤੁਹਾਨੂੰ ਕਿਸ ਚੀਜ਼ ਵਿੱਚ ਮਦਦ ਚਾਹੀਦੀ ਹੈ?')}>
          <button
            type="button"
            className={selectedNeed === 'all' ? 'need-chip need-chip--active' : 'need-chip'}
            aria-pressed={selectedNeed === 'all'}
            onClick={() => onChangeNeed?.('all')}
          >
            <span>{pick('All needs', 'सभी जरूरतें', 'ਸਾਰੀਆਂ ਲੋੜਾਂ')}</span>
          </button>
          {HELP_NEEDS.map((need) => (
            <button
              key={need.id}
              type="button"
              className={selectedNeed === need.id ? 'need-chip need-chip--active' : 'need-chip'}
              aria-pressed={selectedNeed === need.id}
              onClick={() => onChangeNeed?.(need.id)}
            >
              <span>{need.label[lang]}</span>
            </button>
          ))}
        </div>

        {(meta || onChangeState || onChangeBank) && (
          <div className="location-bank-grid">
            <div>
              <label htmlFor="lookup-state" className="field-label" style={{ display: 'block', marginBottom: '4px' }}>
                {pick('Region (National schemes stay visible)', 'राज्य (राष्ट्रीय योजनाएँ साथ दिखेंगी)', 'ਰਾਜ (ਰਾਸ਼ਟਰੀ ਯੋਜਨਾਵਾਂ ਨਾਲ ਦਿਸਣਗੀਆਂ)')}
              </label>
              <select
                id="lookup-state"
                className="field-input"
                style={{ width: '100%' }}
                value={selectedState}
                onChange={(e) => onChangeState?.(e.target.value)}
              >
                <option value="">{pick('All India (National schemes)', 'पूरा भारत (राष्ट्रीय योजनाएँ)', 'ਪੂਰਾ ਭਾਰਤ (ਰਾਸ਼ਟਰੀ ਯੋਜਨਾਵਾਂ)')}</option>
                {Object.entries(meta?.states ?? {})
                  .sort(([, a], [, b]) => a.localeCompare(b))
                  .map(([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label htmlFor="lookup-bank" className="field-label" style={{ display: 'block', marginBottom: '4px' }}>
                {pick('My bank (optional)', 'मेरा बैंक (वैकल्पिक)', 'ਮੇਰਾ ਬੈਂਕ (ਵਿਕਲਪਿਕ)')}
              </label>
              <select
                id="lookup-bank"
                className="field-input"
                style={{ width: '100%' }}
                value={selectedBank}
                onChange={(e) => onChangeBank?.(e.target.value)}
              >
                <option value="">{pick('No bank selected', 'कोई बैंक नहीं चुना', 'ਕੋਈ ਬੈਂਕ ਨਹੀਂ ਚੁਣਿਆ')}</option>
                {(meta?.institutions ?? []).map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.kind ? `${inst.name} (${inst.kind.replace(/_/g, ' ').toLowerCase()})` : inst.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
        {(selectedNeed !== 'all' || selectedState || selectedBank || query || filter !== 'all' || category !== 'all') && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            {selectedBank && (
              <span style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                {pick(
                  'Bank filter highlights schemes delivered via a bank branch — not a paid promotion or bank-specific product.',
                  'बैंक फ़िल्टर केवल बैंक शाखा के माध्यम से मिलने वाली सरकारी योजनाएँ दिखाता है।',
                  'ਬੈਂਕ ਫਿਲਟਰ ਸਿਰਫ਼ ਬੈਂਕ ਸ਼ਾਖਾ ਰਾਹੀਂ ਮਿਲਣ ਵਾਲੀਆਂ ਸਰਕਾਰੀ ਸਕੀਮਾਂ ਦਿਖਾਉਂਦਾ ਹੈ।'
                )}
              </span>
            )}
            <button
              type="button"
              className="btn-quiet-link"
              onClick={() => {
                setQuery('');
                setFilter('all');
                setCategory('all');
                onChangeNeed?.('all');
                onChangeState?.('');
                onChangeBank?.('');
              }}
            >
              {pick('Clear filters', 'फ़िल्टर हटाएँ', 'ਫਿਲਟਰ ਹਟਾਓ')}
            </button>
          </div>
        )}
      </div>
      )}

      {/* Worth checking now — omitted completely when no qualifying item exists */}
      {worthCheckingNow.length > 0 && (
        <section className="panel worth-checking-panel" aria-labelledby="lookup-worth-checking-heading">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Clock size={18} aria-hidden="true" color="var(--accent-marigold)" />
            <h2 id="lookup-worth-checking-heading" className="standard-scheme-title" style={{ margin: 0 }}>
              {pick('Worth checking now', 'अभी जाँचने योग्य', 'ਹੁਣ ਜਾਂਚਣਯੋਗ')}
            </h2>
          </div>
          <ul className="worth-checking-list">
            {worthCheckingNow.map((item) => (
              <li key={item.id} className="worth-checking-item">
                <div>
                  <strong>{item.name}</strong>
                  <p style={{ margin: '2px 0 0', fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
                    {item.reason}
                  </p>
                </div>
                <div className="lookup-row-actions">
                  <button type="button" className="btn btn-secondary" onClick={() => openSchemeWithScroll(item.id, 'apply')}>
                    {pick('Open scheme', 'योजना खोलें', 'ਸਕੀਮ ਖੋਲ੍ਹੋ')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => openSchemeWithScroll(item.id, 'comments')}
                  >
                    <MessageSquare size={15} aria-hidden="true" />
                    <span>{pick('Comments', 'टिप्पणियाँ', 'ਟਿੱਪਣੀਆਂ')}</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Category Tabs: backend categories when in API mode, domain tabs in Demo mode */}
      <div
        className="category-pill-strip"
        style={{ marginBottom: '4px' }}
        role="group"
        aria-label={lang === 'hi' ? 'योजना श्रेणियाँ' : lang === 'pa' ? 'ਯੋਜਨਾ ਸ਼੍ਰੇਣੀਆਂ' : 'Scheme categories'}
      >
        {isLiveApi && backendCategories.length > 0 ? (
          <>
            <button
              type="button"
              className={category === 'all' ? 'category-pill category-pill--active' : 'category-pill'}
              aria-pressed={category === 'all'}
              onClick={() => setCategory('all')}
            >
              {lang === 'hi' ? 'सभी श्रेणियाँ' : lang === 'pa' ? 'ਸਾਰੀਆਂ ਸ਼੍ਰੇਣੀਆਂ' : 'All categories'} ({all.length})
            </button>
            {backendCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={category === cat ? 'category-pill category-pill--active' : 'category-pill'}
                aria-pressed={category === cat}
                onClick={() => setCategory(cat)}
              >
                {cat.replace(/-/g, ' ')}
              </button>
            ))}
          </>
        ) : (
          DOMAIN_TABS.map((tab) => {
            const isSelected = category === tab.id;
            const label = tab.labelKey
              ? t(lang, tab.labelKey)
              : lang === 'hi'
                ? 'सभी श्रेणियाँ'
                : lang === 'pa'
                  ? 'ਸਾਰੀਆਂ ਸ਼੍ਰੇਣੀਆਂ'
                  : 'All categories';
            return (
              <button
                key={tab.id}
                type="button"
                className={isSelected ? 'category-pill category-pill--active' : 'category-pill'}
                aria-pressed={isSelected}
                onClick={() => setCategory(tab.id)}
              >
                {label}
              </button>
            );
          })
        )}
      </div>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '16px',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
        }}
      >
        <div role="search" style={{ flex: '1 1 300px', maxWidth: '520px' }}>
          <form onSubmit={(e) => e.preventDefault()}>
            <label htmlFor="lookup-query" className="field-label" style={{ display: 'block', marginBottom: '6px' }}>
              {lang === 'hi'
                ? 'योजना का नाम या संक्षेप'
                : lang === 'pa'
                  ? 'ਯੋਜਨਾ ਦਾ ਨਾਮ ਜਾਂ ਸੰਖੇਪ'
                  : 'Scheme name or abbreviation'}
            </label>
            <div style={{ position: 'relative' }}>
              <input
                id="lookup-query"
                type="search"
                className="field-input"
                style={{ width: '100%', paddingLeft: '2.45rem' }}
                placeholder={
                  lang === 'hi'
                    ? 'जैसे PMAY-G, PM-KISAN, PM-USP…'
                    : lang === 'pa'
                      ? 'ਜਿਵੇਂ PMAY-G, PM-KISAN, PM-USP…'
                      : 'e.g. PMSBY, PMUY, APY, PMAY…'
                }
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <Search
                size={17}
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: '0.8rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--ink-muted)',
                }}
              />
            </div>
          </form>
        </div>

        {(isSignedInCitizen || mode === 'demo') && (
          <div className="lang-toggle" role="group" aria-label={lang === 'hi' ? 'पात्रता से छाँटें' : lang === 'pa' ? 'ਯੋਗਤਾ ਨਾਲ ਛਾਂਟੋ' : 'Filter schemes by eligibility'}>
            <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
              {`${lang === 'hi' ? 'सभी' : lang === 'pa' ? 'ਸਭ' : 'All'} (${all.length})`}
            </button>
            <button type="button" aria-pressed={filter === 'eligible'} onClick={() => setFilter('eligible')}>
              {`${lang === 'hi' ? 'पात्र' : lang === 'pa' ? 'ਯੋਗ' : 'Matched'} (${recommendations.matches.length})`}
            </button>
            {needsInfoCount > 0 && (
              <button type="button" aria-pressed={filter === 'needs_info'} onClick={() => setFilter('needs_info')}>
                {lang === 'hi' ? 'जानकारी चाहिए' : lang === 'pa' ? 'ਜਾਣਕਾਰੀ ਚਾਹੀਦੀ' : 'Needs info'} ({needsInfoCount})
              </button>
            )}
            <button type="button" aria-pressed={filter === 'excluded'} onClick={() => setFilter('excluded')}>
              {`${lang === 'hi' ? 'पात्र नहीं' : lang === 'pa' ? 'ਯੋਗ ਨਹੀਂ' : 'Not eligible'} (${notEligibleCount})`}
            </button>
          </div>
        )}
      </div>

      {(() => {
        const TEXT = {
          en: {
            matched: 'Best matches for your answers',
            confirm: 'Eligible — confirm conditions',
            oneMore: 'One more answer needed',
            needs: 'Needs more information',
            unverified: 'Listed, eligibility unverified',
            excluded: "Doesn't match your answers",
            public: 'Published schemes',
            empty: 'No schemes match your filters.',
          },
          hi: {
            matched: 'आपके जवाबों के लिए सबसे बेहतर मिलान',
            confirm: 'पात्र — शर्तों की पुष्टि करें',
            oneMore: 'एक और जवाब चाहिए',
            needs: 'और जानकारी चाहिए',
            unverified: 'सूचीबद्ध, पात्रता असत्यापित',
            excluded: 'आपके जवाबों से मेल नहीं खाती',
            public: 'प्रकाशित योजनाएँ',
            empty: 'आपके फ़िल्टर से कोई योजना नहीं मिली।',
          },
          pa: {
            matched: 'ਤੁਹਾਡੇ ਜਵਾਬਾਂ ਲਈ ਸਭ ਤੋਂ ਵਧੀਆ ਮੇਲ',
            confirm: 'ਯੋਗ — ਸ਼ਰਤਾਂ ਦੀ ਪੁਸ਼ਟੀ ਕਰੋ',
            oneMore: 'ਇੱਕ ਹੋਰ ਜਵਾਬ ਚਾਹੀਦਾ ਹੈ',
            needs: 'ਹੋਰ ਜਾਣਕਾਰੀ ਚਾਹੀਦੀ ਹੈ',
            unverified: 'ਸੂਚੀਬੱਧ, ਯੋਗਤਾ ਅਣਪੜਤਾਲੀ',
            excluded: 'ਤੁਹਾਡੇ ਜਵਾਬਾਂ ਨਾਲ ਮੇਲ ਨਹੀਂ ਖਾਂਦੀ',
            public: 'ਪ੍ਰਕਾਸ਼ਿਤ ਸਕੀਮਾਂ',
            empty: 'ਤੁਹਾਡੇ ਫਿਲਟਰ ਨਾਲ ਕੋਈ ਸਕੀਮ ਨਹੀਂ ਮਿਲੀ।',
          },
        };
        const L3 = TEXT[lang as 'en' | 'hi' | 'pa'] ?? TEXT.en;
        const personal = !isLiveApi || isSignedInCitizen;

        const unknownCount = (s: SchemeRecommendation) =>
          s.conditions.filter((c) => c.status === 'unconfirmed').length;

        const renderSchemeCard = (scheme: SchemeRecommendation, groupId: string) => {
          const isLiked = likedSchemeIds?.has(scheme.schemeId) ?? false;
          const isNeedsInfo = needsInfoSchemeIds.has(scheme.schemeId);
          const pubMeta = backendMetaMap.get(scheme.schemeId);
          const windowLabel = pubMeta?.applicationWindow ? windowStatusLabel(pubMeta.applicationWindow.status) : null;
          const bankEnrolled = Boolean(pubMeta?.bankEnrolled);
          const hasMissingDocs = scheme.documents.some((d) => d.status === 'needed');
          const nextAction = getObviousNextAction({
            isNeedsInfo: isNeedsInfo || (groupId === 'public' && false),
            hasMissingDocs,
            bankEnrolled,
            isExcluded: groupId === 'excluded',
          });
          const summary = scheme.eligible
            ? getText(scheme.whyMatchedOneLine, lang)
            : scheme.exclusionSummary
              ? getText(scheme.exclusionSummary, lang)
              : getText(scheme.whyMatchedOneLine, lang);
          const levelLabel =
            pubMeta?.level === 'STATE' && pubMeta.state
              ? `${pick('State', 'राज्य', 'ਰਾਜ')}: ${meta?.states?.[pubMeta.state] ?? pubMeta.state}`
              : pick('National (India)', 'राष्ट्रीय (भारत)', 'ਰਾਸ਼ਟਰੀ (ਭਾਰਤ)');

          return (
            <li key={scheme.schemeId} className="lookup-row">
              <div className="lookup-row-main">
                <p className="lookup-row-meta">
                  <span>{getText(scheme.ministryOrDepartment, lang)}</span>
                  <span className="level-badge">{levelLabel}</span>
                  {selectedBank && bankEnrolled && (
                    <span className="level-badge level-badge--bank">
                      {pick('Bank-enrolled', 'बैंक द्वारा', 'ਬੈਂਕ ਰਾਹੀਂ')}
                    </span>
                  )}
                  {windowLabel && <span className="lookup-row-window">{windowLabel}</span>}
                </p>
                <h3 className="lookup-row-title">{getText(scheme.title, lang)}</h3>
                {summary && <p className="lookup-row-summary">{summary}</p>}
                {onAskSaathiText && (
                  <div className="saathi-inline-chips" style={{ marginTop: '8px' }}>
                    <button
                      type="button"
                      className="saathi-inline-chip"
                      onClick={() =>
                        onAskSaathiText(
                          scheme.eligible
                            ? pick('Why did I match?', 'मैं पात्र कैसे हूँ?', 'ਮੈਂ ਯੋਗ ਕਿਵੇਂ ਹਾਂ?')
                            : pick('What am I missing?', 'मुझमें क्या कमी है?', 'ਮੇਰੇ ਵਿੱਚ ਕੀ ਕਮੀ ਹੈ?'),
                          scheme
                        )
                      }
                    >
                      <MessageCircle size={13} aria-hidden="true" style={{ marginRight: '4px', verticalAlign: 'middle' }} />
                      {scheme.eligible
                        ? pick('Why did I match?', 'मैं पात्र कैसे हूँ?', 'ਮੈਂ ਯੋਗ ਕਿਵੇਂ ਹਾਂ?')
                        : pick('What am I missing?', 'मुझमें क्या कमी है?', 'ਮੇਰੇ ਵਿੱਚ ਕੀ ਕਮੀ ਹੈ?')}
                    </button>
                    <button
                      type="button"
                      className="saathi-inline-chip"
                      onClick={() =>
                        onAskSaathiText(
                          pick('Where do I apply?', 'मैं आवेदन कहाँ करूँ?', 'ਮੈਂ ਅਰਜ਼ੀ ਕਿੱਥੇ ਦੇਵਾਂ?'),
                          scheme
                        )
                      }
                    >
                      {pick('Where do I apply?', 'मैं आवेदन कहाँ करूँ?', 'ਮੈਂ ਅਰਜ਼ੀ ਕਿੱਥੇ ਦੇਵਾਂ?')}
                    </button>
                  </div>
                )}
              </div>
              <div className="lookup-row-actions">
                <button
                  type="button"
                  className={scheme.eligible ? 'btn btn-primary' : 'btn btn-secondary'}
                  onClick={() => openSchemeWithScroll(scheme.schemeId, nextAction.tab)}
                >
                  {groupId === 'public' && !isNeedsInfo
                    ? bankEnrolled && selectedBank
                      ? pick('Visit a bank branch', 'बैंक शाखा जाएँ', 'ਬੈਂਕ ਸ਼ਾਖਾ ਜਾਓ')
                      : pick('View scheme details', 'योजना का विवरण देखें', 'ਸਕੀਮ ਦਾ ਵੇਰਵਾ ਵੇਖੋ')
                    : nextAction.label[lang]}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => openSchemeWithScroll(scheme.schemeId, 'comments')}
                >
                  <MessageSquare size={15} aria-hidden="true" />
                  <span>{pick('Comments', 'टिप्पणियाँ', 'ਟਿੱਪਣੀਆਂ')}</span>
                </button>
                {(scheme.eligible || isSignedInCitizen) && onToggleLikeScheme && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    aria-pressed={isLiked}
                    onClick={() => onToggleLikeScheme(scheme.schemeId)}
                  >
                    <Heart
                      size={15}
                      aria-hidden="true"
                      style={{
                        color: isLiked ? 'var(--accent-primary)' : 'var(--ink-secondary)',
                        fill: isLiked ? 'var(--accent-primary)' : 'none',
                      }}
                    />
                    <span>{isLiked ? t(lang, 'savedLikedLabel') : t(lang, 'saveToLikedLabel')}</span>
                  </button>
                )}
              </div>
            </li>
          );
        };

        const buildGroups = (items: SchemeRecommendation[]) =>
          personal
            ? [
                { id: 'matched', title: L3.matched, items: items.filter((s) => s.eligible && !eligibleToConfirmIds.has(s.schemeId)) },
                { id: 'confirm', title: L3.confirm, items: items.filter((s) => s.eligible && eligibleToConfirmIds.has(s.schemeId)) },
                { id: 'one_more', title: L3.oneMore, items: items.filter((s) => !s.eligible && needsInfoSchemeIds.has(s.schemeId) && unknownCount(s) === 1) },
                { id: 'needs', title: L3.needs, items: items.filter((s) => !s.eligible && needsInfoSchemeIds.has(s.schemeId) && unknownCount(s) !== 1) },
                { id: 'excluded', title: L3.excluded, items: items.filter((s) => !s.eligible && !needsInfoSchemeIds.has(s.schemeId)) },
              ].filter((g) => g.items.length > 0)
            : [{ id: 'public', title: L3.public, items }];

        if (!filtered.length && unverifiedCatalog.length === 0) {
          return <p className="lookup-empty" role="status">{L3.empty}</p>;
        }

        const renderGroupedList = (items: SchemeRecommendation[]) =>
          buildGroups(items).map((group) => (
            <section key={group.id} className={`lookup-group lookup-group--${group.id}`} aria-labelledby={`lookup-group-${group.id}`}>
              <h2 id={`lookup-group-${group.id}`} className="lookup-group-title">
                <span>{group.title}</span>
                <span className="lookup-group-count">{group.items.length}</span>
              </h2>
              <ul className="lookup-list">{group.items.map((s) => renderSchemeCard(s, group.id))}</ul>
            </section>
          ));

        const bankItems = selectedBank
          ? filtered.filter((s) => Boolean(backendMetaMap.get(s.schemeId)?.bankEnrolled))
          : [];
        const otherItems = selectedBank
          ? filtered.filter((s) => !backendMetaMap.get(s.schemeId)?.bankEnrolled)
          : filtered;

        return (
          <>
            {selectedBank ? (
              <>
                <section className="lookup-bank-section" aria-labelledby="bank-available-heading">
                  <h2 id="bank-available-heading" className="lookup-bank-heading">
                    {pick('Available through your bank', 'आपके बैंक के माध्यम से उपलब्ध', 'ਤੁਹਾਡੇ ਬੈਂਕ ਰਾਹੀਂ ਉਪਲਬਧ')} ({bankItems.length})
                  </h2>
                  {bankItems.length > 0 ? (
                    renderGroupedList(bankItems)
                  ) : (
                    <p className="lookup-empty" style={{ padding: '0.5rem 0' }}>
                      {pick('No bank-enrolled schemes match these filters.', 'इन फ़िल्टर से कोई बैंक-आधारित योजना नहीं मिली।', 'ਇਨ੍ਹਾਂ ਫਿਲਟਰਾਂ ਨਾਲ ਕੋਈ ਬੈਂਕ-ਆਧਾਰਿਤ ਸਕੀਮ ਨਹੀਂ ਮਿਲੀ।')}
                    </p>
                  )}
                </section>

                <section className="lookup-bank-section" aria-labelledby="other-govt-heading">
                  <h2 id="other-govt-heading" className="lookup-bank-heading">
                    {pick('Other government help', 'अन्य सरकारी सहायता', 'ਹੋਰ ਸਰਕਾਰੀ ਸਹਾਇਤਾ')} ({otherItems.length})
                  </h2>
                  {otherItems.length > 0 && renderGroupedList(otherItems)}
                </section>
              </>
            ) : (
              renderGroupedList(filtered)
            )}

            {unverifiedCatalog.length > 0 && (
              <section className="lookup-group lookup-group--unverified" aria-labelledby="lookup-group-unverified" style={{ marginTop: '1.5rem' }}>
                <h2 id="lookup-group-unverified" className="lookup-group-title">
                  <span>{L3.unverified}</span>
                  <span className="lookup-group-count">{unverifiedCatalog.length}</span>
                </h2>
                <ul className="lookup-list">
                  {unverifiedCatalog.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((entry) => (
                    <li key={entry.id} className="lookup-row">
                      <div className="lookup-row-main">
                        <p className="lookup-row-meta">
                          <span>{entry.ministry || pick('Government register', 'सरकारी रजिस्टर', 'ਸਰਕਾਰੀ ਰਜਿਸਟਰ')}</span>
                          <span className="level-badge">
                            {entry.level === 'STATE' && entry.state
                              ? `${pick('State', 'राज्य', 'ਰਾਜ')}: ${meta?.states?.[entry.state] ?? entry.state}`
                              : pick('National (India)', 'राष्ट्रीय (भारत)', 'ਰਾਸ਼ਟਰੀ (ਭਾਰਤ)')}
                          </span>
                        </p>
                        <h3 className="lookup-row-title">{entry.name}</h3>
                        <p className="lookup-row-summary">
                          {pick(
                            'Explore this scheme — eligibility assessment unavailable.',
                            'इस योजना को देखें — पात्रता आकलन उपलब्ध नहीं है।',
                            'ਇਸ ਸਕੀਮ ਨੂੰ ਵੇਖੋ — ਯੋਗਤਾ ਮੁਲਾਂਕਣ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।'
                          )}
                        </p>
                      </div>
                      {entry.sourceUrl && (
                        <div className="lookup-row-actions">
                          <a
                            href={entry.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-secondary"
                          >
                            {pick('Official source', 'आधिकारिक स्रोत', 'ਅਧਿਕਾਰਤ ਸਰੋਤ')}
                          </a>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
                {unverifiedCatalog.length > PAGE_SIZE && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', gap: '8px' }}>
                    <button type="button" className="btn btn-secondary" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                      {pick('Previous', 'पिछला', 'ਪਿਛਲਾ')}
                    </button>
                    <span style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                      {page} / {Math.ceil(unverifiedCatalog.length / PAGE_SIZE)}
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={page >= Math.ceil(unverifiedCatalog.length / PAGE_SIZE)}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      {pick('Next', 'अगला', 'ਅਗਲਾ')}
                    </button>
                  </div>
                )}
              </section>
            )}
          </>
        );
      })()}
    </div>
  );
}
