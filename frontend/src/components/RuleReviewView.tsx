import { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, XCircle } from 'lucide-react';
import type { DataMode, Language, ReviewQueueItem } from '../types/yojana';
import { getText } from '../types/yojana';
import { sanitizeGovUrl } from '../utils/urlPolicy';
import { describeApiError, fairshareApi } from '../lib/fairshareApi';

interface RuleReviewViewProps {
  lang: Language;
  mode?: DataMode;
  userRole?: string;
  initialQueue: ReviewQueueItem[];
}

export function RuleReviewView({
  lang,
  mode = 'demo',
  userRole = 'USER',
  initialQueue,
}: RuleReviewViewProps) {
  const [items, setItems] = useState<ReviewQueueItem[]>(initialQueue);
  const [selectedId, setSelectedId] = useState<string>(initialQueue[0]?.id ?? '');
  const [adminError, setAdminError] = useState<string | null>(null);

  const selected = items.find((i) => i.id === selectedId) ?? items[0] ?? null;
  const [thresholdDraft, setThresholdDraft] = useState(
    selected?.extractedThreshold ?? ''
  );

  const isAdminApi = mode === 'api' && userRole === 'ADMIN';

  useEffect(() => {
    if (!isAdminApi) return;
    void fairshareApi.admin
      .reviewQueue()
      .then((res) => {
        const arr = Array.isArray(res) ? res : (res as { items?: unknown[] })?.items ?? [];
        if (arr.length > 0) {
          const mapped: ReviewQueueItem[] = arr.map((r: unknown, idx: number) => {
            const row = r as Record<string, unknown>;
            const id = String(row.id ?? `rev-${idx}`);
            const name = String(row.schemeName ?? row.schemeId ?? 'Scheme rule');
            return {
              id,
              schemeId: String(row.schemeId ?? ''),
              schemeName: { en: name, hi: name, pa: name },
              ruleLabel: {
                en: String(row.label ?? row.version ? `Rule v${row.version}` : 'Rule extraction'),
                hi: String(row.label ?? 'Rule extraction'),
              },
              sourceExcerpt: String(row.notes ?? row.sourceUrl ?? ''),
              highlightedClause: String(row.quote ?? row.summary ?? 'Inspect version details'),
              sourceUrl: String(row.sourceUrl ?? 'https://www.myscheme.gov.in/'),
              extractedThreshold: String(row.rulesJson ?? row.status ?? ''),
              confidencePercent: Number(row.confidence ?? 80),
              status: 'pending',
              lastVerified: String(row.createdAt ?? '').slice(0, 10) || '—',
            };
          });
          setItems(mapped);
          setSelectedId(mapped[0]?.id ?? '');
        }
      })
      .catch((err) => setAdminError(describeApiError(err).text));
  }, [isAdminApi]);

  const selectItem = (item: ReviewQueueItem) => {
    setSelectedId(item.id);
    setThresholdDraft(item.extractedThreshold);
  };

  const updateStatus = async (status: 'approved' | 'rejected', editedThreshold?: string) => {
    if (!selected) return;
    setAdminError(null);
    if (isAdminApi) {
      try {
        if (status === 'approved') {
          await fairshareApi.admin.approveRuleVersion(selected.id, editedThreshold);
        } else {
          await fairshareApi.admin.rejectRuleVersion(selected.id, editedThreshold);
        }
      } catch (err) {
        setAdminError(describeApiError(err).text);
        return;
      }
    }
    const todayIso = '2026-11-28';
    setItems((prev) =>
      prev.map((it) =>
        it.id === selected.id
          ? {
              ...it,
              status,
              extractedThreshold: editedThreshold ?? it.extractedThreshold,
              lastVerified: status === 'approved' ? todayIso : it.lastVerified,
            }
          : it
      )
    );
  };

  const safeUrl = selected ? sanitizeGovUrl(selected.sourceUrl) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <header style={{ borderBottom: '2px solid var(--ink-primary)', paddingBottom: '0.85rem' }}>
        <p className="eyebrow">Internal Review Console · /review</p>
        <h1 className="editorial-heading" style={{ fontSize: '1.75rem', marginBottom: '0.3rem' }}>
          {lang === 'hi'
            ? 'मानव नियम समीक्षा कंसोल'
            : lang === 'pa'
              ? 'ਮਨੁੱਖੀ ਨਿਯਮ ਸਮੀਖਿਆ ਕੰਸੋਲ'
              : 'Human Rule Review Console'}
        </h1>
        <p style={{ color: 'var(--ink-secondary)', marginBottom: 0 }}>
          {lang === 'hi'
            ? 'कम विश्वास वाले निकाले गए नियमों की मूल परिपत्र पाठ से तुलना कर स्वीकृत, संपादित या अस्वीकृत करें।'
            : 'Inspect extracted rules alongside the highlighted official source sentence; approve, edit, or reject before publishing.'}
        </p>
      </header>

      {mode === 'api' && !isAdminApi && (
        <div role="status" className="surface-panel" style={{ padding: '14px 18px', background: 'var(--bg-attention-tint)' }}>
          Admin role (`ADMIN`) is required to load live backend rule review queues (`GET /admin/review-queue`). Showing reference specimen below.
        </div>
      )}

      {adminError && (
        <div role="alert" className="badge badge-danger" style={{ display: 'block', padding: '10px 14px' }}>
          {adminError}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            className={
              selected?.id === item.id ? 'btn btn-primary' : 'btn btn-secondary'
            }
            onClick={() => selectItem(item)}
          >
            <span>{getText(item.ruleLabel, lang)}</span>
            <span className="badge badge-marigold">{item.confidencePercent}%</span>
          </button>
        ))}
      </div>

      {selected && (
        <div className="evidence-layout">
          {/* Left: Official source text with highlighted clause */}
          <section className="surface-panel" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
              <span className="eyebrow">Official portal source excerpt</span>
              <span className="badge badge-sage">
                Confidence: <span className="mono">{selected.confidencePercent}%</span>
              </span>
            </div>
            <h2 style={{ fontSize: '1.08rem', fontWeight: 600, marginBottom: '8px' }}>
              {getText(selected.schemeName, lang)}
            </h2>
            <p style={{ fontSize: '0.94rem', color: 'var(--ink-secondary)' }}>
              {selected.sourceExcerpt}
            </p>
            <blockquote className="official-quote-block">
              “{selected.highlightedClause}”
            </blockquote>
            {safeUrl && (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mono"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 500, fontSize: '0.84rem' }}
              >
                {selected.sourceUrl}
                <ExternalLink size={14} aria-hidden="true" />
              </a>
            )}
          </section>

          {/* Right: Editable rule fields + Approve/Reject */}
          <section className="surface-panel" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <span className="eyebrow">Extracted rule parameters</span>
              <span
                className={
                  selected.status === 'approved'
                    ? 'badge badge-sage'
                    : selected.status === 'rejected'
                      ? 'badge badge-danger'
                      : 'badge badge-marigold'
                }
              >
                {selected.status.toUpperCase()}
              </span>
            </div>

            <div className="field-group">
              <label htmlFor="review-threshold" className="field-label">
                Extracted condition / threshold
              </label>
              <input
                id="review-threshold"
                type="text"
                className="field-input mono"
                value={thresholdDraft}
                onChange={(e) => setThresholdDraft(e.target.value)}
              />
            </div>

            <div style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginBottom: '1rem' }}>
              <strong>Last verified:</strong> {selected.lastVerified}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => updateStatus('approved', thresholdDraft)}
              >
                <CheckCircle2 size={16} aria-hidden="true" />
                Approve & update date
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ borderColor: 'var(--error)', color: 'var(--ink-danger)' }}
                onClick={() => updateStatus('rejected')}
              >
                <XCircle size={16} aria-hidden="true" />
                Reject extraction
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
