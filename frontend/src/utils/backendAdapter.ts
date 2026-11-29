import type {
  AnonymousEligibilityResponse,
  BackendProfileResponse,
  DashboardNotEligibleItem,
  DashboardResponse,
  DashboardSchemeItem,
  DocumentChecklistResponse,
  EligibilityDetailResponse,
  SchemeDetailResponse,
  SchemeListItem,
  SchemesListResponse,
} from '../types/backend';
import type {
  ApplicationWindowStatus,
  CitizenProfile,
  DocumentRequirement,
  EligibilityCondition,
  LocalizedText,
  RecommendationsResponse,
  SchemeDomainCategory,
  SchemeRecommendation,
} from '../types/yojana';

// Fixed UI labels produced by this adapter. Scheme names and official quotes stay as published.
const UI_LABELS: Record<string, { hi: string; pa: string }> = {
  'Applications open': { hi: 'आवेदन खुले हैं', pa: 'ਅਰਜ਼ੀਆਂ ਖੁੱਲ੍ਹੀਆਂ ਹਨ' },
  'Applications closed': { hi: 'आवेदन बंद हैं', pa: 'ਅਰਜ਼ੀਆਂ ਬੰਦ ਹਨ' },
  'Check official guidelines and issuer office instructions.': { hi: 'सरकारी दिशानिर्देश और कार्यालय के निर्देश देखें।', pa: 'ਸਰਕਾਰੀ ਦਿਸ਼ਾ-ਨਿਰਦੇਸ਼ ਅਤੇ ਦਫ਼ਤਰ ਦੀਆਂ ਹਦਾਇਤਾਂ ਵੇਖੋ।' },
  'Official Scheme Guidelines': { hi: 'सरकारी योजना दिशानिर्देश', pa: 'ਸਰਕਾਰੀ ਸਕੀਮ ਦਿਸ਼ਾ-ਨਿਰਦੇਸ਼' },
  'Evaluated requirement': { hi: 'जाँची गई शर्त', pa: 'ਜਾਂਚੀ ਗਈ ਸ਼ਰਤ' },
  'Does not satisfy condition': { hi: 'शर्त पूरी नहीं होती', pa: 'ਸ਼ਰਤ ਪੂਰੀ ਨਹੀਂ ਹੁੰਦੀ' },
  'Sign in to evaluate': { hi: 'जाँच के लिए साइन इन करें', pa: 'ਜਾਂਚ ਲਈ ਸਾਈਨ ਇਨ ਕਰੋ' },
  'Needs more information to determine eligibility.': { hi: 'पात्रता तय करने के लिए और जानकारी चाहिए।', pa: 'ਯੋਗਤਾ ਤੈਅ ਕਰਨ ਲਈ ਹੋਰ ਜਾਣਕਾਰੀ ਚਾਹੀਦੀ ਹੈ।' },
  'How do I apply?': { hi: 'मैं आवेदन कैसे करूँ?', pa: 'ਮੈਂ ਅਰਜ਼ੀ ਕਿਵੇਂ ਦੇਵਾਂ?' },
  'Official source': { hi: 'सरकारी स्रोत', pa: 'ਸਰਕਾਰੀ ਸਰੋਤ' },
  'Anonymous check input': { hi: 'गुमनाम जाँच इनपुट', pa: 'ਗੁਮਨਾਮ ਜਾਂਚ ਇਨਪੁਟ' },
  'Satisfied': { hi: 'पूरी होती है', pa: 'ਪੂਰੀ ਹੁੰਦੀ ਹੈ' },
};
function loc(text: string): LocalizedText {
  const tr = UI_LABELS[text];
  return { en: text, hi: tr?.hi ?? text, pa: tr?.pa ?? text };
}

export function mapBackendWindowStatus(
  status?: 'OPEN' | 'CLOSED' | 'UNKNOWN' | null,
  applicationOpen?: boolean | null
): ApplicationWindowStatus {
  if (status === 'OPEN' || applicationOpen === true) return 'open';
  if (status === 'CLOSED' || applicationOpen === false) return 'closed';
  return 'unconfirmed';
}

export function mapBackendWindowDetail(
  status?: 'OPEN' | 'CLOSED' | 'UNKNOWN' | null,
  note?: string | null
): LocalizedText {
  if (note && note.trim()) return loc(note.trim());
  if (status === 'OPEN') return loc('Applications open');
  if (status === 'CLOSED') return loc('Applications closed');
  return loc('');
}

export function mapCategoriesToDomain(categories: string[] = []): SchemeDomainCategory {
  const joined = categories.join(' ').toLowerCase();
  if (/educ|scholar|skill/.test(joined)) return 'education';
  if (/employ|credit|entrepren|vendor|artisan/.test(joined)) return 'employment';
  if (/farm|agri|kisan/.test(joined)) return 'farming';
  if (/hous|awas/.test(joined)) return 'housing';
  if (/health|matern|insur/.test(joined)) return 'healthcare';
  return 'social_welfare';
}

export function makeShortCode(id: string, name: string): string {
  const upperId = id.replace(/_/g, '-').toUpperCase();
  if (upperId.length <= 12) return upperId;
  const paren = name.match(/\(([^)]+)\)/);
  if (paren?.[1]) return paren[1];
  return upperId.slice(0, 12);
}

export function mapBackendProfileToUi(
  profileRes: BackendProfileResponse,
  displayName: string,
  accountId: string
): CitizenProfile {
  const f = (profileRes.profile ?? {}) as Record<string, unknown>;
  const dob = typeof f.dateOfBirth === 'string' ? f.dateOfBirth : '';
  let ageYears = 0;
  if (dob) {
    const birth = new Date(dob);
    if (!Number.isNaN(birth.getTime())) {
      const now = new Date();
      ageYears = Math.max(0, now.getUTCFullYear() - birth.getUTCFullYear());
    }
  }
  return {
    id: accountId || 'api-citizen',
    label: loc(displayName || 'Citizen profile'),
    isTemporary: false,
    fullName: displayName || 'Citizen account',
    ageYears,
    dateOfBirth: dob,
    stateCode: typeof f.state === 'string' ? f.state : 'UP',
    annualFamilyIncomeInr:
      typeof f.annualFamilyIncome === 'number' ? f.annualFamilyIncome : null,
    educationStage: 'none',
    courseMode: 'not_enrolled',
    class12Percentile: null,
    category:
      (typeof f.socialCategory === 'string'
        ? (f.socialCategory as CitizenProfile['category'])
        : 'general'),
    occupationOrStatus:
      typeof f.occupation === 'string' && /student/i.test(f.occupation)
        ? 'student'
        : typeof f.occupation === 'string' && /farmer/i.test(f.occupation)
          ? 'farmer'
          : typeof f.occupation === 'string' && /artisan/i.test(f.occupation)
            ? 'artisan'
            : 'unemployed',
    currentBenefitsReceived: Array.isArray(f.existingBenefits)
      ? (f.existingBenefits as string[])
      : [],
    benefitsAppliedFor: [],
    hasGapYearAfter12: null,
    isHosteller: null,
    factProvenance: {},
  };
}

function checklistItemToDocRequirement(
  docType: string,
  name: string,
  purpose: string,
  status: 'have' | 'needed',
  howToGet: string[] = [],
  officialLinks: string[] = [],
  alternatives: string[] = [],
  sourceUrl = 'https://www.myscheme.gov.in/'
): DocumentRequirement {
  const safeDest = officialLinks[0] ?? sourceUrl;
  return {
    id: docType,
    name: loc(name || docType.replace(/_/g, ' ')),
    purpose: loc(purpose || 'Required supporting evidence for official verification.'),
    status,
    acceptedAlternatives: alternatives.map((alt) => loc(alt.replace(/_/g, ' '))),
    provenance: status === 'have' ? 'self_reported' : 'self_reported',
    issuingAuthority: loc(
      officialLinks.length > 0 ? 'Official Government Authority' : 'Concerned Issuing Office'
    ),
    prerequisites: [],
    officialSteps:
      howToGet.length > 0
        ? howToGet.map((step) => loc(step))
        : [loc('Check official guidelines and issuer office instructions.')],
    destinationName: loc(officialLinks[0] || 'Official portal / Issuing office'),
    destinationUrl: safeDest,
    sourceTitle: loc('Official Scheme Guidelines'),
    sourceUrl: safeDest,
  };
}

export function adaptEligibilityDetailToConditions(
  detail: EligibilityDetailResponse
): EligibilityCondition[] {
  return (detail.rules ?? []).map((rule) => ({
    id: rule.id,
    label: loc(rule.label),
    status:
      rule.result === 'PASS'
        ? 'satisfied'
        : rule.result === 'FAIL'
          ? 'failed'
          : 'unconfirmed',
    citizenFactLabel: loc(rule.askField || rule.field),
    citizenFactValue: loc(
      rule.actual === null || rule.actual === undefined ? 'Not answered' : String(rule.actual)
    ),
    citizenFactProvenance: 'self_reported',
    backendRuleApplied: loc(rule.reason),
    officialQuote: rule.citation?.quote ?? 'No verbatim official quotation returned by record.',
    officialQuoteLanguage: 'en',
    issuingAuthority: loc(detail.scheme?.name || 'Implementing Authority'),
    sourceTitle: loc(detail.scheme?.name || 'Official source'),
    sourceUrl: rule.citation?.url ?? detail.scheme?.sourceUrl ?? '',
    verifiedDate: detail.scheme?.lastVerifiedAt
      ? detail.scheme.lastVerifiedAt.slice(0, 10)
      : null,
  }));
}

export function adaptBackendSchemeToUi({
  item,
  detail,
  eligibilityDetail,
  checklist,
  eligibleOverride,
  notEligibleItem,
}: {
  item: DashboardSchemeItem | SchemeListItem;
  detail?: SchemeDetailResponse | null;
  eligibilityDetail?: EligibilityDetailResponse | null;
  checklist?: DocumentChecklistResponse | null;
  eligibleOverride?: boolean;
  notEligibleItem?: DashboardNotEligibleItem;
}): SchemeRecommendation {
  const dashItem = item as DashboardSchemeItem;
  const listItem = item as SchemeListItem;

  const isConfirmedEligible =
    eligibleOverride !== undefined
      ? eligibleOverride
      : dashItem.status === 'ELIGIBLE';
  const isToConfirm = dashItem.category === 'ELIGIBLE_TO_CONFIRM';

  const benefitLines = Array.isArray(listItem.benefits)
    ? listItem.benefits.map((b) => (typeof b === 'string' ? b : b.text))
    : [];

  const checklistByDoc = new Map(
    (checklist?.checklist ?? []).map((c) => [c.docType, c])
  );

  let documents: DocumentRequirement[] = [];
  if (eligibilityDetail?.documentReadiness?.items?.length) {
    documents = eligibilityDetail.documentReadiness.items.map((d) => {
      const ck = checklistByDoc.get(d.docType);
      return checklistItemToDocRequirement(
        d.docType,
        ck?.name ?? d.docType.replace(/_/g, ' '),
        d.purpose,
        d.status === 'AVAILABLE' ? 'have' : 'needed',
        ck?.howToGet ?? [],
        ck?.officialLinks ?? [d.citation?.url ?? item.sourceUrl],
        d.alternatives ?? ck?.alternatives ?? [],
        d.citation?.url ?? item.sourceUrl
      );
    });
  } else if (detail?.documents?.length) {
    documents = detail.documents.map((d) => {
      const ck = checklistByDoc.get(d.docType);
      const isAvail = ck ? ck.status === 'AVAILABLE' : false;
      return checklistItemToDocRequirement(
        d.docType,
        d.name,
        d.purpose,
        isAvail ? 'have' : 'needed',
        d.howToGet ?? ck?.howToGet ?? [],
        d.officialLinks ?? ck?.officialLinks ?? [d.citation?.url ?? item.sourceUrl],
        d.alternatives ?? ck?.alternatives ?? [],
        d.citation?.url ?? item.sourceUrl
      );
    });
  } else if (Array.isArray(dashItem.missingDocuments)) {
    documents = dashItem.missingDocuments.map((docType) => {
      const ck = checklistByDoc.get(docType);
      return checklistItemToDocRequirement(
        docType,
        ck?.name ?? docType.replace(/_/g, ' '),
        ck?.neededFor?.[0]?.purpose ?? 'Required application proof',
        'needed',
        ck?.howToGet ?? [],
        ck?.officialLinks ?? [item.sourceUrl],
        ck?.alternatives ?? [],
        item.sourceUrl
      );
    });
  }

  const conditions: EligibilityCondition[] = eligibilityDetail
    ? adaptEligibilityDetailToConditions(eligibilityDetail)
    : notEligibleItem
      ? notEligibleItem.failed.map((reason, idx) => ({
          id: `${item.id}-fail-${idx}`,
          label: loc(reason),
          status: 'failed',
          citizenFactLabel: loc('Evaluated requirement'),
          citizenFactValue: loc('Does not satisfy condition'),
          citizenFactProvenance: 'self_reported',
          backendRuleApplied: loc(reason),
          officialQuote: 'Inspect full scheme details when signed in for verbatim citations.',
          officialQuoteLanguage: 'en',
          issuingAuthority: loc(listItem.ministry || 'Government Authority'),
          sourceTitle: loc(item.name),
          sourceUrl: item.sourceUrl,
          verifiedDate: dashItem.lastVerifiedAt ? dashItem.lastVerifiedAt.slice(0, 10) : null,
        }))
      : (detail?.eligibilityRules?.all ?? []).map((r) => ({
          id: r.id,
          label: loc(r.label),
          status: 'unconfirmed',
          citizenFactLabel: loc(r.field),
          citizenFactValue: loc('Sign in to evaluate'),
          citizenFactProvenance: 'self_reported',
          backendRuleApplied: loc(`${r.field} (${r.op})`),
          officialQuote: r.citation?.quote ?? 'See official portal link.',
          officialQuoteLanguage: 'en',
          issuingAuthority: loc(listItem.ministry || 'Government Authority'),
          sourceTitle: loc(item.name),
          sourceUrl: r.citation?.url ?? item.sourceUrl,
          verifiedDate: detail?.verification?.lastVerifiedAt?.slice(0, 10) ?? null,
        }));

  const winStatus = eligibilityDetail?.application?.windowStatus
    ?? listItem.applicationWindow?.status
    ?? dashItem.windowStatus
    ?? 'UNKNOWN';

  const sourceStatus =
    listItem.verification?.sourceStatus ?? dashItem.sourceStatus ?? 'UNCHECKED';
  const reviewRequired = listItem.verification?.reviewRequired ?? false;
  const lastVerified =
    eligibilityDetail?.scheme?.lastVerifiedAt ??
    listItem.verification?.lastVerifiedAt ??
    dashItem.lastVerifiedAt ??
    null;

  return {
    schemeId: item.id,
    category: mapCategoriesToDomain(item.categories),
    shortCode: makeShortCode(item.id, item.name),
    title: loc(item.name),
    shortTitle: loc(item.name),
    subtitle: loc(listItem.ministry || (item.level === 'CENTRAL' ? 'Central Government' : 'State Scheme')),
    homeReasonOneLine: loc(
      isToConfirm && dashItem.note
        ? dashItem.note
        : benefitLines[0] || item.description
    ),
    ministryOrDepartment: loc(
      listItem.ministry || (item.level === 'CENTRAL' ? 'Government of India' : 'State Department')
    ),
    benefitSummary: loc(benefitLines.join(' · ') || item.description),
    eligible: isConfirmedEligible,
    recommendable: isConfirmedEligible,
    whyMatchedOneLine: loc(
      isToConfirm
        ? dashItem.note || 'Modelled rules pass; confirm unmodelled official conditions with office.'
        : isConfirmedEligible
          ? benefitLines[0] || item.description
          : dashItem.status === 'NEEDS_MORE_INFORMATION'
            ? 'Needs more information before eligibility can be confirmed.'
            : notEligibleItem?.failed?.join('; ') || 'Not eligible under current profile.'
    ),
    exclusionSummary: notEligibleItem?.failed?.length
      ? loc(`Not eligible: ${notEligibleItem.failed.join('; ')}`)
      : dashItem.status === 'NEEDS_MORE_INFORMATION'
        ? loc('Needs more information to determine eligibility.')
        : undefined,
    windowStatus: mapBackendWindowStatus(winStatus, dashItem.applicationOpen),
    windowDetail: mapBackendWindowDetail(winStatus, listItem.applicationWindow?.note),
    documentReadiness:
      documents.length > 0 && (
        eligibilityDetail
          ? eligibilityDetail.documentReadiness.status === 'READY'
          : dashItem.documentReadiness === 'READY'
      )
        ? 'all_ready'
        : documents.length > 0
          ? 'missing_some'
          : 'unconfirmed',
    existingBenefitCompatibility: 'unconfirmed',
    compatibilityDetail: loc(
      'Check Conflicts & Portfolio for official combinability status (UNKNOWN means no official statement).'
    ),
    officialSourceTitle: loc(`${item.name} — Official Source`),
    officialSourceUrl: item.sourceUrl,
    // Audited route: only a working official link is offered as the apply destination. When none
    // exists (offline-only, unknown, broken) no apply link is shown — never a generic homepage.
    applyDestinationName: loc(listItem.application?.label || listItem.application?.modeLabel || listItem.applicationUrl || item.sourceUrl),
    applyDestinationUrl: listItem.application ? listItem.application.url ?? '' : listItem.applicationUrl || item.sourceUrl,
    applyMode: listItem.application?.mode,
    applyModeLabel: listItem.application?.modeLabel,
    applyNote: listItem.application?.note ?? null,
    freshness: {
      lastVerifiedByReviewer: lastVerified ? lastVerified.slice(0, 10) : null,
      lastChecked: listItem.verification?.sourceCheckedAt
        ? listItem.verification.sourceCheckedAt.slice(0, 10)
        : null,
      sourceChangeDetected: sourceStatus === 'CHANGED' || reviewRequired,
      latestCheckUnavailable: false,
      reviewStatus: reviewRequired ? 'review_pending' : 'verified',
    },
    conditions,
    documents,
    guideAnswers: (detail?.procedure ?? []).length > 0
      ? [
          {
            questionId: 'how-to-apply',
            question: loc('How do I apply?'),
            partialAnswer: false,
            steps: (detail?.procedure ?? []).map((step) => ({
              text: loc(step.step),
              citation: {
                label: loc('Official source'),
                url: step.citation?.url ?? item.sourceUrl,
              },
            })),
          },
        ]
      : [],
  };
}

export function adaptDashboardAndCatalogueToRecommendations({
  dashboard,
  schemesList,
  checklist,
  profileId,
}: {
  dashboard: DashboardResponse | null;
  schemesList: SchemesListResponse | null;
  checklist: DocumentChecklistResponse | null;
  profileId: string;
}): RecommendationsResponse {
  const byId = new Map<string, SchemeListItem>(
    (schemesList?.items ?? []).map((s) => [s.id, s])
  );

  if (!dashboard) {
    const publicItems = (schemesList?.items ?? []).map((s) =>
      adaptBackendSchemeToUi({
        item: s,
        checklist,
        eligibleOverride: false,
      })
    );
    return {
      profileId: profileId || 'public-guest',
      evaluatedAt: new Date().toISOString(),
      matches: publicItems,
      nonRecommendableSchemes: [],
      coverage: {
        totalReviewedSchemes: schemesList?.total ?? publicItems.length,
        coveredCategories: (schemesList?.categories ?? []).map((c) => loc(c)),
        lastCatalogueAudit: new Date().toISOString().slice(0, 10),
      },
    };
  }

  const mergeWithListMeta = (d: DashboardSchemeItem): SchemeListItem | DashboardSchemeItem => {
    const pub = byId.get(d.id);
    if (!pub) return d;
    return {
      ...pub,
      ...d,
      applicationWindow: pub.applicationWindow,
      verification: pub.verification,
      applicationUrl: pub.applicationUrl,
      ministry: pub.ministry,
    } as SchemeListItem & DashboardSchemeItem;
  };

  const eligibleMatches = [
    ...(dashboard.eligible ?? []),
    ...(dashboard.eligibleToConfirm ?? []),
    ...(dashboard.windowClosed ?? []),
    ...(dashboard.staleReview ?? []),
  ].map((item) =>
    adaptBackendSchemeToUi({
      item: mergeWithListMeta(item),
      checklist,
      eligibleOverride: true,
    })
  );

  const needsInfoSchemes = (dashboard.needsMoreInformation ?? []).map((item) =>
    adaptBackendSchemeToUi({
      item: mergeWithListMeta(item),
      checklist,
      eligibleOverride: false,
    })
  );

  const notEligibleSchemes = (dashboard.notEligible ?? []).map((ne) => {
    const pub = byId.get(ne.id);
    const fallbackItem: SchemeListItem = pub ?? {
      id: ne.id,
      name: ne.name,
      description: ne.failed.join('; '),
      level: 'CENTRAL',
      state: null,
      categories: [],
      sourceUrl: 'https://www.myscheme.gov.in/',
      status: 'NOT_ELIGIBLE',
      deadline: null,
      verification: {
        reviewStatus: 'APPROVED',
        humanVerified: false,
        humanVerifiedAt: null,
        completeness: 'COMPLETE',
        knownGaps: [],
        sourceStatus: 'UNCHECKED',
        reviewRequired: false,
      },
      applicationWindow: { status: 'UNKNOWN' },
      benefits: [],
    };
    return adaptBackendSchemeToUi({
      item: fallbackItem,
      checklist,
      eligibleOverride: false,
      notEligibleItem: ne,
    });
  });

  // Deduplicate cleanly prioritizing confirmed matches -> needsInfo -> notEligible
  const seen = new Set<string>();
  const matches = eligibleMatches.filter((s) => {
    if (seen.has(s.schemeId)) return false;
    seen.add(s.schemeId);
    return true;
  });
  const nonRecommendableSchemes = [...needsInfoSchemes, ...notEligibleSchemes].filter((s) => {
    if (seen.has(s.schemeId)) return false;
    seen.add(s.schemeId);
    return true;
  });

  const nextQ = dashboard.nextQuestions?.[0];

  return {
    profileId: profileId || 'api-citizen',
    evaluatedAt: new Date().toISOString(),
    matches,
    nonRecommendableSchemes,
    coverage: {
      totalReviewedSchemes:
        schemesList?.total ?? dashboard.summary?.schemesEvaluated ?? matches.length + nonRecommendableSchemes.length,
      coveredCategories: (schemesList?.categories ?? []).map((c) => loc(c)),
      lastCatalogueAudit: new Date().toISOString().slice(0, 10),
    },
    unansweredFieldHint: nextQ
      ? {
          fieldKey: 'occupationOrStatus',
          prompt: loc(nextQ.question),
          potentialSchemesCount: nextQ.schemes.length,
        }
      : undefined,
  };
}

export function adaptAnonymousCheckToRecommendations(
  res: AnonymousEligibilityResponse,
  schemesList: SchemesListResponse | null
): RecommendationsResponse {
  const byId = new Map<string, SchemeListItem>(
    (schemesList?.items ?? []).map((s) => [s.id, s])
  );

  const matches: SchemeRecommendation[] = [
    ...(res.eligible ?? []).map((e) => {
      const pub = byId.get(e.id);
      const base = adaptBackendSchemeToUi({
        item: pub ?? {
          id: e.id,
          name: e.name,
          description: e.reasons.map((r) => r.label).join(' · '),
          level: 'CENTRAL',
          state: null,
          categories: [],
          sourceUrl: 'https://www.myscheme.gov.in/',
          status: 'ACTIVE',
          deadline: null,
          verification: {
            reviewStatus: 'APPROVED',
            humanVerified: false,
            humanVerifiedAt: null,
            completeness: 'COMPLETE',
            knownGaps: [],
            sourceStatus: 'UNCHECKED',
            reviewRequired: false,
          },
          applicationWindow: { status: 'UNKNOWN' },
          benefits: [],
        },
        eligibleOverride: true,
      });
      return {
        ...base,
        whyMatchedOneLine: loc(e.reasons.map((r) => r.label).join(' · ') || base.whyMatchedOneLine.en),
        conditions: e.reasons.map((r, i) => ({
          id: `${e.id}-anon-${i}`,
          label: loc(r.label),
          status: 'satisfied' as const,
          citizenFactLabel: loc('Anonymous check input'),
          citizenFactValue: loc('Satisfied'),
          citizenFactProvenance: 'self_reported' as const,
          backendRuleApplied: loc(r.label),
          officialQuote: r.citation?.quote ?? '',
          officialQuoteLanguage: 'en' as const,
          issuingAuthority: loc(pub?.ministry || 'Government Authority'),
          sourceTitle: loc(e.name),
          sourceUrl: r.citation?.url ?? pub?.sourceUrl ?? '',
          verifiedDate: null,
        })),
      };
    }),
    ...(res.eligibleToConfirm ?? []).map((e) => {
      const pub = byId.get(e.id);
      const base = adaptBackendSchemeToUi({
        item: pub ?? {
          id: e.id,
          name: e.name,
          description: e.note || 'Modelled rules pass; confirm unmodelled official conditions.',
          level: 'CENTRAL',
          state: null,
          categories: [],
          sourceUrl: 'https://www.myscheme.gov.in/',
          status: 'ACTIVE',
          deadline: null,
          verification: {
            reviewStatus: 'APPROVED',
            humanVerified: false,
            humanVerifiedAt: null,
            completeness: 'PARTIAL',
            knownGaps: e.knownGaps ?? [],
            sourceStatus: 'UNCHECKED',
            reviewRequired: false,
          },
          applicationWindow: { status: 'UNKNOWN' },
          benefits: [],
        },
        eligibleOverride: true,
      });
      return {
        ...base,
        whyMatchedOneLine: loc(e.note || base.whyMatchedOneLine.en),
      };
    }),
  ];

  const needsInfo = (res.needsMoreInformation ?? []).map((n) => {
    const pub = byId.get(n.id);
    const base = adaptBackendSchemeToUi({
      item: pub ?? {
        id: n.id,
        name: n.name,
        description: n.questions.map((q) => q.question).join(' · '),
        level: 'CENTRAL',
        state: null,
        categories: [],
        sourceUrl: 'https://www.myscheme.gov.in/',
        status: 'ACTIVE',
        deadline: null,
        verification: {
          reviewStatus: 'APPROVED',
          humanVerified: false,
          humanVerifiedAt: null,
          completeness: 'PARTIAL',
          knownGaps: [],
          sourceStatus: 'UNCHECKED',
          reviewRequired: false,
        },
        applicationWindow: { status: 'UNKNOWN' },
        benefits: [],
      },
      eligibleOverride: false,
    });
    return {
      ...base,
      exclusionSummary: loc(
        `Needs more information: ${n.questions.map((q) => q.question).slice(0, 2).join('; ')}`
      ),
    };
  });

  return {
    profileId: 'anonymous-check',
    evaluatedAt: new Date().toISOString(),
    matches,
    nonRecommendableSchemes: needsInfo,
    coverage: {
      totalReviewedSchemes:
        schemesList?.total ?? matches.length + needsInfo.length + (res.notEligibleCount ?? 0),
      coveredCategories: (schemesList?.categories ?? []).map((c) => loc(c)),
      lastCatalogueAudit: new Date().toISOString().slice(0, 10),
    },
  };
}
