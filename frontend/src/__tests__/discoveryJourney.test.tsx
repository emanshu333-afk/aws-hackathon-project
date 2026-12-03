import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DashboardView } from '../components/DashboardView';
import { DirectLookupView } from '../components/DirectLookupView';
import { DocumentPathView } from '../components/DocumentPathView';
import { DEMO_PROFILES } from '../data/fixtures';
import type { MetaResponse, SchemeListItem } from '../types/backend';
import type { EligibilityCondition, RecommendationsResponse, SchemeRecommendation } from '../types/yojana';

const TEST_META: MetaResponse = {
  languages: [
    { code: 'en', name: 'English' },
    { code: 'hi', name: 'Hindi' },
    { code: 'pa', name: 'Punjabi' },
  ],
  defaultLanguage: 'en',
  features: {},
  integrations: { ai: false },
  billing: { provider: 'sandbox', sandbox: true, currency: 'INR' },
  uploadMaxMb: 5,
  countries: [
    { code: 'IN', name: 'India', covered: true, default: true, states: { PB: 'Punjab', TN: 'Tamil Nadu' } },
  ],
  institutions: [
    { id: 'sbi', name: 'State Bank of India (SBI)', kind: 'PUBLIC_SECTOR_BANK' },
    { id: 'pnb', name: 'Punjab National Bank (PNB)', kind: 'PUBLIC_SECTOR_BANK' },
  ],
  states: { PB: 'Punjab', TN: 'Tamil Nadu' },
  fields: {},
};

const BASE_CONDITION: EligibilityCondition = {
  id: 'c1',
  label: { en: 'Age 18-70', hi: 'उम्र 18-70', pa: 'ਉਮਰ 18-70' },
  status: 'satisfied',
  citizenFactLabel: { en: 'Age', hi: 'उम्र', pa: 'ਉਮਰ' },
  citizenFactValue: { en: '30', hi: '30', pa: '30' },
  citizenFactProvenance: 'self_reported',
  backendRuleApplied: { en: 'Age between 18 and 70', hi: 'उम्र 18 से 70', pa: 'ਉਮਰ 18 ਤੋਂ 70' },
  officialQuote: 'Available to people in the age group of 18 to 70 years.',
  officialQuoteLanguage: 'en',
  issuingAuthority: { en: 'DFS', hi: 'DFS', pa: 'DFS' },
  sourceTitle: { en: 'PMSBY', hi: 'PMSBY', pa: 'PMSBY' },
  sourceUrl: 'https://pmjdy.gov.in',
  verifiedDate: '2026-11-29',
};

function makeScheme(overrides: Partial<SchemeRecommendation>): SchemeRecommendation {
  return {
    schemeId: 'pmsby',
    title: { en: 'Pradhan Mantri Suraksha Bima Yojana', hi: 'पीएमएसबीवाई', pa: 'ਪੀਐਮਐਸਬੀਵਾਈ' },
    ministryOrDepartment: { en: 'Department of Financial Services', hi: 'वित्तीय सेवा विभाग', pa: 'ਵਿੱਤੀ ਸੇਵਾਵਾਂ' },
    category: 'healthcare',
    eligible: true,
    recommendable: true,
    benefitSummary: { en: '₹2 lakh accident cover', hi: '₹2 लाख दुर्घटना बीमा', pa: '₹2 ਲੱਖ ਦੁਰਘਟਨਾ ਬੀਮਾ' },
    whyMatchedOneLine: { en: 'Accident cover through your bank savings account.', hi: 'बैंक बचत खाते से दुर्घटना बीमा।', pa: 'ਬੈਂਕ ਬਚਤ ਖਾਤੇ ਰਾਹੀਂ ਦੁਰਘਟਨਾ ਬੀਮਾ।' },
    exclusionSummary: undefined,
    windowStatus: 'unconfirmed',
    windowDetail: { en: 'Check official site', hi: 'आधिकारिक साइट देखें', pa: 'ਅਧਿਕਾਰਤ ਸਾਈਟ ਵੇਖੋ' },
    documentReadiness: 'all_ready',
    existingBenefitCompatibility: 'unconfirmed',
    compatibilityDetail: { en: 'No conflicts recorded', hi: 'कोई टकराव नहीं', pa: 'ਕੋਈ ਟਕਰਾਅ ਨਹੀਂ' },
    officialSourceTitle: { en: 'Official page', hi: 'आधिकारिक पेज', pa: 'ਅਧਿਕਾਰਤ ਪੰਨਾ' },
    officialSourceUrl: 'https://pmjdy.gov.in',
    applyDestinationName: { en: 'Bank branch', hi: 'बैंक शाखा', pa: 'ਬੈਂਕ ਸ਼ਾਖਾ' },
    applyDestinationUrl: 'https://pmjdy.gov.in',
    freshness: {
      lastVerifiedByReviewer: '2026-11-29',
      lastChecked: '2026-11-29',
      sourceChangeDetected: false,
      latestCheckUnavailable: false,
      reviewStatus: 'verified',
    },
    conditions: [BASE_CONDITION],
    documents: [],
    guideAnswers: [],
    ...overrides,
  };
}

const TEST_COVERAGE = {
  totalReviewedSchemes: 14,
  coveredCategories: [{ en: 'Health', hi: 'स्वास्थ्य', pa: 'ਸਿਹਤ' }],
  lastCatalogueAudit: '2026-11-29',
};

describe('Mobile-first discovery journey & requirements', () => {
  it('renders starting screen with needs, covered countries only, state, bank, Saathi input, and omits Worth checking now when empty', () => {
    const onSelectNeed = vi.fn();
    const onAskSaathiText = vi.fn();
    const onCheckUnsupportedCountry = vi.fn();

    render(
      <DashboardView
        lang="en"
        mode="api"
        authenticated={false}
        isDemoSession={false}
        profile={DEMO_PROFILES.meera_household}
        isTemporaryProfile={false}
        recommendations={{
          profileId: 'guest',
          evaluatedAt: '2026-12-03T00:00:00Z',
          coverage: TEST_COVERAGE,
          matches: [makeScheme({})],
          nonRecommendableSchemes: [],
        }}
        likedSchemeIds={new Set()}
        onToggleLikeScheme={vi.fn()}
        isLoading={false}
        apiError={null}
        hostelPromptDismissed={false}
        onRetryApi={vi.fn()}
        onSwitchToDemo={vi.fn()}
        onOpenScheme={vi.fn()}
        onOpenDocuments={vi.fn()}
        onOpenLookup={vi.fn()}
        onOpenScamDetector={vi.fn()}
        onOpenSaathi={vi.fn()}
        onEditProfile={vi.fn()}
        onAnswerHostel={vi.fn()}
        meta={TEST_META}
        selectedCountry="IN"
        onSelectNeed={onSelectNeed}
        onAskSaathiText={onAskSaathiText}
        onCheckUnsupportedCountry={onCheckUnsupportedCountry}
        worthCheckingNow={[]}
      />
    );

    expect(screen.getByText('What do you need help with?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Education' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Health' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Work' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Farming' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Family' })).toBeInTheDocument();
    expect(screen.queryByText('Worth checking now')).not.toBeInTheDocument();

    const countrySelect = screen.getByLabelText('Country') as HTMLSelectElement;
    expect(Array.from(countrySelect.options).map((o) => o.text)).toEqual(['India']);

    fireEvent.click(screen.getByRole('button', { name: 'Health' }));
    expect(onSelectNeed).toHaveBeenCalledWith('health');

    fireEvent.change(screen.getByLabelText('Ask Saathi a question'), {
      target: { value: 'Which scheme helps farmers?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ask Saathi' }));
    expect(onAskSaathiText).toHaveBeenCalledWith('Which scheme helps farmers?', expect.anything());
  });

  it('shows Worth checking now with exact backend reason and honest unsupported country message', () => {
    render(
      <DashboardView
        lang="en"
        mode="api"
        authenticated={false}
        isDemoSession={false}
        profile={DEMO_PROFILES.meera_household}
        isTemporaryProfile={false}
        recommendations={{
          profileId: 'guest',
          evaluatedAt: '2026-12-03T00:00:00Z',
          coverage: TEST_COVERAGE,
          matches: [makeScheme({})],
          nonRecommendableSchemes: [],
        }}
        likedSchemeIds={new Set()}
        onToggleLikeScheme={vi.fn()}
        isLoading={false}
        apiError={null}
        hostelPromptDismissed={false}
        onRetryApi={vi.fn()}
        onSwitchToDemo={vi.fn()}
        onOpenScheme={vi.fn()}
        onOpenDocuments={vi.fn()}
        onOpenLookup={vi.fn()}
        onOpenScamDetector={vi.fn()}
        onOpenSaathi={vi.fn()}
        onEditProfile={vi.fn()}
        onAnswerHostel={vi.fn()}
        meta={TEST_META}
        unsupportedCountry="Nepal"
        worthCheckingNow={[
          {
            id: 'pmsby',
            name: 'PMSBY',
            reason: 'Verified closing date: 2026-12-31',
            closingDate: '2026-12-31',
            sourceUrl: 'https://pmjdy.gov.in',
          },
        ]}
      />
    );

    expect(screen.getByText('Worth checking now')).toBeInTheDocument();
    expect(screen.getByText('Verified closing date: 2026-12-31')).toBeInTheDocument();
    expect(screen.getByText(/FairShare currently covers India only/i)).toBeInTheDocument();
  });

  it('groups Find schemes clearly, splits bank vs other help, and keeps national schemes visible alongside state schemes', () => {
    const recs: RecommendationsResponse = {
      profileId: 'u1',
      evaluatedAt: '2026-12-03T00:00:00Z',
      coverage: TEST_COVERAGE,
      matches: [
        makeScheme({ schemeId: 'pmsby', title: { en: 'PMSBY', hi: 'PMSBY', pa: 'PMSBY' } }),
      ],
      nonRecommendableSchemes: [
        makeScheme({
          schemeId: 'pb_state_scheme',
          title: { en: 'Punjab State Support', hi: 'Punjab State Support', pa: 'Punjab State Support' },
          eligible: false,
          conditions: [{ ...BASE_CONDITION, id: 'c_unknown', status: 'unconfirmed' }],
        }),
        makeScheme({
          schemeId: 'pmmy',
          title: { en: 'MUDRA Loan', hi: 'MUDRA Loan', pa: 'MUDRA Loan' },
          eligible: false,
          exclusionSummary: { en: 'Requires non-farm micro enterprise.', hi: 'गैर-कृषि उद्यम आवश्यक।', pa: 'ਗੈਰ-ਖੇਤੀ ਉੱਦਮ ਲੋੜੀਂਦਾ।' },
        }),
      ],
    };

    const backendSchemes: SchemeListItem[] = [
      {
        id: 'pmsby',
        name: 'PMSBY',
        description: 'Accident cover',
        level: 'CENTRAL',
        state: null,
        categories: ['insurance'],
        sourceUrl: 'https://pmjdy.gov.in',
        status: 'ACTIVE',
        deadline: null,
        bankEnrolled: true,
        verification: { reviewStatus: 'APPROVED', humanVerified: true, humanVerifiedAt: null, completeness: 'COMPLETE', knownGaps: [], sourceStatus: 'UNCHANGED', reviewRequired: false },
        applicationWindow: { status: 'UNKNOWN' },
        benefits: [],
      },
      {
        id: 'pb_state_scheme',
        name: 'Punjab State Support',
        description: 'State support',
        level: 'STATE',
        state: 'PB',
        categories: ['social_welfare'],
        sourceUrl: 'https://punjab.gov.in',
        status: 'ACTIVE',
        deadline: null,
        bankEnrolled: false,
        verification: { reviewStatus: 'APPROVED', humanVerified: true, humanVerifiedAt: null, completeness: 'COMPLETE', knownGaps: [], sourceStatus: 'UNCHANGED', reviewRequired: false },
        applicationWindow: { status: 'UNKNOWN' },
        benefits: [],
      },
      {
        id: 'pmmy',
        name: 'MUDRA Loan',
        description: 'Micro loan',
        level: 'CENTRAL',
        state: null,
        categories: ['entrepreneurship'],
        sourceUrl: 'https://mudra.org.in',
        status: 'ACTIVE',
        deadline: null,
        bankEnrolled: true,
        verification: { reviewStatus: 'APPROVED', humanVerified: true, humanVerifiedAt: null, completeness: 'COMPLETE', knownGaps: [], sourceStatus: 'UNCHANGED', reviewRequired: false },
        applicationWindow: { status: 'UNKNOWN' },
        benefits: [],
      },
    ];

    render(
      <DirectLookupView
        lang="en"
        mode="api"
        authenticated
        isDemoSession={false}
        recommendations={recs}
        backendSchemes={backendSchemes}
        catalogItems={[
          {
            id: 'cat_unverified_1',
            name: 'Unverified Register Scheme',
            ministry: 'Ministry of Social Justice',
            description: 'Unverified register entry',
            level: 'CENTRAL',
            state: null,
            categories: ['social_welfare'],
            source: 'data.gov.in',
            sourceOrg: 'Ministry of Social Justice',
            sourceTitle: 'National Register',
            sourceUrl: 'https://data.gov.in',
            sourcePublishedAt: null,
            discoveredAt: '2026-11-29T00:00:00Z',
            lastSeenAt: '2026-11-29T00:00:00Z',
            status: 'DISCOVERED',
            linkedSchemeId: null,
            eligibility: 'VERIFICATION_PENDING',
            eligibilityNote: 'Unverified',
            application: { mode: 'UNKNOWN', url: null, note: 'Check official register' },
          },
        ]}
        meta={TEST_META}
        selectedState="PB"
        selectedBank="sbi"
        needsInfoSchemeIds={new Set(['pb_state_scheme'])}
        onOpenScheme={vi.fn()}
      />
    );

    expect(screen.getByText(/Available through your bank/i)).toBeInTheDocument();
    expect(screen.getByText(/Other government help/i)).toBeInTheDocument();
    expect(screen.getByText(/One more answer needed/i)).toBeInTheDocument();
    expect(screen.getByText(/Listed, eligibility unverified/i)).toBeInTheDocument();
    expect(screen.getByText(/Doesn't match your answers/i)).toBeInTheDocument();
    expect(screen.getByText('PMSBY')).toBeInTheDocument();
    expect(screen.getByText('Punjab State Support')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Visit a bank branch' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Answer missing question' })).toBeInTheDocument();
  });

  it('shows Document requirements unverified on empty checklist', () => {
    render(
      <DocumentPathView
        lang="en"
        mode="api"
        authenticated={false}
        isDemoSession={false}
        allowUpload={false}
        documents={[]}
        profile={DEMO_PROFILES.meera_household}
        onToggleDocReady={vi.fn()}
        onConfirmExtractedValue={vi.fn()}
      />
    );

    expect(screen.getByText('Document requirements unverified')).toBeInTheDocument();
  });
});
