import { useEffect, useState } from 'react';
import { CheckCircle2, Heart, HelpCircle, Search, Users, XCircle } from 'lucide-react';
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
          {apiError ? t(lang, 'apiErrorTitle') : 'Loading scheme catalogue…'}
        </h1>
        <p style={{ color: 'var(--ink-secondary)', marginBottom: apiError ? '16px' : 0 }}>
          {apiError
            ? `${t(lang, 'apiErrorBody')} (${apiError})`
            : 'Fetching published schemes from GET /api/v1/schemes…'}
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
              All categories ({all.length})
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
          <div className="lang-toggle" role="group" aria-label="Filter schemes by eligibility">
            <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
              {lang === 'hi' ? 'सभी' : lang === 'pa' ? 'ਸਭ' : `All (${all.length})`}
            </button>
            <button type="button" aria-pressed={filter === 'eligible'} onClick={() => setFilter('eligible')}>
              {lang === 'hi'
                ? 'पात्र'
                : lang === 'pa'
                  ? 'ਯੋਗ'
                  : `Matched (${recommendations.matches.length})`}
            </button>
            {needsInfoCount > 0 && (
              <button type="button" aria-pressed={filter === 'needs_info'} onClick={() => setFilter('needs_info')}>
                Needs info ({needsInfoCount})
              </button>
            )}
            <button type="button" aria-pressed={filter === 'excluded'} onClick={() => setFilter('excluded')}>
              {lang === 'hi'
                ? 'बहिष्कृत'
                : lang === 'pa'
                  ? 'ਬਾਹਰ ਰੱਖੀਆਂ'
                  : `Not eligible (${notEligibleCount})`}
            </button>
          </div>
        )}
      </div>

      <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
        {filtered.map((scheme, idx) => {
          const isLiked = likedSchemeIds?.has(scheme.schemeId) ?? false;
          const isNeedsInfo = needsInfoSchemeIds.has(scheme.schemeId);
          const isToConfirm = eligibleToConfirmIds.has(scheme.schemeId);
          const pubMeta = backendMetaMap.get(scheme.schemeId);
          const statusClass = !isLiveApi || isSignedInCitizen
            ? scheme.eligible
              ? isToConfirm
                ? 'badge badge-neutral'
                : 'badge badge-sage'
              : isNeedsInfo
                ? 'badge badge-neutral'
                : 'badge badge-danger'
            : 'badge badge-neutral';

          const statusLabel = isLiveApi && !isSignedInCitizen
            ? 'Public scheme record'
            : scheme.eligible
              ? isToConfirm
                ? 'Eligible — confirm conditions'
                : t(lang, 'statusEligibilityMatch')
              : isNeedsInfo
                ? 'Needs more information'
                : t(lang, 'directLookupNotEligible');

          return (
            <li key={scheme.schemeId} className="match-row-divider" style={idx === 0 ? { borderTop: 'none', paddingTop: '8px' } : undefined}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginBottom: '12px' }}>
                <span className={statusClass}>
                  {statusClass.includes('sage') ? (
                    <CheckCircle2 size={12} aria-hidden="true" />
                  ) : statusClass.includes('marigold') ? (
                    <HelpCircle size={12} aria-hidden="true" />
                  ) : statusClass.includes('danger') ? (
                    <XCircle size={12} aria-hidden="true" />
                  ) : null}
                  <span>{statusLabel}</span>
                </span>
                <span className="eyebrow">{getText(scheme.ministryOrDepartment, lang)}</span>
                {pubMeta?.applicationWindow && windowStatusLabel(pubMeta.applicationWindow.status) && (
                  <span className="badge badge-neutral" style={{ fontSize: '0.76rem' }}>
                    {windowStatusLabel(pubMeta.applicationWindow.status)}
                  </span>
                )}
              </div>

              <h2 className="standard-scheme-title" style={{ marginBottom: '10px' }}>
                {getText(scheme.title, lang)}
              </h2>

              <p className="readable-copy" style={{ color: 'var(--ink-secondary)', marginBottom: '20px', lineHeight: '1.7' }}>
                {scheme.eligible
                  ? getText(scheme.whyMatchedOneLine, lang)
                  : scheme.exclusionSummary
                    ? getText(scheme.exclusionSummary, lang)
                    : getText(scheme.whyMatchedOneLine, lang)}
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
                <button
                  type="button"
                  className={scheme.eligible ? 'btn btn-primary' : 'btn btn-secondary'}
                  onClick={() => onOpenScheme(scheme.schemeId, 'why')}
                >
                  {scheme.eligible
                    ? t(lang, 'viewMatchBtn')
                    : isNeedsInfo
                      ? 'See missing questions & rules'
                      : isLiveApi && !isSignedInCitizen
                        ? 'Inspect scheme details'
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
    </div>
  );
}
