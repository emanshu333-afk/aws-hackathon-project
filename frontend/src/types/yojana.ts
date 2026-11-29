export type Language = 'en' | 'hi' | 'pa';
export type DataMode = 'demo' | 'api';
export type TextScale = 'md' | 'lg' | 'xl';

export interface LocalizedText {
  en: string;
  hi: string;
  pa?: string;
}

export function pickLocalized(
  text: LocalizedText,
  lang: Language
): { value: string; fallbackToEn: boolean } {
  if (lang === 'hi' && text.hi) return { value: text.hi, fallbackToEn: false };
  if (lang === 'pa' && text.pa) return { value: text.pa, fallbackToEn: false };
  if (lang === 'pa' && !text.pa) return { value: text.en, fallbackToEn: true };
  return { value: text.en, fallbackToEn: false };
}

export function getText(text: LocalizedText, lang: Language): string {
  return pickLocalized(text, lang).value;
}

export type FactProvenance =
  | 'self_reported'
  | 'extracted_confirmed'
  | 'officially_verified';

export type ApplicationWindowStatus = 'open' | 'upcoming' | 'closed' | 'unconfirmed';

export type DocumentReadinessSummary = 'all_ready' | 'missing_some' | 'unconfirmed';

export type ExistingBenefitCompatibility = 'allowed' | 'prohibited' | 'unconfirmed';

export type ReviewStatus = 'verified' | 'review_pending' | 'suspended';

export type SchemeDomainCategory =
  | 'education'
  | 'employment'
  | 'farming'
  | 'housing'
  | 'healthcare'
  | 'social_welfare';

export interface FreshnessState {
  lastVerifiedByReviewer: string | null;
  lastChecked: string | null;
  sourceChangeDetected: boolean;
  latestCheckUnavailable: boolean;
  reviewStatus: ReviewStatus;
  reviewerNote?: LocalizedText;
}

export interface CitizenProfile {
  id: string;
  label: LocalizedText;
  isTemporary: boolean;
  scenarioId?: string;
  fullName: string;
  ageYears: number;
  dateOfBirth: string;
  stateCode: string;
  annualFamilyIncomeInr: number | null;
  educationStage: 'class_12_passed' | 'undergraduate' | 'postgraduate' | 'diploma' | 'none';
  courseMode: 'regular_full_time' | 'distance_online' | 'not_enrolled';
  class12Percentile: number | null;
  category: 'general' | 'sc' | 'st' | 'obc' | 'ews';
  occupationOrStatus: 'student' | 'farmer' | 'artisan' | 'unemployed';
  currentBenefitsReceived: string[];
  benefitsAppliedFor: string[];
  hasGapYearAfter12: boolean | null;
  isHosteller: boolean | null;
  factProvenance: Record<string, FactProvenance>;
}

export interface EligibilityCondition {
  id: string;
  label: LocalizedText;
  status: 'satisfied' | 'failed' | 'unconfirmed';
  citizenFactLabel: LocalizedText;
  citizenFactValue: LocalizedText;
  citizenFactProvenance: FactProvenance;
  backendRuleApplied: LocalizedText;
  /** Exact official sentence preserved verbatim without translation rewrite */
  officialQuote: string;
  officialQuoteLanguage: 'en' | 'hi';
  issuingAuthority: LocalizedText;
  sourceTitle: LocalizedText;
  sourceUrl: string;
  /** Only shown when supplied by backend/reviewed record */
  documentLocation?: string;
  verifiedDate: string | null;
}

export interface DocumentOcrSample {
  fieldLabel: LocalizedText;
  extractedValue: string;
  displayValue: LocalizedText;
  targetProfileField: 'annualFamilyIncomeInr' | 'class12Percentile';
  parsedNumericValue: number;
}

export interface DocumentRequirement {
  id: string;
  name: LocalizedText;
  purpose: LocalizedText;
  status: 'have' | 'needed';
  acceptedAlternatives?: LocalizedText[];
  provenance: FactProvenance;
  ocrDemoSupported?: boolean;
  ocrMockSample?: DocumentOcrSample;
  issuingAuthority: LocalizedText;
  prerequisites: LocalizedText[];
  officialSteps: LocalizedText[];
  destinationName: LocalizedText;
  destinationUrl?: string;
  sourceTitle: LocalizedText;
  sourceUrl: string;
  /** Optional operational details: rendered ONLY when supplied by reviewed backend record */
  feeInfo?: LocalizedText;
  openingHours?: LocalizedText;
  appointmentInfo?: LocalizedText;
  processingTime?: LocalizedText;
}

export interface GuideStep {
  text: LocalizedText;
  citation: {
    label: LocalizedText;
    url: string;
    location?: string;
  };
}

export interface GuideAnswer {
  questionId: string;
  question: LocalizedText;
  steps: GuideStep[];
  missingDetailsNotice?: LocalizedText;
  partialAnswer: boolean;
}

export interface MatchTransitionEvent {
  id: string;
  schemeId: string;
  type: 'new_since_last_check' | 'birthday_age_transition' | 'rule_exclusion_changed';
  acknowledged: boolean;
  changedCondition: LocalizedText;
  simulationLabel?: LocalizedText;
  ageReferenceDate?: string;
}

export interface SchemeRecommendation {
  schemeId: string;
  category?: SchemeDomainCategory;
  shortCode?: string;
  title: LocalizedText;
  shortTitle?: LocalizedText;
  subtitle?: LocalizedText;
  homeReasonOneLine?: LocalizedText;
  isSyntheticRecord?: boolean;
  ministryOrDepartment: LocalizedText;
  benefitSummary: LocalizedText;
  eligible: boolean;
  recommendable: boolean;
  whyMatchedOneLine: LocalizedText;
  exclusionSummary?: LocalizedText;
  windowStatus: ApplicationWindowStatus;
  windowDetail: LocalizedText;
  documentReadiness: DocumentReadinessSummary;
  existingBenefitCompatibility: ExistingBenefitCompatibility;
  compatibilityDetail: LocalizedText;
  officialSourceTitle: LocalizedText;
  officialSourceUrl: string;
  applyDestinationName: LocalizedText;
  applyDestinationUrl: string;
  /** Audited application route mode (ONLINE_DIRECT, REGISTRATION_ENTRY, OFFICIAL_INSTRUCTIONS, OFFLINE, CLOSED, UNKNOWN). */
  applyMode?: string;
  applyModeLabel?: string;
  applyNote?: string | null;
  freshness: FreshnessState;
  conditions: EligibilityCondition[];
  documents: DocumentRequirement[];
  guideAnswers: GuideAnswer[];
  matchEvent?: MatchTransitionEvent;
}

export interface CatalogueCoverageInfo {
  totalReviewedSchemes: number;
  coveredCategories: LocalizedText[];
  lastCatalogueAudit: string;
}

export interface RecommendationsResponse {
  profileId: string;
  evaluatedAt: string;
  matches: SchemeRecommendation[];
  nonRecommendableSchemes: SchemeRecommendation[];
  coverage: CatalogueCoverageInfo;
  unansweredFieldHint?: {
    fieldKey: keyof CitizenProfile;
    prompt: LocalizedText;
    potentialSchemesCount: number;
  };
}

export interface AuthSession {
  authenticated: boolean;
  isDemoSession: boolean;
  accountId: string;
  displayName: string;
  authLabel: LocalizedText;
}

export interface ReviewQueueItem {
  id: string;
  schemeId: string;
  schemeName: LocalizedText;
  ruleLabel: LocalizedText;
  sourceExcerpt: string;
  highlightedClause: string;
  sourceUrl: string;
  extractedThreshold: string;
  confidencePercent: number;
  status: 'pending' | 'approved' | 'rejected';
  lastVerified: string;
}

export interface SystemMeta {
  totalVerifiedSchemes: number;
  lastSyncIso: string;
}
