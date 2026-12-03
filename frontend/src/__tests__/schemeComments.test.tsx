import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DirectLookupView } from '../components/DirectLookupView';
import { SchemeCommentsPanel } from '../components/SchemeCommentsPanel';
import { DEMO_PROFILES } from '../data/fixtures';
import { evaluateRecommendations } from '../services/yojanaApi';

describe('Scheme comments section and subpage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('adds a Comments button on schemes in Find schemes that opens the comments subpage', async () => {
    const profile = DEMO_PROFILES.meera_household;
    const recommendations = await evaluateRecommendations({
      mode: 'demo',
      profile,
      readyDocIds: new Set(),
      acknowledgedEvents: new Set(),
      birthdaySimulationActive: false,
    });
    const onOpenScheme = vi.fn();

    render(
      <DirectLookupView
        lang="en"
        mode="demo"
        recommendations={recommendations}
        onOpenScheme={onOpenScheme}
      />
    );

    const commentButtons = screen.getAllByRole('button', { name: /Comments/i });
    expect(commentButtons.length).toBeGreaterThan(0);

    fireEvent.click(commentButtons[0]);
    expect(onOpenScheme).toHaveBeenCalledWith(expect.any(String), 'comments');
  });

  it('loads other users comments from backend and posts new comments when connected', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/schemes/pmay_g/comments') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'OK',
            data: {
              items: [
                {
                  id: 'c-1',
                  schemeId: 'pmay_g',
                  authorName: 'Ramesh Kumar',
                  body: 'Submitted Aadhaar and bank passbook at the block office.',
                  createdAt: '2026-12-03T10:00:00.000Z',
                },
              ],
              total: 1,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/schemes/pmay_g/comments') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'Comment posted',
            data: {
              comment: {
                id: 'c-2',
                schemeId: 'pmay_g',
                authorName: 'Meera Devi',
                body: 'Got verification SMS in 5 days.',
                createdAt: '2026-12-03T11:00:00.000Z',
              },
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ success: false, message: 'Not found' }), { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <SchemeCommentsPanel
        schemeId="pmay_g"
        schemeName="Pradhan Mantri Awaas Yojana - Gramin (PMAY-G)"
        lang="en"
        mode="api"
        authenticated
        isDemoSession={false}
        currentUserName="Meera Devi"
      />
    );

    expect(await screen.findByText('Ramesh Kumar')).toBeInTheDocument();
    expect(screen.getByText('Submitted Aadhaar and bank passbook at the block office.')).toBeInTheDocument();
    expect(screen.getByText('Connected to backend')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Write a comment'), {
      target: { value: 'Got verification SMS in 5 days.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }));

    await waitFor(() => {
      expect(screen.getByText('Meera Devi')).toBeInTheDocument();
      expect(screen.getByText('Got verification SMS in 5 days.')).toBeInTheDocument();
    });
  });

  it('falls back to local offline notes when backend is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    render(
      <SchemeCommentsPanel
        schemeId="pmay_g"
        schemeName="Pradhan Mantri Awaas Yojana - Gramin (PMAY-G)"
        lang="en"
        mode="demo"
        authenticated={false}
        isDemoSession
        currentUserName="Meera"
      />
    );

    expect(await screen.findByText('Offline local notes')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Write a comment'), {
      target: { value: 'Keep ration card copy ready.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }));

    expect(await screen.findByText('Keep ration card copy ready.')).toBeInTheDocument();
  });
});
