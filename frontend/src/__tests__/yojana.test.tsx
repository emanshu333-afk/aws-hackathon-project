import { describe, expect, it, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from '../App';
import { isApprovedGovUrl, sanitizeGovUrl } from '../utils/urlPolicy';

describe('urlPolicy', () => {
  it('accepts approved HTTPS gov.in and nic.in links', () => {
    expect(isApprovedGovUrl('https://scholarships.gov.in/')).toBe(true);
    expect(isApprovedGovUrl('https://www.education.gov.in/test')).toBe(true);
    expect(sanitizeGovUrl('https://services.india.gov.in/')).toBe(
      'https://services.india.gov.in/'
    );
  });

  it('rejects http, javascript:, and non-government domains', () => {
    expect(isApprovedGovUrl('http://scholarships.gov.in/')).toBe(false);
    expect(isApprovedGovUrl('javascript:alert(1)')).toBe(false);
    expect(isApprovedGovUrl('https://example.com/gov.in')).toBe(false);
    expect(sanitizeGovUrl('https://evil.com')).toBeNull();
  });
});

describe('Yojana Saathi citizen flows', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.location.hash = '';
  });

  it('keeps eligibility unchanged when toggling document readiness', async () => {
    render(<App />);

    const schemeButton = await screen.findByRole('button', {
      name: /PM-USP Central Sector Scheme of Scholarship/i,
    });
    expect(schemeButton).toBeInTheDocument();

    // Open document next step directly
    fireEvent.click(
      screen.getByRole('button', { name: /Next document: Family Income Certificate/i })
    );
    expect(screen.getByText(/Document Path Finder/i)).toBeInTheDocument();

    // Mark Income Certificate ready and return to matches
    const markButtons = screen.getAllByRole('button', { name: /Mark as ready/i });
    fireEvent.click(markButtons[0]);
    fireEvent.click(screen.getByRole('button', { name: /Back to matches/i }));

    // PM-USP CSSS remains matched
    expect(
      await screen.findByRole('button', {
        name: /PM-USP Central Sector Scheme of Scholarship/i,
      })
    ).toBeInTheDocument();
  });

  it('preserves verbatim English official quote when switching UI to Hindi', async () => {
    render(<App />);

    await screen.findByRole('button', {
      name: /PM-USP Central Sector Scheme of Scholarship/i,
    });
    fireEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));

    expect(
      await screen.findByRole('heading', { name: /मेरे लिए उपयुक्त योजनाएँ/i })
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', {
        name: /पीएम-उच्चतर शिक्षा प्रोत्साहन/i,
      })
    );

    expect(
      await screen.findByText(
        /above 80th percentile of successful candidates in the relevant stream/i
      )
    ).toBeInTheDocument();
  });

  it('isolates temporary profile exclusion check and restores Myself intact', async () => {
    render(<App />);

    await screen.findByRole('button', {
      name: /PM-USP Central Sector Scheme of Scholarship/i,
    });

    // Open Checking for dropdown menu trigger via keyboard (works consistently in jsdom and browsers)
    const checkingBtn = screen.getByRole('button', { name: /Checking for:/i });
    checkingBtn.focus();
    fireEvent.keyDown(checkingBtn, { key: 'Enter' });
    const someoneElseItem = await screen.findByText(/Check for someone else/i);
    fireEvent.click(someoneElseItem);

    // PM-USP CSSS disappears from My matches and exclusion explanation appears
    await waitFor(() => {
      expect(
        screen.queryByRole('button', {
          name: /PM-USP Central Sector Scheme of Scholarship/i,
        })
      ).not.toBeInTheDocument();
    });
    expect(
      screen.getByText(/Why a previously matched scheme disappeared/i)
    ).toBeInTheDocument();

    // Return to my profile restores Aarav's match
    fireEvent.click(
      screen.getAllByRole('button', { name: /Return to my profile/i })[0]
    );
    expect(
      await screen.findByRole('button', {
        name: /PM-USP Central Sector Scheme of Scholarship/i,
      })
    ).toBeInTheDocument();
  });

  it('shows empty matches state with catalogue coverage and preserves form inputs on language switch', async () => {
    render(<App />);

    await screen.findByRole('button', {
      name: /PM-USP Central Sector Scheme of Scholarship/i,
    });

    // Switch to Check for someone else and load Rohan empty-match scenario
    const checkingBtn = screen.getByRole('button', { name: /Checking for:/i });
    checkingBtn.focus();
    fireEvent.keyDown(checkingBtn, { key: 'Enter' });
    fireEvent.click(await screen.findByText(/Check for someone else/i));

    fireEvent.click(screen.getAllByRole('button', { name: /Edit profile/i })[0]);
    fireEvent.click(
      await screen.findByRole('button', { name: /Rohan Das/i })
    );

    // Switch language to Hindi and verify typed display name input is preserved
    fireEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));
    const nameInput = screen.getByLabelText(/प्रदर्शित नाम/i) as HTMLInputElement;
    expect(nameInput.value).toBe('Rohan Das');

    // Submit form -> Empty state in Hindi appears with reviewed catalogue note
    fireEvent.click(screen.getByRole('button', { name: /पात्रता जाँचें/i }));
    expect(
      await screen.findByText(/इस प्रोफ़ाइल के लिए हमारी समीक्षित सूची में कोई मिलान नहीं मिला/i)
    ).toBeInTheDocument();
  });
});
