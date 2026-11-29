import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  HelpCircle,
  RefreshCw,
  Scale,
  ShieldAlert,
} from 'lucide-react';
import {
  describeApiError,
  fairshareApi,
  formatBenefitRange,
  inrFormat,
  windowStatusLabel,
} from '../lib/fairshareApi';
import type {
  BillingStatusResponse,
  CompatibilityResponse,
  ConflictsResponse,
  PortfolioResponse,
} from '../types/backend';
import type { DataMode, Language } from '../types/yojana';
import { sanitizeGovUrl } from '../utils/urlPolicy';
import type { EvidenceTab } from './EvidenceSheet';

/** Rule outcomes that mean the person qualifies (backend insights.classify). Everything else is hidden here. */
const ELIGIBLE_STATUS: Record<string, { label: string; tone: string }> = {
  ELIGIBLE_CONFIRMED: { label: 'Eligible', tone: '' },
  ELIGIBLE_TO_CONFIRM: { label: 'Eligible, confirm with office', tone: 'row-status--confirm' },
  WINDOW_CLOSED: { label: 'Eligible, applications closed', tone: 'row-status--confirm' },
  STALE_REVIEW: { label: 'Eligible, source being rechecked', tone: 'row-status--confirm' },
};

const BENEFIT_KIND_LABEL: Record<string, string> = {
  RECURRING_CASH: "Regular payment",
  ONE_TIME_CASH: "One-time payment",
  INSURANCE_COVER: "Insurance cover",
  LOAN: "Loan",
  IN_KIND: "Given in kind",
  SUBSIDY: "Subsidy",
  FUTURE_PENSION: "Pension later",
  FINANCIAL_ACCESS: "Bank account access",
};

interface PortfolioViewProps {
  lang: Language;
  mode: DataMode;
  authenticated: boolean;
  isDemoSession: boolean;
  onBack: () => void;
  onOpenScheme: (schemeId: string, tab?: EvidenceTab) => void;
  onOpenPricing: () => void;
  onRequireSignIn: () => void;
}

export function PortfolioView({
  lang: _lang,
  mode,
  authenticated,
  isDemoSession,
  onBack,
  onOpenScheme,
  onOpenPricing,
  onRequireSignIn,
}: PortfolioViewProps) {
  void onOpenPricing; // plans are not shown yet
  const [portfolio, setPortfolio] = useState<PortfolioResponse | null>(null);
  const [conflicts, setConflicts] = useState<ConflictsResponse | null>(null);
  const [compatibility, setCompatibility] = useState<CompatibilityResponse | null>(null);
  const [billing, setBilling] = useState<BillingStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<'portfolio' | 'conflicts'>('portfolio');

  const isLiveCitizen = mode === 'api' && authenticated && !isDemoSession;

  const loadData = useCallback(async () => {
    if (!isLiveCitizen) return;
    setLoading(true);
    setError(null);
    try {
      const [pf, cf, comp, bil] = await Promise.all([
        fairshareApi.me.portfolio(),
        fairshareApi.me.conflicts(),
        fairshareApi.me.compatibility().catch(() => null),
        fairshareApi.me.billing.status().catch(() => null),
      ]);
      setPortfolio(pf);
      setConflicts(cf);
      setCompatibility(comp);
      setBilling(bil);
    } catch (err) {
      setError(describeApiError(err).text);
    } finally {
      setLoading(false);
    }
  }, [isLiveCitizen]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleDownloadReport = async () => {
    setReportBusy(true);
    setReportNotice(null);
    try {
      const blob = await fairshareApi.me.downloadPortfolioReport();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'fairshare-benefit-report.md';
      a.click();
      URL.revokeObjectURL(url);
      setReportNotice('Downloaded fairshare-benefit-report.md');
    } catch (err) {
      const desc = describeApiError(err);
      setReportNotice(
        desc.upgrade
          ? `${desc.text} Your eligibility, conflicts, and next actions remain free.`
          : desc.text
      );
    } finally {
      setReportBusy(false);
    }
  };

  if (!isLiveCitizen) {
    return (
      <div style={{ maxWidth: '820px', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <button type="button" className="btn-quiet-link" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back to matches</span>
        </button>
        <section className="surface-panel" style={{ padding: '24px' }}>
          <h1 className="editorial-heading" style={{ fontSize: '1.65rem', marginBottom: '0.5rem' }}>
            My benefits
          </h1>
          <p className="readable-copy" style={{ color: 'var(--ink-secondary)', marginBottom: '1rem' }}>
            Sign in to see the schemes you are eligible for, what each one gives, and any scheme that clashes with one you already have.
          </p>
          <button type="button" className="btn btn-primary" onClick={onRequireSignIn}>
            Sign in / Create account
          </button>
        </section>
      </div>
    );
  }

  const totalsGroups = portfolio?.totals
    ? [
        { key: 'userReported', label: 'Reported by you', data: portfolio.totals.userReported },
        { key: 'pendingApplications', label: 'Applied, pending', data: portfolio.totals.pendingApplications },
        { key: 'potentialConfirmed', label: 'Potential — confirmed eligible', data: portfolio.totals.potentialConfirmed },
        { key: 'potentialToConfirm', label: 'Potential — conditions to confirm', data: portfolio.totals.potentialToConfirm },
      ].filter((g) => Boolean(g.data))
    : [];

  const canExportReport = Boolean(billing?.entitlements?.reportExport);
  const conflictsObj = conflicts ?? portfolio?.conflicts ?? null;
  const eligibleEntries = (portfolio?.entries ?? []).filter((e) => e.eligibility in ELIGIBLE_STATUS);
  const hiddenCount = (portfolio?.entries ?? []).filter((e) => e.eligibility === 'NEEDS_INFO').length;
  const unlockedRec =
    portfolio?.recommendation && !('locked' in portfolio.recommendation && portfolio.recommendation.locked)
      ? (portfolio.recommendation as Extract<PortfolioResponse['recommendation'], { selected: string[] }>)
      : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <button type="button" className="btn-quiet-link" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back to matches</span>
        </button>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void loadData()}
            disabled={loading}
          >
            <RefreshCw size={15} aria-hidden="true" />
            <span>{loading ? 'Refreshing…' : 'Refresh'}</span>
          </button>

          {/* Paid features stay hidden until plans launch; shown only to accounts that already have them */}
          {canExportReport && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleDownloadReport()}
              disabled={reportBusy}
            >
              <Download size={15} aria-hidden="true" />
              <span>{reportBusy ? 'Preparing…' : 'Download report (.md)'}</span>
            </button>
          )}
        </div>
      </div>

      <header>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
          <h1 className="page-heading" style={{ marginBottom: 0 }}>
            My benefits
          </h1>
        </div>
        <p className="readable-copy" style={{ color: 'var(--ink-secondary)', marginBottom: 0 }}>
          {portfolio?.totals?.note ||
            'Each benefit group is shown separately and never summed across groups. Amounts reflect central official rates and depend on office approval.'}
        </p>
      </header>

      {reportNotice && (
        <div role="status" className="surface-panel" style={{ padding: '12px 16px' }}>
          {reportNotice}
        </div>
      )}

      {error && (
        <section role="alert" className="surface-panel" style={{ padding: '18px', borderColor: 'var(--error)' }}>
          <strong>Could not load portfolio data:</strong> {error}
        </section>
      )}

      <div className="lang-toggle" role="tablist" aria-label="Portfolio sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'portfolio'}
          aria-pressed={activeTab === 'portfolio'}
          onClick={() => setActiveTab('portfolio')}
        >
          Benefits ({eligibleEntries.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'conflicts'}
          aria-pressed={activeTab === 'conflicts'}
          onClick={() => setActiveTab('conflicts')}
        >
          Conflicts &amp; Compatibility ({conflictsObj?.summary?.confirmedConflicts ?? 0})
        </button>
      </div>

      {activeTab === 'portfolio' && portfolio && (
        <>
          {/* Separate Group Totals (NEVER add across groups) */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            {totalsGroups.map(({ key, label, data }) => (
              <section key={key} className="surface-panel" style={{ padding: '16px' }}>
                <div className="eyebrow" style={{ marginBottom: '4px' }}>{label}</div>
                <div style={{ fontWeight: 700, fontSize: '1.15rem', marginBottom: '4px' }}>
                  {formatBenefitRange(data!.recurringCashPerYear)} / year
                </div>
                {data!.oneTimeCash.maxInr > 0 && (
                  <div style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                    One-time: {formatBenefitRange(data!.oneTimeCash)}
                  </div>
                )}
                {data!.notAddedToTotals.length > 0 && (
                  <ul style={{ margin: '8px 0 0', paddingLeft: '1rem', fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                    {data!.notAddedToTotals.map((n, idx) => (
                      <li key={idx}>
                        <strong>{n.schemeId} ({n.kind.replace(/_/g, ' ').toLowerCase()}):</strong> {n.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          {portfolio.totals.crossGroupOverlaps && portfolio.totals.crossGroupOverlaps.length > 0 && (
            <div className="surface-panel" style={{ padding: '14px 16px', background: 'var(--bg-attention-tint)' }}>
              <strong>Cross-group overlaps noticed:</strong> Some schemes overlap across groups — review conflicts below before counting totals.
            </div>
          )}

          {/* Compatible-scheme optimizer: shown only to accounts that already have it (no upsell while plans are off) */}
          {unlockedRec ? (
            <section className="featured-match-card" style={{ padding: '20px' }}>
              <div className="eyebrow">
                Compatible Combination Optimizer · {unlockedRec.method || 'EXACT'}
              </div>
              <h2 className="standard-scheme-title" style={{ margin: '4px 0 8px' }}>
                Recommended compatible schemes ({unlockedRec.selected.length})
              </h2>
              {unlockedRec.objective && (
                <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)', marginBottom: '10px' }}>
                  {unlockedRec.objective}
                </p>
              )}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                {unlockedRec.selected.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className="badge badge-sage"
                    onClick={() => onOpenScheme(id, 'why')}
                  >
                    <CheckCircle2 size={13} aria-hidden="true" />
                    <span>{id}</span>
                  </button>
                ))}
              </div>
              {unlockedRec.excluded.length > 0 && (
                <div style={{ marginTop: '10px', fontSize: '0.88rem' }}>
                  <strong>Excluded from optimal set:</strong>
                  <ul style={{ margin: '4px 0 0', paddingLeft: '1.1rem' }}>
                    {unlockedRec.excluded.map((ex, i) => (
                      <li key={i}>
                        <strong>{ex.schemeId}:</strong> {ex.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          ) : null}

          {/* Only schemes the official rules say you qualify for */}
          <section className="panel" aria-labelledby="eligible-title">
            <div className="panel-head">
              <h2 id="eligible-title" className="dash-section-title">
                Schemes you are eligible for ({eligibleEntries.length})
              </h2>
            </div>
            {eligibleEntries.length === 0 ? (
              <p className="theater-empty-note">
                No scheme is confirmed for you yet. Answer the open questions on your profile and this list updates.
              </p>
            ) : (
              <ul className="benefit-list">
                {eligibleEntries.map((entry) => {
                  const firstAction = entry.nextActions?.[0];
                  const isBlocked = entry.benefitStatus === 'BLOCKED_BY_EXISTING_ENROLMENT';
                  const status = ELIGIBLE_STATUS[entry.eligibility];
                  const windowStatus = entry.application?.windowStatus;
                  return (
                    <li key={entry.schemeId} className="benefit-row">
                      <div className="benefit-main">
                        <button
                          type="button"
                          className="benefit-name"
                          onClick={() => onOpenScheme(entry.schemeId, 'why')}
                        >
                          {entry.name}
                        </button>
                        <p className="benefit-what">
                          {entry.benefit.text}
                          {entry.benefit.scopeNote ? ` (${entry.benefit.scopeNote})` : ''}
                        </p>
                        {entry.benefit.annualInr ? (
                          <p className="benefit-amount">About {inrFormat(entry.benefit.annualInr)} a year</p>
                        ) : null}
                        {(firstAction || windowStatus === 'OPEN' || windowStatus === 'CLOSED') && (
                          <p className="benefit-next">
                            {windowStatus === 'OPEN' || windowStatus === 'CLOSED'
                              ? `${windowStatusLabel(windowStatus)}. `
                              : ''}
                            {firstAction ? `Next: ${firstAction.text}` : ''}
                          </p>
                        )}
                      </div>
                      <div className="benefit-side">
                        <span className={isBlocked ? 'row-status row-status--blocked' : `row-status ${status.tone}`}>
                          {isBlocked ? 'Clashes with a scheme you have' : status.label}
                        </span>
                        <span className="benefit-kind">{BENEFIT_KIND_LABEL[entry.benefit.kind] ?? entry.benefit.kind.replace(/_/g, ' ').toLowerCase()}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {hiddenCount > 0 && (
              <p className="benefit-hidden-note">
                {hiddenCount === 1 ? '1 more scheme needs' : `${hiddenCount} more schemes need`} more information from you before
                we can say. Answer the questions on your profile to check {hiddenCount === 1 ? 'it' : 'them'}.
              </p>
            )}
            <p className="benefit-disclaimer">{portfolio.disclaimer}</p>
          </section>
        </>
      )}

      {activeTab === 'conflicts' && conflictsObj && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Summary Badges */}
          <section className="surface-panel" style={{ padding: '16px', display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <Scale size={18} aria-hidden="true" />
            <span className="badge badge-danger">
              Confirmed conflicts: {conflictsObj.summary.confirmedConflicts}
            </span>
            <span className="badge badge-marigold">
              Potential conflicts: {conflictsObj.summary.potentialConflicts}
            </span>
            <span className="badge badge-sage">
              Documented compatible: {conflictsObj.summary.documentedCompatiblePairs}
            </span>
            <span className="badge badge-neutral">
              Unknown (confirm with office): {conflictsObj.summary.unknownPairs}
            </span>
          </section>

          {/* Enrolment Conflicts */}
          <section className="surface-panel" style={{ padding: '18px' }}>
            <h2 className="standard-scheme-title" style={{ marginBottom: '10px' }}>
              Clashes with schemes you have
            </h2>
            {conflictsObj.enrolmentConflicts.length === 0 ? (
              <p style={{ marginBottom: 0, color: 'var(--ink-secondary)' }}>
                No confirmed or potential conflicts found against your reported enrolments.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: '12px' }}>
                {conflictsObj.enrolmentConflicts.map((c, idx) => {
                  const citeUrl = sanitizeGovUrl(c.restriction?.citation?.url);
                  const clarificationText =
                    typeof c.clarification === 'string'
                      ? c.clarification
                      : c.clarification?.question;
                  return (
                    <article
                      key={`${c.schemeId}-${idx}`}
                      className="disclosure-row"
                      style={{ padding: '16px' }}
                    >
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '6px' }}>
                        <span className={c.status === 'CONFIRMED_CONFLICT' ? 'badge badge-danger' : 'badge badge-marigold'}>
                          <ShieldAlert size={13} aria-hidden="true" />
                          <span>{c.status.replace(/_/g, ' ')}</span>
                        </span>
                        <strong>{c.schemeName}</strong>
                      </div>
                      <p style={{ marginBottom: '8px' }}>{c.explanation}</p>
                      {c.restriction?.citation?.quote && (
                        <blockquote className="official-quote-block">
                          “{c.restriction.citation.quote}”
                          {citeUrl && (
                            <div style={{ marginTop: '6px', fontSize: '0.84rem', fontFamily: 'var(--font-sans)' }}>
                              <a href={citeUrl} target="_blank" rel="noopener noreferrer">
                                Official source <ExternalLink size={12} aria-hidden="true" />
                              </a>
                            </div>
                          )}
                        </blockquote>
                      )}
                      {clarificationText && (
                        <p style={{ fontSize: '0.9rem', color: 'var(--needs-info)', marginBottom: '8px' }}>
                          <HelpCircle size={14} aria-hidden="true" /> Clarification needed: {clarificationText}
                        </p>
                      )}
                      <div
                        style={{
                          padding: '10px 12px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--bg-attention-tint)',
                          fontSize: '0.88rem',
                          fontWeight: 500,
                        }}
                      >
                        <AlertTriangle size={14} aria-hidden="true" style={{ marginRight: '6px' }} />
                        {c.withdrawalAdvice}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Profile vs Enrolment Contradictions */}
          {conflictsObj.contradictions && conflictsObj.contradictions.length > 0 && (
            <section className="surface-panel" style={{ padding: '18px' }}>
              <h2 className="standard-scheme-title" style={{ marginBottom: '8px' }}>
                Profile &amp; Enrolment Contradictions
              </h2>
              <ul style={{ margin: 0, paddingLeft: '1.2rem', display: 'grid', gap: '6px' }}>
                {conflictsObj.contradictions.map((ctr, idx) => (
                  <li key={idx}>{ctr.message}</li>
                ))}
              </ul>
            </section>
          )}

          {/* Pairwise Compatibility (UNKNOWN never labeled compatible) */}
          <section className="surface-panel" style={{ padding: '18px' }}>
            <h2 className="standard-scheme-title" style={{ marginBottom: '10px' }}>
              Pairwise Combination Rules
            </h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginBottom: '12px' }}>
              Only combinations with explicit reviewed official rules are marked compatible or conditional. UNKNOWN means no official statement was found — never assume allowed.
            </p>
            <div className="compact-scheme-list">
              {(compatibility?.pairs && compatibility.pairs.length > 0
                ? compatibility.pairs
                : (conflictsObj.pairwise ?? [])
              )
                .slice(0, 30)
                .map((pair, idx) => (
                <div key={idx} className="compact-scheme-row" style={{ padding: '10px 14px' }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{pair.schemes.join(' + ')}</div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)' }}>{pair.reason}</div>
                  </div>
                  <span
                    className={
                      pair.status === 'COMPATIBLE'
                        ? 'badge badge-sage'
                        : pair.status === 'CONFIRMED_CONFLICT'
                          ? 'badge badge-danger'
                          : pair.status === 'CONDITIONAL'
                            ? 'badge badge-marigold'
                            : 'badge badge-neutral'
                    }
                  >
                    {pair.status === 'UNKNOWN' ? 'UNKNOWN (Confirm)' : pair.status}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
