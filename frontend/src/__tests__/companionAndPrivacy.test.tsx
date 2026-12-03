import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SaathiCompanion } from '../components/SaathiCompanion';
import { DocumentUploadPanel } from '../components/DocumentUploadPanel';
import { fairshareApi } from '../lib/fairshareApi';

describe('SaathiCompanion & contextual tips', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('shows first-visit greeting, dismisses to contextual location tip, and respects Disable tips', () => {
    const onOpenSaathi = vi.fn();
    render(
      <SaathiCompanion
        lang="en"
        activeRoute="matches"
        hasActiveScheme={false}
        selectedState=""
        hasUnconfirmedCondition={false}
        onOpenSaathi={onOpenSaathi}
      />
    );

    expect(
      screen.getByText('Hi, I am Saathi. What help are you looking for?')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss tip' }));
    expect(
      screen.getByText('Choose your location to see relevant support')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Disable tips' }));
    expect(
      screen.queryByText('Choose your location to see relevant support')
    ).not.toBeInTheDocument();
    expect(window.localStorage.getItem('fairshare_tips_disabled')).toBe('1');
  });

  it('hides during document review so it never distracts', () => {
    window.sessionStorage.setItem('fairshare_saathi_greeted', '1');
    const { container } = render(
      <SaathiCompanion
        lang="en"
        activeRoute="documents"
        hasActiveScheme={false}
        selectedState=""
        hasUnconfirmedCondition={true}
        onOpenSaathi={vi.fn()}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('shows one-more-answer and official-source tips based on UI state', () => {
    window.sessionStorage.setItem('fairshare_saathi_greeted', '1');
    const { rerender } = render(
      <SaathiCompanion
        lang="en"
        activeRoute="matches"
        hasActiveScheme={false}
        selectedState="PB"
        hasUnconfirmedCondition={true}
        onOpenSaathi={vi.fn()}
      />
    );
    expect(
      screen.getByText('One more answer can help us check this scheme')
    ).toBeInTheDocument();

    rerender(
      <SaathiCompanion
        lang="en"
        activeRoute="lookup"
        hasActiveScheme={true}
        selectedState="PB"
        hasUnconfirmedCondition={false}
        onOpenSaathi={vi.fn()}
      />
    );
    expect(screen.getByText('Review the official source here')).toBeInTheDocument();
  });
});

describe('DocumentUploadPanel privacy & replacement flow', () => {
  it('omits external AI reading option, sends consentToAi=false, and keeps previous proof on rejected replacement', async () => {
    const listSpy = vi.spyOn(fairshareApi.me.documents, 'list').mockResolvedValue({
      catalog: [{ id: 'income_certificate', name: 'Income Certificate' }],
      held: [],
      uploaded: [
        {
          docType: 'income_certificate',
          source: 'UPLOAD_VERIFIED',
          expiresOn: '2027-03-31',
          expired: false,
          createdAt: '2026-10-01T00:00:00Z',
        },
      ],
    });
    const uploadSpy = vi.spyOn(fairshareApi.me.documents, 'upload').mockResolvedValue({
      extractionId: 'ext-rej-1',
      verificationStatus: 'REJECTED',
      reuploadRequired: true,
      verificationReason: 'Scanned image cannot be confirmed locally.',
    });
    const discardSpy = vi.spyOn(fairshareApi.me.documents, 'discardExtraction').mockResolvedValue({});

    render(<DocumentUploadPanel uploadMaxMb={5} />);

    expect(
      await screen.findByText(/Content matched · Not govt verified/i)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Allow optional Gemini AI reading/i)
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Documents are read locally/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: /store|retain|save/i }));
    const input = screen.getByLabelText('Upload Income Certificate');
    const file = new File(['scan'], 'scan.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledWith(file, {
        consentToAi: false,
        docType: 'income_certificate',
      });
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Scanned image cannot be confirmed locally.'
    );
    expect(discardSpy).toHaveBeenCalledWith('ext-rej-1');

    listSpy.mockRestore();
    uploadSpy.mockRestore();
    discardSpy.mockRestore();
  });
});
