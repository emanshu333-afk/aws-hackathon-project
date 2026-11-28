import { useEffect, useState } from 'react';
import { CheckCircle2, Heart, Search, XCircle } from 'lucide-react';
import type { Language, RecommendationsResponse, SchemeDomainCategory } from '../types/yojana';
import { getText } from '../types/yojana';
import { t } from '../i18n/translations';
import type { EvidenceTab } from './EvidenceSheet';

interface DirectLookupViewProps {
  lang: Language;
  recommendations: RecommendationsResponse | null;
  likedSchemeIds?: Set<string>;
  onToggleLikeScheme?: (schemeId: string) => void;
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
  recommendations,
  likedSchemeIds,
  onToggleLikeScheme,
  onOpenScheme,
}: DirectLookupViewProps) {
  const [query, setQuery] = useState(() => {
    try {
      return window.sessionStorage.getItem('fairshare_lookup_query') ?? '';
    } catch {
      return '';
    }
  });
  const [filter, setFilter] = useState<'all' | 'eligible' | 'excluded'>('all');
  const [category, setCategory] = useState<'all' | SchemeDomainCategory>('all');

  useEffect(() => {
    try {
      window.sessionStorage.setItem('fairshare_lookup_query', query);
    } catch {
      // Ignore storage failures
    }
  }, [query]);

  if (!recommendations) return null;

  const all = [
    ...recommendations.matches,
    ...recommendations.nonRecommendableSchemes,
  ];
  const q = query.trim().toLowerCase();
  const filtered = all.filter((s) => {
    const matchesFilter =
      filter === 'all'
        ? true
        : filter === 'eligible'
          ? s.eligible
          : !s.eligible;
    const matchesCategory = category === 'all' ? true : s.category === category;
    const matchesQuery =
      !q ||
      s.title.en.toLowerCase().includes(q) ||
      s.title.hi.toLowerCase().includes(q) ||
      (s.title.pa?.toLowerCase().includes(q) ?? false) ||
      (s.shortTitle?.en.toLowerCase().includes(q) ?? false) ||
      (s.shortTitle?.hi?.toLowerCase().includes(q) ?? false) ||
      (s.shortTitle?.pa?.toLowerCase().includes(q) ?? false) ||
      s.schemeId.toLowerCase().includes(q);
    return matchesFilter && matchesCategory && matchesQuery;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <header>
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
      </header>

      {/* Domain Category Tabs */}
      <div
        className="category-pill-strip"
        style={{ marginBottom: '4px' }}
        role="group"
        aria-label={lang === 'hi' ? 'योजना श्रेणियाँ' : lang === 'pa' ? 'ਯੋਜਨਾ ਸ਼੍ਰੇਣੀਆਂ' : 'Scheme categories'}
      >
        {DOMAIN_TABS.map((tab) => {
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
        })}
      </div>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '14px',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
        }}
      >
        <div role="search" style={{ flex: '1 1 300px', maxWidth: '460px' }}>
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
                      : 'e.g. PMAY-G, PM-KISAN, PM-USP…'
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
          <button type="button" aria-pressed={filter === 'excluded'} onClick={() => setFilter('excluded')}>
            {lang === 'hi'
              ? 'बहिष्कृत'
              : lang === 'pa'
                ? 'ਬਾਹਰ ਰੱਖੀਆਂ'
                : `Not eligible (${recommendations.nonRecommendableSchemes.length})`}
          </button>
        </div>
      </div>

      <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
        {filtered.map((scheme) => {
          const isLiked = likedSchemeIds?.has(scheme.schemeId) ?? false;
          return (
            <li key={scheme.schemeId} className="match-row-divider">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginBottom: '6px' }}>
                <span className={scheme.eligible ? 'badge badge-sage' : 'badge badge-danger'}>
                  {scheme.eligible ? (
                    <CheckCircle2 size={12} aria-hidden="true" />
                  ) : (
                    <XCircle size={12} aria-hidden="true" />
                  )}
                  <span>
                    {scheme.eligible
                      ? t(lang, 'statusEligibilityMatch')
                      : t(lang, 'directLookupNotEligible')}
                  </span>
                </span>
                <span className="eyebrow">{getText(scheme.ministryOrDepartment, lang)}</span>
              </div>

              <h2 className="standard-scheme-title" style={{ marginBottom: '6px' }}>
                {getText(scheme.title, lang)}
              </h2>

              <p className="readable-copy" style={{ color: 'var(--ink-secondary)', marginBottom: '14px' }}>
                {scheme.eligible
                  ? getText(scheme.whyMatchedOneLine, lang)
                  : scheme.exclusionSummary
                    ? getText(scheme.exclusionSummary, lang)
                    : getText(scheme.whyMatchedOneLine, lang)}
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
                <button
                  type="button"
                  className={scheme.eligible ? 'btn btn-primary' : 'btn btn-secondary'}
                  onClick={() => onOpenScheme(scheme.schemeId, 'why')}
                >
                  {scheme.eligible
                    ? t(lang, 'viewMatchBtn')
                    : t(lang, 'inspectExclusionBtn')}
                </button>
                {scheme.eligible && onToggleLikeScheme && (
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
