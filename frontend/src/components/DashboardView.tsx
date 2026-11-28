import {
  AlertCircle,
  ArrowRight,
  Cake,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import type {
  CitizenProfile,
  Language,
  RecommendationsResponse,
  SchemeRecommendation,
} from '../types/yojana';
import { getText } from '../types/yojana';
import { t } from '../i18n/translations';
import { sanitizeGovUrl } from '../utils/urlPolicy';
import type { EvidenceTab } from './EvidenceSheet';

interface DashboardViewProps {
  lang: Language;
  profile: CitizenProfile;
  isTemporaryProfile: boolean;
  recommendations: RecommendationsResponse | null;
  isLoading: boolean;
  apiError: string | null;
  birthdaySimulationActive: boolean;
  hostelPromptDismissed: boolean;
  onRetryApi: () => void;
  onSwitchToDemo: () => void;
  onOpenScheme: (schemeId: string, tab?: EvidenceTab, docId?: string) => void;
  onEditProfile: () => void;
  onAnswerHostel: (answer: boolean | 'unsure') => void;
  onToggleBirthdaySimulation: () => void;
}

function windowStatusLabel(lang: Language, status: SchemeRecommendation['windowStatus']) {
  switch (status) {
    case 'open':
      return t(lang, 'windowOpenText');
    case 'upcoming':
      return t(lang, 'windowUpcomingText');
    case 'closed':
      return t(lang, 'windowClosedText');
    default:
      return t(lang, 'windowUnconfirmedText');
  }
}

export function DashboardView({
  lang,
  profile,
  isTemporaryProfile,
  recommendations,
  isLoading,
  apiError,
  birthdaySimulationActive,
  hostelPromptDismissed,
  onRetryApi,
  onSwitchToDemo,
  onOpenScheme,
  onEditProfile,
  onAnswerHostel,
  onToggleBirthdaySimulation,
}: DashboardViewProps) {
  if (apiError) {
    return (
      <section
        role="alert"
        className="folded-sheet"
        style={{ padding: '1.5rem', maxWidth: '640px' }}
      >
        <h1 className="editorial-heading" style={{ fontSize: '1.4rem', marginBottom: '0.5rem' }}>
          {t(lang, 'apiErrorTitle')}
        </h1>
        <p style={{ color: 'var(--ink-secondary)', marginBottom: '1rem' }}>
          {t(lang, 'apiErrorBody')} ({apiError})
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
          <button type="button" className="btn btn-primary" onClick={onRetryApi}>
            <RefreshCw size={16} aria-hidden="true" />
            {t(lang, 'retryApi')}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onSwitchToDemo}>
            {t(lang, 'switchToDemo')}
          </button>
        </div>
      </section>
    );
  }

  if (isLoading || !recommendations) {
    return (
      <section aria-busy="true" className="folded-sheet" style={{ padding: '1.5rem' }}>
        <p style={{ fontWeight: 600 }}>
          {lang === 'hi'
            ? 'योजना पात्रता की जाँच हो रही है…'
            : lang === 'pa'
              ? 'ਯੋਜਨਾ ਯੋਗਤਾ ਦੀ ਜਾਂਚ ਹੋ ਰਹੀ ਹੈ…'
              : 'Evaluating scheme eligibility…'}
        </p>
      </section>
    );
  }

  const count = recommendations.matches.length;
  const countLine =
    count === 0
      ? t(lang, 'matchesCountZero')
      : count === 1
        ? t(lang, 'matchesCountOne')
        : t(lang, 'matchesCountMany').replace('{count}', String(count));

  const excludedPmUsp = recommendations.nonRecommendableSchemes.find(
    (s) => s.schemeId === 'pm-usp-csss' && s.exclusionSummary
  );

  // Pick one genuinely actionable next step tied to a named scheme (e.g. first missing doc)
  const nextStepTarget = (() => {
    for (const scheme of recommendations.matches) {
      const missingDoc = scheme.documents.find((d) => d.status === 'needed');
      if (missingDoc) {
        return { scheme, doc: missingDoc };
      }
    }
    return null;
  })();

  const showHostelQuestion =
    profile.isHosteller === null && !hostelPromptDismissed;

  const renderSchemeRow = (scheme: SchemeRecommendation, idx: number) => {
    const isFirst = idx === 0;
    const safeSource = sanitizeGovUrl(scheme.officialSourceUrl);
    const hasNewMatchBadge = Boolean(scheme.matchEvent && !scheme.matchEvent.acknowledged);
    const isVerifiedOpen = scheme.windowStatus === 'open';

    return (
      <li key={scheme.schemeId} className="scheme-row">
        {/* Title + small New match pill */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.55rem' }}>
          <h2
            className="editorial-heading"
            style={{ fontSize: 'clamp(1.18rem, 2.2vw, 1.38rem)', marginBottom: 0 }}
          >
            <button
              type="button"
              onClick={() => onOpenScheme(scheme.schemeId, 'why')}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                textAlign: 'left',
                font: 'inherit',
                color: 'inherit',
                textDecoration: 'underline',
                textDecorationColor: 'var(--accent-marigold)',
                textUnderlineOffset: '4px',
              }}
            >
              {getText(scheme.title, lang)}
            </button>
          </h2>
          {hasNewMatchBadge && (
            <span className="badge badge-marigold">{t(lang, 'newMatchBadge')}</span>
          )}
        </div>

        {/* Subtitle: scheme code / department */}
        <div style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
          {getText(scheme.ministryOrDepartment, lang)}
        </div>

        {/* Specific one-line reason */}
        <p style={{ fontSize: '0.98rem', color: 'var(--ink-primary)', marginBottom: '0.1rem' }}>
          {getText(scheme.whyMatchedOneLine, lang)}
        </p>

        {/* Application status on its own clear row */}
        <div
          style={{
            fontSize: '0.9rem',
            fontWeight: 600,
            color: isVerifiedOpen ? 'var(--eligible)' : 'var(--ink-marigold)',
          }}
        >
          {windowStatusLabel(lang, scheme.windowStatus)}
          {scheme.freshness.reviewStatus === 'review_pending' && (
            <span style={{ marginLeft: '0.6rem', fontWeight: 500, color: 'var(--ink-secondary)' }}>
              · {lang === 'hi' ? 'समीक्षा लंबित' : lang === 'pa' ? 'ਸਮੀਖਿਆ ਬਾਕੀ' : 'Review pending'}
            </span>
          )}
        </div>

        {/* Main action beneath its reason */}
        <div style={{ marginTop: '0.25rem' }}>
          <button
            type="button"
            className={isFirst ? 'btn btn-primary' : 'btn btn-secondary'}
            data-tour-anchor={isFirst ? 'guide' : undefined}
            onClick={() =>
              onOpenScheme(scheme.schemeId, isVerifiedOpen ? 'apply' : 'why')
            }
          >
            <span>
              {isVerifiedOpen ? t(lang, 'howToApplyBtn') : t(lang, 'viewMatchBtn')}
            </span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>

        {/* Official guidelines + human verification date visible without hover */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.25rem 0.9rem',
            fontSize: '0.84rem',
            color: 'var(--ink-muted)',
            marginTop: '0.15rem',
          }}
        >
          {safeSource ? (
            <a
              href={safeSource}
              target="_blank"
              rel="noopener noreferrer"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', color: 'var(--ink-secondary)' }}
            >
              <span>{t(lang, 'officialGuidelinesLabel')}</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          ) : (
            <span>{getText(scheme.officialSourceTitle, lang)}</span>
          )}
          <span>
            {t(lang, 'lastVerifiedLabel')}: {scheme.freshness.lastVerifiedByReviewer ?? '—'}
          </span>
        </div>

        {/* On mobile / narrow viewports, place the related next step right below its scheme */}
        {isFirst && nextStepTarget && nextStepTarget.scheme.schemeId === scheme.schemeId && (
          <div className="mobile-only-next-step" style={{ display: 'none' }} />
        )}
      </li>
    );
  };

  return (
    <div
      className={
        nextStepTarget ? 'dashboard-grid' : 'dashboard-grid dashboard-grid--single'
      }
    >
      {/* Main Results Column (~760-820px) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem', minWidth: 0 }}>
        {/* Result-Change Explanation when checking for someone else */}
        {isTemporaryProfile && excludedPmUsp && (
          <section
            aria-labelledby="result-change-heading"
            className="folded-sheet"
            style={{
              padding: '0.95rem 1.15rem',
              borderColor: '#d69890',
              background: 'var(--bg-danger-tint)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem' }}>
              <AlertCircle
                size={19}
                aria-hidden="true"
                color="var(--ink-danger)"
                style={{ flexShrink: 0, marginTop: '2px' }}
              />
              <div style={{ flex: 1 }}>
                <h2
                  id="result-change-heading"
                  style={{ fontSize: '1rem', color: 'var(--ink-danger)', marginBottom: '0.2rem' }}
                >
                  {t(lang, 'resultChangeTitle')}: {getText(excludedPmUsp.title, lang)}
                </h2>
                <p style={{ fontSize: '0.9rem', marginBottom: '0.55rem' }}>
                  {excludedPmUsp.exclusionSummary
                    ? getText(excludedPmUsp.exclusionSummary, lang)
                    : ''}
                </p>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ minHeight: '38px', fontSize: '0.86rem' }}
                  onClick={() => onOpenScheme(excludedPmUsp.schemeId, 'why')}
                >
                  {t(lang, 'inspectExclusionBtn')}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Compact Page Heading + Real Count */}
        <header data-tour-anchor="mobile-matches">
          <h1
            className="editorial-heading"
            style={{ fontSize: 'clamp(1.55rem, 2.8vw, 2rem)', marginBottom: '0.2rem' }}
          >
            {t(lang, 'matchesHeading')}
          </h1>
          <p style={{ fontSize: '0.96rem', color: 'var(--ink-secondary)', marginBottom: 0 }}>
            {countLine}
          </p>
        </header>

        {/* Empty Matches State */}
        {count === 0 ? (
          <section className="folded-sheet" style={{ padding: '1.35rem' }}>
            <h2 className="editorial-heading" style={{ fontSize: '1.28rem', marginBottom: '0.4rem' }}>
              {t(lang, 'emptyMatchesTitle')}
            </h2>
            <p style={{ color: 'var(--ink-secondary)', maxWidth: '62ch', marginBottom: '0.9rem' }}>
              {t(lang, 'emptyMatchesBody')}
            </p>
            <div style={{ marginBottom: '0.9rem' }}>
              <div style={{ fontWeight: 700, fontSize: '0.9rem', marginBottom: '0.3rem' }}>
                {t(lang, 'catalogueCoverageLabel')} (
                {recommendations.coverage.totalReviewedSchemes}{' '}
                {lang === 'hi'
                  ? 'समीक्षित योजनाएँ'
                  : lang === 'pa'
                    ? 'ਸਮੀਖਿਅਤ ਯੋਜਨਾਵਾਂ'
                    : 'reviewed schemes'}
                )
              </div>
              <ul style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
                {recommendations.coverage.coveredCategories.map((c, idx) => (
                  <li key={idx}>{getText(c, lang)}</li>
                ))}
              </ul>
            </div>
            <button type="button" className="btn btn-primary" onClick={onEditProfile}>
              {t(lang, 'editProfileBtn')}
            </button>
          </section>
        ) : (
          <ul className="scheme-list">
            {recommendations.matches.map((s, idx) => renderSchemeRow(s, idx))}
          </ul>
        )}

        {/* Compact inline hostel question AFTER the results */}
        {showHostelQuestion && (
          <section
            aria-label={t(lang, 'hostelInlineQuestion')}
            style={{
              padding: '0.9rem 1.05rem',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-rule)',
              borderRadius: 'var(--radius-md)',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.65rem',
            }}
          >
            <span style={{ fontSize: '0.94rem', fontWeight: 600 }}>
              {t(lang, 'hostelInlineQuestion')}
            </span>
            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: '38px', padding: '0.3rem 0.75rem' }}
                onClick={() => onAnswerHostel(true)}
              >
                {t(lang, 'yesLabel')}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: '38px', padding: '0.3rem 0.75rem' }}
                onClick={() => onAnswerHostel(false)}
              >
                {t(lang, 'noLabel')}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ minHeight: '38px', padding: '0.3rem 0.75rem' }}
                onClick={() => onAnswerHostel('unsure')}
              >
                {t(lang, 'imNotSureLabel')}
              </button>
            </div>
          </section>
        )}

        {/* Quiet Demo Birthday Simulation Control */}
        <div style={{ display: 'flex', justifyContent: 'flex-start', paddingTop: '0.25rem' }}>
          <button
            type="button"
            className={birthdaySimulationActive ? 'btn btn-marigold' : 'btn btn-ghost'}
            style={{ minHeight: '38px', fontSize: '0.84rem' }}
            aria-pressed={birthdaySimulationActive}
            onClick={onToggleBirthdaySimulation}
          >
            <Cake size={15} aria-hidden="true" />
            <span>
              {birthdaySimulationActive
                ? t(lang, 'birthdaySimActiveLabel')
                : t(lang, 'simulateBirthdayBtn')}
            </span>
          </button>
        </div>
      </div>

      {/* Optional Narrow Right Column — rendered ONLY when a real next step exists */}
      {nextStepTarget && (
        <aside
          aria-labelledby="next-step-heading"
          className="folded-sheet"
          style={{ padding: '1.1rem' }}
          data-tour-anchor="mobile-documents"
        >
          <h2
            id="next-step-heading"
            style={{ fontSize: '0.94rem', fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: '0.45rem' }}
          >
            {t(lang, 'nextStepHeading')}
          </h2>
          <div style={{ fontWeight: 700, fontSize: '1.05rem', marginBottom: '0.25rem' }}>
            {getText(nextStepTarget.doc.name, lang)}
          </div>
          <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginBottom: '0.85rem' }}>
            {getText(nextStepTarget.scheme.title, lang)}
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ width: '100%' }}
            onClick={() =>
              onOpenScheme(
                nextStepTarget.scheme.schemeId,
                'need',
                nextStepTarget.doc.id
              )
            }
          >
            <span>{t(lang, 'seeHowToGetIt')}</span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </aside>
      )}
    </div>
  );
}
