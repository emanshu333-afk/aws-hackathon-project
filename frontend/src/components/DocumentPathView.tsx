import { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  FileWarning,
  ScanText,
  Undo2,
} from 'lucide-react';
import type {
  CitizenProfile,
  DocumentRequirement,
  FactProvenance,
  Language,
} from '../types/yojana';
import { getText } from '../types/yojana';
import { t } from '../i18n/translations';
import { sanitizeGovUrl } from '../utils/urlPolicy';

interface DocumentPathViewProps {
  lang: Language;
  documents: DocumentRequirement[];
  profile: CitizenProfile;
  onToggleDocReady: (docId: string) => void;
  onConfirmExtractedValue: (
    field: 'annualFamilyIncomeInr' | 'class12Percentile',
    value: number
  ) => void;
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

export function DocumentPathView({
  lang,
  documents,
  profile,
  onToggleDocReady,
  onConfirmExtractedValue,
  initialSelectedDocId,
}: DocumentPathViewProps) {
  const defaultDoc =
    documents.find((d) => d.id === initialSelectedDocId) ??
    documents.find((d) => d.status === 'needed') ??
    documents[0] ??
    null;

  const [selectedDocId, setSelectedDocId] = useState<string | null>(
    defaultDoc?.id ?? null
  );
  const [ocrScannedDocId, setOcrScannedDocId] = useState<string | null>(null);
  const [ocrConfirmedDocId, setOcrConfirmedDocId] = useState<string | null>(null);
  const [manualIncomeInput, setManualIncomeInput] = useState<string>(
    profile.annualFamilyIncomeInr !== null
      ? String(profile.annualFamilyIncomeInr)
      : ''
  );

  const selectedDoc =
    documents.find((d) => d.id === selectedDocId) ?? documents[0] ?? null;

  const haveDocs = documents.filter((d) => d.status === 'have');
  const neededDocs = documents.filter((d) => d.status === 'needed');
  const altDocs = documents.filter(
    (d) => d.acceptedAlternatives && d.acceptedAlternatives.length > 0
  );

  const destinationSafeUrl = selectedDoc
    ? sanitizeGovUrl(selectedDoc.destinationUrl)
    : null;
  const sourceSafeUrl = selectedDoc ? sanitizeGovUrl(selectedDoc.sourceUrl) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div
        role="note"
        style={{
          padding: '0.75rem 1rem',
          background: 'var(--bg-sage-soft)',
          border: '1px solid var(--border-rule)',
          borderRadius: 'var(--radius-sm)',
          fontSize: '0.9rem',
          color: 'var(--ink-secondary)',
        }}
      >
        {t(lang, 'docIndependenceNote')}
      </div>

      <div className="evidence-layout">
        {/* Left: Organized Document Buckets */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
          <section aria-labelledby="docs-needed-heading">
            <h3
              id="docs-needed-heading"
              style={{
                fontSize: '1rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                marginBottom: '0.6rem',
              }}
            >
              <FileWarning size={18} aria-hidden="true" color="var(--ink-marigold)" />
              {t(lang, 'docsNeededHeading')} ({neededDocs.length})
            </h3>
            {neededDocs.length === 0 ? (
              <p style={{ fontSize: '0.9rem', color: 'var(--ink-muted)' }}>
                {lang === 'hi'
                  ? 'इस योजना के सभी सूचीबद्ध दस्तावेज़ तैयार चिह्नित हैं।'
                  : lang === 'pa'
                    ? 'ਇਸ ਯੋਜਨਾ ਦੇ ਸਾਰੇ ਸੂਚੀਬੱਧ ਦਸਤਾਵੇਜ਼ ਤਿਆਰ ਨਿਸ਼ਾਨਬੱਧ ਹਨ।'
                    : 'All listed documents for this scheme are marked ready.'}
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {neededDocs.map((doc) => (
                  <div
                    key={doc.id}
                    style={{
                      border:
                        selectedDoc?.id === doc.id
                          ? '1.5px solid var(--ink-primary)'
                          : '1px solid var(--border-rule)',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-surface)',
                      padding: '0.85rem',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                        alignItems: 'flex-start',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700 }}>{getText(doc.name, lang)}</div>
                        <div
                          style={{
                            fontSize: '0.86rem',
                            color: 'var(--ink-secondary)',
                            marginTop: '0.2rem',
                          }}
                        >
                          {getText(doc.purpose, lang)}
                        </div>
                      </div>
                      <span className="badge badge-marigold">
                        {t(lang, 'statusDocsNeeded')}
                      </span>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '0.5rem',
                        marginTop: '0.75rem',
                      }}
                    >
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => setSelectedDocId(doc.id)}
                      >
                        {t(lang, 'howToGetDocBtn')}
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
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="docs-have-heading">
            <h3
              id="docs-have-heading"
              style={{
                fontSize: '1rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                marginBottom: '0.6rem',
              }}
            >
              <CheckCircle2 size={18} aria-hidden="true" color="var(--ink-primary)" />
              {t(lang, 'docsHaveHeading')} ({haveDocs.length})
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {haveDocs.map((doc) => (
                <div
                  key={doc.id}
                  style={{
                    border:
                      selectedDoc?.id === doc.id
                        ? '1.5px solid var(--ink-primary)'
                        : '1px solid var(--border-rule)',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-sage-soft)',
                    padding: '0.85rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      alignItems: 'flex-start',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700 }}>{getText(doc.name, lang)}</div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                        {provenanceLabel(lang, doc.provenance)}
                      </div>
                    </div>
                    <span className="badge badge-sage">{t(lang, 'statusDocsReady')}</span>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.65rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setSelectedDocId(doc.id)}
                    >
                      <FileText size={15} aria-hidden="true" />
                      {lang === 'hi'
                        ? 'विवरण देखें'
                        : lang === 'pa'
                          ? 'ਵੇਰਵਾ ਦੇਖੋ'
                          : 'View details'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => onToggleDocReady(doc.id)}
                    >
                      <Undo2 size={15} aria-hidden="true" />
                      {t(lang, 'undoReadyBtn')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {altDocs.length > 0 && (
            <section aria-labelledby="docs-alts-heading">
              <h3 id="docs-alts-heading" style={{ fontSize: '1rem', marginBottom: '0.5rem' }}>
                {t(lang, 'docsAlternativesHeading')}
              </h3>
              <ul style={{ paddingLeft: '1.2rem', margin: 0, fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
                {altDocs.map((doc) =>
                  doc.acceptedAlternatives?.map((alt, i) => (
                    <li key={`${doc.id}-alt-${i}`} style={{ marginBottom: '0.35rem' }}>
                      <strong>{getText(doc.name, lang)}:</strong> {getText(alt, lang)}
                    </li>
                  ))
                )}
              </ul>
            </section>
          )}
        </div>

        {/* Right: Document Path Finder Guide */}
        {selectedDoc && (
          <aside
            aria-label={t(lang, 'docGuideHeading')}
            className="folded-sheet"
            style={{ padding: '1.2rem' }}
          >
            <p className="eyebrow" style={{ marginBottom: '0.3rem' }}>
              {t(lang, 'docGuideHeading')}
            </p>
            <h3 style={{ fontSize: '1.15rem', marginBottom: '0.35rem' }}>
              {getText(selectedDoc.name, lang)}
            </h3>
            <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)', marginBottom: '0.9rem' }}>
              {getText(selectedDoc.purpose, lang)}
            </p>

            <dl style={{ margin: 0, display: 'grid', gap: '0.75rem', fontSize: '0.92rem' }}>
              <div>
                <dt style={{ fontWeight: 700 }}>{t(lang, 'issuingAuthorityHeading')}</dt>
                <dd style={{ margin: '0.15rem 0 0', color: 'var(--ink-secondary)' }}>
                  {getText(selectedDoc.issuingAuthority, lang)}
                </dd>
              </div>

              <div>
                <dt style={{ fontWeight: 700 }}>{t(lang, 'docPrerequisites')}</dt>
                <dd style={{ margin: '0.2rem 0 0' }}>
                  <ul style={{ paddingLeft: '1.15rem', margin: 0 }}>
                    {selectedDoc.prerequisites.map((p, idx) => (
                      <li key={idx}>{getText(p, lang)}</li>
                    ))}
                  </ul>
                </dd>
              </div>

              <div>
                <dt style={{ fontWeight: 700 }}>{t(lang, 'docOfficialSteps')}</dt>
                <dd style={{ margin: '0.2rem 0 0' }}>
                  <ol style={{ paddingLeft: '1.2rem', margin: 0 }}>
                    {selectedDoc.officialSteps.map((step, idx) => (
                      <li key={idx} style={{ marginBottom: '0.35rem' }}>
                        {getText(step, lang)}
                      </li>
                    ))}
                  </ol>
                </dd>
              </div>

              <div>
                <dt style={{ fontWeight: 700 }}>{t(lang, 'docDestination')}</dt>
                <dd style={{ margin: '0.15rem 0 0' }}>
                  {destinationSafeUrl ? (
                    <a
                      href={destinationSafeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600 }}
                    >
                      {getText(selectedDoc.destinationName, lang)}
                      <ExternalLink size={14} aria-hidden="true" />
                    </a>
                  ) : (
                    <span>{getText(selectedDoc.destinationName, lang)}</span>
                  )}
                </dd>
              </div>

              {selectedDoc.feeInfo && (
                <div>
                  <dt style={{ fontWeight: 700 }}>{t(lang, 'docFeeLabel')}</dt>
                  <dd style={{ margin: '0.15rem 0 0', color: 'var(--ink-secondary)' }}>
                    {getText(selectedDoc.feeInfo, lang)}
                  </dd>
                </div>
              )}
              {selectedDoc.openingHours && (
                <div>
                  <dt style={{ fontWeight: 700 }}>{t(lang, 'docHoursLabel')}</dt>
                  <dd style={{ margin: '0.15rem 0 0', color: 'var(--ink-secondary)' }}>
                    {getText(selectedDoc.openingHours, lang)}
                  </dd>
                </div>
              )}
              {selectedDoc.appointmentInfo && (
                <div>
                  <dt style={{ fontWeight: 700 }}>{t(lang, 'docAppointmentLabel')}</dt>
                  <dd style={{ margin: '0.15rem 0 0', color: 'var(--ink-secondary)' }}>
                    {getText(selectedDoc.appointmentInfo, lang)}
                  </dd>
                </div>
              )}
              {selectedDoc.processingTime && (
                <div>
                  <dt style={{ fontWeight: 700 }}>{t(lang, 'docProcessingLabel')}</dt>
                  <dd style={{ margin: '0.15rem 0 0', color: 'var(--ink-secondary)' }}>
                    {getText(selectedDoc.processingTime, lang)}
                  </dd>
                </div>
              )}

              <div>
                <dt style={{ fontWeight: 700 }}>{t(lang, 'officialSourceLabel')}</dt>
                <dd style={{ margin: '0.15rem 0 0' }}>
                  {sourceSafeUrl ? (
                    <a
                      href={sourceSafeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                    >
                      {getText(selectedDoc.sourceTitle, lang)}
                      <ExternalLink size={14} aria-hidden="true" />
                    </a>
                  ) : (
                    getText(selectedDoc.sourceTitle, lang)
                  )}
                </dd>
              </div>
            </dl>

            {selectedDoc.ocrDemoSupported && selectedDoc.ocrMockSample && (
              <div
                style={{
                  marginTop: '1.15rem',
                  paddingTop: '1rem',
                  borderTop: '1px dashed var(--border-strong)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    fontWeight: 700,
                    marginBottom: '0.3rem',
                  }}
                >
                  <ScanText size={17} aria-hidden="true" />
                  <span>{t(lang, 'ocrDemoTitle')}</span>
                </div>
                <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginBottom: '0.65rem' }}>
                  {t(lang, 'ocrDemoDesc')}
                </p>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setOcrScannedDocId(selectedDoc.id)}
                  >
                    {t(lang, 'ocrRunBtn')}
                  </button>
                </div>

                {ocrScannedDocId === selectedDoc.id && (
                  <div
                    role="status"
                    style={{
                      padding: '0.75rem',
                      background: 'var(--bg-marigold-tint)',
                      border: '1px solid var(--accent-marigold)',
                      borderRadius: 'var(--radius-sm)',
                      marginBottom: '0.75rem',
                    }}
                  >
                    <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>
                      {getText(selectedDoc.ocrMockSample.fieldLabel, lang)}
                    </div>
                    <div style={{ fontSize: '1.05rem', fontWeight: 700, margin: '0.25rem 0 0.55rem' }}>
                      {getText(selectedDoc.ocrMockSample.displayValue, lang)}
                    </div>
                    {ocrConfirmedDocId === selectedDoc.id ? (
                      <div style={{ fontSize: '0.84rem', color: 'var(--ink-primary)', fontWeight: 600 }}>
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

                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 160px' }}>
                    <label
                      htmlFor={`manual-${selectedDoc.id}`}
                      style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.25rem' }}
                    >
                      {t(lang, 'fieldIncome')}
                    </label>
                    <input
                      id={`manual-${selectedDoc.id}`}
                      type="text"
                      inputMode="numeric"
                      className="field-input"
                      style={{ width: '100%', minHeight: '42px', padding: '0.4rem 0.65rem' }}
                      value={manualIncomeInput}
                      onChange={(e) => setManualIncomeInput(e.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ minHeight: '42px' }}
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
    </div>
  );
}
