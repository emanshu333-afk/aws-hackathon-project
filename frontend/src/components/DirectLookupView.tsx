import { useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import type { Language, RecommendationsResponse } from '../types/yojana';
import { getText } from '../types/yojana';
import { t } from '../i18n/translations';
import type { EvidenceTab } from './EvidenceSheet';

interface DirectLookupViewProps {
  lang: Language;
  recommendations: RecommendationsResponse | null;
  onOpenScheme: (schemeId: string, tab?: EvidenceTab) => void;
}

export function DirectLookupView({
  lang,
  recommendations,
  onOpenScheme,
}: DirectLookupViewProps) {
  const [query, setQuery] = useState('');

  if (!recommendations) return null;

  const all = [
    ...recommendations.matches,
    ...recommendations.nonRecommendableSchemes,
  ];
  const q = query.trim().toLowerCase();
  const filtered = q
    ? all.filter(
        (s) =>
          s.title.en.toLowerCase().includes(q) ||
          s.title.hi.toLowerCase().includes(q) ||
          (s.title.pa?.toLowerCase().includes(q) ?? false) ||
          s.schemeId.toLowerCase().includes(q)
      )
    : all;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <header>
        <h1 className="editorial-heading" style={{ fontSize: '1.75rem', marginBottom: '0.3rem' }}>
          {t(lang, 'directLookupHeading')}
        </h1>
        <p style={{ color: 'var(--ink-secondary)', marginBottom: 0 }}>
          {t(lang, 'directLookupSubheading')}
        </p>
      </header>

      <search>
        <form
          onSubmit={(e) => e.preventDefault()}
          style={{ maxWidth: '460px' }}
        >
          <label htmlFor="lookup-query" className="field-label" style={{ display: 'block', marginBottom: '0.35rem' }}>
            {t(lang, 'directLookupSearchLabel')}
          </label>
          <div style={{ position: 'relative' }}>
            <input
              id="lookup-query"
              type="search"
              className="field-input"
              style={{ width: '100%', paddingLeft: '2.4rem' }}
              placeholder={
                lang === 'hi'
                  ? 'जैसे PM-USP, NAPS…'
                  : lang === 'pa'
                    ? 'ਜਿਵੇਂ PM-USP, NAPS…'
                    : 'e.g. PM-USP, NAPS…'
              }
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <Search
              size={17}
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: '0.75rem',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--ink-muted)',
              }}
            />
          </div>
        </form>
      </search>

      <ul className="scheme-list">
        {filtered.map((scheme) => (
          <li key={scheme.schemeId} className="scheme-row">
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', marginBottom: '0.3rem' }}>
                <span
                  className={scheme.eligible ? 'badge badge-sage' : 'badge badge-danger'}
                >
                  {scheme.eligible
                    ? t(lang, 'statusEligibilityMatch')
                    : t(lang, 'directLookupNotEligible')}
                </span>
                <span className="eyebrow">{getText(scheme.ministryOrDepartment, lang)}</span>
              </div>
              <h2 className="editorial-heading" style={{ fontSize: '1.25rem', marginBottom: '0.3rem' }}>
                {getText(scheme.title, lang)}
              </h2>
              <p style={{ fontSize: '0.94rem', color: 'var(--ink-secondary)', marginBottom: 0 }}>
                {scheme.eligible
                  ? getText(scheme.whyMatchedOneLine, lang)
                  : scheme.exclusionSummary
                    ? getText(scheme.exclusionSummary, lang)
                    : getText(scheme.whyMatchedOneLine, lang)}
              </p>
            </div>
            <div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => onOpenScheme(scheme.schemeId, 'why')}
              >
                <span>
                  {scheme.eligible
                    ? t(lang, 'openEvidenceBtn')
                    : t(lang, 'inspectExclusionBtn')}
                </span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
