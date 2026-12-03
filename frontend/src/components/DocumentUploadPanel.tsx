import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock, Eye, FileCheck2, Trash2, Upload, X, XCircle } from 'lucide-react';
import { describeApiError, fairshareApi, resolveBackendOrigin } from '../lib/fairshareApi';
import type { DocumentExtractionResponse, DocumentsListResponse } from '../types/backend';

interface DocumentUploadPanelProps {
  uploadMaxMb: number;
  preferredDocType?: string | null;
  onRefreshBackend?: () => Promise<void> | void;
}

interface PreviewModalState {
  docType: string;
  docName: string;
  url: string;
  mimeType: string;
  expiresAt?: string;
}

export function DocumentUploadPanel({ uploadMaxMb, preferredDocType, onRefreshBackend }: DocumentUploadPanelProps) {
  const [records, setRecords] = useState<DocumentsListResponse | null>(null);
  const [activeDocType, setActiveDocType] = useState('');
  const [consent, setConsent] = useState(false);
  const [storeConsent, setStoreConsent] = useState(true);
  const [pending, setPending] = useState<DocumentExtractionResponse | null>(null);
  const [localPreview, setLocalPreview] = useState<{ url: string; mimeType: string; name: string } | null>(null);
  const [viewModal, setViewModal] = useState<PreviewModalState | null>(null);
  const [viewBusyDoc, setViewBusyDoc] = useState<string | null>(null);
  const [deleteBusyDoc, setDeleteBusyDoc] = useState<string | null>(null);
  const [applyFields, setApplyFields] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [rejectedByDoc, setRejectedByDoc] = useState<Record<string, string>>({});
  const previewUrlRef = useRef<string | null>(null);

  function clearLocalPreview() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL?.(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setLocalPreview(null);
  }

  useEffect(() => () => {
    if (previewUrlRef.current) URL.revokeObjectURL?.(previewUrlRef.current);
  }, []);

  useEffect(() => {
    if (!viewModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setViewModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewModal]);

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
    if (selectedFile.size === 0) {
      setError('The selected file is empty (0 bytes) and cannot be checked.');
      return;
    }
    if (selectedFile.size > uploadMaxMb * 1024 * 1024) {
      setError(`Choose a file no larger than ${uploadMaxMb} MB.`);
      return;
    }
    clearLocalPreview();
    if (typeof URL.createObjectURL === 'function') {
      const objUrl = URL.createObjectURL(selectedFile);
      previewUrlRef.current = objUrl;
      setLocalPreview({
        url: objUrl,
        mimeType: selectedFile.type || (selectedFile.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png'),
        name: selectedFile.name,
      });
    }

    setActiveDocType(docId);
    setBusy(true);
    try {
      const result = await fairshareApi.me.documents.upload(selectedFile, {
        consentToAi: consent,
        ...(storeConsent ? { storeFile: true } : {}),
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
        clearLocalPreview();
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
      clearLocalPreview();
      setError(err instanceof Error && !(err as { code?: string }).code ? err.message : describeApiError(err).text);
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
            ? 'Upload confirmed in your checklist (content checked — not government-verified). The implementing office checks authenticity.'
            : 'Document details saved. This document is expired and is excluded from your available checklist.'
        );
      } else {
        await fairshareApi.me.documents.discardExtraction(pending.extractionId);
        setMessage('Upload review discarded. No profile changes or permanent files were kept.');
      }
      clearLocalPreview();
      setPending(null);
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

  async function handleViewDocument(docType: string, docName: string) {
    setError(null);
    setViewBusyDoc(docType);
    try {
      const res = await fairshareApi.me.documents.view(docType);
      if (!res.available || !res.url) {
        setError(res.reason || 'Original file unavailable for this record. Upload a copy with storage enabled to preview.');
        return;
      }
      const fullUrl = res.url.startsWith('http') ? res.url : `${resolveBackendOrigin()}${res.url}`;
      setViewModal({
        docType,
        docName,
        url: fullUrl,
        mimeType: res.mimeType || 'application/pdf',
        expiresAt: res.expiresAt,
      });
    } catch (err) {
      setError(describeApiError(err).text);
    } finally {
      setViewBusyDoc(null);
    }
  }

  async function handleDeleteDocument(docType: string, docName: string) {
    setError(null);
    setMessage(null);
    setDeleteBusyDoc(docType);
    try {
      await fairshareApi.me.documents.remove(docType);
      if (viewModal?.docType === docType) setViewModal(null);
      setRecords(await fairshareApi.me.documents.list());
      await onRefreshBackend?.();
      setMessage(`Removed "${docName}" and updated document readiness. Unrelated profile answers were kept.`);
    } catch (err) {
      setError(describeApiError(err).text);
    } finally {
      setDeleteBusyDoc(null);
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
  const confirmedCount = uploaded.filter((u) => !u.expired && u.source !== 'UPLOAD_REJECTED').length;

  return (
    <section
      className="surface-panel"
      aria-label="Upload and check documents"
      style={{ padding: '20px', display: 'grid', gap: '14px' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Upload, preview &amp; check documents</h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
            1. Upload PDF, JPEG, or PNG (max {uploadMaxMb} MB) · 2. Preview &amp; review extracted fields · 3. Confirm to save
          </p>
        </div>
        <span className="badge badge-sage" title="Confirmed uploads matched slot checks locally; official authenticity is verified by the issuing office.">
          <FileCheck2 size={14} aria-hidden="true" />
          <span>Confirmed uploads (not govt verified): {confirmedCount}</span>
        </span>
      </div>

      <div style={{ display: 'grid', gap: '8px' }}>
        <label
          style={{
            display: 'flex',
            gap: '8px',
            alignItems: 'center',
            fontSize: '0.85rem',
            color: 'var(--ink-secondary)',
            padding: '8px 12px',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--sheet-sunk)',
          }}
        >
          <input
            type="checkbox"
            checked={storeConsent}
            disabled={busy || Boolean(pending)}
            onChange={(e) => setStoreConsent(e.target.checked)}
          />
          <span>Save a private encrypted copy in storage so I can View it after reload (delete anytime; never public).</span>
        </label>

        <label
          style={{
            display: 'flex',
            gap: '8px',
            alignItems: 'center',
            fontSize: '0.85rem',
            color: 'var(--ink-secondary)',
            padding: '8px 12px',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--sheet-sunk)',
          }}
        >
          <input
            type="checkbox"
            checked={consent}
            disabled={busy || Boolean(pending)}
            onChange={(e) => setConsent(e.target.checked)}
          />
          <span>Allow optional AI reading if local text extraction cannot read a scanned image/PDF.</span>
        </label>
      </div>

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
                <th style={{ padding: '10px 14px', fontWeight: 600 }}>Status &amp; Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((doc) => {
                const up = uploadedMap.get(doc.id);
                const rejectedReason = rejectedByDoc[doc.id] || (up?.source === 'UPLOAD_REJECTED' ? 'Upload was rejected. Please re-upload a valid matching file.' : null);
                const isRejectedRow = Boolean(rejectedReason);
                const isPendingRow = Boolean(pending && (pending.docType === doc.id || activeDocType === doc.id));
                const isHeld = heldSet.has(doc.id);
                const isPreferred = preferredDocType === doc.id;
                const actionDisabled = busy || Boolean(pending) || deleteBusyDoc === doc.id;
                const isConfirmed = Boolean(up && !up.expired && up.source !== 'UPLOAD_REJECTED');
                const actionLabel = isRejectedRow || up?.expired ? 'Re-upload' : isConfirmed ? 'Replace' : 'Upload';
                const canDelete = Boolean(up || isHeld);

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
                          {up.expiresOn ? `Expiry: ${up.expiresOn.slice(0, 10)}` : 'Expiry unknown'}
                          {isConfirmed && (
                            <>
                              {' · '}
                              {up.rawFileStored
                                ? 'Private encrypted file saved (not government-verified)'
                                : up.fileUnavailableReason || 'Original file unavailable (saved before file storage was enabled)'}
                            </>
                          )}
                        </div>
                      ) : isHeld ? (
                        <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', marginTop: '2px' }}>
                          Self-declared in profile (no file uploaded yet; authenticity not verified)
                        </div>
                      ) : null}
                    </td>
                    <td style={{ padding: '12px 14px', verticalAlign: 'middle' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                        {isPendingRow ? (
                          <span className="badge badge-neutral">
                            <Clock size={13} aria-hidden="true" />
                            <span>File uploaded — review below</span>
                          </span>
                        ) : isRejectedRow ? (
                          <span className="badge badge-danger">
                            <XCircle size={13} aria-hidden="true" />
                            <span>Rejected</span>
                          </span>
                        ) : isConfirmed ? (
                          <span className="badge badge-sage" title="Content matched slot rules; official authenticity is verified by the implementing office.">
                            <CheckCircle2 size={13} aria-hidden="true" />
                            <span>Content matched · Not govt verified</span>
                          </span>
                        ) : up && up.expired ? (
                          <span className="badge badge-danger">
                            <XCircle size={13} aria-hidden="true" />
                            <span>Expired</span>
                          </span>
                        ) : isHeld ? (
                          <span className="badge badge-neutral">
                            <Clock size={13} aria-hidden="true" />
                            <span>Self-declared</span>
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>Not uploaded</span>
                        )}

                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                          {isConfirmed && up?.rawFileStored && (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              disabled={actionDisabled || viewBusyDoc === doc.id}
                              style={{ minHeight: '34px', padding: '0.3rem 0.7rem', fontSize: '0.84rem' }}
                              onClick={() => void handleViewDocument(doc.id, doc.name)}
                            >
                              <Eye size={14} aria-hidden="true" />
                              <span>{viewBusyDoc === doc.id ? 'Opening…' : 'View'}</span>
                            </button>
                          )}

                          <label
                            className={isConfirmed ? 'btn btn-ghost' : 'btn btn-secondary'}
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

                          {canDelete && (
                            <button
                              type="button"
                              className="btn btn-ghost"
                              aria-label={`Delete ${doc.name}`}
                              disabled={actionDisabled}
                              style={{ minHeight: '34px', padding: '0.3rem 0.65rem', fontSize: '0.84rem', color: 'var(--error)' }}
                              onClick={() => void handleDeleteDocument(doc.id, doc.name)}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                              <span>{deleteBusyDoc === doc.id ? 'Removing…' : 'Delete'}</span>
                            </button>
                          )}
                        </div>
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
            <div style={{ border: '1px solid var(--border-rule)', borderRadius: 'var(--radius-sm)', padding: '10px', background: 'var(--sheet)' }}>
              <div style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', marginBottom: '6px' }}>
                Selected file preview ({localPreview.name}) — {pending.rawFileStored ? 'Encrypted temporary copy staged for storage' : 'Local preview only (not saved permanently)'}
              </div>
              {localPreview.mimeType === 'application/pdf' ? (
                <iframe title={`Preview ${localPreview.name}`} src={localPreview.url} style={{ width: '100%', height: '240px', border: 'none', borderRadius: '4px' }} />
              ) : (
                <img src={localPreview.url} alt={`Preview of ${localPreview.name}`} style={{ maxWidth: '100%', maxHeight: '240px', objectFit: 'contain', display: 'block' }} />
              )}
            </div>
          )}
          {pending.verificationReason && (
            <p role="status" style={{ margin: 0, fontSize: '0.88rem', color: 'var(--eligible)', fontWeight: 600 }}>
              {pending.verificationReason}
            </p>
          )}
          <p style={{ margin: 0, fontSize: '0.88rem' }}>
            {pending.disclaimer ?? 'Automated reading only. Official authenticity is not verified here — confirm values before saving.'}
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

      {viewModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`View ${viewModal.docName}`}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(12, 18, 28, 0.55)',
            display: 'grid',
            placeItems: 'center',
            padding: '16px',
            zIndex: 1000,
          }}
        >
          <div className="surface-panel" style={{ width: 'min(760px, 100%)', maxHeight: '90vh', overflow: 'auto', padding: '18px', display: 'grid', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
              <div>
                <h3 style={{ margin: 0 }}>{viewModal.docName}</h3>
                <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                  Short-lived private preview{viewModal.expiresAt ? ` (expires ${new Date(viewModal.expiresAt).toLocaleTimeString()})` : ''} · Content matched only — not government-verified
                </p>
              </div>
              <button type="button" className="btn btn-ghost" aria-label="Close document preview" onClick={() => setViewModal(null)}>
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            {viewModal.mimeType === 'application/pdf' ? (
              <iframe title={viewModal.docName} src={viewModal.url} style={{ width: '100%', height: '65vh', border: '1px solid var(--border-rule)', borderRadius: '6px' }} />
            ) : (
              <img src={viewModal.url} alt={viewModal.docName} style={{ maxWidth: '100%', maxHeight: '65vh', objectFit: 'contain', margin: '0 auto' }} />
            )}
          </div>
        </div>
      )}

      <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
        Self-declared means you said you have the document. Confirmed uploads passed FairShare’s format and slot checks (not official government authentication). Saved copies are encrypted in private storage and can be deleted anytime.
      </p>
    </section>
  );
}
