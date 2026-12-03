/**
 * Backend API v1 TypeScript contracts matching FRONTEND_HANDOFF (API.md, openapi.json, examples/responses/*).
 */

export interface BackendCitation {
  n?: number;
  url: string;
  quote: string;
}

export interface ApiFieldError {
  field: string;
  message: string;
}

export interface ApiRootInfo {
  name: string;
  version: string;
  health: string;
  readiness: string;
  meta: string;
  docs: string | null;
  systemLab: string | null;
}

export interface MetaFieldDef {
  type: 'date' | 'enum' | 'boolean' | 'number' | 'string' | 'list';
  label: string;
  question: string;
  values?: string[];
  correctable?: boolean;
}

export interface MetaResponse {
  languages: Array<{ code: string; name: string }>;
  defaultLanguage: string;
  features: {
    onboardingTour?: boolean;
    eligibilityPopup?: boolean;
    freshnessCheck?: boolean;
    documentPathfinder?: boolean;
    [key: string]: boolean | undefined;
  };
  integrations: {
    ai?: boolean;
    governmentData?: boolean;
    translation?: Array<{ name: string; available: boolean }>;
  };
  billing: {
    provider: string;
    sandbox: boolean;
    currency: string;
  };
  uploadMaxMb: number;
  countries?: Array<{
    code: string;
    name: string;
    covered: boolean;
    default?: boolean;
    regionLabel?: string;
    states: Record<string, string>;
  }>;
  institutions?: Array<{
    id: string;
    name: string;
    kind: string;
  }>;
  states: Record<string, string>;
  fields: Record<string, MetaFieldDef>;
}

export interface BackendUser {
  id: string;
  name: string;
  email: string;
  role: 'USER' | 'ADMIN' | string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  user: BackendUser;
  accessToken: string;
  expiresIn: number;
}

export interface GoogleAuthConfigResponse {
  enabled: boolean;
  clientId: string | null;
}

export interface RefreshResponse {
  accessToken: string;
  expiresIn: number;
}

export interface DocumentValidityItem {
  docType: string;
  expiresOn: string | null;
  daysRemaining: number | null;
  status: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'UNKNOWN';
}

export interface ProfileClarification {
  code: string;
  fields: string[];
  question: string;
}

export interface BackendProfileResponse {
  profile: Record<string, unknown>;
  language: string;
  onboardingCompletedAt: string | null;
  exists: boolean;
  fields?: Record<string, MetaFieldDef>;
  clarifications?: ProfileClarification[];
  documentValidity?: DocumentValidityItem[];
}

export interface NewlyEligibleItem {
  id?: string;
  schemeId: string;
  name?: string;
  title?: string;
  body?: string;
  reason?: string;
  category?: string;
}

export interface ProfileUpdateResponse {
  profile: Record<string, unknown>;
  newlyEligible: NewlyEligibleItem[];
  popup: boolean;
  clarifications?: ProfileClarification[];
}

export interface ProfileQuestionItem {
  field: string;
  question: string;
  schemes: string[];
  type?: string;
  values?: string[];
  neededFor?: string;
}

export interface SchemeListItem {
  id: string;
  name: string;
  description: string;
  ministry?: string;
  level: string;
  state: string | null;
  categories: string[];
  sourceUrl: string;
  applicationUrl?: string | null;
  /** Audited application route (see backend data/application-links.js). */
  application?: ApplicationRoute;
  status: string;
  deadline: string | null;
  verification: {
    reviewStatus: string;
    humanVerified: boolean;
    humanVerifiedAt: string | null;
    completeness: string;
    knownGaps: string[];
    verificationMethod?: string;
    ruleVersion?: number;
    reviewedAt?: string;
    lastVerifiedAt?: string;
    sourceStatus: string;
    sourceCheckedAt?: string | null;
    sourceChangedAt?: string | null;
    reviewRequired: boolean;
  };
  applicationWindow: {
    note?: string;
    status: 'OPEN' | 'CLOSED' | 'UNKNOWN';
    deadline?: string | null;
  };
  benefits: Array<{
    text: string;
    citation?: BackendCitation | null;
  }>;
  bankEnrolled?: boolean;
  worthCheckingReason?: string | null;
}

export interface WorthCheckingItem {
  id: string;
  name: string;
  reason: string;
  closingDate: string | null;
  sourceUrl: string;
}

export interface SchemesListResponse {
  items: SchemeListItem[];
  total: number;
  categories: string[];
  worthCheckingNow?: WorthCheckingItem[];
}

export interface SchemeDetailResponse extends SchemeListItem {
  eligibilityRules?: {
    all?: Array<{
      id: string;
      op: string;
      field: string;
      label: string;
      value?: unknown;
      citation?: BackendCitation | null;
    }>;
    any?: Array<{
      id: string;
      op: string;
      field: string;
      label: string;
      value?: unknown;
      citation?: BackendCitation | null;
    }>;
  };
  documents?: Array<{
    docType: string;
    purpose: string;
    citation?: BackendCitation | null;
    required: boolean;
    name: string;
    alternatives?: string[];
    howToGet?: string[];
    officialLinks?: string[];
    citationStatus?: string;
  }>;
  procedure?: Array<{
    step: string;
    citation?: BackendCitation | null;
  }>;
  compatibility?: unknown[];
  caveats?: string[];
  disclaimer?: string;
}

export interface DashboardSchemeItem {
  id: string;
  name: string;
  description: string;
  categories: string[];
  status: 'ELIGIBLE' | 'NEEDS_MORE_INFORMATION' | 'NOT_ELIGIBLE' | string;
  documentReadiness: 'READY' | 'MISSING_DOCUMENTS' | 'UNKNOWN' | string;
  missingDocuments: string[];
  applicationOpen: boolean | null;
  deadline: string | null;
  lastVerifiedAt: string | null;
  sourceUrl: string;
  sourceStatus: string;
  benefits: string[];
  level: string;
  state: string | null;
  category: 'ELIGIBLE_CONFIRMED' | 'ELIGIBLE_TO_CONFIRM' | 'NEEDS_INFO' | 'NOT_ELIGIBLE' | string;
  ruleCompleteness: string;
  knownGaps: string[];
  humanVerified: boolean;
  note?: string;
  relevance?: {
    score: number;
    reasons: string[];
    note?: string;
  };
  questions?: Array<{
    field: string;
    question: string;
    neededFor: string;
  }>;
  blockers?: Array<{
    label: string;
    field: string;
  }>;
  unlockedAt?: string;
  windowStatus?: 'OPEN' | 'CLOSED' | 'UNKNOWN';
}

export interface DashboardNotEligibleItem {
  id: string;
  name: string;
  failed: string[];
}

export interface DashboardResponse {
  profileStatus: {
    exists: boolean;
    completeness: number;
    onboardingCompleted: boolean;
    language: string;
  };
  summary: {
    eligible: number;
    eligibleToConfirm: number;
    staleReview: number;
    windowClosed: number;
    notEligible: number;
    needsMoreInformation: number;
    correctable: number;
    savedCount: number;
    unreadNotifications: number;
    schemesEvaluated: number;
  };
  eligible: DashboardSchemeItem[];
  eligibleToConfirm: DashboardSchemeItem[];
  staleReview: DashboardSchemeItem[];
  windowClosed: DashboardSchemeItem[];
  notEligible: DashboardNotEligibleItem[];
  needsMoreInformation: DashboardSchemeItem[];
  correctableBlockers: DashboardSchemeItem[];
  comingSoon: DashboardSchemeItem[];
  recentlyUnlocked: DashboardSchemeItem[];
  worthCheckingNow?: Array<{
    schemeId: string;
    reason: 'DEADLINE_APPROACHING' | 'NEWLY_MATCHED';
    daysLeft?: number;
    date: string;
    citation?: BackendCitation;
    sourceUrl?: string;
  }>;
  saved: Array<string | { schemeId: string; id?: string; name?: string }>;
  applications: ApplicationRecord[];
  topActions: Array<{
    priority: number;
    label: string;
    sharedAcross: number;
    wouldBecomeEligible: string[];
  }>;
  nextQuestions: Array<{
    field: string;
    question: string;
    schemes: string[];
  }>;
  clarifications?: ProfileClarification[];
  disclaimer: string;
}

export interface EligibilityRuleItem {
  id: string;
  field: string;
  op: string;
  value?: unknown;
  label: string;
  result: 'PASS' | 'FAIL' | 'UNKNOWN';
  reason: string;
  actual: unknown;
  askField?: string;
  correctable?: boolean;
  citation?: BackendCitation | null;
}

export interface EligibilityDocumentItem {
  docType: string;
  purpose: string;
  citation?: BackendCitation | null;
  required: boolean;
  alternatives?: string[];
  satisfiedBy: string | null;
  status: 'AVAILABLE' | 'MISSING' | string;
}

export interface EligibilityDetailResponse {
  scheme: {
    id: string;
    name: string;
    sourceUrl: string;
    lastVerifiedAt: string | null;
    ruleVersion?: number;
  };
  schemeId: string;
  ruleVersionId?: string;
  status: 'ELIGIBLE' | 'NEEDS_MORE_INFORMATION' | 'NOT_ELIGIBLE' | string;
  rules: EligibilityRuleItem[];
  failed: Array<{ label: string; citation?: BackendCitation | null } | string>;
  missingInformation: Array<{
    field: string;
    question: string;
    neededFor: string;
  }>;
  correctableBlockers: Array<{ label: string; field: string }>;
  becomesEligibleOn: string | null;
  documentReadiness: {
    status: 'READY' | 'MISSING_DOCUMENTS' | string;
    items: EligibilityDocumentItem[];
    missing: Array<{ docType: string; alternatives: string[] }>;
  };
  application: {
    windowOpen: boolean | null;
    deadline: string | null;
    windowStatus: 'OPEN' | 'CLOSED' | 'UNKNOWN';
  };
  assurance: {
    completeness: string;
    knownGaps: string[];
    humanVerified: boolean;
    confidence: string;
  };
  clarifications?: ProfileClarification[];
  disclaimer: string;
  caveats: string[];
}

export interface EligibilitySimulateResponse {
  hypothetical: boolean;
  changes: Record<string, unknown>;
  actualStatus: string;
  hypotheticalStatus: string;
  result: {
    status: string;
    failed: unknown[];
    documentReadiness: EligibilityDetailResponse['documentReadiness'];
  };
  label: string;
}

export interface DecisionReceipt {
  id: string;
  schemeId: string;
  referenceDate?: string;
  createdAt: string;
  status?: string;
  ruleVersionId?: string;
  summary?: unknown;
  answers?: Record<string, unknown>;
}

export interface AnonymousEligibilityResponse {
  stored: false;
  eligible: Array<{
    id: string;
    name: string;
    documentReadiness: string;
    missingDocuments: string[];
    reasons: Array<{ label: string; citation?: BackendCitation | null }>;
    relevance?: { score: number; reasons: string[]; note?: string };
  }>;
  eligibleToConfirm: Array<{
    id: string;
    name: string;
    knownGaps?: string[];
    note?: string;
  }>;
  needsMoreInformation: Array<{
    id: string;
    name: string;
    questions: Array<{ field: string; question: string; neededFor: string }>;
  }>;
  notEligibleCount: number;
  disclaimer: string;
}

export interface ScamCheckResponse {
  result: 'CHECKED_CLAIMS_SUPPORTED' | 'UNVERIFIED' | 'SUSPICIOUS' | 'CONTRADICTED';
  schemeMatch: 'MATCHED' | 'UNVERIFIED_SCHEME' | string;
  matchedSchemes: Array<{
    id: string;
    name: string;
    approved: boolean;
    availableForChecks: boolean;
    reviewStatus: string;
    humanVerified: boolean;
    lastVerifiedAt: string | null;
    sourceUrl?: string | null;
    applicationUrl?: string | null;
  }>;
  claims: Array<{
    type: string;
    outcome: string;
    detail?: string;
  }>;
  links: Array<{
    url?: string;
    classification: string;
    reasons?: string[];
    outcome?: string;
  }>;
  riskIndicators: string[];
  safeActions: string[];
  ruleVersion?: string;
  lastVerifiedAt?: string | null;
  coverage?: string;
  stored: boolean;
}

export interface DocumentsListResponse {
  uploaded?: Array<{
    docType: string;
    name?: string;
    source: string;
    expiresOn: string | null;
    expired: boolean;
    createdAt: string;
    rawFileStored?: boolean;
    mimeType?: string | null;
    sizeBytes?: number | null;
    storedAt?: string | null;
    retentionUntil?: string | null;
    authenticityStatus?: string;
    fileUnavailableReason?: string | null;
  }>;
  held?: string[];
  declared?: string[];
  uploads?: Array<{
    id: string;
    docType?: string;
    status?: string;
    createdAt?: string;
    expiresOn?: string | null;
    extractedFields?: Record<string, unknown>;
  }>;
  extractions?: Array<{
    id: string;
    docType?: string;
    status?: string;
    extractedFacts?: Record<string, unknown>;
  }>;
  catalog?: Array<{
    id: string;
    docType?: string;
    name: string;
    howToGet?: string[];
    officialLinks?: string[];
    alternatives?: string[];
  }>;
  documentValidity?: DocumentValidityItem[];
}

export interface DocumentViewResponse {
  found?: boolean;
  available: boolean;
  reason?: string;
  docType?: string;
  mimeType?: string;
  sizeBytes?: number | null;
  retentionUntil?: string | null;
  authenticityStatus?: string;
  url?: string;
  expiresAt?: string;
  expiresInSeconds?: number;
  provider?: string;
}

export interface DocumentChecklistItem {
  docType: string;
  name: string;
  status: 'AVAILABLE' | 'MISSING';
  alternatives: string[];
  satisfiedBy: string | null;
  neededFor: Array<{
    schemeId: string;
    name: string;
    eligibility: string;
    purpose: string;
    citation?: BackendCitation | null;
  }>;
  howToGet: string[];
  officialLinks: string[];
  guidanceType?: string;
}

export interface DocumentChecklistResponse {
  checklist: DocumentChecklistItem[];
  missingCount: number;
  requirementsKnown?: boolean;
  statusNote?: string | null;
}

export interface DocumentExtractionResponse {
  extractionId?: string;
  docType?: string;
  docName?: string | null;
  detectedDocType?: string | null;
  fileSignature?: string;
  fields?: Record<string, unknown>;
  suggestions?: Record<string, unknown>;
  method?: string;
  warnings?: string[];
  expired?: boolean;
  verificationStatus?: 'VERIFIED' | 'REJECTED';
  contentMatchStatus?: 'MATCHED' | 'MISMATCH' | 'UNCERTAIN' | 'REJECTED';
  authenticityStatus?: 'NOT_GOVERNMENT_VERIFIED' | string;
  verificationReason?: string;
  reuploadRequired?: boolean;
  disclaimer?: string;
  rawFileStored?: boolean;
  storageStatus?: 'TEMP_PENDING' | 'STORED' | 'NOT_STORED' | string;
  statusSummary?: {
    declaredAvailable: boolean;
    fileUploaded: boolean;
    contentMatched: boolean;
    authenticityVerified: boolean;
  };
  inconsistencies?: Array<{ field: string; profileValue: unknown; documentValue: unknown; message: string }>;
  next?: string;
}

export interface DocumentDiscrepanciesResponse {
  discrepancies: Array<{
    field: string;
    profileValue?: unknown;
    extractedValue?: unknown;
    docType?: string;
    message?: string;
  }>;
}

export interface PathfinderRenewalItem {
  docType?: string;
  title?: string;
  issuer: string;
  officialLinks: string[];
  statusDetail: string;
  missingPrerequisites: string[] | null;
  evidence?: Array<BackendCitation | string>;
}

export interface PathfinderResponse {
  hypothetical?: boolean;
  label?: string;
  method?: string;
  complete?: boolean;
  objective?: string;
  plan: Array<{
    step: number;
    actionId: string;
    title: string;
    provides?: string[];
    requires?: string[][];
    satisfies?: Array<{ targetId: string; requirementIndex: number; evidence: string[] }>;
    targetsHelped: string[];
    targetsHelpedNames?: string[];
    providesNames?: string[];
    cost?: { inr: number | null; basis: string };
    visits?: number;
    days?: number | null;
    reason: string;
    citation?: BackendCitation | null;
  }>;
  readyBefore: string[];
  readyAfter: string[];
  newlyReady: string[];
  remaining: Array<{
    targetId?: string;
    schemeId?: string;
    name?: string;
    reason: string;
  }>;
  totals: {
    actions: number;
    visits: number;
    knownCostInr: number;
    actionsWithUnknownCost: number;
    costNote?: string;
    budgetInr: number | null;
  };
  cycles: Array<string | { message?: string; nodes?: string[] }>;
  renewals?: PathfinderRenewalItem[];
  graph?: {
    nodes: Array<{
      id: string;
      type: 'action' | 'evidence' | 'application' | string;
      label: string;
      ready?: boolean;
      alreadyReady?: boolean;
      held?: boolean;
      obtainedByPlan?: boolean;
      step?: number;
    }>;
    edges: Array<{
      from: string;
      to: string;
      kind: 'REQUIRED' | 'ANY_OF' | 'PROVIDES' | string;
      group?: number;
    }>;
  };
  comparison?: {
    duplicateActionsAvoided: number;
    note?: string;
  };
  notConsidered?: Array<{
    schemeId: string;
    status: string;
    reason: string;
  }>;
}

export interface BarriersResponse {
  actionPlan: Array<{
    priority: number;
    key: string;
    type: string;
    docType?: string;
    field?: string;
    label: string;
    alternatives?: Array<{ docType: string; name: string }>;
    citation?: BackendCitation | null;
    resolution?: {
      kind: string;
      docType?: string;
      title: string;
      issuer?: string;
      steps: string[];
      officialLinks: string[];
      guidanceType?: string;
      citation?: BackendCitation | null;
    } | null;
    affects: Array<{ schemeId: string; schemeName: string; blocks: string }>;
    sharedAcross: number;
    hypothetical?: {
      change: Record<string, unknown>;
      label: string;
      wouldBecomeEligible: string[];
      wouldBecomeApplicationReady: string[];
    };
  }>;
  sharedBlockers: BarriersResponse['actionPlan'];
  questionsToAnswer: ProfileQuestionItem[];
  nonCorrectableNote?: string;
}

export interface ConflictsResponse {
  enrolments: Array<{ schemeId: string; status: string }>;
  enrolmentConflicts: Array<{
    schemeId: string;
    schemeName: string;
    status: 'CONFIRMED_CONFLICT' | 'POTENTIAL_CONFLICT' | string;
    causedBy?: { schemeId: string; holder: string; memberRef?: string };
    restriction?: {
      ruleId: string;
      label: string;
      citation?: BackendCitation | null;
    };
    explanation: string;
    certainty?: string;
    needsClarification?: boolean;
    clarification?: { question?: string; fields?: string[] } | string | null;
    withdrawalAdvice: string;
  }>;
  pairwise: Array<{
    schemes: [string, string];
    status: 'COMPATIBLE' | 'CONDITIONAL' | 'CONFIRMED_CONFLICT' | 'UNKNOWN';
    reason: string;
    citations?: BackendCitation[];
    documented?: boolean;
  }>;
  prerequisites?: Array<{
    schemeId: string;
    requires: string;
    status: string;
    note?: string;
  }>;
  contradictions?: Array<{
    field: string;
    profileValue: unknown;
    impliedValue: unknown;
    causedBy: string;
    holder: string;
    message: string;
  }>;
  summary: {
    confirmedConflicts: number;
    potentialConflicts: number;
    conditionalPairs: number;
    documentedCompatiblePairs: number;
    unknownPairs: number;
  };
  switchTradeoffs?: PortfolioSwitchOption[];
}

export interface PortfolioSwitchOption {
  type: 'DROP_CURRENT_FOR_CANDIDATE' | 'SELECTED_OVER_EXCLUDED' | string;
  dropScheme: {
    schemeId: string;
    name: string;
    participation: string;
    benefitKind: string;
    annualCashInr: number | null;
    benefitText?: string | null;
  };
  unlockScheme: {
    schemeId: string;
    name: string;
    eligibility: string;
    benefitKind: string;
    annualCashInr: number | null;
    benefitText?: string | null;
  };
  netAnnualCashDeltaInr: number | null;
  verdict: 'GAIN' | 'LOWER_CASH' | 'EQUAL_CASH' | 'TRADE_OFF' | string;
  reason: string;
  citation?: BackendCitation | null;
  caution: string;
}

export interface CompatibilityResponse {
  pairs: Array<{
    schemes: string[];
    status: 'COMPATIBLE' | 'CONDITIONAL' | 'CONFIRMED_CONFLICT' | 'UNKNOWN';
    reason: string;
    citations?: BackendCitation[];
  }>;
  dependencies?: unknown[];
  recommendedCombination?: {
    schemes: string[];
    excluded: Array<{ schemeId: string; reason: string }>;
    verifiedCompatiblePairs: number;
    pairsNeedingConfirmation: unknown[];
    note?: string;
  };
}

export interface PortfolioAmountRange {
  minInr: number;
  maxInr: number;
  certain: boolean;
}

export interface PortfolioGroupTotal {
  recurringCashPerYear: PortfolioAmountRange;
  oneTimeCash: PortfolioAmountRange;
  includedSchemes: string[];
  overlapGroups: unknown[];
  notAddedToTotals: Array<{
    schemeId: string;
    kind: string;
    reason: string;
  }>;
}

export interface PortfolioEntry {
  schemeId: string;
  name: string;
  categories: string[];
  participation: string;
  eligibility: string;
  benefitStatus:
    | 'USER_REPORTED_APPROVED'
    | 'USER_REPORTED_HELD'
    | 'APPLIED_PENDING'
    | 'BLOCKED_BY_EXISTING_ENROLMENT'
    | 'POTENTIAL'
    | 'POTENTIAL_TO_CONFIRM'
    | 'NOT_YET_DETERMINED'
    | string;
  benefit: {
    kind: string;
    monetary: boolean;
    summable: boolean;
    note: string;
    text: string;
    citation?: BackendCitation | null;
    annualInr?: number;
    monthlyInr?: number;
    annualCostInr?: number;
    costNote?: string;
    scopeNote?: string;
  };
  blockedBy?: ConflictsResponse['enrolmentConflicts'];
  application?: {
    windowOpen: boolean | null;
    deadline: string | null;
    windowStatus: 'OPEN' | 'CLOSED' | 'UNKNOWN';
  };
  nextActions: Array<{
    type: string;
    text: string;
    docType?: string;
    field?: string;
    url?: string;
    knownGaps?: string[];
  }>;
}

export interface PortfolioResponse {
  entries: PortfolioEntry[];
  recommendation:
    | {
        locked: true;
        reason: string;
        message: string;
      }
    | {
        locked?: false;
        selected: string[];
        excluded: Array<{
          schemeId: string;
          reason: string;
          conflictsWith?: string[];
          explanation?: string;
          details?: unknown[];
        }>;
        switchOptions?: PortfolioSwitchOption[];
        method?: string;
        nodesExplored?: number;
        objective?: string;
        conditionalPairs?: unknown[];
        unknownPairs?: number;
      };
  totals: {
    userReported?: PortfolioGroupTotal;
    pendingApplications?: PortfolioGroupTotal;
    potentialConfirmed?: PortfolioGroupTotal;
    potentialToConfirm?: PortfolioGroupTotal;
    crossGroupOverlaps?: unknown[];
    note?: string;
  };
  conflicts: ConflictsResponse;
  prerequisites?: unknown[];
  disclaimer: string;
  plan?: string;
}

export interface PortfolioCompareItem {
  schemeId: string;
  name: string;
  rawStatus: string;
  eligibility: string;
  participation: string;
  alreadyHeld: boolean;
  annualCashInr: number | null;
  benefit: PortfolioEntry['benefit'];
  failedRules: string[];
  missingCount: number;
  blockedBy: Array<{
    causedBy?: { schemeId?: string; holder?: string };
    status: string;
    explanation: string;
  }>;
  sourceUrl: string;
}

export interface PortfolioCompareResponse {
  verdict: 'GO_FOR_ONE' | 'GO_FOR_ALL' | 'GO_FOR_NEITHER' | 'CONDITIONAL';
  recommendedSchemeIds: string[];
  headline: string;
  summary: string;
  bullets: string[];
  reasonsByScheme: Array<{
    schemeId: string;
    stance: 'RECOMMENDED' | 'AVOID_OR_WAIT' | 'OPTIONAL' | 'CONFIRM_FIRST';
    reason: string;
  }>;
  citations: Array<{ n: number; url: string; quote: string }>;
  pairs: CompatibilityResponse['pairs'];
  items: PortfolioCompareItem[];
  mode: 'ai' | 'verified_template' | 'fallback' | 'verified_template_plan_limit' | 'verified_template_after_rejection';
  model?: string | null;
  fallbackReason?: string;
  grounded: boolean;
  quota?: AssistantChatResponse['quota'];
}

export interface FamilyMemberSummary {
  id: string;
  relationship: 'SPOUSE' | 'CHILD' | 'PARENT' | 'GRANDPARENT' | 'SIBLING' | 'GRANDCHILD' | 'OTHER_RELATIVE';
  isMinor: boolean;
  displayName?: string | null;
  facts?: Record<string, unknown>;
  enrolments?: Array<{ schemeId: string; status: string }>;
  inheritHousehold?: boolean;
  consentMethod?: string;
  enrolmentCount?: number;
  factCount?: number;
  updatedAt: string;
}

export interface FamilyListResponse {
  members: FamilyMemberSummary[];
  limit: number;
  planId: string;
}

export interface FamilyEligibilityResponse {
  subject: {
    type: 'MEMBER';
    memberId: string;
    relationship: string;
    isMinor: boolean;
    displayName?: string | null;
    inheritedFields: string[];
  };
  results: Array<{
    schemeId: string;
    name: string;
    status: string;
    category: string;
    failed: Array<{ label: string; citation?: BackendCitation | null }>;
    missingInformation: Array<{ field: string; question: string; neededFor: string }>;
    documentReadiness: string;
    application: { windowOpen: boolean | null; deadline: string | null; windowStatus: string };
  }>;
}

export interface HouseholdPlanResponse {
  people: Array<{
    subject: {
      type: 'SELF' | 'MEMBER';
      memberId?: string;
      relationship?: string;
      isMinor?: boolean;
      displayName?: string | null;
      inheritedFields?: string[];
    };
    recommended: string[];
    excluded: Array<{ schemeId: string; reason: string }>;
    conflicts: ConflictsResponse;
    totals: PortfolioResponse['totals'];
    nextActions: Array<{ schemeId: string; type: string; text: string; url?: string }>;
  }>;
  note: string;
}

export interface ApplicationRecord {
  id: string;
  schemeId: string;
  status: 'PLANNING' | 'DOCUMENTS_READY' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';
  notes?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface NotificationItem {
  id: string;
  userId?: string;
  type:
    | 'NEWLY_ELIGIBLE'
    | 'RULES_CHANGED'
    | 'DEADLINE_APPROACHING'
    | 'DOCUMENT_EXPIRING'
    | 'APPLICATION_REMINDER'
    | 'SUBSCRIPTION'
    | string;
  schemeId: string | null;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
  /** Official source of the event (e.g. the data.gov.in register a scheme was found in). */
  sourceUrl?: string | null;
  meta?: {
    discoveredAt?: string;
    sourcePublishedAt?: string | null;
    sourceTitle?: string;
    newCount?: number;
    dateMeaning?: string;
  } | null;
}

export interface NotificationPreferenceItem {
  type: string;
  enabled: boolean;
  canDisable: boolean;
  description: string;
}

export interface NotificationPreferencesResponse {
  types: NotificationPreferenceItem[];
  dailyCap?: number;
}

export interface AssistantChatResponse {
  schemesDiscussed: Array<{ id: string; status: string }>;
  intent: string | null;
  language: string;
  translationReview?: string;
  answer: string;
  citations: BackendCitation[];
  grounded: boolean;
  groundingNote?: string | null;
  navigateTo?: {
    route: string;
    description: string;
  } | null;
  askField?: { field: string; question: string } | null;
  followUp?: string;
  mode:
    | 'verified_template'
    | 'ai'
    | 'verified_template_plan_limit'
    | 'verified_template_after_rejection'
    | 'fallback'
    | string;
  fallbackReason?: string | null;
  note?: string | null;
  quota?: {
    used: number;
    limit: number;
    remaining: number;
    resetsAt: string;
    charged: boolean;
    /** Credits charged for this request (0.5 for greetings, 1 for AI answers, 0 when not charged). */
    cost?: number;
    planId: string;
  } | null;
  timings?: {
    model?: string;
    totalMs?: number;
    [key: string]: unknown;
  };
  subject?: {
    type: 'SELF' | 'MEMBER';
    memberId?: string;
  };
}

export interface PlanEntitlements {
  aiAssistantDaily: number;
  familyMembers: number;
  advancedPortfolio: boolean;
  householdPlanning: boolean;
  reportExport: boolean;
  [key: string]: number | boolean;
}

export interface PlanDefinition {
  id: 'free' | 'plus' | string;
  name: string;
  priceInr: number;
  periodDays: number | null;
  prices?: Array<{
    interval: 'monthly' | 'yearly';
    priceInr: number;
    periodDays: number;
  }>;
  entitlements: PlanEntitlements;
  fairUse?: string;
}

export interface BillingPlansResponse {
  plans: PlanDefinition[];
  alwaysFree: string[];
  currency: string;
  pricingNote: string;
}

export interface BillingUsageResponse {
  planId: string;
  period: string;
  resetsAt: string;
  features: {
    aiAssistant: {
      used: number;
      limit: number;
      remaining: number;
      unit: string;
      note: string;
    };
  };
}

export interface BillingStatusResponse {
  planId: 'free' | 'plus' | string;
  planName: string;
  entitlements: PlanEntitlements;
  subscription: {
    status: 'ACTIVE' | 'CANCELED' | string;
    planId: string;
    interval: 'monthly' | 'yearly';
    currentPeriodEnd: string;
    cancelAtPeriodEnd: boolean;
    provider: string;
  } | null;
  usage: BillingUsageResponse;
  plans?: BillingPlansResponse;
}

export interface BillingCheckoutResponse {
  order: {
    id: string;
    planId: string;
    interval: 'monthly' | 'yearly';
    amountInr: number;
    currency: string;
    status: 'PENDING' | string;
    provider: string;
    createdAt: string;
  };
  replayed?: boolean;
  provider: string;
  sandbox: {
    label: string;
    completeWith?: string;
  };
  governmentFeesNote: string;
}

export interface BillingSandboxCompleteResponse {
  duplicate: boolean;
  result: string;
  userId: string;
  periodEnd: string | null;
  label: string;
}

export interface BillingHistoryResponse {
  orders: Array<{
    id: string;
    planId: string;
    interval: 'monthly' | 'yearly' | null;
    amountInr: number;
    currency: string;
    status: string;
    provider: string;
    createdAt: string;
    periodStart: string | null;
    periodEnd: string | null;
  }>;
}

export interface OnboardingResponse {
  show: boolean;
  completedAt: string | null;
  languages?: string[];
  version?: string;
  language?: string;
  steps?: Array<{
    id: string;
    order: number;
    target: string;
    route: string;
    text: string;
  }>;
}

// ---------------- Live government catalogue & application routes ----------------
export type ApplicationMode = "ONLINE_DIRECT" | "REGISTRATION_ENTRY" | "OFFICIAL_INSTRUCTIONS" | "OFFLINE" | "CLOSED" | "UNKNOWN";

export interface ApplicationRoute {
  mode: ApplicationMode | string;
  modeLabel?: string;
  label?: string | null;
  online?: boolean;
  url: string | null;
  note?: string | null;
  linkStatus?: "WORKING" | "BROKEN" | "UNCHECKED" | "NO_LINK" | string;
  lastChecked?: string | null;
}

export interface CatalogEntry {
  id: string;
  country?: string;
  name: string;
  ministry: string | null;
  level: "CENTRAL" | "STATE" | string;
  state: string | null;
  categories: string[];
  categoriesInferred?: boolean;
  description: string | null;
  source: string;
  sourceTitle: string;
  sourceOrg: string | null;
  sourceUrl: string;
  sourcePublishedAt: string | null;
  discoveredAt: string;
  lastSeenAt: string;
  status: string;
  application: { mode: string; url: string | null; note: string | null };
  linkedSchemeId: string | null;
  eligibility: "VERIFICATION_PENDING" | "VERIFIED_RULES_AVAILABLE" | "BROWSE_ONLY" | string;
  eligibilityNote: string;
}

export interface CatalogListResponse {
  items: CatalogEntry[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
  country?: string;
  browseOnly?: boolean;
  verified: Array<SchemeListItem & {
    eligibility: string;
    eligibilityNote: string;
    bankChannel?: {
      bankId: string;
      role: string;
      basis: string;
      productType: string;
      citation?: BackendCitation | null;
    } | null;
  }>;
  servedFrom: string;
}

export interface CatalogFacetsResponse {
  country?: string;
  levels: Array<{ level: string; count: number }>;
  states: Array<{ state: string; count: number }>;
  categories: Array<{ category: string; count: number }>;
  countries?: Array<{ code: string; name: string; mode?: string; regions: Array<{ code: string; name: string }> }>;
  banks?: Array<{ id: string; name: string; type: string; sourceUrl: string }>;
  needs?: string[];
}

export interface CatalogStatusResponse {
  source: { name: string; api: string; authorised: boolean; kind: string };
  lastSuccessfulSyncAt: string | null;
  lastSuccessfulStatus: string | null;
  lastAttempt: { status: string; startedAt: string; finishedAt: string | null; trigger: string; error: string | null } | null;
  refreshing: boolean;
  servedFrom: string;
  cacheNote: string;
  schedule: string | null;
  counts: { discovered: number; citizenFacing: number; administrativeProgrammes: number; notInLatestSource: number; linkedToVerifiedRules: number; verifiedEligibilityRules: number; browsable: number };
  registers: Array<{ datasetId: string; label: string; title: string | null; publisher: string | null; publisherUpdatedAt: string | null; records: number | null; schemes: number | null; status: string; url: string | null }>;
  notConnected: Array<{ source: string; reason: string }>;
  pilots?: Record<string, {
    country: string;
    mode: string;
    source: { name: string; api: string; keyRequired: boolean; enabled: boolean };
    lastSuccessfulSyncAt: string | null;
    lastSuccessfulStatus: string | null;
    lastAttempt: { status: string; startedAt: string; finishedAt: string | null; error: string | null } | null;
    refreshing: boolean;
    servedFrom: string;
    counts: { listed: number; verifiedEligibilityRules: number };
  }>;
}

export interface SchemeCommentItem {
  id: string;
  schemeId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface SchemeCommentsResponse {
  items: SchemeCommentItem[];
  total: number;
}
