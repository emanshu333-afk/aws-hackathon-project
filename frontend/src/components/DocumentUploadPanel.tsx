import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, FileCheck2, Upload, XCircle } from 'lucide-react';
import { describeApiError, fairshareApi } from '../lib/fairshareApi';
import type { DocumentExtractionResponse, DocumentsListResponse } from '../types/backend';

interface DocumentUploadPanelProps {
  uploadMaxMb: number;
  preferredDocType?: string | null;
  onRefreshBackend?: () => Promise<void> | void;
}

export function DocumentUploadPanel({ uploadMaxMb, preferredDocType, onRefreshBackend }: DocumentUploadPanelProps) {
  const [records, setRecords] = useState<DocumentsListResponse | null>(null);
  const [activeDocType, setActiveDocType] = useState('');
  const [pending, setPending] = useState<DocumentExtractionResponse | null>(null);
  const [applyFields, setApplyFields] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [rejectedByDoc, setRejectedByDoc] = useState<Record<string, string>>({});
  const [localPreview, setLocalPreview] = useState<{ name: string; type: string; url: string } | null>(null);

  useEffect(() => {
    return () => {
      if (localPreview?.url) URL.revokeObjectURL(localPreview.url);
    };
  }, [localPreview]);

  useEffect(() => {
    let active = true;
    fairshareApi.me.documents.list().then((data) => {
      if (!active) return;
      setRecords(data);
    }).catch((err) => {
      if (active) setError(describeApiError(err).text);
    });
    return () => { active = false; };
  }, []);

  async function handleFileSelect(docId: string, selectedFile: File | null) {
    if (!selectedFile || busy || pending) return;
    setError(null);
    setMessage(null);
    if (selectedFile.size > uploadMaxMb * 1024 * 1024) {
      setError(`Choose a file no larger than ${uploadMaxMb} MB.`);
      return;
    }
    const objUrl = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(selectedFile) : '';
    setLocalPreview({ name: selectedFile.name, type: selectedFile.type, url: objUrl });
    setActiveDocType(docId);
    setBusy(true);
    try {
      const result = await fairshareApi.me.documents.upload(selectedFile, {
        consentToAi: false,
        docType: docId,
      });
      if (!result.extractionId) {
        throw new Error('The backend did not return a review reference. Please retry.');
      }
      const isRejected = result.verificationStatus === 'REJECTED' || result.reuploadRequired === true;
      if (isRejected) {
        const reason =
          result.verificationReason ||
          result.warnings?.[0] ||
          'Upload could not be verified. Please re-upload a valid matching file.';
        setRejectedByDoc((prev) => ({ ...prev, [docId]: reason }));
        setError(reason);
        setLocalPreview(null);
        await fairshareApi.me.documents.discardExtraction(result.extractionId).catch(() => {});
        setActiveDocType('');
        return;
      }
      setRejectedByDoc((prev) => {
        if (!(docId in prev)) return prev;
        const next = { ...prev };
        delete next[docId];
        return next;
      });
      setPending(result);
      setApplyFields([]);
    } catch (err) {
      setError(err instanceof Error && !(err as { code?: string }).code ? err.message : describeApiError(err).text);
      setLocalPreview(null);
      setActiveDocType('');
    } finally {
      setBusy(false);
    }
  }

  async function finish(confirm: boolean) {
    if (!pending?.extractionId || busy) return;
    const targetDocType = pending.docType || activeDocType;
    setBusy(true);
    setError(null);
    try {
      if (confirm) {
        const result = await fairshareApi.me.documents.confirmExtraction(pending.extractionId, {
          docType: targetDocType || undefined,
          applyFields,
        });
        setMessage(
          result.addedToDocuments
            ? 'Document verified in your checklist. The official office still checks its authenticity and acceptance.'
            : 'Document details saved. This document is expired and is excluded from your available checklist.'
        );
      } else {
        await fairshareApi.me.documents.discardExtraction(pending.extractionId);
        setMessage('Upload review discarded. No profile changes were applied.');
      }
      setPending(null);
      setLocalPreview(null);
      setActiveDocType('');
      setApplyFields([]);
      setRecords(await fairshareApi.me.documents.list());
      await onRefreshBackend?.();
    } catch (err) {
      setError(describeApiError(err).text);
    } finally {
      setBusy(false);
    }
  }

  const uploaded = records?.uploaded ?? [];
  const uploadedMap = new Map(uploaded.map((u) => [u.docType, u]));
  const heldSet = new Set(records?.held ?? []);
  const catalogRows = records?.catalog ?? [];
  const extraIds = [...new Set([...uploaded.map((u) => u.docType), ...heldSet])].filter(
    (id) => !catalogRows.some((c) => c.id === id)
  );
  const rows = [
    ...catalogRows,
    ...extraIds.map((id) => ({ id, name: id.replace(/_/g, ' ') })),
  ];
  const verifiedCount = uploaded.filter((u) => !u.expired).length;

  return (
    <section
      className="surface-panel"
      aria-label="Upload and verify documents"
      style={{ padding: '20px', display: 'grid', gap: '14px' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Upload &amp; verify documents</h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
            1. Choose a searchable PDF (max {uploadMaxMb} MB) · 2. Review extracted fields · 3. Confirm to save
          </p>
        </div>
        <span className="badge badge-sage">
          <FileCheck2 size={14} aria-hidden="true" />
          <span>Verified uploads: {verifiedCount}</span>
        </span>
      </div>

      <p
        style={{
          margin: 0,
          fontSize: '0.85rem',
          color: 'var(--ink-secondary)',
          padding: '10px 12px',
          borderRadius: 'var(--radius-sm)',
          background: 'var(--sheet-sunk)',
        }}
      >
        External AI reading is disabled for document privacy. FairShare checks searchable PDFs locally in memory; scanned images or image-only PDFs cannot currently be confirmed locally.
      </p>

      {!records ? (
        <p style={{ margin: 0, color: 'var(--ink-secondary)' }}>Loading document table…</p>
      ) : rows.length === 0 ? (
        <p style={{ margin: 0, color: 'var(--ink-secondary)' }}>No document types available.</p>
      ) : (
        <div style={{ overflowX: 'auto', border: '1px solid var(--border-rule)', borderRadius: 'var(--radius-sm)', background: 'var(--sheet)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.92rem' }}>
            <thead>
              <tr style={{ background: 'var(--sheet-sunk)', borderBottom: '1px solid var(--border-rule)', textAlign: 'left' }}>
                <th style={{ padding: '10px 14px', fontWeight: 600 }}>Document</th>
                <th style={{ padding: '10px 14px', fontWeight: 600, width: '300px' }}>Status &amp; Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((doc) => {
                const up = uploadedMap.get(doc.id);
                const rejectedReason = rejectedByDoc[doc.id] || (up?.source === 'UPLOAD_REJECTED' ? 'Upload was rejected. Please re-upload a valid file.' : null);
                const isRejectedRow = Boolean(rejectedReason);
                const isPendingRow = Boolean(pending && (pending.docType === doc.id || activeDocType === doc.id));
                const isHeld = heldSet.has(doc.id);
                const isPreferred = preferredDocType === doc.id;
                const actionDisabled = busy || Boolean(pending);
                const actionLabel = isRejectedRow || up?.expired ? 'Re-upload' : up && up.source !== 'UPLOAD_REJECTED' ? 'Replace' : 'Upload';

                return (
                  <tr
                    key={doc.id}
                    style={{
                      borderBottom: '1px solid var(--border-rule)',
                      background: isPreferred ? 'var(--bg-positive-tint)' : undefined,
                    }}
                  >
                    <td style={{ padding: '12px 14px', verticalAlign: 'middle' }}>
                      <div style={{ fontWeight: 600, color: 'var(--ink-primary)' }}>{doc.name}</div>
                      {isRejectedRow ? (
                        <div style={{ fontSize: '0.8rem', color: 'var(--error)', marginTop: '2px' }}>
                          {rejectedReason}
                        </div>
                      ) : up ? (
                        <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', marginTop: '2px' }}>
                          {up.expiresOn ? `Expiry: ${up.expiresOn.slice(0, 10)}` : 'Expiry unknown'} · Original file unavailable — upload again to enable preview.
                        </div>
                      ) : isHeld ? (
                        <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', marginTop: '2px' }}>
                          Self-declared in profile (no file uploaded yet)
                        </div>
                      ) : null}
                    </td>
                    <td style={{ padding: '12px 14px', verticalAlign: 'middle' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                        {isPendingRow ? (
                          <span className="doc-state-badge doc-state-badge--uploaded">
                            <Clock size={13} aria-hidden="true" />
                            <span>File uploaded for review (Submitted)</span>
                          </span>
                        ) : isRejectedRow ? (
                          <span className="badge badge-danger">
                            <XCircle size={13} aria-hidden="true" />
                            <span>Rejected</span>
                          </span>
                        ) : up && !up.expired ? (
                          <span className="doc-state-badge doc-state-badge--confirmed">
                            <CheckCircle2 size={13} aria-hidden="true" />
                            <span>Confirmed in FairShare (Verified)</span>
                          </span>
                        ) : up && up.expired ? (
                          <span className="badge badge-danger">
                            <XCircle size={13} aria-hidden="true" />
                            <span>Expired</span>
                          </span>
                        ) : isHeld ? (
                          <span className="doc-state-badge doc-state-badge--declared">
                            <Clock size={13} aria-hidden="true" />
                            <span>You said you have it</span>
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>Not uploaded</span>
                        )}

                        <label
                          className={up && !up.expired && !isRejectedRow ? 'btn btn-ghost' : 'btn btn-secondary'}
                          style={{
                            minHeight: '34px',
                            padding: '0.3rem 0.75rem',
                            fontSize: '0.84rem',
                            cursor: actionDisabled ? 'not-allowed' : 'pointer',
                            opacity: actionDisabled ? 0.55 : 1,
                          }}
                        >
                          <Upload size={14} aria-hidden="true" />
                          <span>{busy && activeDocType === doc.id ? 'Checking…' : actionLabel}</span>
                          <input
                            type="file"
                            aria-label={`Upload ${doc.name}`}
                            disabled={actionDisabled}
                            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                            style={{ position: 'absolute', width: '1px', height: '1px', opacity: 0, overflow: 'hidden' }}
                            onChange={(e) => {
                              const picked = e.target.files?.[0] ?? null;
                              e.target.value = '';
                              void handleFileSelect(doc.id, picked);
                            }}
                          />
                        </label>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {error && (
        <p role="alert" style={{ margin: 0, color: 'var(--error)', fontWeight: 500 }}>
          {error}
        </p>
      )}
      {message && (
        <p role="status" style={{ margin: 0, color: 'var(--eligible)', fontWeight: 500 }}>
          {message}
        </p>
      )}

      {pending && (
        <section
          aria-label="Review before saving"
          style={{
            padding: '16px',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--sheet-sunk)',
            border: '1px solid var(--border-strong)',
            display: 'grid',
            gap: '10px',
          }}
        >
          <h3 style={{ margin: 0, fontSize: '1rem' }}>Review before saving</h3>
          {localPreview && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--sheet)',
                border: '1px solid var(--border-rule)',
                display: 'grid',
                gap: '8px',
              }}
            >
              <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                Local file preview: {localPreview.name}
              </div>
              {localPreview.url && localPreview.type.startsWith('image/') && (
                <img
                  src={localPreview.url}
                  alt={`Preview of ${localPreview.name}`}
                  style={{ maxHeight: '180px', maxWidth: '100%', objectFit: 'contain', borderRadius: '6px' }}
                />
              )}
              {localPreview.url && localPreview.type === 'application/pdf' && (
                <object
                  data={localPreview.url}
                  type="application/pdf"
                  aria-label={`Preview of ${localPreview.name}`}
                  style={{ width: '100%', height: '180px', border: 'none', borderRadius: '6px' }}
                >
                  <span style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                    PDF selected: {localPreview.name}
                  </span>
                </object>
              )}
            </div>
          )}
          {pending.verificationReason && (
            <p role="status" style={{ margin: 0, fontSize: '0.88rem', color: 'var(--eligible)', fontWeight: 600 }}>
              {pending.verificationReason}
            </p>
          )}
          <p style={{ margin: 0, fontSize: '0.88rem' }}>
            {pending.disclaimer ?? 'Extraction cannot prove document authenticity. Confirm the document type and values before saving.'}
          </p>
          {pending.warnings?.map((warning, i) => (
            <p key={i} role="status" style={{ margin: 0, fontSize: '0.86rem' }}>{warning}</p>
          ))}
          {pending.expired && (
            <p role="alert" style={{ margin: 0, color: 'var(--error)', fontWeight: 600 }}>
              This document has expired. It will not count as available proof.
            </p>
          )}
          {Object.entries(pending.fields ?? {}).map(([field, value]) => (
            <div key={field} style={{ fontSize: '0.88rem' }}>
              <strong>{field}:</strong> {String(value)}
            </div>
          ))}
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
            Choose which suggested profile changes to apply. Leaving these unchecked saves the confirmed document record without changing those answers.
          </p>
          {Object.entries(pending.suggestions ?? {}).map(([field, value]) => (
            <label key={field} style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '0.88rem' }}>
              <input
                type="checkbox"
                disabled={busy}
                checked={applyFields.includes(field)}
                onChange={(e) =>
                  setApplyFields((current) =>
                    e.target.checked ? [...current, field] : current.filter((f) => f !== field)
                  )
                }
              />
              <span>{field}: {String(value)}</span>
            </label>
          ))}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button className="btn btn-primary" type="button" disabled={busy} onClick={() => void finish(true)}>
              Confirm document and selected changes
            </button>
            <button className="btn btn-ghost" type="button" disabled={busy} onClick={() => void finish(false)}>
              Discard review
            </button>
          </div>
        </section>
      )}

      <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
        Self-declared means you said you have the document. A confirmed upload has passed FairShare’s file checks. The official office checks authenticity. Raw files are processed in memory and are not stored.
      </p>
    </section>
  );
}
