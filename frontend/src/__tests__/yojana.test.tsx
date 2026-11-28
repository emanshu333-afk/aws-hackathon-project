import { describe, expect, it, beforeEach } from 'vitest';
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

describe('FairShare citizen flows', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('keeps eligibility unchanged when toggling document readiness', async () => {
    render(<App />);

    const schemeButton = await screen.findByRole('button', {
      name: /PM-USP Central Sector Scheme of Scholarship/i,
    });
    expect(schemeButton).toBeInTheDocument();

    // Open Your next step -> See how to get it
    fireEvent.click(screen.getByRole('button', { name: /See how to get it/i }));
    expect(screen.getByText(/Document Path Finder/i)).toBeInTheDocument();

    const markButtons = screen.getAllByRole('button', { name: /Mark as ready/i });
    fireEvent.click(markButtons[0]);
    fireEvent.click(screen.getByRole('button', { name: /Back to matches/i }));

    expect(
      await screen.findByRole('button', {
        name: /PM-USP Central Sector Scheme of Scholarship/i,
      })
    ).toBeInTheDocument();
  });

  it('supports Hindi and Punjabi while preserving verbatim English official quotes', async () => {
    render(<App />);

    await screen.findByRole('button', {
      name: /PM-USP Central Sector Scheme of Scholarship/i,
    });

    // Switch to Punjabi via Language menu
    openDropdownByName(/^English$/i);
    fireEvent.click(await screen.findByText('ਪੰਜਾਬੀ'));
    expect(
      await screen.findByRole('heading', { name: /ਤੁਹਾਡੇ ਮੇਲ/i })
    ).toBeInTheDocument();

    // Switch to Hindi via Language menu
    openDropdownByName(/^ਪੰਜਾਬੀ$/i);
    fireEvent.click(await screen.findByText('हिन्दी'));
    expect(
      await screen.findByRole('heading', { name: /आपके मिलान/i })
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

    openDropdownByName(/Aarav/i);
    fireEvent.click(await screen.findByText(/Check for someone else/i));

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

    fireEvent.click(screen.getByRole('button', { name: /Return to me/i }));
    expect(
      await screen.findByRole('button', {
        name: /PM-USP Central Sector Scheme of Scholarship/i,
      })
    ).toBeInTheDocument();
  });

  it('supports inline hostel answer, /design-lab, /review, and Settings scaling', async () => {
    render(<App />);

    await screen.findByRole('button', {
      name: /PM-USP Central Sector Scheme of Scholarship/i,
    });

    // Inline hostel question sits after results and hides once answered
    expect(
      screen.getByText(/Do you live in a recognized college hostel\?/i)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(
      screen.queryByText(/Do you live in a recognized college hostel\?/i)
    ).not.toBeInTheDocument();

    // Navigate via profile menu to Design Lab, Rule Review, Settings
    openDropdownByName(/Aarav/i);
    fireEvent.click(await screen.findByText(/Design Lab/i));
    expect(
      await screen.findByRole('heading', {
        name: /FairShare Visual System & Multi-Script Specimen/i,
      })
    ).toBeInTheDocument();

    openDropdownByName(/Aarav/i);
    fireEvent.click(await screen.findByText(/Rule Review/i));
    expect(
      await screen.findByRole('heading', {
        name: /Human Rule Review Console/i,
      })
    ).toBeInTheDocument();

    openDropdownByName(/Aarav/i);
    fireEvent.click(await screen.findByText(/Settings/i));
    fireEvent.click(screen.getByRole('button', { name: 'A++' }));
    expect(document.documentElement.dataset.textScale).toBe('xl');
  });
});
