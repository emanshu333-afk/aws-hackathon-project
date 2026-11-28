import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  HelpCircle,
  Lock,
  RefreshCw,
  Scale,
  ShieldAlert,
  Sparkles,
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
            Benefit Portfolio &amp; Scheme Conflicts
          </h1>
          <p className="readable-copy" style={{ color: 'var(--ink-secondary)', marginBottom: '1rem' }}>
            Sign in with your FairShare backend account to inspect real benefit totals (separated by category without mixing uncombinable amounts), pairwise conflict citations, compatible-scheme optimization, and downloadable Markdown reports.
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
  const lockedRec =
    portfolio?.recommendation && 'locked' in portfolio.recommendation && portfolio.recommendation.locked
      ? portfolio.recommendation
      : null;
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

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleDownloadReport()}
            disabled={reportBusy}
          >
            {!canExportReport && <Lock size={14} aria-hidden="true" />}
            <Download size={15} aria-hidden="true" />
            <span>{reportBusy ? 'Preparing…' : 'Download report (.md)'}</span>
          </button>
        </div>
      </div>

      <header>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
          <h1 className="page-heading" style={{ marginBottom: 0 }}>
            Benefit Portfolio &amp; Conflicts
          </h1>
          {billing && (
            <span className={billing.planId === 'plus' ? 'badge badge-sage' : 'badge badge-neutral'}>
              {billing.planName}
            </span>
          )}
        </div>
        <p className="readable-copy" style={{ color: 'var(--ink-secondary)', marginBottom: 0 }}>
          {portfolio?.totals?.note ||
            'Each benefit group is shown separately and never summed across groups. Amounts reflect central official rates and depend on office approval.'}
        </p>
      </header>

      {reportNotice && (
        <div
          role="status"
          className="surface-panel"
          style={{ padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}
        >
          <span>{reportNotice}</span>
          {!canExportReport && (
            <button type="button" className="btn btn-primary" onClick={onOpenPricing}>
              See FairShare Plus (optional)
            </button>
          )}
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
          Portfolio &amp; Optimizer ({portfolio?.entries?.length ?? 0})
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

          {/* Compatible-Scheme Optimizer (Free locked preview vs Plus active selection) */}
          {lockedRec ? (
            <section className="featured-match-card" style={{ padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <div>
                  <div className="badge badge-marigold" style={{ marginBottom: '8px' }}>
                    <Lock size={12} aria-hidden="true" />
                    <span>FairShare Plus Feature</span>
                  </div>
                  <h2 className="standard-scheme-title" style={{ marginBottom: '6px' }}>
                    Compatible-scheme optimizer
                  </h2>
                  <p style={{ marginBottom: '12px', color: 'var(--ink-secondary)' }}>
                    {lockedRec.message}
                  </p>
                </div>
                <button type="button" className="btn btn-primary" onClick={onOpenPricing}>
                  <Sparkles size={15} aria-hidden="true" />
                  <span>Compare Free vs Plus</span>
                </button>
              </div>
            </section>
          ) : unlockedRec ? (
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

          {/* Portfolio Entries Table/List */}
          <section className="surface-panel" style={{ padding: '18px' }}>
            <h2 className="standard-scheme-title" style={{ marginBottom: '12px' }}>
              All Evaluated Schemes ({portfolio.entries.length})
            </h2>
            <div className="compact-scheme-list">
              {portfolio.entries.map((entry) => {
                const firstAction = entry.nextActions?.[0];
                const isBlocked = entry.benefitStatus === 'BLOCKED_BY_EXISTING_ENROLMENT';
                return (
                  <div
                    key={entry.schemeId}
                    className="compact-scheme-row"
                    style={{
                      padding: '14px 16px',
                      alignItems: 'flex-start',
                      flexDirection: 'column',
                      gap: '6px',
                    }}
                  >
                    <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <div>
                        <button
                          type="button"
                          className="btn-quiet-link"
                          style={{ fontWeight: 700, fontSize: '1.02rem', padding: 0, minHeight: '28px' }}
                          onClick={() => onOpenScheme(entry.schemeId, 'why')}
                        >
                          {entry.name}
                        </button>
                        <div style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
                          {entry.benefit.text}
                          {entry.benefit.annualInr ? ` · Est. ${inrFormat(entry.benefit.annualInr)}/yr` : ''}
                          {entry.benefit.scopeNote ? ` (${entry.benefit.scopeNote})` : ''}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <span className={isBlocked ? 'badge badge-danger' : 'badge badge-neutral'}>
                          {entry.benefitStatus.replace(/_/g, ' ')}
                        </span>
                        <span className="badge badge-neutral">
                          {entry.benefit.kind.replace(/_/g, ' ')}
                        </span>
                      </div>
                    </div>

                    <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                      Window: {windowStatusLabel(entry.application?.windowStatus)}
                      {firstAction ? ` · Next step: ${firstAction.text}` : ''}
                    </div>
                  </div>
                );
              })}
            </div>
            <p style={{ margin: '14px 0 0', fontSize: '0.85rem', color: 'var(--ink-muted)' }}>
              {portfolio.disclaimer}
            </p>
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
              Enrolment Conflicts (Free)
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
