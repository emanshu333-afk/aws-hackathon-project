import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  FileWarning,
  GitFork,
  IndianRupee,
  RefreshCw,
  ScanText,
  Undo2,
} from 'lucide-react';
import { DocumentUploadPanel } from './DocumentUploadPanel';
import { describeApiError, fairshareApi, inrFormat } from '../lib/fairshareApi';
import type {
  BarriersResponse,
  DocumentDiscrepanciesResponse,
  DocumentValidityItem,
  PathfinderResponse,
} from '../types/backend';
import type {
  CitizenProfile,
  DataMode,
  DocumentRequirement,
  FactProvenance,
  Language,
} from '../types/yojana';
import { getText } from '../types/yojana';
import { t } from '../i18n/translations';
import { sanitizeGovUrl } from '../utils/urlPolicy';

interface DocumentPathViewProps {
  lang: Language;
  mode?: DataMode;
  authenticated?: boolean;
  isDemoSession?: boolean;
  allowUpload?: boolean;
  uploadMaxMb?: number;
  documentValidity?: DocumentValidityItem[];
  documents: DocumentRequirement[];
  profile: CitizenProfile;
  onToggleDocReady: (docId: string) => void;
  onConfirmExtractedValue: (
    field: 'annualFamilyIncomeInr' | 'class12Percentile',
    value: number
  ) => void;
  onRefreshBackend?: () => Promise<void> | void;
  initialSelectedDocId?: string | null;
}

export function provenanceLabel(lang: Language, p: FactProvenance): string {
  switch (p) {
    case 'officially_verified':
      return t(lang, 'provenanceVerified');
    case 'extracted_confirmed':
      return t(lang, 'provenanceExtracted');
    default:
      return t(lang, 'provenanceSelf');
  }
}

function DependencyGraphSvg({ graph }: { graph: NonNullable<PathfinderResponse['graph']> }) {
  const cols: Record<string, number> = { action: 0, evidence: 1, application: 2 };
  const byCol: Array<Array<NonNullable<PathfinderResponse['graph']>['nodes'][number]>> = [[], [], []];
  for (const n of graph.nodes) {
    byCol[cols[n.type] ?? 1].push(n);
  }
  const rowH = 30;
  const colW = 220;
  const height = Math.max(...byCol.map((c) => c.length), 1) * rowH + 36;
  const pos = new Map<string, { x: number; y: number }>();
  byCol.forEach((col, ci) =>
    col.forEach((n, ri) => pos.set(n.id, { x: 16 + ci * colW, y: 34 + ri * rowH }))
  );

  return (
    <div style={{ overflowX: 'auto' }}>
      <svg
        viewBox={`0 0 ${colW * 3} ${height}`}
        role="img"
        aria-label="Document dependency graph"
        style={{ width: '100%', minWidth: '540px', maxHeight: '360px', display: 'block' }}
      >
        {['Steps', 'Documents / facts', 'Applications'].map((label, i) => (
          <text
            key={label}
            x={16 + i * colW}
            y={16}
            fontSize="11"
            fontWeight="700"
            fill="var(--accent-primary)"
          >
            {label}
          </text>
        ))}

        {graph.edges.map((e, i) => {
          const a = pos.get(e.from);
          const b = pos.get(e.to);
          if (!a || !b) return null;
          return (
            <line
              key={i}
              x1={a.x + 150}
              y1={a.y - 4}
              x2={b.x - 4}
              y2={b.y - 4}
              stroke="var(--border-strong)"
              strokeWidth="1.2"
              strokeDasharray={e.kind === 'ANY_OF' ? '4 3' : undefined}
            />
          );
        })}

        {graph.nodes.map((n) => {
          const p = pos.get(n.id);
          if (!p) return null;
          const prefix =
            n.type === 'application'
              ? n.ready
                ? '✓ '
                : '○ '
              : n.type === 'action'
                ? `${n.step ?? ''}. `
                : n.held
                  ? '● '
                  : '○ ';
          return (
            <text
              key={n.id}
              x={p.x}
              y={p.y}
              fontSize="11"
              fill={n.ready || n.held ? 'var(--eligible)' : 'var(--ink-primary)'}
            >
              {`${prefix}${String(n.label).slice(0, 26)}`}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

export function DocumentPathView({
  lang,
  mode = 'demo',
  authenticated = false,
  isDemoSession = true,
  allowUpload = true,
  uploadMaxMb = 5,
  documentValidity = [],
  documents,
  profile,
  onToggleDocReady,
  onConfirmExtractedValue,
  onRefreshBackend,
  initialSelectedDocId,
}: DocumentPathViewProps) {
  const defaultDoc =
    documents.find((d) => d.id === initialSelectedDocId) ??
    documents.find((d) => d.status === 'needed') ??
    documents[0] ??
    null;

  const [activeViewTab, setActiveViewTab] = useState<'checklist' | 'optimizer'>('checklist');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(
    initialSelectedDocId ? defaultDoc?.id ?? null : null
  );
  const [ocrScannedDocId, setOcrScannedDocId] = useState<string | null>(null);
  const [ocrConfirmedDocId, setOcrConfirmedDocId] = useState<string | null>(null);
  const [manualIncomeInput, setManualIncomeInput] = useState<string>(
    profile.annualFamilyIncomeInr !== null ? String(profile.annualFamilyIncomeInr) : ''
  );

  // Real Backend Upload / Extractions / Discrepancies / Pathfinder / Barriers state
  const [discrepancies, setDiscrepancies] = useState<DocumentDiscrepanciesResponse['discrepancies']>([]);

  const [pathfinder, setPathfinder] = useState<PathfinderResponse | null>(null);
  const [barriers, setBarriers] = useState<BarriersResponse | null>(null);
  const [budgetInrInput, setBudgetInrInput] = useState('');
  const [allowUnknownCost, setAllowUnknownCost] = useState(true);
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  const isLiveCitizen = mode === 'api' && authenticated && !isDemoSession;

  const loadBackendPlanAndDiscrepancies = useCallback(async () => {
    if (!isLiveCitizen) return;
    setPlanLoading(true);
    setPlanError(null);
    try {
      const [pf, bar, disc] = await Promise.all([
        fairshareApi.me.documentPlan(),
        fairshareApi.me.barriers().catch(() => null),
        fairshareApi.me.documents.discrepancies().catch(() => ({ discrepancies: [] })),
      ]);
      setPathfinder(pf);
      setBarriers(bar);
      setDiscrepancies(disc.discrepancies ?? []);
    } catch (err) {
      setPlanError(describeApiError(err).text);
    } finally {
      setPlanLoading(false);
    }
  }, [isLiveCitizen]);

  useEffect(() => {
    if (isLiveCitizen && activeViewTab === 'optimizer') {
      void loadBackendPlanAndDiscrepancies();
    } else if (isLiveCitizen) {
      void fairshareApi.me.documents
        .discrepancies()
        .then((d) => setDiscrepancies(d.discrepancies ?? []))
        .catch(() => {});
    }
  }, [isLiveCitizen, activeViewTab, loadBackendPlanAndDiscrepancies]);

  const handleRecalculateBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlanLoading(true);
    setPlanError(null);
    try {
      const parsed = budgetInrInput.trim() === '' ? null : Number(budgetInrInput);
      const pf = await fairshareApi.me.documentPlan({
        budgetInr: parsed !== null && !Number.isNaN(parsed) ? parsed : null,
        allowUnknownCostWithBudget: allowUnknownCost,
      });
      setPathfinder(pf);
    } catch (err) {
      setPlanError(describeApiError(err).text);
    } finally {
      setPlanLoading(false);
    }
  };

  const selectedDoc = documents.find((d) => d.id === selectedDocId) ?? documents[0] ?? null;
  const haveDocs = documents.filter((d) => d.status === 'have');
  const neededDocs = documents.filter((d) => d.status === 'needed');
  const altDocs = documents.filter(
    (d) => d.acceptedAlternatives && d.acceptedAlternatives.length > 0
  );

  const destinationSafeUrl = selectedDoc ? sanitizeGovUrl(selectedDoc.destinationUrl) : null;
  const sourceSafeUrl = selectedDoc ? sanitizeGovUrl(selectedDoc.sourceUrl) : null;

  const validityMap = new Map(documentValidity.map((v) => [v.docType, v]));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <p role="status" style={{ margin: 0, color: 'var(--ink-secondary)', fontSize: '0.88rem', fontWeight: 500 }}>
          {documents.length
            ? `${haveDocs.length} of ${documents.length} ${mode === 'demo' ? 'ready (demo)' : 'listed documents declared available'}`
            : 'Document requirements unverified'}
        </p>

        {isLiveCitizen && (
          <div className="lang-toggle" role="tablist" aria-label="Document view mode">
            <button
              type="button"
              role="tab"
              aria-selected={activeViewTab === 'checklist'}
              aria-pressed={activeViewTab === 'checklist'}
              onClick={() => setActiveViewTab('checklist')}
            >
              {allowUpload ? 'Documents & Upload' : 'Document Checklist'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeViewTab === 'optimizer'}
              aria-pressed={activeViewTab === 'optimizer'}
              onClick={() => setActiveViewTab('optimizer')}
            >
              Document Optimizer &amp; Plan
            </button>
          </div>
        )}
      </div>

      {allowUpload && isLiveCitizen && activeViewTab === 'checklist' && (
        <DocumentUploadPanel
          uploadMaxMb={uploadMaxMb}
          preferredDocType={selectedDocId}
          onRefreshBackend={onRefreshBackend}
        />
      )}

      {allowUpload && !isLiveCitizen && (
        <div
          className="surface-panel"
          style={{ padding: '12px 16px', fontSize: '0.88rem', color: 'var(--ink-secondary)' }}
        >
          Document upload is available after signing in to your citizen account. Demo documents are synthetic.
        </div>
      )}

      {documents.length === 0 && (
        <div
          role="status"
          className="surface-panel"
          style={{ padding: '14px 16px', fontSize: '0.9rem', color: 'var(--ink-secondary)' }}
        >
          Document requirements unavailable: FairShare has no verified document checklist for this scheme. This does not confirm that documents are unnecessary. Ask the official office or lender for its checklist.
        </div>
      )}

      {/* Discrepancies Warning (RC Contract) */}
      {isLiveCitizen && discrepancies.length > 0 && (
        <section
          role="status"
          className="surface-panel"
          style={{ padding: '14px 18px', background: 'var(--sheet-sunk)', borderColor: 'var(--border-strong)' }}
        >
          <div style={{ fontWeight: 700, marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <AlertTriangle size={16} aria-hidden="true" color="var(--ink-secondary)" />
            <span>Document &amp; profile discrepancies detected</span>
          </div>
          <ul style={{ margin: 0, paddingLeft: '1.15rem', fontSize: '0.9rem' }}>
            {discrepancies.map((d, i) => (
              <li key={i}>
                {d.message || `${d.field}: profile has "${String(d.profileValue)}" vs document "${String(d.extractedValue)}"`}
              </li>
            ))}
          </ul>
        </section>
      )}

      {isLiveCitizen && activeViewTab === 'optimizer' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <section className="surface-panel" style={{ padding: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
              <div>
                <h2 className="standard-scheme-title" style={{ marginBottom: '2px' }}>
                  <GitFork size={18} aria-hidden="true" style={{ marginRight: '6px' }} />
                  Fewest-Step Document Optimizer
                </h2>
                <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginBottom: 0 }}>
                  {pathfinder?.label || 'Finds the fewest document steps across all your eligible schemes.'}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void loadBackendPlanAndDiscrepancies()}
                disabled={planLoading}
              >
                <RefreshCw size={15} aria-hidden="true" />
                <span>{planLoading ? 'Calculating…' : 'Recalculate'}</span>
              </button>
            </div>

            <form
              onSubmit={handleRecalculateBudget}
              style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'flex-end', marginBottom: '14px' }}
            >
              <div>
                <label htmlFor="pf-budget-input" className="field-label" style={{ display: 'block', marginBottom: '4px', fontSize: '0.85rem' }}>
                  Optional fee budget (INR)
                </label>
                <input
                  id="pf-budget-input"
                  type="number"
                  min={0}
                  className="field-input"
                  placeholder="No cap"
                  value={budgetInrInput}
                  onChange={(e) => setBudgetInrInput(e.target.value)}
                  style={{ minHeight: '38px', width: '150px' }}
                />
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', minHeight: '38px', fontSize: '0.86rem' }}>
                <input
                  type="checkbox"
                  checked={allowUnknownCost}
                  onChange={(e) => setAllowUnknownCost(e.target.checked)}
                />
                <span>Include steps with unknown fee</span>
              </label>
              <button type="submit" className="btn btn-primary" style={{ minHeight: '38px' }} disabled={planLoading}>
                Optimize plan
              </button>
            </form>

            {planError && (
              <div role="alert" className="badge badge-danger" style={{ display: 'block', padding: '10px', marginBottom: '12px' }}>
                {planError}
              </div>
            )}

            {pathfinder && (
              <div style={{ display: 'grid', gap: '14px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  <span className="badge badge-sage">{pathfinder.totals.actions} steps</span>
                  <span className="badge badge-neutral">{pathfinder.totals.visits} office visits</span>
                  <span className="badge badge-neutral">
                    {pathfinder.totals.costNote || `${inrFormat(pathfinder.totals.knownCostInr)} known cost`}
                  </span>
                  {pathfinder.comparison?.duplicateActionsAvoided ? (
                    <span className="badge badge-neutral">
                      {pathfinder.comparison.duplicateActionsAvoided} duplicate steps avoided
                    </span>
                  ) : null}
                </div>

                {pathfinder.cycles && pathfinder.cycles.length > 0 && (
                  <div className="badge badge-danger" style={{ display: 'block', padding: '10px 14px' }}>
                    <strong>Circular document dependency detected:</strong>{' '}
                    {pathfinder.cycles
                      .map((c) => (typeof c === 'string' ? c : c.message || c.nodes?.join(' → ')))
                      .join('; ')}
                  </div>
                )}

                {pathfinder.plan.length === 0 ? (
                  <p style={{ marginBottom: 0, color: 'var(--ink-secondary)' }}>
                    No additional document steps could be planned from the verified requirements. Check missing profile answers and confirm any unverified checklist with the official office.
                  </p>
                ) : (
                  <ol style={{ margin: 0, paddingLeft: '1.25rem', display: 'grid', gap: '10px' }}>
                    {pathfinder.plan.map((s) => (
                      <li key={s.actionId} className="compact-scheme-row" style={{ display: 'list-item', padding: '12px 16px' }}>
                        <div style={{ fontWeight: 700 }}>{s.title}</div>
                        <div style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', margin: '2px 0' }}>
                          {s.reason}
                        </div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                          Helps: {(s.targetsHelpedNames ?? s.targetsHelped).join(', ')} · Visits: {s.visits ?? 0} · Cost:{' '}
                          {s.cost?.inr != null ? inrFormat(s.cost.inr) : 'Unknown'}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}

                {pathfinder.renewals && pathfinder.renewals.length > 0 && (
                  <div>
                    <h3 style={{ fontSize: '1rem', marginBottom: '8px' }}>
                      Renewals &amp; Expiry Operations (Issuer-side)
                    </h3>
                    <div style={{ display: 'grid', gap: '8px' }}>
                      {pathfinder.renewals.map((ren, i) => (
                        <div key={i} className="compact-scheme-row" style={{ padding: '10px 14px', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                          <div style={{ fontWeight: 700 }}>{ren.title || ren.docType || 'Renewal'} · {ren.issuer}</div>
                          <div style={{ fontSize: '0.86rem' }}>{ren.statusDetail}</div>
                          <div style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                            {ren.missingPrerequisites === null
                              ? 'Prerequisites: Confirmation required with issuer.'
                              : ren.missingPrerequisites.length === 0
                                ? 'All cited prerequisites satisfied.'
                                : `Missing prerequisites: ${ren.missingPrerequisites.join(', ')}`}
                          </div>
                          {ren.officialLinks?.map((u) => {
                            const safe = sanitizeGovUrl(u);
                            return safe ? (
                              <a key={u} href={safe} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.82rem' }}>
                                Official issuer link <ExternalLink size={12} aria-hidden="true" />
                              </a>
                            ) : null;
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {pathfinder.remaining && pathfinder.remaining.length > 0 && (
                  <div>
                    <h3 style={{ fontSize: '1rem', marginBottom: '6px' }}>Cannot be made ready by plan alone</h3>
                    <ul style={{ margin: 0, paddingLeft: '1.15rem', fontSize: '0.88rem' }}>
                      {pathfinder.remaining.map((r, idx) => (
                        <li key={idx}>
                          <strong>{r.name || r.targetId || r.schemeId}:</strong> {r.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {pathfinder.graph && pathfinder.graph.nodes.length > 0 && (
                  <div className="surface-panel" style={{ padding: '14px' }}>
                    <div className="eyebrow" style={{ marginBottom: '8px' }}>Dependency Graph</div>
                    <DependencyGraphSvg graph={pathfinder.graph} />
                  </div>
                )}
              </div>
            )}
          </section>

          {barriers && barriers.actionPlan.length > 0 && (
            <section className="surface-panel" style={{ padding: '18px' }}>
              <h2 className="standard-scheme-title" style={{ marginBottom: '8px' }}>
                Priority Blockers (/me/barriers)
              </h2>
              <div style={{ display: 'grid', gap: '8px' }}>
                {barriers.actionPlan.map((item) => (
                  <div key={item.key} className="compact-scheme-row" style={{ padding: '10px 14px' }}>
                    <div>
                      <div style={{ fontWeight: 700 }}>{item.priority}. {item.label}</div>
                      <div style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                        Affects {item.sharedAcross} scheme(s): {item.affects.map((a) => a.schemeName).join(', ')}
                      </div>
                    </div>
                    <span className="badge badge-neutral">{item.type.replace(/_/g, ' ')}</span>
                  </div>
                ))}
              </div>
              {barriers.nonCorrectableNote && (
                <p style={{ margin: '10px 0 0', fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                  {barriers.nonCorrectableNote}
                </p>
              )}
            </section>
          )}
        </div>
      ) : (
        <div className="evidence-layout">
          {/* Left: Task List (Still needed, You have this, Accepted alternative) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <section aria-labelledby="docs-needed-heading">
              <h3
                id="docs-needed-heading"
                style={{
                  fontSize: '1.05rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  marginBottom: '12px',
                }}
              >
                <FileWarning size={18} aria-hidden="true" color="var(--needs-info)" />
                {t(lang, 'docsNeededHeading')} ({neededDocs.length})
              </h3>
              {documents.length === 0 ? null : neededDocs.length === 0 ? (
                <div
                  style={{
                    padding: '14px 16px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-positive-tint)',
                    border: '1px solid rgba(36, 96, 68, 0.25)',
                    fontSize: '0.94rem',
                    fontWeight: 500,
                    color: 'var(--eligible)',
                  }}
                >
                  {lang === 'hi'
                    ? 'इस योजना के सभी सूचीबद्ध दस्तावेज़ तैयार चिह्नित हैं।'
                    : lang === 'pa'
                      ? 'ਇਸ ਯੋਜਨਾ ਦੇ ਸਾਰੇ ਸੂਚੀਬੱਧ ਦਸਤਾਵੇਜ਼ ਤਿਆਰ ਨਿਸ਼ਾਨਬੱਧ ਹਨ।'
                      : 'You have declared the listed documents available. Upload confirmation and official verification are separate steps.'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {neededDocs.map((doc) => {
                    const isFocused = selectedDoc?.id === doc.id;
                    const validity = validityMap.get(doc.id);
                    return (
                      <div
                        key={doc.id}
                        className="surface-panel"
                        style={{
                          borderColor: isFocused ? 'var(--accent-primary)' : 'var(--border-rule)',
                          padding: '16px',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: '8px',
                            alignItems: 'flex-start',
                            flexWrap: 'wrap',
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 600, fontSize: '1rem' }}>
                              {getText(doc.name, lang)}
                            </div>
                            <div
                              style={{
                                fontSize: '0.9rem',
                                color: 'var(--ink-secondary)',
                                marginTop: '4px',
                              }}
                            >
                              {getText(doc.purpose, lang)}
                            </div>
                          </div>
                          {validity && (
                            <span className={validity.status === 'EXPIRED' ? 'badge badge-danger' : 'badge badge-neutral'}>
                              {validity.status}
                              {validity.expiresOn ? ` (${validity.expiresOn.slice(0, 10)})` : ''}
                            </span>
                          )}
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: '8px',
                            marginTop: '14px',
                          }}
                        >
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => setSelectedDocId(doc.id)}
                          >
                            {lang === 'hi'
                              ? 'इसे कैसे प्राप्त करें'
                              : lang === 'pa'
                                ? 'ਇਸਨੂੰ ਕਿਵੇਂ ਪ੍ਰਾਪਤ ਕਰਨਾ ਹੈ'
                                : 'How to get it'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => onToggleDocReady(doc.id)}
                          >
                            {t(lang, 'markReadyBtn')}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section aria-labelledby="docs-have-heading">
              <h3
                id="docs-have-heading"
                style={{
                  fontSize: '1.05rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  marginBottom: '12px',
                }}
              >
                <CheckCircle2 size={18} aria-hidden="true" color="var(--eligible)" />
                {t(lang, 'docsHaveHeading')} ({haveDocs.length})
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {haveDocs.map((doc) => {
                  const isFocused = selectedDoc?.id === doc.id;
                  const validity = validityMap.get(doc.id);
                  return (
                    <div
                      key={doc.id}
                      className="surface-panel"
                      style={{
                        borderColor: isFocused ? 'var(--accent-primary)' : 'var(--border-rule)',
                        background: 'var(--bg-sage-soft)',
                        padding: '16px',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: '8px',
                          alignItems: 'flex-start',
                          flexWrap: 'wrap',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '1rem' }}>
                            {getText(doc.name, lang)}
                          </div>
                          <div style={{ fontSize: '0.86rem', color: 'var(--ink-muted)', marginTop: '3px' }}>
                            {provenanceLabel(lang, doc.provenance)}
                          </div>
                        </div>
                        <span
                          className={
                            doc.provenance === 'extracted_confirmed' || doc.provenance === 'officially_verified'
                              ? 'doc-state-badge doc-state-badge--confirmed'
                              : 'doc-state-badge doc-state-badge--declared'
                          }
                        >
                          {validity?.status && validity.status !== 'VALID'
                            ? `${validity.status}${validity.daysRemaining !== null ? ` (${validity.daysRemaining}d)` : ''}`
                            : doc.provenance === 'extracted_confirmed' || doc.provenance === 'officially_verified'
                              ? 'Confirmed in FairShare'
                              : 'You said you have it'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => setSelectedDocId(doc.id)}
                        >
                          <FileText size={15} aria-hidden="true" />
                          <span>
                            {lang === 'hi'
                              ? 'विवरण देखें'
                              : lang === 'pa'
                                ? 'ਵੇਰਵਾ ਦੇਖੋ'
                                : 'View instructions'}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => onToggleDocReady(doc.id)}
                        >
                          <Undo2 size={15} aria-hidden="true" />
                          <span>{t(lang, 'undoReadyBtn')}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {altDocs.length > 0 && (
              <section
                aria-labelledby="docs-alts-heading"
                className="surface-panel"
                style={{ padding: '16px' }}
              >
                <h3 id="docs-alts-heading" style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '8px' }}>
                  {t(lang, 'docsAlternativesHeading')}
                </h3>
                <ul style={{ paddingLeft: '1.2rem', margin: 0, fontSize: '0.92rem', color: 'var(--ink-secondary)' }}>
                  {altDocs.map((doc) =>
                    doc.acceptedAlternatives?.map((alt, i) => (
                      <li key={`${doc.id}-alt-${i}`} style={{ marginBottom: '6px' }}>
                        <strong>{getText(doc.name, lang)}:</strong> {getText(alt, lang)}
                      </li>
                    ))
                  )}
                </ul>
              </section>
            )}
          </div>

          {/* Right: On-demand document instructions + Real Upload / Confirm Extraction */}
          {selectedDoc && (
            <aside
              aria-label={t(lang, 'docGuideHeading')}
              className="surface-panel"
              style={{ padding: '20px' }}
            >
              <p className="eyebrow" style={{ marginBottom: '4px' }}>
                {lang === 'hi'
                  ? 'इसे कैसे प्राप्त करें'
                  : lang === 'pa'
                    ? 'ਇਸਨੂੰ ਕਿਵੇਂ ਪ੍ਰਾਪਤ ਕਰਨਾ ਹੈ'
                    : 'How to get it'}
              </p>
              <h3 className="standard-scheme-title" style={{ marginBottom: '6px' }}>
                {getText(selectedDoc.name, lang)}
              </h3>
              <p style={{ fontSize: '0.94rem', color: 'var(--ink-secondary)', marginBottom: '16px' }}>
                {getText(selectedDoc.purpose, lang)}
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
                <span className="badge badge-neutral">
                  <Building2 size={12} aria-hidden="true" />
                  {getText(selectedDoc.issuingAuthority, lang)}
                </span>
                {selectedDoc.feeInfo && (
                  <span className="badge badge-neutral">
                    <IndianRupee size={12} aria-hidden="true" />
                    {getText(selectedDoc.feeInfo, lang)}
                  </span>
                )}
                {selectedDoc.processingTime && (
                  <span className="badge badge-neutral">
                    <Clock size={12} aria-hidden="true" />
                    {getText(selectedDoc.processingTime, lang)}
                  </span>
                )}
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px',
                  paddingLeft: '14px',
                  borderLeft: '2px solid var(--border-rule)',
                }}
              >
                {selectedDoc.prerequisites.length > 0 && (
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                      1. {t(lang, 'docPrerequisites')}
                    </div>
                    <ul style={{ paddingLeft: '1.15rem', margin: '4px 0 0', fontSize: '0.94rem' }}>
                      {selectedDoc.prerequisites.map((p, idx) => (
                        <li key={idx}>{getText(p, lang)}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                    {selectedDoc.prerequisites.length > 0 ? '2. ' : '1. '}{t(lang, 'docOfficialSteps')}
                  </div>
                  <ol style={{ paddingLeft: '1.2rem', margin: '4px 0 0', fontSize: '0.94rem' }}>
                    {selectedDoc.officialSteps.map((step, idx) => (
                      <li key={idx} style={{ marginBottom: '6px' }}>
                        {getText(step, lang)}
                      </li>
                    ))}
                  </ol>
                </div>

                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                    {t(lang, 'docDestination')}
                  </div>
                  <div style={{ marginTop: '4px', fontSize: '0.94rem' }}>
                    {destinationSafeUrl ? (
                      <a
                        href={destinationSafeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}
                      >
                        {getText(selectedDoc.destinationName, lang)}
                        <ExternalLink size={14} aria-hidden="true" />
                      </a>
                    ) : (
                      <span>{getText(selectedDoc.destinationName, lang)}</span>
                    )}
                  </div>
                </div>

                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                    {t(lang, 'officialSourceLabel')}
                  </div>
                  <div style={{ marginTop: '4px', fontSize: '0.9rem' }}>
                    {sourceSafeUrl ? (
                      <a
                        href={sourceSafeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}
                      >
                        {getText(selectedDoc.sourceTitle, lang)}
                        <ExternalLink size={13} aria-hidden="true" />
                      </a>
                    ) : (
                      getText(selectedDoc.sourceTitle, lang)
                    )}
                  </div>
                </div>
              </div>

              {/* Legacy Demo OCR sample (preserved strictly for synthetic demo mode) */}
              {mode === 'demo' && selectedDoc.ocrDemoSupported && selectedDoc.ocrMockSample && (
                <div
                  style={{
                    marginTop: '20px',
                    paddingTop: '16px',
                    borderTop: '1px dashed var(--border-strong)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontWeight: 600,
                      marginBottom: '6px',
                    }}
                  >
                    <ScanText size={17} aria-hidden="true" />
                    <span>{t(lang, 'ocrDemoTitle')}</span>
                  </div>
                  <p style={{ fontSize: '0.875rem', color: 'var(--ink-secondary)', marginBottom: '12px' }}>
                    {t(lang, 'ocrDemoDesc')}
                  </p>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setOcrScannedDocId(selectedDoc.id)}
                    >
                      <ScanText size={15} aria-hidden="true" />
                      <span>{t(lang, 'ocrRunBtn')}</span>
                    </button>
                  </div>

                  {ocrScannedDocId === selectedDoc.id && (
                    <div
                      role="status"
                      style={{
                        padding: '12px 14px',
                        background: 'var(--sheet-sunk)',
                        border: '1px solid var(--border-strong)',
                        borderRadius: 'var(--radius-sm)',
                        marginBottom: '12px',
                      }}
                    >
                      <div style={{ fontSize: '0.86rem', fontWeight: 600 }}>
                        {getText(selectedDoc.ocrMockSample.fieldLabel, lang)}
                      </div>
                      <div style={{ fontSize: '1.08rem', fontWeight: 600, margin: '4px 0 8px' }}>
                        {getText(selectedDoc.ocrMockSample.displayValue, lang)}
                      </div>
                      {ocrConfirmedDocId === selectedDoc.id ? (
                        <div style={{ fontSize: '0.88rem', color: 'var(--eligible)', fontWeight: 600 }}>
                          {t(lang, 'ocrConfirmedNotice')}
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => {
                            const sample = selectedDoc.ocrMockSample!;
                            onConfirmExtractedValue(
                              sample.targetProfileField,
                              sample.parsedNumericValue
                            );
                            setManualIncomeInput(String(sample.parsedNumericValue));
                            setOcrConfirmedDocId(selectedDoc.id);
                          }}
                        >
                          {t(lang, 'ocrConfirmBtn')}
                        </button>
                      )}
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                    <div style={{ flex: '1 1 160px' }}>
                      <label
                        htmlFor={`manual-${selectedDoc.id}`}
                        style={{ display: 'block', fontSize: '0.86rem', fontWeight: 600, marginBottom: '4px' }}
                      >
                        {t(lang, 'fieldIncome')}
                      </label>
                      <input
                        id={`manual-${selectedDoc.id}`}
                        type="text"
                        inputMode="numeric"
                        className="field-input"
                        style={{ width: '100%' }}
                        value={manualIncomeInput}
                        onChange={(e) => setManualIncomeInput(e.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        const n = Number(manualIncomeInput.replace(/[^0-9]/g, ''));
                        if (!Number.isNaN(n) && manualIncomeInput.trim() !== '') {
                          onConfirmExtractedValue('annualFamilyIncomeInr', n);
                        }
                      }}
                    >
                      {lang === 'hi'
                        ? 'मैन्युअल सहेजें'
                        : lang === 'pa'
                          ? 'ਹੱਥੀਂ ਸੁਰੱਖਿਅਤ ਕਰੋ'
                          : 'Save manual'}
                    </button>
                  </div>
                </div>
              )}
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
