import { describe, expect, it, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from '../App';
import { isApprovedGovUrl, sanitizeGovUrl } from '../utils/urlPolicy';

function openDropdownByName(nameRegex: RegExp) {
  const trigger = screen.getByRole('button', { name: nameRegex });
  trigger.focus();
  fireEvent.keyDown(trigger, { key: 'Enter' });
}

describe('urlPolicy', () => {
  it('accepts approved HTTPS gov.in and nic.in links', () => {
    expect(isApprovedGovUrl('https://scholarships.gov.in/')).toBe(true);
    expect(isApprovedGovUrl('https://pmayg.nic.in/')).toBe(true);
    expect(isApprovedGovUrl('https://pmkisan.gov.in/')).toBe(true);
    expect(isApprovedGovUrl('https://pmjay.gov.in/')).toBe(true);
    expect(isApprovedGovUrl('https://services.india.gov.in/')).toBe(true);
  });

  it('rejects http, javascript:, and non-government domains', () => {
    expect(isApprovedGovUrl('http://scholarships.gov.in/')).toBe(false);
    expect(isApprovedGovUrl('javascript:alert(1)')).toBe(false);
    expect(isApprovedGovUrl('https://example.com/gov.in')).toBe(false);
    expect(sanitizeGovUrl('https://evil.com')).toBeNull();
  });
});

describe('FairShare citizen flows', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('renders pure 3-zone shifting stage without lower clutter and supports left/right expansion shifts', async () => {
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: /Liked schemes/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /One document away/i })
    ).toBeInTheDocument();

    // Lower catalogue section is completely removed from Home
    expect(
      screen.queryByRole('heading', { name: /Government schemes for you/i })
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Deterministic Rules Ledger/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Scheme Stacking Matrix/i)).not.toBeInTheDocument();

    // Middle stage starts centered with all 4 curved tubes
    expect(screen.getByRole('button', { name: 'Scam scheme detector' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Eligibility' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Documents' }).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Explore schemes' })).toBeInTheDocument();

    const stageTrack = document.querySelector('[data-stage-position]') as HTMLElement;
    expect(stageTrack.dataset.stagePosition).toBe('center');

    // Clicking a Liked scheme expands rich details + Whole details button, shifts curves right, hides One document away
    const likedPane = screen.getByLabelText('Liked schemes');
    const oneDocPane = screen.getByLabelText('One document away');
    fireEvent.click(likedPane.querySelector('button.theater-card')!);
    expect(stageTrack.dataset.stagePosition).toBe('right');
    expect(oneDocPane).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('button', { name: /Whole details/i })).toBeInTheDocument();

    // Return back to center
    fireEvent.click(screen.getByRole('button', { name: /Back/i }));
    expect(stageTrack.dataset.stagePosition).toBe('center');

    // Clicking One document away tells about doc + schemes + advantages, shifts curves left, hides Liked schemes
    fireEvent.click(oneDocPane.querySelector('button.theater-card')!);
    expect(stageTrack.dataset.stagePosition).toBe('left');
    expect(likedPane).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText(/About this document/i)).toBeInTheDocument();
    expect(screen.getByText(/Schemes you can get/i)).toBeInTheDocument();
    await waitFor(() => {
      fireEvent.click(screen.getAllByRole('button', { name: /Back/i })[0]);
      expect(stageTrack.dataset.stagePosition).toBe('center');
    });
  });

  it('opens AI chatbot orb, Scam Scheme Detector tube, and Explore schemes category view', async () => {
    render(<App />);
    await screen.findByRole('button', { name: 'Scam scheme detector' });

    // Clicking the bottom AI circle opens the interactive Saathi chatbot
    const orbBtn = screen.getAllByRole('button', { name: /Ask Saathi AI/i })[0];
    fireEvent.click(orbBtn);
    expect(await screen.findByText(/Saathi Assistant/i)).toBeInTheDocument();
    const chatInput = screen.getByRole('textbox');
    fireEvent.change(chatInput, { target: { value: 'Where do I apply for PMAY-G housing?' } });
    fireEvent.submit(chatInput.closest('form')!);
    expect(await screen.findByText(/pmayg\.nic\.in/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close Saathi' }));

    // Clicking Scam scheme detector tube navigates directly to Scam Scheme Detector
    fireEvent.click(screen.getByRole('button', { name: 'Scam scheme detector' }));
    expect(
      await screen.findByRole('heading', { name: /Scam scheme detector/i })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Unverified \/ Potential Scam Link \(Blocked\)/i)
    ).toBeInTheDocument();

    // Return and click Explore schemes -> Find a scheme with domain filters
    fireEvent.click(screen.getByRole('button', { name: /Back to matches/i }));
    await screen.findByRole('button', { name: 'Explore schemes' });
    fireEvent.click(screen.getByRole('button', { name: 'Explore schemes' }));
    expect(
      await screen.findByRole('heading', { name: /Find a scheme/i })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Farming' }));
    expect(
      screen.getByRole('heading', { name: /Pradhan Mantri Kisan Samman Nidhi/i })
    ).toBeInTheDocument();
  });

  it('triggers fullscreen portal zoom takeover when clicking a curved tube with rendered dimensions', async () => {
    render(<App />);
    let docsTube: HTMLElement | undefined;
    await waitFor(() => {
      docsTube = screen
        .getAllByRole('button', { name: 'Documents' })
        .find((el) => el.classList.contains('arch-tube-btn'));
      expect(docsTube).toBeDefined();
    });

    const spy = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockReturnValue({
        left: 0,
        top: 70,
        width: 600,
        height: 720,
        right: 600,
        bottom: 790,
        x: 0,
        y: 70,
        toJSON: () => ({}),
      } as DOMRect);

    try {
      fireEvent.click(docsTube!);
      expect(
        document.querySelector('[data-portal-step="documents"][data-portal-phase="zooming"]')
      ).not.toBeNull();

      expect(
        await screen.findByRole('heading', { name: /My documents/i })
      ).toBeInTheDocument();

      await waitFor(() => {
        expect(document.querySelector('[data-portal-step]')).toBeNull();
      });
    } finally {
      spy.mockRestore();
    }
  });

  it('switches to student profile (Aarav) cleanly and keeps eligibility unchanged when toggling documents', async () => {
    render(<App />);

    await screen.findByRole('heading', { name: /Liked schemes/i });
    openDropdownByName(/Meera/i);
    fireEvent.click(await screen.findByText(/Switch to student demo \(Aarav\)/i));

    const likedPane = await screen.findByLabelText('Liked schemes');
    expect(
      (await screen.findAllByText(/College and university scholarship/i)).length
    ).toBeGreaterThan(0);

    fireEvent.click(likedPane.querySelector('button.theater-card')!);
    fireEvent.click(await screen.findByRole('button', { name: /Document checklist/i }));
    expect(screen.getByText(/1 of 3 ready/i)).toBeInTheDocument();

    const markButtons = screen.getAllByRole('button', { name: /Mark as ready/i });
    fireEvent.click(markButtons[0]);
    fireEvent.click(screen.getByRole('button', { name: /Back to matches/i }));

    expect(
      (await screen.findAllByText(/College and university scholarship/i)).length
    ).toBeGreaterThan(0);
  });

  it('supports Hindi and Punjabi while preserving verbatim English official quotes', async () => {
    render(<App />);

    await screen.findByRole('heading', { name: /Liked schemes/i });

    // Switch to Punjabi
    openDropdownByName(/^English$/i);
    fireEvent.click(await screen.findByText('ਪੰਜਾਬੀ'));
    expect(
      await screen.findByRole('heading', { name: /ਪਸੰਦੀਦਾ ਯੋਜਨਾਵਾਂ/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ਨਕਲੀ ਯੋਜਨਾ ਜਾਂਚ' })).toBeInTheDocument();

    // Switch to Hindi
    openDropdownByName(/^ਪੰਜਾਬੀ$/i);
    fireEvent.click(await screen.findByText('हिन्दी'));
    expect(
      await screen.findByRole('heading', { name: /पसंदीदा योजनाएँ/i })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'पात्रता' }));
    expect(
      await screen.findByText(/All houseless households and households living in zero/i)
    ).toBeInTheDocument();
  });

  it('isolates temporary profile exclusion check and restores Myself intact', async () => {
    render(<App />);

    await screen.findByRole('heading', { name: /Liked schemes/i });
    openDropdownByName(/Meera/i);
    fireEvent.click(await screen.findByText(/Check for someone else/i));

    expect(
      await screen.findByText(/Why a previously matched scheme disappeared/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /Return to me/i })[0]);
    expect(
      (await screen.findAllByText(/Rural housing assistance/i)).length
    ).toBeGreaterThan(0);
  });

  it('supports inline student hostel check, /design-lab, /review, and Settings scaling', async () => {
    render(<App />);

    await screen.findByRole('heading', { name: /Liked schemes/i });
    openDropdownByName(/Meera/i);
    fireEvent.click(await screen.findByText(/Switch to student demo \(Aarav\)/i));

    expect(
      await screen.findByText(/Do you live in a recognized college hostel\?/i)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(
      screen.queryByText(/Do you live in a recognized college hostel\?/i)
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Saved — checked for additional hostel allowance\./i)
    ).toBeInTheDocument();

    window.history.replaceState(null, '', '/#route=design-lab');
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(
      await screen.findByRole('heading', {
        name: /FairShare Visual System & Multi-Script Specimen/i,
      })
    ).toBeInTheDocument();

    window.history.replaceState(null, '', '/#route=review');
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(
      await screen.findByRole('heading', {
        name: /Human Rule Review Console/i,
      })
    ).toBeInTheDocument();

    openDropdownByName(/Aarav/i);
    fireEvent.click(await screen.findByText(/Settings/i));
    expect(screen.getByText(/About data & source policy/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'A++' }));
    expect(document.documentElement.dataset.textScale).toBe('xl');
  });

  it('opens evidence disclosure rows, benefit compatibility, live official check, and Saathi citations-or-silence', async () => {
    render(<App />);

    openDropdownByName(/Meera/i);
    fireEvent.click(await screen.findByText(/Switch to student demo \(Aarav\)/i));

    await screen.findAllByText(/College and university scholarship/i);
    fireEvent.click(screen.getByRole('button', { name: 'Eligibility' }));

    expect(
      await screen.findByRole('heading', {
        name: /Can I receive this alongside another benefit\?/i,
      })
    ).toBeInTheDocument();

    const incomeDisclosure = screen.getByRole('button', {
      name: /Annual family income up to ₹4\.5 lakh/i,
    });
    fireEvent.click(incomeDisclosure);
    expect(
      await screen.findByText(/Having gross parental\/family income up to Rs\. 4\.5 lakh per annum/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Check official page/i }));
    expect(
      await screen.findByText(/Official page matches verified record/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Ask about this scheme/i }));
    expect(await screen.findByText(/Saathi Assistant/i)).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: /Test unknown detail \(hostel mess fee\)/i })
    );
    expect(await screen.findByText(/Not found in official sources/i)).toBeInTheDocument();
  });
});
