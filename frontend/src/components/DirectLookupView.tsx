import { useEffect, useState } from 'react';
import { Heart, Search, Users } from 'lucide-react';
import type { SchemeListItem } from '../types/backend';
import type {
  DataMode,
  Language,
  RecommendationsResponse,
  SchemeDomainCategory,
} from '../types/yojana';
import { getText } from '../types/yojana';
import { t } from '../i18n/translations';
import { windowStatusLabel } from '../lib/fairshareApi';
import type { EvidenceTab } from './EvidenceSheet';

interface DirectLookupViewProps {
  lang: Language;
  mode?: DataMode;
  authenticated?: boolean;
  isDemoSession?: boolean;
  apiError?: string | null;
  recommendations: RecommendationsResponse | null;
  backendSchemes?: SchemeListItem[];
  needsInfoSchemeIds?: Set<string>;
  eligibleToConfirmIds?: Set<string>;
  likedSchemeIds?: Set<string>;
  onToggleLikeScheme?: (schemeId: string) => void;
  onStartAnonymousCheck?: () => void;
  onRetryApi?: () => void;
  onSwitchToDemo?: () => void;
  onOpenScheme: (schemeId: string, tab?: EvidenceTab) => void;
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
  needsInfoSchemeIds = new Set(),
  eligibleToConfirmIds = new Set(),
  likedSchemeIds,
  onToggleLikeScheme,
  onStartAnonymousCheck,
  onRetryApi,
  onSwitchToDemo,
  onOpenScheme,
}: DirectLookupViewProps) {
  const [query, setQuery] = useState(() => {
    try {
      return window.sessionStorage.getItem('fairshare_lookup_query') ?? '';
    } catch {
      return '';
    }
  });
  const [filter, setFilter] = useState<'all' | 'eligible' | 'needs_info' | 'excluded'>('all');
  const [category, setCategory] = useState<string>('all');

  useEffect(() => {
    try {
      window.sessionStorage.setItem('fairshare_lookup_query', query);
    } catch {
      // Ignore storage failures
    }
  }, [query]);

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

  const q = query.trim().toLowerCase();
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
    return matchesFilter && matchesCategory && matchesQuery;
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
          en: { matched: 'Matched to your profile', confirm: 'Eligible — confirm conditions', needs: 'Needs more information', excluded: 'Not eligible right now', public: 'Published schemes', needsBtn: 'See missing questions', inspect: 'View scheme details', empty: 'No schemes match your search.' },
          hi: { matched: 'आपकी प्रोफ़ाइल से मेल', confirm: 'पात्र — शर्तों की पुष्टि करें', needs: 'और जानकारी चाहिए', excluded: 'अभी पात्र नहीं', public: 'प्रकाशित योजनाएँ', needsBtn: 'बाकी सवाल देखें', inspect: 'योजना का विवरण देखें', empty: 'आपकी खोज से कोई योजना नहीं मिली।' },
          pa: { matched: 'ਤੁਹਾਡੀ ਪ੍ਰੋਫਾਈਲ ਨਾਲ ਮੇਲ', confirm: 'ਯੋਗ — ਸ਼ਰਤਾਂ ਦੀ ਪੁਸ਼ਟੀ ਕਰੋ', needs: 'ਹੋਰ ਜਾਣਕਾਰੀ ਚਾਹੀਦੀ ਹੈ', excluded: 'ਹੁਣ ਯੋਗ ਨਹੀਂ', public: 'ਪ੍ਰਕਾਸ਼ਿਤ ਸਕੀਮਾਂ', needsBtn: 'ਬਾਕੀ ਸਵਾਲ ਵੇਖੋ', inspect: 'ਸਕੀਮ ਦਾ ਵੇਰਵਾ ਵੇਖੋ', empty: 'ਤੁਹਾਡੀ ਖੋਜ ਨਾਲ ਕੋਈ ਸਕੀਮ ਨਹੀਂ ਮਿਲੀ।' },
        };
        const L3 = TEXT[lang as 'en' | 'hi' | 'pa'] ?? TEXT.en;
        const personal = !isLiveApi || isSignedInCitizen;
        const groups = personal
          ? [
              { id: 'matched', title: L3.matched, items: filtered.filter((s) => s.eligible && !eligibleToConfirmIds.has(s.schemeId)) },
              { id: 'confirm', title: L3.confirm, items: filtered.filter((s) => s.eligible && eligibleToConfirmIds.has(s.schemeId)) },
              { id: 'needs', title: L3.needs, items: filtered.filter((s) => !s.eligible && needsInfoSchemeIds.has(s.schemeId)) },
              { id: 'excluded', title: L3.excluded, items: filtered.filter((s) => !s.eligible && !needsInfoSchemeIds.has(s.schemeId)) },
            ].filter((g) => g.items.length > 0)
          : [{ id: 'public', title: L3.public, items: filtered }];
        if (!filtered.length) return <p className="lookup-empty" role="status">{L3.empty}</p>;
        return groups.map((group) => (
          <section key={group.id} className={`lookup-group lookup-group--${group.id}`} aria-labelledby={`lookup-group-${group.id}`}>
            <h2 id={`lookup-group-${group.id}`} className="lookup-group-title">
              <span>{group.title}</span>
              <span className="lookup-group-count">{group.items.length}</span>
            </h2>
            <ul className="lookup-list">
              {group.items.map((scheme) => {
                const isLiked = likedSchemeIds?.has(scheme.schemeId) ?? false;
                const isNeedsInfo = needsInfoSchemeIds.has(scheme.schemeId);
                const pubMeta = backendMetaMap.get(scheme.schemeId);
                const windowLabel = pubMeta?.applicationWindow ? windowStatusLabel(pubMeta.applicationWindow.status) : null;
                const summary = scheme.eligible
                  ? getText(scheme.whyMatchedOneLine, lang)
                  : scheme.exclusionSummary
                    ? getText(scheme.exclusionSummary, lang)
                    : getText(scheme.whyMatchedOneLine, lang);
                return (
                  <li key={scheme.schemeId} className="lookup-row">
                    <div className="lookup-row-main">
                      <p className="lookup-row-meta">
                        <span>{getText(scheme.ministryOrDepartment, lang)}</span>
                        {windowLabel && <span className="lookup-row-window">{windowLabel}</span>}
                      </p>
                      <h3 className="lookup-row-title">{getText(scheme.title, lang)}</h3>
                      {summary && <p className="lookup-row-summary">{summary}</p>}
                    </div>
                    <div className="lookup-row-actions">
                      <button
                        type="button"
                        className={scheme.eligible ? 'btn btn-primary' : 'btn btn-secondary'}
                        onClick={() => onOpenScheme(scheme.schemeId, 'why')}
                      >
                        {group.id === 'public'
                          ? L3.inspect
                          : scheme.eligible
                            ? t(lang, 'viewMatchBtn')
                            : isNeedsInfo
                              ? L3.needsBtn
                              : t(lang, 'inspectExclusionBtn')}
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
              })}
            </ul>
          </section>
        ));
      })()}
    </div>
  );
}
