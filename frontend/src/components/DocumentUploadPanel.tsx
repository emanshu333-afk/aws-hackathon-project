import { useEffect, useRef, useState } from 'react';
import { describeApiError, fairshareApi } from '../lib/fairshareApi';
import type { DocumentExtractionResponse, DocumentsListResponse } from '../types/backend';

interface DocumentUploadPanelProps {
  uploadMaxMb: number;
  preferredDocType?: string | null;
  onRefreshBackend?: () => Promise<void> | void;
}

export function DocumentUploadPanel({ uploadMaxMb, preferredDocType, onRefreshBackend }: DocumentUploadPanelProps) {
  const [records, setRecords] = useState<DocumentsListResponse | null>(null);
  const [docType, setDocType] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState<DocumentExtractionResponse | null>(null);
  const [applyFields, setApplyFields] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    fairshareApi.me.documents.list().then(data => {
      if (!active) return;
      setRecords(data);
      setDocType(current => current || (data.catalog?.some(d => d.id === preferredDocType) ? preferredDocType! : ''));
    }).catch(err => { if (active) setError(describeApiError(err).text); });
    return () => { active = false; };
  }, [preferredDocType]);

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !docType || busy) return;
    setError(null);
    setMessage(null);
    if (file.size > uploadMaxMb * 1024 * 1024) {
      setError(`Choose a file no larger than ${uploadMaxMb} MB.`);
      return;
    }
    setBusy(true);
    try {
      const result = await fairshareApi.me.documents.upload(file, { consentToAi: consent, docType });
      if (!result.extractionId) throw new Error('The backend did not return a review reference. Please retry.');
      setPending(result);
      setApplyFields([]);
    } catch (err) {
      setError(err instanceof Error && !(err as { code?: string }).code ? err.message : describeApiError(err).text);
    } finally {
      setBusy(false);
    }
  }

  async function finish(confirm: boolean) {
    if (!pending?.extractionId || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (confirm) {
        const result = await fairshareApi.me.documents.confirmExtraction(pending.extractionId, { docType, applyFields });
        setMessage(result.addedToDocuments
          ? 'Uploaded document confirmed. The official office still checks its authenticity and acceptance.'
          : 'Document details saved. This document is expired and is excluded from your available checklist.');
      } else {
        await fairshareApi.me.documents.discardExtraction(pending.extractionId);
        setMessage('Upload review discarded. No profile changes were applied.');
      }
      setPending(null);
      setFile(null);
      setApplyFields([]);
      if (fileInput.current) fileInput.current.value = '';
      setRecords(await fairshareApi.me.documents.list());
      await onRefreshBackend?.();
    } catch (err) {
      setError(describeApiError(err).text);
    } finally {
      setBusy(false);
    }
  }

  const uploaded = records?.uploaded ?? [];
  return (
    <section className="surface-panel" aria-label="Upload and review documents" style={{ padding: '20px', display: 'grid', gap: '12px' }}>
      <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Upload and review documents</h2>
      <p style={{ margin: 0 }}>1. Choose a document and file. 2. Review extracted information. 3. Confirm what to save.</p>
      <p style={{ margin: 0, color: 'var(--ink-secondary)' }}>
        Saying “I have this” is a self-declaration. Uploads are listed separately below. Raw files are processed in memory and are not stored.
      </p>
      <form onSubmit={upload} style={{ display: 'grid', gap: '10px' }}>
        <label>
          Document type
          <select value={docType} disabled={busy || Boolean(pending)} onChange={e => setDocType(e.target.value)} required>
            <option value="">Choose a document type</option>
            {records?.catalog?.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <label>
          Document file (PDF, JPEG or PNG, up to {uploadMaxMb} MB)
          <input ref={fileInput} type="file" required disabled={busy || Boolean(pending)}
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            onChange={e => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <label style={{ display: 'flex', gap: '8px', alignItems: 'start' }}>
          <input type="checkbox" checked={consent} disabled={busy || Boolean(pending)} onChange={e => setConsent(e.target.checked)} />
          Allow sending this file to Gemini for AI reading if local text extraction cannot read it. This is optional.
        </label>
        <button type="submit" className="btn btn-secondary" disabled={!file || !docType || busy || Boolean(pending)}>
          {busy && !pending ? 'Reading document…' : 'Upload and review'}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {pending && (
        <section aria-label="Review before saving" style={{ display: 'grid', gap: '10px' }}>
          <h3>Review before saving</h3>
          <p>{pending.disclaimer ?? 'Extraction cannot prove document authenticity. Confirm the document type and values before saving.'}</p>
          {pending.warnings?.map((warning, i) => <p key={i} role="status">{warning}</p>)}
          {pending.expired && <p role="alert">This document has expired. It will not count as available proof.</p>}
          {Object.entries(pending.fields ?? {}).map(([field, value]) => <p key={field}>{field}: {String(value)}</p>)}
          <p>Choose which suggested profile changes to apply. Leaving these unchecked saves the confirmed document record without changing those answers.</p>
          {Object.entries(pending.suggestions ?? {}).map(([field, value]) => (
            <label key={field}>
              <input type="checkbox" disabled={busy} checked={applyFields.includes(field)}
                onChange={e => setApplyFields(current => e.target.checked ? [...current, field] : current.filter(f => f !== field))} />
              {field}: {String(value)}
            </label>
          ))}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button className="btn btn-primary" type="button" disabled={busy} onClick={() => void finish(true)}>Confirm document and selected changes</button>
            <button className="btn btn-ghost" type="button" disabled={busy} onClick={() => void finish(false)}>Discard review</button>
          </div>
        </section>
      )}
      <section aria-label="Confirmed uploads">
        <h3>Confirmed uploads ({uploaded.length})</h3>
        {!records ? <p>Loading document records…</p> : uploaded.length === 0 ? <p>No uploaded documents have been confirmed.</p> : (
          <ul>{uploaded.map(d => <li key={d.docType}>
            {records.catalog?.find(c => c.id === d.docType)?.name ?? d.docType}
            {d.expired ? ' — Expired' : ' — Upload confirmed by you'}
            {d.expiresOn ? ` · Expiry ${d.expiresOn.slice(0, 10)}` : ' · Expiry unknown'}
          </li>)}</ul>
        )}
      </section>
    </section>
  );
}
