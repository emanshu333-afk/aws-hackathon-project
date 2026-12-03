import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  HelpCircle,
  RefreshCw,
  Scale,
  ShieldAlert,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {
  describeApiError,
  fairshareApi,
  formatBenefitRange,
  inrFormat,
  windowStatusLabel,
} from '../lib/fairshareApi';
import type {
  BillingStatusResponse,
  CompatibilityResponse,
  ConflictsResponse,
  PortfolioCompareResponse,
  PortfolioEntry,
  PortfolioResponse,
  PortfolioSwitchOption,
} from '../types/backend';
import type { DataMode, Language } from '../types/yojana';
import { sanitizeGovUrl } from '../utils/urlPolicy';
import type { EvidenceTab } from './EvidenceSheet';

/** Rule outcomes that mean the person qualifies (backend insights.classify). Everything else is hidden here. */
const ELIGIBLE_STATUS: Record<string, { label: string; tone: string }> = {
  ELIGIBLE_CONFIRMED: { label: 'Eligible', tone: '' },
  ELIGIBLE_TO_CONFIRM: { label: 'Eligible, confirm with office', tone: 'row-status--confirm' },
  WINDOW_CLOSED: { label: 'Eligible, applications closed', tone: 'row-status--confirm' },
  STALE_REVIEW: { label: 'Eligible, source being rechecked', tone: 'row-status--confirm' },
};

const BENEFIT_KIND_LABEL: Record<string, string> = {
  RECURRING_CASH: "Regular payment",
  ONE_TIME_CASH: "One-time payment",
  INSURANCE_COVER: "Insurance cover",
  LOAN: "Loan",
  IN_KIND: "Given in kind",
  SUBSIDY: "Subsidy",
  FUTURE_PENSION: "Pension later",
  FINANCIAL_ACCESS: "Bank account access",
};

const PRE_EXISTING_OPTIONS: Array<{ id: string; label: string; schemeId?: string }> = [
  { id: 'pm_kisan', label: 'PM-KISAN' },
  { id: 'pmjdy_account', label: 'Jan Dhan Account (PMJDY)', schemeId: 'pmjdy' },
  { id: 'pmsby', label: 'PMSBY Accident Insurance', schemeId: 'pmsby' },
  { id: 'pmjjby', label: 'PMJJBY Life Insurance', schemeId: 'pmjjby' },
  { id: 'apy', label: 'Atal Pension Yojana (APY)', schemeId: 'apy' },
  { id: 'pmuy_connection', label: 'Ujjwala LPG Connection (PMUY)', schemeId: 'pmuy' },
  { id: 'pmjay_card', label: 'Ayushman Bharat / PM-JAY Card' },
  { id: 'eshram_card', label: 'e-Shram Card' },
  { id: 'mgnrega_job_card', label: 'MGNREGA Job Card' },
];

interface PortfolioViewProps {
  lang: Language;
  mode: DataMode;
  authenticated: boolean;
  isDemoSession: boolean;
  initialExistingBenefits?: string[];
  onUpdateExistingBenefits?: (next: string[]) => Promise<void> | void;
  onBack: () => void;
  onOpenScheme: (schemeId: string, tab?: EvidenceTab) => void;
  onOpenPricing: () => void;
  onRequireSignIn: () => void;
}

const DEMO_PORTFOLIO_PREVIEW: {
  portfolio: PortfolioResponse;
  conflicts: ConflictsResponse;
  compatibility: CompatibilityResponse;
} = {
  portfolio: {
    entries: [
      {
        schemeId: 'pmmy',
        name: 'Pradhan Mantri MUDRA Yojana (PMMY)',
        categories: ['entrepreneurship', 'loan'],
        participation: 'ENROLLED',
        eligibility: 'ELIGIBLE_CONFIRMED',
        benefitStatus: 'USER_REPORTED_HELD',
        benefit: {
          kind: 'LOAN',
          monetary: false,
          summable: false,
          note: 'Loan (repayable; not cash income)',
          text: 'Collateral-free business loans up to ₹10 lakh (Shishu/Kishor/Tarun)',
        },
        nextActions: [{ type: 'KEEP_RECORDS', text: 'Keep your loan repayment records.' }],
      },
      {
        schemeId: 'pm_vishwakarma',
        name: 'PM Vishwakarma',
        categories: ['entrepreneurship', 'employment'],
        participation: 'NOT_TRACKED',
        eligibility: 'ELIGIBLE_CONFIRMED',
        benefitStatus: 'BLOCKED_BY_EXISTING_ENROLMENT',
        benefit: {
          kind: 'LOAN',
          monetary: false,
          summable: false,
          note: 'Skill stipend, toolkit & collateral-free credit support',
          text: 'Toolkit incentive up to ₹15,000 + ₹500/day training stipend + ₹1L/₹2L credit at 5%',
        },
        blockedBy: [
          {
            schemeId: 'pm_vishwakarma',
            schemeName: 'PM Vishwakarma',
            status: 'POTENTIAL_CONFLICT',
            causedBy: { schemeId: 'pmmy', holder: 'SELF' },
            restriction: {
              ruleId: 'vish-no-mudra',
              label: 'Should not have availed MUDRA/SVANidhi loan in last 5 years unless repaid',
              citation: {
                url: 'https://pmvishwakarma.gov.in/',
                quote: 'Beneficiary should not have availed loans under similar credit-based schemes in the past 5 years unless repaid.',
              },
            },
            explanation: 'Holding an active MUDRA loan blocks PM Vishwakarma unless fully repaid.',
            withdrawalAdvice: 'Do not leave or cancel an existing scheme without asking the implementing office first.',
          },
        ],
        nextActions: [{ type: 'CLARIFY', text: 'Repaying MUDRA loan clears this blocker.' }],
      },
      {
        schemeId: 'ignoaps',
        name: 'Indira Gandhi National Old Age Pension (IGNOAPS)',
        categories: ['pension'],
        participation: 'ENROLLED',
        eligibility: 'ELIGIBLE_CONFIRMED',
        benefitStatus: 'USER_REPORTED_APPROVED',
        benefit: {
          kind: 'RECURRING_CASH',
          monetary: true,
          summable: true,
          note: 'Central pension (monthly)',
          text: '₹200 per month (age 60–79) / ₹500 per month (80+)',
          monthlyInr: 200,
          annualInr: 2400,
        },
        nextActions: [{ type: 'KEEP_RECORDS', text: 'Reported active pension.' }],
      },
      {
        schemeId: 'pb_old_age_pension',
        name: 'Punjab Old Age Pension (Sample State Tier)',
        categories: ['pension'],
        participation: 'NOT_TRACKED',
        eligibility: 'ELIGIBLE_TO_CONFIRM',
        benefitStatus: 'POTENTIAL_TO_CONFIRM',
        benefit: {
          kind: 'RECURRING_CASH',
          monetary: true,
          summable: true,
          note: 'State pension (monthly)',
          text: '₹1,500 per month state assistance (verify combinability with office)',
          monthlyInr: 1500,
          annualInr: 18000,
        },
        nextActions: [{ type: 'CONFIRM_CONDITIONS', text: 'Confirm state residence & combinability rules.' }],
      },
      {
        schemeId: 'pmsby',
        name: 'Pradhan Mantri Suraksha Bima Yojana (PMSBY)',
        categories: ['insurance'],
        participation: 'NOT_TRACKED',
        eligibility: 'ELIGIBLE_CONFIRMED',
        benefitStatus: 'POTENTIAL',
        benefit: {
          kind: 'INSURANCE_COVER',
          monetary: false,
          summable: false,
          note: 'Accidental death & disability insurance cover',
          text: '₹2 lakh accidental death/total disability cover (₹20/year premium)',
        },
        nextActions: [{ type: 'APPLY', text: 'Enrol through your savings bank account.' }],
      },
    ],
    recommendation: {
      selected: ['pb_old_age_pension', 'pmsby'],
      excluded: [
        {
          schemeId: 'pm_vishwakarma',
          reason: 'CONFLICTS_WITH_EXISTING_ENROLMENT',
        },
      ],
      switchOptions: [
        {
          type: 'DROP_CURRENT_FOR_CANDIDATE',
          dropScheme: {
            schemeId: 'ignoaps',
            name: 'Indira Gandhi National Old Age Pension (IGNOAPS)',
            participation: 'ENROLLED',
            benefitKind: 'RECURRING_CASH',
            annualCashInr: 2400,
            benefitText: '₹200/month (₹2,400/year)',
          },
          unlockScheme: {
            schemeId: 'pb_old_age_pension',
            name: 'Punjab Old Age Pension (Sample State Tier)',
            eligibility: 'ELIGIBLE_TO_CONFIRM',
            benefitKind: 'RECURRING_CASH',
            annualCashInr: 18000,
            benefitText: '₹1,500/month (₹18,000/year)',
          },
          netAnnualCashDeltaInr: 15600,
          verdict: 'GAIN',
          reason: 'If state rules do not allow receiving both pensions together, switching to the higher-tier state pension yields +₹15,600/year more.',
          caution: 'Hypothetical comparison only. Confirm combinability with the pension office before withdrawing.',
        },
        {
          type: 'DROP_CURRENT_FOR_CANDIDATE',
          dropScheme: {
            schemeId: 'pmmy',
            name: 'Pradhan Mantri MUDRA Yojana (PMMY)',
            participation: 'ENROLLED',
            benefitKind: 'LOAN',
            annualCashInr: null,
            benefitText: 'Collateral-free business loan up to ₹10 lakh',
          },
          unlockScheme: {
            schemeId: 'pm_vishwakarma',
            name: 'PM Vishwakarma',
            eligibility: 'ELIGIBLE_CONFIRMED',
            benefitKind: 'LOAN',
            annualCashInr: null,
            benefitText: '₹15,000 toolkit + ₹500/day stipend + credit support',
          },
          netAnnualCashDeltaInr: null,
          verdict: 'TRADE_OFF',
          reason: 'Active MUDRA loan restricts PM Vishwakarma until fully repaid.',
          caution: 'Keep MUDRA if you need higher loan capacity; repaying it unlocks PM Vishwakarma.',
        },
      ],
      method: 'EXACT_BRANCH_AND_BOUND',
      objective: 'Maximise confirmed-eligible schemes and annual cash benefit subject to documented conflicts.',
    },
    totals: {
      userReported: {
        recurringCashPerYear: { minInr: 2400, maxInr: 2400, certain: true },
        oneTimeCash: { minInr: 0, maxInr: 0, certain: true },
        includedSchemes: ['ignoaps'],
        overlapGroups: [],
        notAddedToTotals: [{ schemeId: 'pmmy', kind: 'LOAN', reason: 'Loan is not cash income' }],
      },
      potentialConfirmed: {
        recurringCashPerYear: { minInr: 0, maxInr: 0, certain: true },
        oneTimeCash: { minInr: 0, maxInr: 0, certain: true },
        includedSchemes: [],
        overlapGroups: [],
        notAddedToTotals: [{ schemeId: 'pmsby', kind: 'INSURANCE_COVER', reason: 'Paid only on insured event' }],
      },
      potentialToConfirm: {
        recurringCashPerYear: { minInr: 18000, maxInr: 18000, certain: true },
        oneTimeCash: { minInr: 0, maxInr: 0, certain: true },
        includedSchemes: ['pb_old_age_pension'],
        overlapGroups: [],
        notAddedToTotals: [],
      },
      note: 'Demo portfolio preview using official scheme rates. Groups are never added together.',
    },
    conflicts: {
      enrolments: [{ schemeId: 'pmmy', status: 'ENROLLED' }, { schemeId: 'ignoaps', status: 'ENROLLED' }],
      enrolmentConflicts: [
        {
          schemeId: 'pm_vishwakarma',
          schemeName: 'PM Vishwakarma',
          status: 'POTENTIAL_CONFLICT',
          causedBy: { schemeId: 'pmmy', holder: 'SELF' },
          restriction: {
            ruleId: 'vish-no-mudra',
            label: 'No MUDRA/SVANidhi loan in last 5 years unless repaid',
            citation: { url: 'https://pmvishwakarma.gov.in/', quote: 'Beneficiary should not have availed loans under similar credit-based schemes in the past 5 years unless repaid.' },
          },
          explanation: 'An active MUDRA loan blocks PM Vishwakarma until repaid.',
          withdrawalAdvice: 'Do not leave or cancel an existing scheme without asking the implementing office first.',
        },
      ],
      pairwise: [
        { schemes: ['pmmy', 'pm_vishwakarma'], status: 'CONFIRMED_CONFLICT', reason: 'PM Vishwakarma restricts recent MUDRA borrowers unless repaid.' },
        { schemes: ['ignoaps', 'pb_old_age_pension'], status: 'CONDITIONAL', reason: 'Similar pension category — verify state combinability rule.' },
        { schemes: ['ignoaps', 'pmsby'], status: 'COMPATIBLE', reason: 'Insurance and pension benefits can be held together.' },
      ],
      summary: { confirmedConflicts: 1, potentialConflicts: 1, conditionalPairs: 1, documentedCompatiblePairs: 1, unknownPairs: 0 },
    },
    disclaimer: 'Demo preview based on official rates. Sign in to compute your live personal portfolio.',
  },
  conflicts: {
    enrolments: [{ schemeId: 'pmmy', status: 'ENROLLED' }, { schemeId: 'ignoaps', status: 'ENROLLED' }],
    enrolmentConflicts: [
      {
        schemeId: 'pm_vishwakarma',
        schemeName: 'PM Vishwakarma',
        status: 'POTENTIAL_CONFLICT',
        causedBy: { schemeId: 'pmmy', holder: 'SELF' },
        restriction: {
          ruleId: 'vish-no-mudra',
          label: 'No MUDRA/SVANidhi loan in last 5 years unless repaid',
          citation: { url: 'https://pmvishwakarma.gov.in/', quote: 'Beneficiary should not have availed loans under similar credit-based schemes in the past 5 years unless repaid.' },
        },
        explanation: 'An active MUDRA loan blocks PM Vishwakarma until repaid.',
        withdrawalAdvice: 'Do not leave or cancel an existing scheme without asking the implementing office first.',
      },
    ],
    pairwise: [
      { schemes: ['pmmy', 'pm_vishwakarma'], status: 'CONFIRMED_CONFLICT', reason: 'PM Vishwakarma restricts recent MUDRA borrowers unless repaid.' },
      { schemes: ['ignoaps', 'pb_old_age_pension'], status: 'CONDITIONAL', reason: 'Similar pension category — verify state combinability rule.' },
      { schemes: ['ignoaps', 'pmsby'], status: 'COMPATIBLE', reason: 'Insurance and pension benefits can be held together.' },
    ],
    summary: { confirmedConflicts: 1, potentialConflicts: 1, conditionalPairs: 1, documentedCompatiblePairs: 1, unknownPairs: 0 },
  },
  compatibility: {
    pairs: [
      { schemes: ['pmmy', 'pm_vishwakarma'], status: 'CONFIRMED_CONFLICT', reason: 'PM Vishwakarma restricts recent MUDRA borrowers unless repaid.' },
      { schemes: ['ignoaps', 'pb_old_age_pension'], status: 'CONDITIONAL', reason: 'Similar pension category — verify state combinability rule.' },
      { schemes: ['ignoaps', 'pmsby'], status: 'COMPATIBLE', reason: 'Insurance and pension benefits can be held together.' },
    ],
  },
};

function shortSchemeLabel(name: string, id: string): string {
  const abbr = /\(([^)]+)\)/.exec(name)?.[1];
  if (abbr && abbr.length <= 14) return abbr;
  return name.length <= 16 ? name : id.toUpperCase().slice(0, 14);
}

function buildDemoComparison(
  compareIds: string[],
  entries: PortfolioEntry[],
  pairs: CompatibilityResponse['pairs'],
  existingBenefits: string[],
): PortfolioCompareResponse {
  const picked = compareIds
    .map((id) => entries.find((e) => e.schemeId === id))
    .filter((e): e is PortfolioEntry => Boolean(e));
  const blockedIds = new Set(
    picked.filter((e) => e.benefitStatus === 'BLOCKED_BY_EXISTING_ENROLMENT').map((e) => e.schemeId),
  );
  const relevantPairs = pairs.filter(
    (p) => picked.some((a) => p.schemes.includes(a.schemeId)) && picked.filter((a) => p.schemes.includes(a.schemeId)).length >= 2,
  );
  const hasConflict = relevantPairs.some((p) => p.status === 'CONFIRMED_CONFLICT' || p.status === 'CONDITIONAL');
  const viable = picked.filter((e) => e.eligibility !== 'NOT_ELIGIBLE' && !blockedIds.has(e.schemeId));

  let verdict: PortfolioCompareResponse['verdict'] = 'GO_FOR_ALL';
  let recommended = viable.map((e) => e.schemeId);

  if (viable.length === 0) {
    verdict = 'GO_FOR_NEITHER';
    recommended = [];
  } else if (hasConflict || picked.length > viable.length) {
    const sorted = [...viable].sort((a, b) => (b.benefit.annualInr ?? 0) - (a.benefit.annualInr ?? 0));
    recommended = sorted[0] ? [sorted[0].schemeId] : [];
    verdict = recommended.length === 1 ? 'GO_FOR_ONE' : 'GO_FOR_NEITHER';
  }

  const recEntries = picked.filter((e) => recommended.includes(e.schemeId));
  const headline =
    verdict === 'GO_FOR_ONE' && recEntries[0]
      ? `Go for ${recEntries[0].name}`
      : verdict === 'GO_FOR_ALL'
        ? `You can go for all ${recEntries.length} schemes`
        : 'Go for neither right now';
  const summary =
    verdict === 'GO_FOR_ONE' && recEntries[0]
      ? `Between your selected schemes, ${recEntries[0].name} gives the best conflict-free outcome given your current profile${existingBenefits.length ? ` and ${existingBenefits.length} pre-existing benefit(s)` : ''}.`
      : verdict === 'GO_FOR_ALL'
        ? 'No documented conflicts were found between these selected schemes in preview rules.'
        : 'None of these selected schemes can be safely taken together right now due to eligibility or pre-existing enrolment conflicts.';

  return {
    verdict,
    recommendedSchemeIds: recommended,
    headline,
    summary,
    bullets: picked.map((e) =>
      recommended.includes(e.schemeId)
        ? `${e.name}: Recommended (${e.benefit.text || e.benefit.kind}).`
        : `${e.name}: Skip or hold — ${blockedIds.has(e.schemeId) ? 'blocked by existing enrolment' : 'conflicts with higher-priority option'}.`,
    ),
    reasonsByScheme: picked.map((e) => ({
      schemeId: e.schemeId,
      stance: recommended.includes(e.schemeId) ? 'RECOMMENDED' : 'AVOID_OR_WAIT',
      reason: recommended.includes(e.schemeId)
        ? `Best option (${e.benefit.text || e.benefit.kind})`
        : blockedIds.has(e.schemeId)
          ? 'Blocked by existing enrolment'
          : 'Excluded in head-to-head comparison',
    })),
    citations: picked
      .map((e, i) => (e.benefit.citation ? { n: i + 1, url: e.benefit.citation.url, quote: e.benefit.citation.quote } : null))
      .filter((c): c is { n: number; url: string; quote: string } => Boolean(c)),
    pairs: relevantPairs,
    items: [],
    mode: 'verified_template',
    grounded: false,
  };
}

export function PortfolioView({
  lang: _lang,
  mode,
  authenticated,
  isDemoSession,
  initialExistingBenefits = [],
  onUpdateExistingBenefits,
  onBack,
  onOpenScheme,
  onOpenPricing,
  onRequireSignIn,
}: PortfolioViewProps) {
  void onOpenPricing; // plans are not shown yet
  const [portfolio, setPortfolio] = useState<PortfolioResponse | null>(null);
  const [conflicts, setConflicts] = useState<ConflictsResponse | null>(null);
  const [compatibility, setCompatibility] = useState<CompatibilityResponse | null>(null);
  const [billing, setBilling] = useState<BillingStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<'portfolio' | 'conflicts'>('portfolio');
  const [simulatedDrops, setSimulatedDrops] = useState<string[]>([]);
  const [existingBenefits, setExistingBenefits] = useState<string[]>(initialExistingBenefits);
  const [savingExisting, setSavingExisting] = useState(false);
  const [existingNotice, setExistingNotice] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareBusy, setCompareBusy] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [compareResult, setCompareResult] = useState<PortfolioCompareResponse | null>(null);

  const isLiveCitizen = mode === 'api' && authenticated && !isDemoSession;
  const isDemoPreview = mode === 'demo' || (isDemoSession && !authenticated);

  const loadData = useCallback(async () => {
    if (!isLiveCitizen) return;
    setLoading(true);
    setError(null);
    try {
      const [pf, cf, comp, bil] = await Promise.all([
        fairshareApi.me.portfolio(),
        fairshareApi.me.conflicts(),
        fairshareApi.me.compatibility().catch(() => null),
        fairshareApi.me.billing.status().catch(() => null),
      ]);
      setPortfolio(pf);
      setConflicts(cf);
      setCompatibility(comp);
      setBilling(bil);
    } catch (err) {
      setError(describeApiError(err).text);
    } finally {
      setLoading(false);
    }
  }, [isLiveCitizen]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleDownloadReport = async () => {
    setReportBusy(true);
    setReportNotice(null);
    try {
      const blob = await fairshareApi.me.downloadPortfolioReport();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'fairshare-benefit-report.md';
      a.click();
      URL.revokeObjectURL(url);
      setReportNotice('Downloaded fairshare-benefit-report.md');
    } catch (err) {
      const desc = describeApiError(err);
      setReportNotice(
        desc.upgrade
          ? `${desc.text} Your eligibility, conflicts, and next actions remain free.`
          : desc.text
      );
    } finally {
      setReportBusy(false);
    }
  };

  const activePortfolio = isLiveCitizen ? portfolio : isDemoPreview ? DEMO_PORTFOLIO_PREVIEW.portfolio : null;
  const activeConflicts = isLiveCitizen ? (conflicts ?? portfolio?.conflicts ?? null) : isDemoPreview ? DEMO_PORTFOLIO_PREVIEW.conflicts : null;
  const activeCompatibility = isLiveCitizen ? compatibility : isDemoPreview ? DEMO_PORTFOLIO_PREVIEW.compatibility : null;

  const toggleSimulatedDrop = (id: string) => {
    setSimulatedDrops((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  useEffect(() => {
    if (initialExistingBenefits.length > 0) {
      setExistingBenefits(initialExistingBenefits);
    }
  }, [initialExistingBenefits]);

  const handleToggleExistingBenefit = async (benefitId: string) => {
    const next = existingBenefits.includes(benefitId)
      ? existingBenefits.filter((b) => b !== benefitId)
      : [...existingBenefits, benefitId];
    setExistingBenefits(next);
    setCompareResult(null);
    setExistingNotice(null);
    if (!isLiveCitizen) {
      setExistingNotice(`Updated pre-existing selection (${next.length} selected) for comparison preview.`);
      return;
    }
    setSavingExisting(true);
    try {
      if (onUpdateExistingBenefits) {
        await onUpdateExistingBenefits(next);
      } else {
        await fairshareApi.me.profile.update({ facts: { existingBenefits: next } });
      }
      setExistingNotice(`Saved ${next.length} pre-existing scheme(s) — portfolio conflicts updated.`);
      await loadData();
    } catch (err) {
      setExistingNotice(describeApiError(err).text);
    } finally {
      setSavingExisting(false);
    }
  };

  const toggleCompareScheme = (schemeId: string) => {
    setCompareError(null);
    setCompareResult(null);
    setCompareIds((prev) =>
      prev.includes(schemeId)
        ? prev.filter((id) => id !== schemeId)
        : prev.length >= 6
          ? prev
          : [...prev, schemeId],
    );
  };

  const handleCompareSchemes = async () => {
    if (compareIds.length < 2) {
      setCompareError('Select at least 2 schemes to compare.');
      return;
    }
    setCompareError(null);
    setCompareBusy(true);
    try {
      if (isLiveCitizen) {
        const res = await fairshareApi.me.portfolioCompare({
          schemeIds: compareIds,
          existingBenefits,
          language: _lang,
        });
        setCompareResult(res);
      } else if (activePortfolio) {
        const demoRes = buildDemoComparison(
          compareIds,
          activePortfolio.entries,
          activeCompatibility?.pairs ?? activeConflicts?.pairwise ?? [],
          existingBenefits,
        );
        setCompareResult(demoRes);
      }
    } catch (err) {
      setCompareError(describeApiError(err).text);
    } finally {
      setCompareBusy(false);
    }
  };

  const visualData = useMemo(() => {
    const entries = activePortfolio?.entries ?? [];
    const pairs = activeCompatibility?.pairs?.length
      ? activeCompatibility.pairs
      : activeConflicts?.pairwise ?? [];
    const dropSet = new Set(simulatedDrops);
    const unlockedByDrop = new Set<string>();
    const recSelected =
      activePortfolio?.recommendation &&
      !('locked' in activePortfolio.recommendation && activePortfolio.recommendation.locked)
        ? new Set(activePortfolio.recommendation.selected)
        : null;
    const recExcluded =
      activePortfolio?.recommendation &&
      !('locked' in activePortfolio.recommendation && activePortfolio.recommendation.locked)
        ? new Set(activePortfolio.recommendation.excluded.map((e) => e.schemeId))
        : new Set<string>();

    // Determine which blocked schemes become unlocked when simulatedDrops remove their blocker.
    for (const e of entries) {
      if (e.benefitStatus === 'BLOCKED_BY_EXISTING_ENROLMENT' || recExcluded.has(e.schemeId)) {
        const blockerIds = new Set<string>();
        for (const b of e.blockedBy ?? []) {
          if (b.causedBy?.schemeId) blockerIds.add(b.causedBy.schemeId);
        }
        for (const p of pairs) {
          if (p.status === 'CONFIRMED_CONFLICT' && p.schemes.includes(e.schemeId)) {
            const other = p.schemes.find((s) => s !== e.schemeId);
            if (other) blockerIds.add(other);
          }
        }
        if (blockerIds.size > 0 && [...blockerIds].every((id) => dropSet.has(id))) {
          unlockedByDrop.add(e.schemeId);
        }
      }
    }

    const classified = entries.map((e) => {
      const isHeld = e.participation === 'ENROLLED' || e.participation === 'APPLIED';
      const isSimulatedDrop = dropSet.has(e.schemeId);
      const isUnlocked = unlockedByDrop.has(e.schemeId);
      const isBlocked =
        !isUnlocked &&
        (e.benefitStatus === 'BLOCKED_BY_EXISTING_ENROLMENT' || recExcluded.has(e.schemeId));
      const isGreen =
        !isSimulatedDrop &&
        !isBlocked &&
        (isUnlocked ||
          recSelected?.has(e.schemeId) ||
          e.eligibility === 'ELIGIBLE_CONFIRMED' ||
          isHeld);
      const tone: 'green' | 'red' | 'amber' = isSimulatedDrop || isBlocked ? 'red' : isGreen ? 'green' : 'amber';
      const statusTag = isSimulatedDrop
        ? 'DROP (SIMULATED)'
        : isUnlocked
          ? 'UNLOCKED'
          : isBlocked
            ? 'CLASH / BLOCKED'
            : recSelected?.has(e.schemeId)
              ? 'RECOMMENDED'
              : isHeld
                ? 'CURRENT'
                : e.eligibility === 'ELIGIBLE_CONFIRMED'
                  ? 'ELIGIBLE'
                  : 'TO CONFIRM';
      return { entry: e, tone, statusTag, isHeld, isSimulatedDrop, isUnlocked, isBlocked };
    });

    const cashBars = classified.filter((c) => c.entry.benefit.summable && (c.entry.benefit.annualInr ?? 0) > 0);
    const maxCash = Math.max(1, ...cashBars.map((c) => c.entry.benefit.annualInr ?? 0));

    // Separate current held cash vs simulated switch cash (only when user toggles a drop).
    const currentHeldCash = classified
      .filter((c) => c.isHeld && c.entry.benefit.summable)
      .reduce((s, c) => s + (c.entry.benefit.annualInr ?? 0), 0);
    const keptHeldCash = classified
      .filter((c) => c.isHeld && !c.isSimulatedDrop && c.entry.benefit.summable)
      .reduce((s, c) => s + (c.entry.benefit.annualInr ?? 0), 0);
    const unlockedCash = classified
      .filter((c) => c.isUnlocked && c.entry.benefit.summable)
      .reduce((s, c) => s + (c.entry.benefit.annualInr ?? 0), 0);

    return {
      classified,
      pairs,
      cashBars,
      maxCash,
      currentHeldCash,
      afterSwitchCash: keptHeldCash + unlockedCash,
      unlockedByDrop,
      greenCount: classified.filter((c) => c.tone === 'green').length,
      redCount: classified.filter((c) => c.tone === 'red').length,
      amberCount: classified.filter((c) => c.tone === 'amber').length,
    };
  }, [activePortfolio, activeConflicts, activeCompatibility, simulatedDrops]);

  if (!isLiveCitizen && !isDemoPreview) {
    return (
      <div style={{ maxWidth: '820px', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <button type="button" className="btn-quiet-link" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back to matches</span>
        </button>
        <section className="surface-panel" style={{ padding: '24px' }}>
          <h1 className="editorial-heading" style={{ fontSize: '1.65rem', marginBottom: '0.5rem' }}>
            My benefits
          </h1>
          <p className="readable-copy" style={{ color: 'var(--ink-secondary)', marginBottom: '1rem' }}>
            Sign in to see the schemes you are eligible for, what each one gives, and any scheme that clashes with one you already have.
          </p>
          <button type="button" className="btn btn-primary" onClick={onRequireSignIn}>
            Sign in / Create account
          </button>
        </section>
      </div>
    );
  }

  const totalsGroups = activePortfolio?.totals
    ? [
        { key: 'userReported', label: 'Reported by you', data: activePortfolio.totals.userReported },
        { key: 'pendingApplications', label: 'Applied, pending', data: activePortfolio.totals.pendingApplications },
        { key: 'potentialConfirmed', label: 'Potential — confirmed eligible', data: activePortfolio.totals.potentialConfirmed },
        { key: 'potentialToConfirm', label: 'Potential — conditions to confirm', data: activePortfolio.totals.potentialToConfirm },
      ].filter((g) => Boolean(g.data))
    : [];

  const canExportReport = Boolean(billing?.entitlements?.reportExport);
  const conflictsObj = activeConflicts;
  const eligibleEntries = (activePortfolio?.entries ?? []).filter((e) => e.eligibility in ELIGIBLE_STATUS);
  const hiddenCount = (activePortfolio?.entries ?? []).filter((e) => e.eligibility === 'NEEDS_INFO').length;
  const unlockedRec =
    activePortfolio?.recommendation && !('locked' in activePortfolio.recommendation && activePortfolio.recommendation.locked)
      ? (activePortfolio.recommendation as Extract<PortfolioResponse['recommendation'], { selected: string[] }>)
      : null;
  const switchOptions: PortfolioSwitchOption[] =
    unlockedRec?.switchOptions ?? conflictsObj?.switchTradeoffs ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <button type="button" className="btn-quiet-link" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back to matches</span>
        </button>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {isLiveCitizen ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void loadData()}
              disabled={loading}
            >
              <RefreshCw size={15} aria-hidden="true" />
              <span>{loading ? 'Refreshing…' : 'Refresh'}</span>
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={onRequireSignIn}>
              Sign in for live portfolio
            </button>
          )}

          {/* Paid features stay hidden until plans launch; shown only to accounts that already have them */}
          {canExportReport && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleDownloadReport()}
              disabled={reportBusy}
            >
              <Download size={15} aria-hidden="true" />
              <span>{reportBusy ? 'Preparing…' : 'Download report (.md)'}</span>
            </button>
          )}
        </div>
      </div>

      <header>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
          <h1 className="page-heading" style={{ marginBottom: 0 }}>
            My benefits
          </h1>
          {!isLiveCitizen && isDemoPreview && (
            <span className="badge badge-neutral">Demo portfolio preview</span>
          )}
        </div>
        <p className="readable-copy" style={{ color: 'var(--ink-secondary)', marginBottom: 0 }}>
          {activePortfolio?.totals?.note ||
            'Each benefit group is shown separately and never summed across groups. Amounts reflect central official rates and depend on office approval.'}
        </p>
      </header>

      {reportNotice && (
        <div role="status" className="surface-panel" style={{ padding: '12px 16px' }}>
          {reportNotice}
        </div>
      )}

      {error && (
        <section role="alert" className="surface-panel" style={{ padding: '18px', borderColor: 'var(--error)' }}>
          <strong>Could not load portfolio data:</strong> {error}
        </section>
      )}

      <div className="lang-toggle" role="tablist" aria-label="Portfolio sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'portfolio'}
          aria-pressed={activeTab === 'portfolio'}
          onClick={() => setActiveTab('portfolio')}
        >
          Benefits ({eligibleEntries.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'conflicts'}
          aria-pressed={activeTab === 'conflicts'}
          onClick={() => setActiveTab('conflicts')}
        >
          Conflicts &amp; Compatibility ({conflictsObj?.summary?.confirmedConflicts ?? 0})
        </button>
      </div>

      {activeTab === 'portfolio' && activePortfolio && (
        <>
          {/* Separate Group Totals (NEVER add across groups) */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            {totalsGroups.map(({ key, label, data }) => (
              <section key={key} className="surface-panel" style={{ padding: '16px' }}>
                <div className="eyebrow" style={{ marginBottom: '4px' }}>{label}</div>
                <div style={{ fontWeight: 700, fontSize: '1.15rem', marginBottom: '4px' }}>
                  {formatBenefitRange(data!.recurringCashPerYear)} / year
                </div>
                {data!.oneTimeCash.maxInr > 0 && (
                  <div style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                    One-time: {formatBenefitRange(data!.oneTimeCash)}
                  </div>
                )}
                {data!.notAddedToTotals.length > 0 && (
                  <ul style={{ margin: '8px 0 0', paddingLeft: '1rem', fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                    {data!.notAddedToTotals.map((n, idx) => (
                      <li key={idx}>
                        <strong>{n.schemeId} ({n.kind.replace(/_/g, ' ').toLowerCase()}):</strong> {n.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          {activePortfolio.totals.crossGroupOverlaps && activePortfolio.totals.crossGroupOverlaps.length > 0 && (
            <div className="surface-panel" style={{ padding: '14px 16px', background: 'var(--sheet-sunk)' }}>
              <strong>Cross-group overlaps noticed:</strong> Some schemes overlap across groups — review conflicts below before counting totals.
            </div>
          )}

          {/* Pre-existing Schemes Selector */}
          <section className="surface-panel" style={{ padding: '20px', display: 'grid', gap: '12px' }} aria-label="Pre-existing schemes">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <div className="eyebrow">Already Enrolled / Holding</div>
                <h2 className="standard-scheme-title" style={{ margin: '2px 0 0' }}>
                  Pre-existing schemes I already have
                </h2>
              </div>
              <span className="badge badge-neutral">
                {existingBenefits.length} selected
              </span>
            </div>
            <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', margin: 0 }}>
              Select any government scheme, pension, card, or insurance you already hold so FairShare checks conflicts before recommending new ones.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {PRE_EXISTING_OPTIONS.map((opt) => {
                const selected = existingBenefits.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    disabled={savingExisting}
                    className={selected ? 'btn btn-primary' : 'btn btn-secondary'}
                    style={{ minHeight: '36px', padding: '0.35rem 0.75rem', fontSize: '0.84rem' }}
                    onClick={() => void handleToggleExistingBenefit(opt.id)}
                  >
                    {selected ? '✓ ' : '+ '}
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {existingNotice && (
              <div role="status" style={{ fontSize: '0.84rem', color: 'var(--eligible)' }}>
                {existingNotice}
              </div>
            )}
          </section>

          {/* Confused between 2+ schemes? Compare using Gemini API */}
          {activePortfolio.entries.length >= 2 && (
            <section className="surface-panel" style={{ padding: '20px', display: 'grid', gap: '14px' }} aria-label="Compare schemes with Gemini">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <div className="eyebrow">Decision Helper (Gemini AI + Official Rules)</div>
                  <h2 className="standard-scheme-title" style={{ margin: '2px 0 0' }}>
                    Confused between 2 or more schemes? Compare them
                  </h2>
                </div>
                <span className="badge badge-neutral">{compareIds.length} / 6 selected</span>
              </div>
              <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', margin: 0 }}>
                Tick 2 or more schemes below to check whether you should go for one better option, take both together, or go for neither.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '8px' }}>
                {activePortfolio.entries.slice(0, 12).map((entry) => {
                  const checked = compareIds.includes(entry.schemeId);
                  return (
                    <label
                      key={entry.schemeId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-sm)',
                        border: `1px solid ${checked ? 'var(--ink-primary)' : 'var(--border-strong)'}`,
                        background: checked ? 'var(--bg-positive-tint)' : 'var(--sheet)',
                        cursor: 'pointer',
                        fontSize: '0.86rem',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCompareScheme(entry.schemeId)}
                      />
                      <span style={{ fontWeight: checked ? 600 : 500 }}>{entry.name}</span>
                    </label>
                  );
                })}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={compareBusy || compareIds.length < 2}
                  onClick={() => void handleCompareSchemes()}
                >
                  <Scale size={15} aria-hidden="true" />
                  <span>{compareBusy ? 'Comparing with Gemini…' : 'Compare with Gemini AI'}</span>
                </button>
                {compareIds.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ minHeight: '36px', fontSize: '0.84rem' }}
                    onClick={() => {
                      setCompareIds([]);
                      setCompareResult(null);
                      setCompareError(null);
                    }}
                  >
                    Clear selection
                  </button>
                )}
              </div>

              {compareError && (
                <div role="alert" style={{ fontSize: '0.86rem', color: 'var(--error)' }}>
                  {compareError}
                </div>
              )}

              {compareResult && (
                <div
                  style={{
                    padding: '16px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-strong)',
                    background: 'var(--sheet)',
                    display: 'grid',
                    gap: '12px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <span
                      className={
                        compareResult.verdict === 'GO_FOR_NEITHER'
                          ? 'badge badge-danger'
                          : compareResult.verdict === 'CONDITIONAL'
                            ? 'badge badge-neutral'
                            : 'badge badge-sage'
                      }
                    >
                      {compareResult.verdict === 'GO_FOR_ONE'
                        ? 'Recommendation: Go for one'
                        : compareResult.verdict === 'GO_FOR_ALL'
                          ? 'Recommendation: Go for both / all'
                          : compareResult.verdict === 'CONDITIONAL'
                            ? 'Confirm details first'
                            : 'Recommendation: Go for neither'}
                    </span>
                    <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                      {compareResult.mode === 'ai'
                        ? `Gemini${compareResult.model ? ` (${compareResult.model})` : ''} — checked against official text`
                        : 'Verified rule comparison'}
                    </span>
                  </div>

                  <div>
                    <h3 style={{ margin: '0 0 4px', fontSize: '1.05rem' }}>{compareResult.headline}</h3>
                    <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
                      {compareResult.summary}
                    </p>
                  </div>

                  {compareResult.bullets.length > 0 && (
                    <ul style={{ margin: 0, paddingLeft: '1.2rem', display: 'grid', gap: '6px', fontSize: '0.88rem' }}>
                      {compareResult.bullets.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  )}

                  {compareResult.reasonsByScheme.length > 0 && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                      {compareResult.reasonsByScheme.map((r) => {
                        const schemeName =
                          activePortfolio.entries.find((e) => e.schemeId === r.schemeId)?.name ?? r.schemeId;
                        const isGo = r.stance === 'RECOMMENDED';
                        const isAvoid = r.stance === 'AVOID_OR_WAIT';
                        return (
                          <div
                            key={r.schemeId}
                            style={{
                              padding: '10px 12px',
                              borderRadius: 'var(--radius-sm)',
                              background: isGo
                                ? 'var(--bg-positive-tint)'
                                : isAvoid
                                  ? 'var(--bg-danger-tint)'
                                  : 'var(--sheet-sunk)',
                              border: `1px solid ${isGo ? 'rgba(23,112,58,0.28)' : isAvoid ? 'rgba(180,35,24,0.28)' : 'var(--border-strong)'}`,
                            }}
                          >
                            <div style={{ fontSize: '0.76rem', fontWeight: 700, color: isGo ? 'var(--eligible)' : isAvoid ? 'var(--error)' : 'var(--ink-secondary)' }}>
                              {isGo ? '✓ GO FOR THIS' : isAvoid ? '✕ SKIP / WAIT' : '? CONFIRM FIRST'}
                            </div>
                            <div style={{ fontWeight: 600, marginTop: '2px', fontSize: '0.9rem' }}>{schemeName}</div>
                            <div style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', marginTop: '4px' }}>
                              {r.reason}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {compareResult.citations.length > 0 && (
                    <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', display: 'grid', gap: '4px' }}>
                      <div style={{ fontWeight: 600 }}>Official citations:</div>
                      {compareResult.citations.map((c) => {
                        const safe = sanitizeGovUrl(c.url);
                        return (
                          <div key={c.n}>
                            [{c.n}] “{c.quote}”{' '}
                            {safe && (
                              <a href={safe} target="_blank" rel="noopener noreferrer">
                                Official source <ExternalLink size={11} aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Visual Portfolio Graph & Green/Red Comparison */}
          {visualData.classified.length > 0 && (
            <section className="surface-panel" style={{ padding: '20px', display: 'grid', gap: '16px' }} aria-label="Benefit portfolio graph and comparison">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <div className="eyebrow">Portfolio Visual &amp; Switch Comparison</div>
                  <h2 className="standard-scheme-title" style={{ margin: '2px 0 0' }}>
                    Keep, Drop &amp; Compatibility Overview
                  </h2>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  <span className="badge badge-sage">
                    <CheckCircle2 size={13} aria-hidden="true" />
                    <span>{visualData.greenCount} Keep / Eligible</span>
                  </span>
                  <span className="badge badge-danger">
                    <XCircle size={13} aria-hidden="true" />
                    <span>{visualData.redCount} Clash / Drop</span>
                  </span>
                  {visualData.amberCount > 0 && (
                    <span className="badge badge-neutral">
                      <HelpCircle size={13} aria-hidden="true" />
                      <span>{visualData.amberCount} To confirm</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Green/Red Cash Benefit Bar Chart (annual cash schemes only — never mixes non-cash) */}
              {visualData.cashBars.length > 0 && (
                <div style={{ display: 'grid', gap: '10px' }}>
                  <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>
                    Annual cash benefit comparison (₹ / year — cash schemes only)
                  </div>
                  <div style={{ display: 'grid', gap: '8px' }}>
                    {visualData.cashBars.map(({ entry, tone, statusTag }) => {
                      const amt = entry.benefit.annualInr ?? 0;
                      const pct = Math.max(8, Math.round((amt / visualData.maxCash) * 100));
                      const barColor =
                        tone === 'green' ? 'var(--eligible)' : tone === 'red' ? 'var(--error)' : 'var(--ink-muted)';
                      const bgTint =
                        tone === 'green' ? 'var(--bg-positive-tint)' : tone === 'red' ? 'var(--bg-danger-tint)' : 'var(--bg-surface-subtle)';
                      return (
                        <div key={entry.schemeId} style={{ display: 'grid', gap: '4px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '0.86rem' }}>
                            <button
                              type="button"
                              className="btn-quiet-link"
                              style={{ minHeight: '24px', padding: 0, fontWeight: 600, textAlign: 'left' }}
                              onClick={() => onOpenScheme(entry.schemeId, 'why')}
                            >
                              {entry.name}
                            </button>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span
                                className={
                                  tone === 'green'
                                    ? 'badge badge-sage'
                                    : tone === 'red'
                                      ? 'badge badge-danger'
                                      : 'badge badge-neutral'
                                }
                                style={{ fontSize: '0.72rem' }}
                              >
                                {statusTag}
                              </span>
                              <strong>{inrFormat(amt)} / yr</strong>
                            </div>
                          </div>
                          <div style={{ height: '12px', borderRadius: '999px', background: bgTint, overflow: 'hidden' }}>
                            <div
                              style={{
                                width: `${pct}%`,
                                height: '100%',
                                borderRadius: '999px',
                                background: barColor,
                                transition: 'width 200ms ease',
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Before vs After Simulated Drop Bar Comparison */}
              {simulatedDrops.length > 0 && (
                <div
                  style={{
                    padding: '14px 16px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--sheet-sunk)',
                    border: '1px solid var(--border-strong)',
                    display: 'grid',
                    gap: '8px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <strong style={{ fontSize: '0.9rem' }}>
                      HYPOTHETICAL COMPARISON — Current vs Simulated Switch (profile not changed)
                    </strong>
                    <button
                      type="button"
                      className="btn-quiet-link"
                      style={{ minHeight: '24px', padding: 0, fontSize: '0.84rem' }}
                      onClick={() => setSimulatedDrops([])}
                    >
                      Reset simulation
                    </button>
                  </div>
                  <div style={{ display: 'grid', gap: '6px', fontSize: '0.88rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--error)', fontWeight: 600 }}>● Current held annual cash</span>
                      <strong>{inrFormat(visualData.currentHeldCash)} / year</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--eligible)', fontWeight: 600 }}>● After simulated switch (if office confirms)</span>
                      <strong>
                        {inrFormat(visualData.afterSwitchCash)} / year{' '}
                        {visualData.afterSwitchCash !== visualData.currentHeldCash && (
                          <span style={{ color: visualData.afterSwitchCash > visualData.currentHeldCash ? 'var(--eligible)' : 'var(--error)' }}>
                            ({visualData.afterSwitchCash > visualData.currentHeldCash ? '+' : ''}
                            {inrFormat(visualData.afterSwitchCash - visualData.currentHeldCash)})
                          </span>
                        )}
                      </strong>
                    </div>
                  </div>
                </div>
              )}

              {/* Interactive SVG Conflict & Compatibility Graph */}
              <div style={{ display: 'grid', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>
                    Scheme relationship &amp; conflict graph (click any node to inspect rules)
                  </span>
                  <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                    <span><strong style={{ color: 'var(--eligible)' }}>● Green</strong> Keep / Unlocked</span>
                    <span><strong style={{ color: 'var(--error)' }}>● Red</strong> Clash / Drop</span>
                    <span><strong style={{ color: 'var(--needs-info)' }}>● Amber</strong> Confirm</span>
                  </div>
                </div>

                <div style={{ overflowX: 'auto', border: '1px solid var(--border-rule)', borderRadius: 'var(--radius-sm)', background: 'var(--sheet)' }}>
                  {(() => {
                    const items = visualData.classified.slice(0, 10);
                    const width = 620;
                    const height = items.length <= 2 ? 150 : 250;
                    const cx = width / 2;
                    const cy = height / 2;
                    const rx = items.length <= 2 ? 150 : 210;
                    const ry = items.length <= 2 ? 10 : 78;
                    const coords = new Map<string, { x: number; y: number }>();
                    items.forEach((item, idx) => {
                      const angle = items.length === 1 ? 0 : (idx / items.length) * Math.PI * 2 - Math.PI / 2;
                      const x = items.length === 1 ? cx : cx + Math.cos(angle) * rx;
                      const y = items.length === 1 ? cy : cy + Math.sin(angle) * ry;
                      coords.set(item.entry.schemeId, { x, y });
                    });
                    return (
                      <svg
                        role="img"
                        aria-label="Benefit portfolio conflict and compatibility graph"
                        viewBox={`0 0 ${width} ${height}`}
                        style={{ width: '100%', minWidth: '460px', height: `${height}px`, display: 'block' }}
                      >
                        {visualData.pairs.map((p, idx) => {
                          const a = coords.get(p.schemes[0]);
                          const b = coords.get(p.schemes[1]);
                          if (!a || !b) return null;
                          const stroke =
                            p.status === 'CONFIRMED_CONFLICT'
                              ? 'var(--error)'
                              : p.status === 'COMPATIBLE'
                                ? 'var(--eligible)'
                                : p.status === 'CONDITIONAL'
                                  ? 'var(--needs-info)'
                                  : 'var(--border-strong)';
                          const dash =
                            p.status === 'CONFIRMED_CONFLICT'
                              ? '6 4'
                              : p.status === 'CONDITIONAL' || p.status === 'UNKNOWN'
                                ? '3 4'
                                : undefined;
                          return (
                            <line
                              key={idx}
                              x1={a.x}
                              y1={a.y}
                              x2={b.x}
                              y2={b.y}
                              stroke={stroke}
                              strokeWidth={p.status === 'UNKNOWN' ? 1.5 : 2.5}
                              strokeDasharray={dash}
                              opacity={0.78}
                            />
                          );
                        })}
                        {items.map(({ entry, tone }) => {
                          const pos = coords.get(entry.schemeId)!;
                          const fill =
                            tone === 'green' ? 'var(--bg-positive-tint)' : tone === 'red' ? 'var(--bg-danger-tint)' : 'var(--bg-attention-tint)';
                          const stroke =
                            tone === 'green' ? 'var(--eligible)' : tone === 'red' ? 'var(--error)' : 'var(--needs-info)';
                          const mark = tone === 'green' ? '✓' : tone === 'red' ? '✕' : '?';
                          return (
                            <g
                              key={entry.schemeId}
                              style={{ cursor: 'pointer' }}
                              onClick={() => onOpenScheme(entry.schemeId, 'why')}
                            >
                              <circle cx={pos.x} cy={pos.y} r={20} fill={fill} stroke={stroke} strokeWidth={2.5} />
                              <text
                                x={pos.x}
                                y={pos.y + 5}
                                textAnchor="middle"
                                fontSize="14"
                                fontWeight="700"
                                fill={stroke}
                              >
                                {mark}
                              </text>
                              <text
                                x={pos.x}
                                y={pos.y + 34}
                                textAnchor="middle"
                                fontSize="11"
                                fontWeight="600"
                                fill="var(--ink-primary)"
                              >
                                {shortSchemeLabel(entry.name, entry.schemeId)}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    );
                  })()}
                </div>
              </div>
            </section>
          )}

          {/* Drop vs Switch Trade-Off Analyzer */}
          {(switchOptions.length > 0 || visualData.classified.some((c) => c.isHeld)) && (
            <section className="surface-panel" style={{ padding: '20px', display: 'grid', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <div>
                  <div className="eyebrow">Drop vs Switch Trade-Off Analysis</div>
                  <h2 className="standard-scheme-title" style={{ margin: '2px 0 0' }}>
                    Could dropping a current scheme unlock a higher benefit?
                  </h2>
                </div>
                <TrendingUp size={18} aria-hidden="true" color="var(--eligible)" />
              </div>

              {switchOptions.length > 0 ? (
                <div style={{ display: 'grid', gap: '12px' }}>
                  {switchOptions.map((opt, idx) => {
                    const isSimulated = simulatedDrops.includes(opt.dropScheme.schemeId);
                    const delta = opt.netAnnualCashDeltaInr;
                    const badgeClass =
                      opt.verdict === 'GAIN'
                        ? 'badge badge-sage'
                        : opt.verdict === 'LOWER_CASH'
                          ? 'badge badge-danger'
                          : 'badge badge-neutral';
                    return (
                      <article
                        key={`${opt.dropScheme.schemeId}-${opt.unlockScheme.schemeId}-${idx}`}
                        style={{
                          padding: '14px 16px',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--border-strong)',
                          background: 'var(--sheet)',
                          display: 'grid',
                          gap: '10px',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                          <span className={badgeClass}>
                            {opt.verdict === 'GAIN' && delta !== null && delta > 0
                              ? `More beneficial (+${inrFormat(delta)}/year)`
                              : opt.verdict === 'LOWER_CASH' && delta !== null
                                ? `Keep current (${inrFormat(delta)}/year if dropped)`
                                : opt.verdict === 'GAIN'
                                  ? 'Recommended combination'
                                  : 'Benefit type trade-off'}
                          </span>
                          {opt.type === 'DROP_CURRENT_FOR_CANDIDATE' && (
                            <button
                              type="button"
                              className={isSimulated ? 'btn btn-secondary' : 'btn btn-ghost'}
                              style={{ minHeight: '34px', padding: '0.25rem 0.7rem', fontSize: '0.82rem' }}
                              onClick={() => toggleSimulatedDrop(opt.dropScheme.schemeId)}
                            >
                              {isSimulated ? 'Restore in simulation' : `Simulate dropping ${shortSchemeLabel(opt.dropScheme.name, opt.dropScheme.schemeId)}`}
                            </button>
                          )}
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', alignItems: 'stretch' }}>
                          <div style={{ padding: '10px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-danger-tint)', border: '1px solid rgba(180, 35, 24, 0.25)' }}>
                            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--error)' }}>
                              ✕ {opt.type === 'DROP_CURRENT_FOR_CANDIDATE' ? 'IF YOU DROP CURRENT SCHEME' : 'NOT SELECTED (CLASHES)'}
                            </div>
                            <div style={{ fontWeight: 600, marginTop: '2px' }}>{opt.dropScheme.name}</div>
                            <div style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                              {opt.dropScheme.annualCashInr !== null
                                ? `${inrFormat(opt.dropScheme.annualCashInr)} / year`
                                : opt.dropScheme.benefitText || opt.dropScheme.benefitKind}
                            </div>
                          </div>

                          <div style={{ padding: '10px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-positive-tint)', border: '1px solid rgba(23, 112, 58, 0.25)' }}>
                            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--eligible)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <ArrowRight size={13} aria-hidden="true" />
                              <span>{opt.type === 'DROP_CURRENT_FOR_CANDIDATE' ? 'UNLOCKS INSTEAD' : 'KEEP / RECOMMENDED INSTEAD'}</span>
                            </div>
                            <div style={{ fontWeight: 600, marginTop: '2px' }}>{opt.unlockScheme.name}</div>
                            <div style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                              {opt.unlockScheme.annualCashInr !== null
                                ? `${inrFormat(opt.unlockScheme.annualCashInr)} / year`
                                : opt.unlockScheme.benefitText || opt.unlockScheme.benefitKind}
                            </div>
                          </div>
                        </div>

                        <div style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
                          {opt.reason}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--needs-info)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <AlertTriangle size={13} aria-hidden="true" />
                          <span>{opt.caution}</span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                    No direct conflict forces a drop right now. Test hypothetical removals on held schemes:
                  </span>
                  {visualData.classified.filter((c) => c.isHeld).map(({ entry }) => {
                    const dropped = simulatedDrops.includes(entry.schemeId);
                    return (
                      <button
                        key={entry.schemeId}
                        type="button"
                        className={dropped ? 'badge badge-danger' : 'badge badge-sage'}
                        onClick={() => toggleSimulatedDrop(entry.schemeId)}
                      >
                        {dropped ? `✕ Dropped ${entry.name}` : `✓ ${entry.name} (tap to simulate drop)`}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Only shown when unlockedRec exists (e.g. Plus or Demo preview) */}
          {unlockedRec ? (
            <section className="featured-match-card" style={{ padding: '20px' }}>
              <div className="eyebrow">
                Optimal Compatible Set · {unlockedRec.method || 'EXACT'}
              </div>
              <h2 className="standard-scheme-title" style={{ margin: '4px 0 8px' }}>
                Recommended compatible schemes ({unlockedRec.selected.length})
              </h2>
              {unlockedRec.objective && (
                <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)', marginBottom: '10px' }}>
                  {unlockedRec.objective}
                </p>
              )}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                {unlockedRec.selected.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className="badge badge-sage"
                    onClick={() => onOpenScheme(id, 'why')}
                  >
                    <CheckCircle2 size={13} aria-hidden="true" />
                    <span>{id}</span>
                  </button>
                ))}
              </div>
              {unlockedRec.excluded.length > 0 && (
                <div style={{ marginTop: '10px', fontSize: '0.88rem' }}>
                  <strong>Excluded from optimal set:</strong>
                  <ul style={{ margin: '4px 0 0', paddingLeft: '1.1rem' }}>
                    {unlockedRec.excluded.map((ex, i) => (
                      <li key={i}>
                        <strong>{ex.schemeId}:</strong> {ex.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          ) : null}

          {/* Only schemes the official rules say you qualify for */}
          <section className="panel" aria-labelledby="eligible-title">
            <div className="panel-head">
              <h2 id="eligible-title" className="dash-section-title">
                Schemes you are eligible for ({eligibleEntries.length})
              </h2>
            </div>
            {eligibleEntries.length === 0 ? (
              <p className="theater-empty-note">
                No scheme is confirmed for you yet. Answer the open questions on your profile and this list updates.
              </p>
            ) : (
              <ul className="benefit-list">
                {eligibleEntries.map((entry) => {
                  const firstAction = entry.nextActions?.[0];
                  const isBlocked = entry.benefitStatus === 'BLOCKED_BY_EXISTING_ENROLMENT';
                  const status = ELIGIBLE_STATUS[entry.eligibility];
                  const windowStatus = entry.application?.windowStatus;
                  return (
                    <li key={entry.schemeId} className="benefit-row">
                      <div className="benefit-main">
                        <button
                          type="button"
                          className="benefit-name"
                          onClick={() => onOpenScheme(entry.schemeId, 'why')}
                        >
                          {entry.name}
                        </button>
                        <p className="benefit-what">
                          {entry.benefit.text}
                          {entry.benefit.scopeNote ? ` (${entry.benefit.scopeNote})` : ''}
                        </p>
                        {entry.benefit.annualInr ? (
                          <p className="benefit-amount">About {inrFormat(entry.benefit.annualInr)} a year</p>
                        ) : null}
                        {(firstAction || windowStatus === 'OPEN' || windowStatus === 'CLOSED') && (
                          <p className="benefit-next">
                            {windowStatus === 'OPEN' || windowStatus === 'CLOSED'
                              ? `${windowStatusLabel(windowStatus)}. `
                              : ''}
                            {firstAction ? `Next: ${firstAction.text}` : ''}
                          </p>
                        )}
                      </div>
                      <div className="benefit-side">
                        <span className={isBlocked ? 'row-status row-status--blocked' : `row-status ${status.tone}`}>
                          {isBlocked ? 'Clashes with a scheme you have' : status.label}
                        </span>
                        <span className="benefit-kind">{BENEFIT_KIND_LABEL[entry.benefit.kind] ?? entry.benefit.kind.replace(/_/g, ' ').toLowerCase()}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {hiddenCount > 0 && (
              <p className="benefit-hidden-note">
                {hiddenCount === 1 ? '1 more scheme needs' : `${hiddenCount} more schemes need`} more information from you before
                we can say. Answer the questions on your profile to check {hiddenCount === 1 ? 'it' : 'them'}.
              </p>
            )}
            <p className="benefit-disclaimer">{activePortfolio.disclaimer}</p>
          </section>
        </>
      )}

      {activeTab === 'conflicts' && conflictsObj && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Summary Badges */}
          <section className="surface-panel" style={{ padding: '16px', display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <Scale size={18} aria-hidden="true" />
            <span className="badge badge-danger">
              Confirmed conflicts: {conflictsObj.summary.confirmedConflicts}
            </span>
            <span className="badge badge-neutral">
              Potential conflicts: {conflictsObj.summary.potentialConflicts}
            </span>
            <span className="badge badge-sage">
              Documented compatible: {conflictsObj.summary.documentedCompatiblePairs}
            </span>
            <span className="badge badge-neutral">
              Unknown (confirm with office): {conflictsObj.summary.unknownPairs}
            </span>
          </section>

          {/* Enrolment Conflicts */}
          <section className="surface-panel" style={{ padding: '18px' }}>
            <h2 className="standard-scheme-title" style={{ marginBottom: '10px' }}>
              Clashes with schemes you have
            </h2>
            {conflictsObj.enrolmentConflicts.length === 0 ? (
              <p style={{ marginBottom: 0, color: 'var(--ink-secondary)' }}>
                No confirmed or potential conflicts found against your reported enrolments.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: '12px' }}>
                {conflictsObj.enrolmentConflicts.map((c, idx) => {
                  const citeUrl = sanitizeGovUrl(c.restriction?.citation?.url);
                  const clarificationText =
                    typeof c.clarification === 'string'
                      ? c.clarification
                      : c.clarification?.question;
                  return (
                    <article
                      key={`${c.schemeId}-${idx}`}
                      className="disclosure-row"
                      style={{ padding: '16px' }}
                    >
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '6px' }}>
                        <span className={c.status === 'CONFIRMED_CONFLICT' ? 'badge badge-danger' : 'badge badge-neutral'}>
                          <ShieldAlert size={13} aria-hidden="true" />
                          <span>{c.status.replace(/_/g, ' ')}</span>
                        </span>
                        <strong>{c.schemeName}</strong>
                      </div>
                      <p style={{ marginBottom: '8px' }}>{c.explanation}</p>
                      {c.restriction?.citation?.quote && (
                        <blockquote className="official-quote-block">
                          “{c.restriction.citation.quote}”
                          {citeUrl && (
                            <div style={{ marginTop: '6px', fontSize: '0.84rem', fontFamily: 'var(--font-sans)' }}>
                              <a href={citeUrl} target="_blank" rel="noopener noreferrer">
                                Official source <ExternalLink size={12} aria-hidden="true" />
                              </a>
                            </div>
                          )}
                        </blockquote>
                      )}
                      {clarificationText && (
                        <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)', marginBottom: '8px' }}>
                          <HelpCircle size={14} aria-hidden="true" /> Clarification needed: {clarificationText}
                        </p>
                      )}
                      <div
                        style={{
                          padding: '10px 12px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--sheet-sunk)',
                          border: '1px solid var(--border-rule)',
                          fontSize: '0.88rem',
                          fontWeight: 500,
                        }}
                      >
                        <AlertTriangle size={14} aria-hidden="true" style={{ marginRight: '6px' }} />
                        {c.withdrawalAdvice}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Profile vs Enrolment Contradictions */}
          {conflictsObj.contradictions && conflictsObj.contradictions.length > 0 && (
            <section className="surface-panel" style={{ padding: '18px' }}>
              <h2 className="standard-scheme-title" style={{ marginBottom: '8px' }}>
                Profile &amp; Enrolment Contradictions
              </h2>
              <ul style={{ margin: 0, paddingLeft: '1.2rem', display: 'grid', gap: '6px' }}>
                {conflictsObj.contradictions.map((ctr, idx) => (
                  <li key={idx}>{ctr.message}</li>
                ))}
              </ul>
            </section>
          )}

          {/* Pairwise Compatibility (UNKNOWN never labeled compatible) */}
          <section className="surface-panel" style={{ padding: '18px' }}>
            <h2 className="standard-scheme-title" style={{ marginBottom: '10px' }}>
              Pairwise Combination Rules
            </h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginBottom: '12px' }}>
              Only combinations with explicit reviewed official rules are marked compatible or conditional. UNKNOWN means no official statement was found — never assume allowed.
            </p>
            <div className="compact-scheme-list">
              {(activeCompatibility?.pairs && activeCompatibility.pairs.length > 0
                ? activeCompatibility.pairs
                : (conflictsObj.pairwise ?? [])
              )
                .slice(0, 30)
                .map((pair, idx) => (
                <div key={idx} className="compact-scheme-row" style={{ padding: '10px 14px' }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{pair.schemes.join(' + ')}</div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)' }}>{pair.reason}</div>
                  </div>
                  <span
                    className={
                      pair.status === 'COMPATIBLE'
                        ? 'badge badge-sage'
                        : pair.status === 'CONFIRMED_CONFLICT'
                          ? 'badge badge-danger'
                          : 'badge badge-neutral'
                    }
                  >
                    {pair.status === 'UNKNOWN' ? 'UNKNOWN (Confirm)' : pair.status}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
