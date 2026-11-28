import { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  FileWarning,
  IndianRupee,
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
    initialSelectedDocId ? defaultDoc?.id ?? null : null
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <p role="status" style={{ margin: 0, color: 'var(--ink-secondary)', fontSize: '0.875rem' }}>
        {`${haveDocs.length} of ${documents.length} `}
        {lang === 'hi'
          ? 'तैयार'
          : lang === 'pa'
            ? 'ਤਿਆਰ'
            : 'ready'}
      </p>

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
            {neededDocs.length === 0 ? (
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
                    : 'All listed documents for this scheme are marked ready.'}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {neededDocs.map((doc) => {
                  const isFocused = selectedDoc?.id === doc.id;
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
                      <span className="badge badge-sage">{t(lang, 'statusDocsReady')}</span>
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

        {/* Right: On-demand document instructions */}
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

              <div>
                <div style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                  2. {t(lang, 'docOfficialSteps')}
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
                  3. {t(lang, 'docDestination')}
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

            {selectedDoc.ocrDemoSupported && selectedDoc.ocrMockSample && (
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
                      background: 'var(--bg-attention-tint)',
                      border: '1px solid rgba(128, 83, 21, 0.3)',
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
    </div>
  );
}
