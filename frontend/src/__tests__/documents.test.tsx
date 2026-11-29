import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DocumentPathView } from '../components/DocumentPathView';
import { DocumentUploadPanel } from '../components/DocumentUploadPanel';
import { DEMO_PROFILES } from '../data/fixtures';
import { fairshareApi } from '../lib/fairshareApi';

vi.mock('../lib/fairshareApi', () => ({
  describeApiError: () => ({ text: 'Request could not be completed.' }),
  inrFormat: (n: number) => String(n),
  fairshareApi: { me: { documents: {
    list: vi.fn(), upload: vi.fn(), confirmExtraction: vi.fn(), discardExtraction: vi.fn(),
    discrepancies: vi.fn().mockResolvedValue({ discrepancies: [] }),
  } } },
}));

afterEach(() => { cleanup(); vi.resetAllMocks(); });
const catalog = [{ id: 'income_certificate', name: 'Income certificate' }];
const records = { held: ['income_certificate'], uploaded: [], catalog };

describe('Honest document readiness and upload workflow', () => {
  it('shows an unknown checklist instead of zero-of-zero success', () => {
    render(<DocumentPathView lang="en" mode="demo" documents={[]} profile={DEMO_PROFILES.meera_household}
      onToggleDocReady={() => {}} onConfirmExtractedValue={() => {}} />);
    expect(screen.getByText('Document requirements unverified')).toBeInTheDocument();
    expect(screen.queryByText(/All listed documents.*ready/)).not.toBeInTheDocument();
    expect(screen.getByText(/Ask the official office or lender/)).toBeInTheDocument();
  });

  it('uses extractionId and selected profile suggestions in the document table, and shows Submitted vs Verified status', async () => {
    vi.mocked(fairshareApi.me.documents.list)
      .mockResolvedValueOnce(records)
      .mockResolvedValueOnce({
        held: ['income_certificate'],
        uploaded: [{ docType: 'income_certificate', source: 'UPLOAD', expired: false, expiresOn: '2027-06-01T00:00:00.000Z', createdAt: '2026-11-29T00:00:00.000Z' }],
        catalog,
      });
    vi.mocked(fairshareApi.me.documents.upload).mockResolvedValue({
      extractionId: 'review-reference', docType: 'income_certificate', fields: { annualIncome: 96000 },
      suggestions: { annualFamilyIncome: 96000 }, disclaimer: 'Automated reading only.',
    });
    vi.mocked(fairshareApi.me.documents.confirmExtraction).mockResolvedValue({
      docType: 'income_certificate', appliedFields: ['annualFamilyIncome'], addedToDocuments: true,
    });
    const refresh = vi.fn();
    render(<DocumentUploadPanel uploadMaxMb={5} onRefreshBackend={refresh} />);
    const uploadInput = await screen.findByLabelText('Upload Income certificate');
    const row = uploadInput.closest('tr')!;
    expect(row).toHaveTextContent('Self-declared');
    fireEvent.change(uploadInput, {
      target: { files: [new File(['%PDF-1.4'], 'proof.pdf', { type: 'application/pdf' })] },
    });
    await screen.findByRole('heading', { name: 'Review before saving' });
    expect(fairshareApi.me.documents.confirmExtraction).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox', { name: /annualFamilyIncome/ })).not.toBeChecked();
    expect(screen.getByLabelText('Upload Income certificate')).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /annualFamilyIncome/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm document and selected changes' }));
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    await waitFor(() => expect(row).toHaveTextContent('Verified'));
    expect(fairshareApi.me.documents.confirmExtraction).toHaveBeenCalledWith('review-reference', {
      docType: 'income_certificate', applyFields: ['annualFamilyIncome'],
    });
    expect(fairshareApi.me.documents.upload).toHaveBeenCalledWith(expect.any(File), {
      consentToAi: false, docType: 'income_certificate',
    });
  });

  it('hides the upload section when allowUpload is false (exploring schemes)', () => {
    vi.mocked(fairshareApi.me.documents.discrepancies).mockResolvedValue({ discrepancies: [] });
    render(
      <DocumentPathView
        lang="en"
        mode="api"
        authenticated
        isDemoSession={false}
        allowUpload={false}
        documents={[]}
        profile={DEMO_PROFILES.meera_household}
        onToggleDocReady={() => {}}
        onConfirmExtractedValue={() => {}}
      />
    );
    expect(screen.queryByRole('region', { name: /Upload and verify documents/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Document upload is available after signing in/i)).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Document Checklist' })).toBeInTheDocument();
  });

  it('marks rejected uploads as Rejected with a Re-upload button and accepts clean re-upload', async () => {
    vi.mocked(fairshareApi.me.documents.list)
      .mockResolvedValueOnce({ held: [], uploaded: [], catalog })
      .mockResolvedValueOnce({
        held: ['income_certificate'],
        uploaded: [{ docType: 'income_certificate', source: 'UPLOAD_CONFIRMED', expired: false, expiresOn: '2027-06-01T00:00:00.000Z', createdAt: '2026-11-29T00:00:00.000Z' }],
        catalog,
      });
    vi.mocked(fairshareApi.me.documents.discardExtraction).mockResolvedValue(undefined as never);
    vi.mocked(fairshareApi.me.documents.upload)
      .mockResolvedValueOnce({
        extractionId: 'rej-1',
        docType: 'income_certificate',
        verificationStatus: 'REJECTED',
        reuploadRequired: true,
        verificationReason: 'Rejected by AI check: Blurry image, text is unreadable.',
        warnings: ['Could not read text clearly.'],
      })
      .mockResolvedValueOnce({
        extractionId: 'acc-2',
        docType: 'income_certificate',
        verificationStatus: 'VERIFIED',
        reuploadRequired: false,
        verificationReason: 'Accepted: matches Income certificate.',
        fields: { annualIncome: 84000 },
        suggestions: { annualFamilyIncome: 84000 },
      });
    vi.mocked(fairshareApi.me.documents.confirmExtraction).mockResolvedValue({
      docType: 'income_certificate',
      appliedFields: ['annualFamilyIncome'],
      addedToDocuments: true,
    });

    render(<DocumentUploadPanel uploadMaxMb={5} />);
    const input = await screen.findByLabelText('Upload Income certificate');
    const row = input.closest('tr')!;

    fireEvent.change(input, {
      target: { files: [new File(['png'], 'blurry.png', { type: 'image/png' })] },
    });

    await waitFor(() => expect(row).toHaveTextContent('Rejected'));
    expect(row).toHaveTextContent('Re-upload');
    expect(row).toHaveTextContent(/Blurry image/i);
    expect(screen.queryByRole('heading', { name: 'Review before saving' })).not.toBeInTheDocument();
    expect(fairshareApi.me.documents.discardExtraction).toHaveBeenCalledWith('rej-1');

    // Re-upload valid copy
    fireEvent.change(input, {
      target: { files: [new File(['%PDF-1.4'], 'clear.pdf', { type: 'application/pdf' })] },
    });
    expect(await screen.findByText('Accepted: matches Income certificate.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm document and selected changes' }));
    await waitFor(() => expect(row).toHaveTextContent('Verified'));
    expect(row).toHaveTextContent('Replace');
  });
});
