import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BellRing,
  Cake,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileWarning,
  RefreshCw,
  RotateCcw,
  UserCog,
} from 'lucide-react';
import type {
  CitizenProfile,
  Language,
  RecommendationsResponse,
  SchemeRecommendation,
} from '../types/yojana';
import { t } from '../i18n/translations';
import { sanitizeGovUrl } from '../utils/urlPolicy';
import { FreshnessStrip } from './FreshnessStrip';
import type { EvidenceTab } from './EvidenceSheet';

interface DashboardViewProps {
  lang: Language;
  profile: CitizenProfile;
  isTemporaryProfile: boolean;
  recommendations: RecommendationsResponse | null;
  isLoading: boolean;
  apiError: string | null;
  birthdaySimulationActive: boolean;
  onRetryApi: () => void;
  onSwitchToDemo: () => void;
  onOpenScheme: (schemeId: string, tab?: EvidenceTab, docId?: string) => void;
  onEditProfile: () => void;
  onReturnToMyself: () => void;
  onAcknowledgeEvent: (eventId: string) => void;
  onToggleBirthdaySimulation: () => void;
}

function windowStatusText(lang: Language, status: SchemeRecommendation['windowStatus']) {
  switch (status) {
    case 'open':
      return t(lang, 'statusWindowOpen');
    case 'upcoming':
      return t(lang, 'statusWindowUpcoming');
    case 'closed':
      return t(lang, 'statusWindowClosed');
    default:
      return t(lang, 'statusWindowUnconfirmed');
  }
}

function compatibilityText(
  lang: Language,
  compat: SchemeRecommendation['existingBenefitCompatibility']
) {
  switch (compat) {
    case 'allowed':
      return t(lang, 'compatAllowed');
    case 'prohibited':
      return t(lang, 'compatProhibited');
    default:
      return t(lang, 'compatUnconfirmed');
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
  onRetryApi,
  onSwitchToDemo,
  onOpenScheme,
  onEditProfile,
  onReturnToMyself,
  onAcknowledgeEvent,
  onToggleBirthdaySimulation,
}: DashboardViewProps) {
  const [expandedQuickPreviewId, setExpandedQuickPreviewId] = useState<string | null>(
    'pm-usp-csss'
  );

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
          {lang === 'hi' ? 'योजना पात्रता की जाँच हो रही है…' : 'Evaluating scheme eligibility…'}
        </p>
      </section>
    );
  }

  const openMatches = recommendations.matches.filter(
    (s) => s.windowStatus === 'open' || s.windowStatus === 'upcoming'
  );
  const closedOrUnknownMatches = recommendations.matches.filter(
    (s) => s.windowStatus === 'closed' || s.windowStatus === 'unconfirmed'
  );

  // Check if PM-USP CSSS was excluded due to concurrent scholarship in temporary profile
  const excludedPmUsp = recommendations.nonRecommendableSchemes.find(
    (s) => s.schemeId === 'pm-usp-csss' && s.exclusionSummary
  );

  const renderSchemeRow = (scheme: SchemeRecommendation, isFirst: boolean) => {
    const safeSource = sanitizeGovUrl(scheme.officialSourceUrl);
    const firstNeededDoc = scheme.documents.find((d) => d.status === 'needed');
    const isPreviewOpen = expandedQuickPreviewId === scheme.schemeId;
    const primaryCondition = scheme.conditions[0];

    return (
      <li key={scheme.schemeId} className="scheme-row">
        <div style={{ minWidth: 0 }}>
          {/* New since your last check event */}
          {scheme.matchEvent && !scheme.matchEvent.acknowledged && (
            <div
              role="status"
              style={{
                marginBottom: '0.7rem',
                padding: '0.65rem 0.85rem',
                background: 'var(--bg-marigold-tint)',
                border: '1px solid var(--accent-marigold)',
                borderRadius: 'var(--radius-sm)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.6rem',
              }}
            >
              <div>
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontWeight: 700,
                    color: 'var(--ink-marigold)',
                  }}
                >
                  <BellRing size={15} aria-hidden="true" />
                  <span>{t(lang, 'newSinceLastCheck')}</span>
                </div>
                {scheme.matchEvent.simulationLabel && (
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, marginTop: '0.15rem' }}>
                    {scheme.matchEvent.simulationLabel[lang]}
                  </div>
                )}
                <div style={{ fontSize: '0.88rem', color: 'var(--ink-primary)', marginTop: '0.2rem' }}>
                  {scheme.matchEvent.changedCondition[lang]}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ minHeight: '36px', fontSize: '0.84rem' }}
                onClick={() => onAcknowledgeEvent(scheme.matchEvent!.id)}
              >
                {t(lang, 'acknowledgeEvent')}
              </button>
            </div>
          )}

          <p className="eyebrow" style={{ marginBottom: '0.2rem' }}>
            {scheme.ministryOrDepartment[lang]}
          </p>
          <h3
            className="editorial-heading"
            style={{ fontSize: 'clamp(1.18rem, 2.2vw, 1.4rem)', marginBottom: '0.3rem' }}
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
              {scheme.title[lang]}
            </button>
          </h3>

          {/* One-line reason specific to this citizen */}
          <p style={{ fontSize: '0.96rem', color: 'var(--ink-secondary)', marginBottom: '0.5rem' }}>
            {scheme.whyMatchedOneLine[lang]}
          </p>

          {/* Four explicitly separated concepts: Eligibility, Window, Documents, Current Benefits */}
          <div className="status-ledger">
            <div className="status-cell">
              <span className="status-key">{t(lang, 'statusEligibility')}:</span>
              <span className="status-val">{t(lang, 'statusEligibilityMatch')}</span>
            </div>
            <div className="status-cell">
              <span className="status-key">{t(lang, 'statusWindow')}:</span>
              <span
                className={
                  scheme.windowStatus === 'open'
                    ? 'status-val'
                    : 'status-val status-val--warn'
                }
              >
                {windowStatusText(lang, scheme.windowStatus)}
              </span>
            </div>
            <div className="status-cell">
              <span className="status-key">{t(lang, 'statusDocs')}:</span>
              <span
                className={
                  scheme.documentReadiness === 'all_ready'
                    ? 'status-val'
                    : 'status-val status-val--warn'
                }
              >
                {scheme.documentReadiness === 'all_ready'
                  ? t(lang, 'statusDocsReady')
                  : t(lang, 'statusDocsNeeded')}
              </span>
            </div>
            <div className="status-cell">
              <span className="status-key">{t(lang, 'statusExistingBenefit')}:</span>
              <span
                className={
                  scheme.existingBenefitCompatibility === 'prohibited'
                    ? 'status-val status-val--danger'
                    : scheme.existingBenefitCompatibility === 'unconfirmed'
                      ? 'status-val status-val--warn'
                      : 'status-val'
                }
              >
                {compatibilityText(lang, scheme.existingBenefitCompatibility)}
              </span>
            </div>
          </div>

          {/* Source & Human Verification Date */}
          {scheme.freshness.reviewStatus === 'review_pending' ? (
            <div style={{ marginTop: '0.6rem' }}>
              <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', marginBottom: '0.35rem' }}>
                {t(lang, 'officialSourceLabel')}:{' '}
                {safeSource ? (
                  <a href={safeSource} target="_blank" rel="noopener noreferrer">
                    {scheme.officialSourceTitle[lang]}{' '}
                    <ExternalLink size={12} aria-hidden="true" />
                  </a>
                ) : (
                  scheme.officialSourceTitle[lang]
                )}
              </div>
              <FreshnessStrip lang={lang} freshness={scheme.freshness} compact />
            </div>
          ) : (
            <div
              style={{
                marginTop: '0.55rem',
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.4rem 1.1rem',
                fontSize: '0.84rem',
                color: 'var(--ink-muted)',
              }}
            >
              <span>
                {t(lang, 'officialSourceLabel')}:{' '}
                {safeSource ? (
                  <a href={safeSource} target="_blank" rel="noopener noreferrer">
                    {scheme.officialSourceTitle[lang]}{' '}
                    <ExternalLink size={12} aria-hidden="true" />
                  </a>
                ) : (
                  scheme.officialSourceTitle[lang]
                )}
              </span>
              <span>
                {t(lang, 'lastVerifiedLabel')}:{' '}
                <strong>{scheme.freshness.lastVerifiedByReviewer ?? '—'}</strong>
              </span>
            </div>
          )}

          {/* Expandable inline "Why I match" evidence preview + Document next step right on the dashboard */}
          <div style={{ marginTop: '0.75rem', display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-ghost"
              aria-expanded={isPreviewOpen}
              style={{ minHeight: '38px', fontSize: '0.86rem', padding: '0.3rem 0.7rem' }}
              onClick={() =>
                setExpandedQuickPreviewId((prev) =>
                  prev === scheme.schemeId ? null : scheme.schemeId
                )
              }
            >
              {isPreviewOpen ? (
                <ChevronDown size={15} aria-hidden="true" />
              ) : (
                <ChevronRight size={15} aria-hidden="true" />
              )}
              <span>
                {lang === 'hi'
                  ? 'त्वरित प्रमाण व अगला दस्तावेज़ देखें'
                  : 'Quick “Why I match” & next document'}
              </span>
            </button>

            {firstNeededDoc && (
              <button
                type="button"
                className="btn btn-marigold"
                data-tour-anchor={isFirst ? 'mobile-documents' : undefined}
                style={{ minHeight: '38px', fontSize: '0.86rem', padding: '0.3rem 0.75rem' }}
                onClick={() => onOpenScheme(scheme.schemeId, 'need', firstNeededDoc.id)}
              >
                <FileWarning size={15} aria-hidden="true" />
                <span>
                  {lang === 'hi' ? 'अगला दस्तावेज़: ' : 'Next document: '}
                  {firstNeededDoc.name[lang]}
                </span>
              </button>
            )}
          </div>

          {isPreviewOpen && primaryCondition && (
            <div
              style={{
                marginTop: '0.65rem',
                padding: '0.8rem 0.95rem',
                background: 'var(--bg-sage-soft)',
                borderLeft: '3px solid var(--accent-marigold)',
                borderRadius: '0 var(--radius-sm) var(--radius-sm) 0',
                fontSize: '0.88rem',
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: '0.2rem' }}>
                {primaryCondition.label[lang]} — {primaryCondition.citizenFactValue[lang]}
              </div>
              <div style={{ fontFamily: 'var(--font-serif)', color: 'var(--ink-primary)' }}>
                “{primaryCondition.officialQuote}”
              </div>
            </div>
          )}
        </div>

        {/* One clear primary action */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', alignItems: 'flex-start' }}>
          <button
            type="button"
            className="btn btn-primary"
            data-tour-anchor={isFirst ? 'guide' : undefined}
            onClick={() => onOpenScheme(scheme.schemeId, 'why')}
          >
            <span>{t(lang, 'openEvidenceBtn')}</span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </li>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      {/* Temporary Profile Isolation Banner */}
      {isTemporaryProfile && (
        <section
          role="region"
          aria-label={t(lang, 'temporaryBannerTitle')}
          style={{
            padding: '0.95rem 1.1rem',
            background: 'var(--bg-marigold-tint)',
            border: '1.5px solid var(--accent-marigold)',
            borderRadius: 'var(--radius-md)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
          }}
        >
          <div style={{ maxWidth: '68ch' }}>
            <div style={{ fontWeight: 700, color: 'var(--ink-marigold)' }}>
              {t(lang, 'temporaryBannerTitle')}
            </div>
            <div style={{ fontSize: '0.9rem', color: 'var(--ink-primary)', marginTop: '0.2rem' }}>
              {t(lang, 'temporaryBannerDesc')}
            </div>
          </div>
          <button type="button" className="btn btn-primary" onClick={onReturnToMyself}>
            <RotateCcw size={16} aria-hidden="true" />
            <span>{t(lang, 'returnToMyProfile')}</span>
          </button>
        </section>
      )}

      {/* Result-Change Explanation when an exclusion removed PM-USP CSSS in temporary check */}
      {isTemporaryProfile && excludedPmUsp && (
        <section
          aria-labelledby="result-change-heading"
          className="folded-sheet"
          style={{ padding: '1rem 1.2rem', borderColor: '#d69890', background: 'var(--bg-danger-tint)' }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem' }}>
            <AlertCircle size={20} aria-hidden="true" color="var(--ink-danger)" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ flex: 1 }}>
              <h2 id="result-change-heading" style={{ fontSize: '1.02rem', color: 'var(--ink-danger)', marginBottom: '0.25rem' }}>
                {t(lang, 'resultChangeTitle')}: {excludedPmUsp.title[lang]}
              </h2>
              <p style={{ fontSize: '0.92rem', marginBottom: '0.65rem' }}>
                {excludedPmUsp.exclusionSummary?.[lang]}
              </p>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => onOpenScheme(excludedPmUsp.schemeId, 'why')}
              >
                {t(lang, 'inspectExclusionBtn')}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Dashboard Header: Active Profile + "My scheme matches" + Edit Profile */}
      <header
        data-tour-anchor="mobile-matches"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: '1rem',
          paddingBottom: '0.85rem',
          borderBottom: '2px solid var(--ink-primary)',
        }}
      >
        <div>
          <p className="eyebrow" style={{ marginBottom: '0.25rem' }}>
            {t(lang, 'checkingFor')}{' '}
            <strong>
              {profile.fullName} · {profile.ageYears}y · {profile.stateCode}
            </strong>
          </p>
          <h1
            className="editorial-heading"
            style={{ fontSize: 'clamp(1.65rem, 3vw, 2.15rem)', marginBottom: '0.25rem' }}
          >
            {t(lang, 'matchesHeading')}
          </h1>
          <p style={{ fontSize: '0.95rem', color: 'var(--ink-secondary)', marginBottom: 0 }}>
            {t(lang, 'matchesSubheading')}
          </p>
        </div>

        <button type="button" className="btn btn-secondary" onClick={onEditProfile}>
          <UserCog size={17} aria-hidden="true" />
          <span>{t(lang, 'editProfileBtn')}</span>
        </button>
      </header>

      {/* Unanswered question hint */}
      {recommendations.unansweredFieldHint && (
        <div
          style={{
            padding: '0.75rem 1rem',
            background: 'var(--bg-sage)',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-sm)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.6rem',
          }}
        >
          <div style={{ fontSize: '0.92rem' }}>
            <strong>{t(lang, 'unansweredHintTitle')}:</strong>{' '}
            {recommendations.unansweredFieldHint.prompt[lang]}
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ minHeight: '36px', fontSize: '0.86rem' }}
            onClick={onEditProfile}
          >
            {t(lang, 'answerNowBtn')}
          </button>
        </div>
      )}

      {/* Empty Matches State */}
      {recommendations.matches.length === 0 ? (
        <section className="folded-sheet" style={{ padding: '1.5rem' }}>
          <h2 className="editorial-heading" style={{ fontSize: '1.35rem', marginBottom: '0.45rem' }}>
            {t(lang, 'emptyMatchesTitle')}
          </h2>
          <p style={{ color: 'var(--ink-secondary)', maxWidth: '64ch', marginBottom: '1rem' }}>
            {t(lang, 'emptyMatchesBody')}
          </p>
          <div style={{ marginBottom: '1rem' }}>
            <div style={{ fontWeight: 700, fontSize: '0.9rem', marginBottom: '0.35rem' }}>
              {t(lang, 'catalogueCoverageLabel')} (
              {recommendations.coverage.totalReviewedSchemes}{' '}
              {lang === 'hi' ? 'समीक्षित योजनाएँ' : 'reviewed schemes'})
            </div>
            <ul style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
              {recommendations.coverage.coveredCategories.map((c, idx) => (
                <li key={idx}>{c[lang]}</li>
              ))}
            </ul>
          </div>
          <button type="button" className="btn btn-primary" onClick={onEditProfile}>
            {t(lang, 'editProfileBtn')}
          </button>
        </section>
      ) : (
        <>
          {/* Section A: Open / Upcoming Windows */}
          {openMatches.length > 0 && (
            <section aria-labelledby="open-now-heading">
              <h2
                id="open-now-heading"
                className="eyebrow"
                style={{ marginBottom: '0.5rem' }}
              >
                {t(lang, 'openNowSection')} ({openMatches.length})
              </h2>
              <ul className="scheme-list">
                {openMatches.map((s, idx) => renderSchemeRow(s, idx === 0))}
              </ul>
            </section>
          )}

          {/* Section B: Confirmed matches — closed or unconfirmed windows kept visually separate */}
          {closedOrUnknownMatches.length > 0 && (
            <section aria-labelledby="closed-unknown-heading">
              <h2
                id="closed-unknown-heading"
                className="eyebrow"
                style={{ marginBottom: '0.5rem' }}
              >
                {t(lang, 'closedOrUnknownSection')} ({closedOrUnknownMatches.length})
              </h2>
              <ul className="scheme-list">
                {closedOrUnknownMatches.map((s, idx) =>
                  renderSchemeRow(s, openMatches.length === 0 && idx === 0)
                )}
              </ul>
            </section>
          )}
        </>
      )}

      {/* Catalogue Freshness & Birthday Simulation Control (Screen 7) */}
      <section
        aria-labelledby="freshness-footer-heading"
        style={{
          marginTop: '0.5rem',
          padding: '1rem 1.1rem',
          background: 'var(--bg-sage-soft)',
          border: '1px solid var(--border-rule)',
          borderRadius: 'var(--radius-md)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.8rem',
        }}
      >
        <div>
          <h2 id="freshness-footer-heading" style={{ fontSize: '0.96rem', marginBottom: '0.2rem' }}>
            {t(lang, 'freshnessHeading')}
          </h2>
          <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginBottom: 0 }}>
            {lang === 'hi'
              ? `समीक्षित सूची अंतिम ऑडिट: ${recommendations.coverage.lastCatalogueAudit}। जन्मदिन सूचना केवल तभी दिखती है जब बैकएंड आयु संदर्भ तिथि और अन्य सभी शर्तें पुष्ट करे।`
              : `Catalogue audited ${recommendations.coverage.lastCatalogueAudit}. Birthday alerts appear only when the backend confirms both the scheme's age reference date and every other condition.`}
          </p>
        </div>

        <button
          type="button"
          className={birthdaySimulationActive ? 'btn btn-marigold' : 'btn btn-secondary'}
          aria-pressed={birthdaySimulationActive}
          onClick={onToggleBirthdaySimulation}
        >
          <Cake size={16} aria-hidden="true" />
          <span>
            {birthdaySimulationActive
              ? t(lang, 'birthdaySimActiveLabel')
              : t(lang, 'simulateBirthdayBtn')}
          </span>
        </button>
      </section>
    </div>
  );
}
