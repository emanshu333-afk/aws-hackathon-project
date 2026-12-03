import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DocumentPathView } from '../components/DocumentPathView';
import { DocumentUploadPanel } from '../components/DocumentUploadPanel';
import { LiveCatalogPanel } from '../components/LiveCatalogPanel';
import { SignInScreen } from '../components/SignInScreen';
import { DEMO_PROFILES } from '../data/fixtures';
import { fairshareApi } from '../lib/fairshareApi';

vi.mock('../lib/fairshareApi', () => ({
  describeApiError: () => ({ text: 'Request could not be completed.' }),
  resolveBackendOrigin: () => 'http://localhost:5187',
  inrFormat: (n: number) => String(n),
  fairshareApi: {
    auth: {
      googleConfig: vi.fn().mockResolvedValue({ enabled: false, clientId: null }),
    },
    me: {
      documents: {
        list: vi.fn(),
        upload: vi.fn(),
        view: vi.fn(),
        remove: vi.fn(),
        confirmExtraction: vi.fn(),
        discardExtraction: vi.fn(),
        discrepancies: vi.fn().mockResolvedValue({ discrepancies: [] }),
      },
    },
    catalog: {
      status: vi.fn(),
      facets: vi.fn(),
      list: vi.fn(),
    },
  },
}));

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  vi.resetAllMocks();
});

const catalog = [{ id: 'income_certificate', name: 'Income certificate' }];
const records = { held: ['income_certificate'], uploaded: [], catalog };

describe('Honest document readiness and upload workflow', () => {
  it('shows an unknown/unavailable checklist instead of zero-of-zero success', () => {
    render(
      <DocumentPathView
        lang="en"
        mode="demo"
        documents={[]}
        profile={DEMO_PROFILES.meera_household}
        onToggleDocReady={() => {}}
        onConfirmExtractedValue={() => {}}
      />
    );
    expect(screen.getByText('Document requirements unverified')).toBeInTheDocument();
    expect(screen.getByText(/Document requirements unavailable/i)).toBeInTheDocument();
    expect(screen.queryByText(/All listed documents.*ready/i)).not.toBeInTheDocument();
  });

  it('uses extractionId, immediate preview, storage consent, View/Delete controls, and honest not-government-verified label', async () => {
    vi.mocked(fairshareApi.me.documents.list)
      .mockResolvedValueOnce(records)
      .mockResolvedValueOnce({
        held: ['income_certificate'],
        uploaded: [
          {
            docType: 'income_certificate',
            source: 'UPLOAD_CONFIRMED',
            expired: false,
            rawFileStored: true,
            expiresOn: '2027-06-01T00:00:00.000Z',
            createdAt: '2026-11-29T00:00:00.000Z',
          },
        ],
        catalog,
      })
      .mockResolvedValueOnce({ held: [], uploaded: [], catalog });

    vi.mocked(fairshareApi.me.documents.upload).mockResolvedValue({
      extractionId: 'review-reference',
      docType: 'income_certificate',
      fields: { annualIncome: 96000 },
      suggestions: { annualFamilyIncome: 96000 },
      rawFileStored: true,
      disclaimer: 'Automated reading only.',
    });
    vi.mocked(fairshareApi.me.documents.confirmExtraction).mockResolvedValue({
      docType: 'income_certificate',
      appliedFields: ['annualFamilyIncome'],
      addedToDocuments: true,
    });
    vi.mocked(fairshareApi.me.documents.view).mockResolvedValue({
      available: true,
      mimeType: 'application/pdf',
      url: '/api/v1/documents/content/income_certificate?token=abc',
      expiresAt: '2026-12-03T12:00:00.000Z',
    });
    vi.mocked(fairshareApi.me.documents.remove).mockResolvedValue({
      deleted: true,
      docType: 'income_certificate',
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
    fireEvent.click(screen.getByRole('checkbox', { name: /annualFamilyIncome/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm document and selected changes' }));

    await waitFor(() => expect(refresh).toHaveBeenCalled());
    await waitFor(() => expect(row).toHaveTextContent(/Content matched · Not govt verified/i));
    expect(screen.queryByText(/^Government verified$/i)).not.toBeInTheDocument();

    expect(fairshareApi.me.documents.upload).toHaveBeenCalledWith(expect.any(File), {
      consentToAi: false,
      storeFile: true,
      docType: 'income_certificate',
    });

    // Click View -> opens modal preview
    fireEvent.click(screen.getByRole('button', { name: 'View' }));
    await screen.findByRole('dialog', { name: /View Income certificate/i });
    fireEvent.click(screen.getByRole('button', { name: 'Close document preview' }));

    // Click Delete -> updates list and refreshes backend
    fireEvent.click(screen.getByRole('button', { name: /Delete Income certificate/i }));
    await waitFor(() => expect(fairshareApi.me.documents.remove).toHaveBeenCalledWith('income_certificate'));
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
    expect(screen.queryByRole('region', { name: /Upload and check documents/i })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Document Checklist' })).toBeInTheDocument();
  });

  it('marks rejected uploads as Rejected with a Re-upload button and accepts clean re-upload', async () => {
    vi.mocked(fairshareApi.me.documents.list)
      .mockResolvedValueOnce({ held: [], uploaded: [], catalog })
      .mockResolvedValueOnce({
        held: ['income_certificate'],
        uploaded: [{ docType: 'income_certificate', source: 'UPLOAD_CONFIRMED', expired: false, rawFileStored: false, expiresOn: '2027-06-01T00:00:00.000Z', createdAt: '2026-11-29T00:00:00.000Z' }],
        catalog,
      });
    vi.mocked(fairshareApi.me.documents.discardExtraction).mockResolvedValue(undefined as never);
    vi.mocked(fairshareApi.me.documents.upload)
      .mockResolvedValueOnce({
        extractionId: 'rej-1',
        docType: 'income_certificate',
        verificationStatus: 'REJECTED',
        reuploadRequired: true,
        verificationReason: 'Rejected by format check: Blurry image, text is unreadable.',
      })
      .mockResolvedValueOnce({
        extractionId: 'acc-2',
        docType: 'income_certificate',
        verificationStatus: 'VERIFIED',
        reuploadRequired: false,
        verificationReason: 'Content appears to match Income certificate.',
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

    fireEvent.change(input, {
      target: { files: [new File(['%PDF-1.4'], 'clear.pdf', { type: 'application/pdf' })] },
    });
    expect(await screen.findByText('Content appears to match Income certificate.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm document and selected changes' }));
    await waitFor(() => expect(row).toHaveTextContent(/Content matched · Not govt verified/i));
    expect(row).toHaveTextContent(/Original file unavailable/i);
    expect(row).toHaveTextContent('Replace');
  });

  it('switches LiveCatalogPanel between India and the UK GOV.UK browse-only pilot', async () => {
    vi.mocked(fairshareApi.catalog.status).mockResolvedValue({
      source: { name: 'data.gov.in', api: 'https://api.data.gov.in', authorised: true, kind: 'Official' },
      lastSuccessfulSyncAt: '2026-12-03T06:00:00Z',
      lastSuccessfulStatus: 'SUCCEEDED',
      lastAttempt: null,
      refreshing: false,
      servedFrom: 'DATABASE_CACHE',
      cacheNote: '',
      schedule: null,
      counts: { discovered: 934, citizenFacing: 708, administrativeProgrammes: 226, notInLatestSource: 0, linkedToVerifiedRules: 2, verifiedEligibilityRules: 21, browsable: 955 },
      registers: [],
      notConnected: [],
      pilots: {
        GB: {
          country: 'GB',
          mode: 'BROWSE_ONLY',
          source: { name: 'GOV.UK Content API', api: 'https://www.gov.uk/api/content', keyRequired: false, enabled: true },
          lastSuccessfulSyncAt: '2026-12-03T06:00:00Z',
          lastSuccessfulStatus: 'SUCCEEDED',
          lastAttempt: null,
          refreshing: false,
          servedFrom: 'DATABASE_CACHE',
          counts: { listed: 10, verifiedEligibilityRules: 0 },
        },
      },
    });
    vi.mocked(fairshareApi.catalog.facets).mockResolvedValue({
      levels: [],
      states: [],
      categories: [],
      countries: [
        { code: 'IN', name: 'India', regions: [] },
        { code: 'GB', name: 'United Kingdom (Browse-only pilot)', regions: [] },
      ],
      banks: [{ id: 'sbi', name: 'State Bank of India', type: 'PUBLIC', sourceUrl: 'https://www.financialservices.gov.in/public-sector-banks' }],
      needs: ['banking'],
    });
    vi.mocked(fairshareApi.catalog.list)
      .mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 20, pages: 1, verified: [], servedFrom: 'DATABASE_CACHE' })
      .mockResolvedValueOnce({
        items: [
          {
            id: 'uk_1',
            country: 'GB',
            name: 'Universal Credit',
            ministry: 'Department for Work and Pensions',
            level: 'CENTRAL',
            state: null,
            categories: ['employment'],
            description: 'UK browse-only guide',
            source: 'gov.uk',
            sourceTitle: 'GOV.UK Content API',
            sourceOrg: 'DWP',
            sourceUrl: 'https://www.gov.uk/universal-credit',
            sourcePublishedAt: '2026-11-01T00:00:00Z',
            discoveredAt: '2026-12-03T00:00:00Z',
            lastSeenAt: '2026-12-03T00:00:00Z',
            status: 'LISTED',
            application: { mode: 'OFFICIAL_INSTRUCTIONS', url: 'https://www.gov.uk/universal-credit', note: 'Official GOV.UK service page' },
            linkedSchemeId: null,
            eligibility: 'BROWSE_ONLY',
            eligibilityNote: 'Browse-only UK official guide.',
          },
        ],
        total: 1,
        page: 1,
        pageSize: 20,
        pages: 1,
        country: 'GB',
        browseOnly: true,
        verified: [],
        servedFrom: 'DATABASE_CACHE',
      })
      .mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        pageSize: 20,
        pages: 1,
        country: 'IN',
        browseOnly: false,
        verified: [],
        servedFrom: 'DATABASE_CACHE',
      });

    render(<LiveCatalogPanel lang="en" />);
    const countrySelect = await screen.findByLabelText('Country');
    fireEvent.change(countrySelect, { target: { value: 'GB' } });

    expect(await screen.findByText('Universal Credit')).toBeInTheDocument();
    expect(screen.getByText(/Browse-only GOV\.UK guide — eligibility assessment unavailable\./i)).toBeInTheDocument();
    expect(screen.getByText(/browse-only official pages/i)).toBeInTheDocument();
    expect(screen.queryByLabelText('Bank branch channel (general citation only)')).not.toBeInTheDocument();

    // Filter state persists and Clear filters restores India defaults cleanly
    expect(window.sessionStorage.getItem('fs-catalog-filters-v1')).toContain('"country":"GB"');
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => {
      expect((screen.getByLabelText('Country') as HTMLSelectElement).value).toBe('IN');
      expect(fairshareApi.catalog.list).toHaveBeenCalledTimes(3);
    });
  });

  it('hides Google sign-in when disabled and wires GIS callback + password sign-in when enabled', async () => {
    const mockGoogle = vi.mocked(fairshareApi.auth.googleConfig);
    mockGoogle.mockResolvedValueOnce({ enabled: false, clientId: null });
    const onGoogle = vi.fn().mockResolvedValue(undefined);
    const { unmount } = render(
      <SignInScreen
        lang="en"
        onChangeLang={vi.fn()}
        mode="api"
        onChangeMode={vi.fn()}
        onStartDemoSession={vi.fn()}
        onAttemptBackendSignIn={vi.fn()}
        onAttemptBackendRegister={vi.fn()}
        onAttemptGoogleSignIn={onGoogle}
        backendReachable={true}
        authError={null}
        isSubmitting={false}
      />
    );
    await waitFor(() => expect(mockGoogle).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/Or continue with Google/i)).not.toBeInTheDocument();
    unmount();

    mockGoogle.mockResolvedValueOnce({ enabled: true, clientId: 'test-client.apps.googleusercontent.com' });
    let capturedCb: ((r: { credential?: string }) => void) | null = null;
    window.google = {
      accounts: {
        id: {
          initialize: (opts) => {
            capturedCb = opts.callback;
          },
          renderButton: (el) => {
            el.innerHTML = '<button type="button">Google GIS Button</button>';
          },
        },
      },
    };
    render(
      <SignInScreen
        lang="en"
        onChangeLang={vi.fn()}
        mode="api"
        onChangeMode={vi.fn()}
        onStartDemoSession={vi.fn()}
        onAttemptBackendSignIn={vi.fn()}
        onAttemptBackendRegister={vi.fn()}
        onAttemptGoogleSignIn={onGoogle}
        backendReachable={true}
        authError={null}
        isSubmitting={false}
      />
    );
    expect(await screen.findByText(/Or continue with Google/i)).toBeInTheDocument();
    expect(await screen.findByText('Google GIS Button')).toBeInTheDocument();
    expect(screen.getByLabelText(/Email/i)).toBeInTheDocument();
    capturedCb!({ credential: 'fake-id-token' });
    expect(onGoogle).toHaveBeenCalledWith('fake-id-token');
    delete window.google;
  });
});
