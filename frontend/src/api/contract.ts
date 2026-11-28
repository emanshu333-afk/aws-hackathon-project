/**
 * FairShare Backend Contract Mirror (§9)
 * Re-exports core domain types alongside the §9 canonical interfaces so
 * backend integration and schema validation share one source of truth.
 */
export type Verdict = 'eligible' | 'needs_info' | 'not_eligible';
export type LocalizedString = Record<string, string>;

export interface RuleResult {
  ruleId: string;
  label: LocalizedString;
  passed: boolean | null;
  requirement: string;
  userValue?: string;
  sourceUrl: string;
  sourceSentence: string;
  lastVerified: string;
}

export interface SchemeResult {
  schemeId: string;
  name: LocalizedString;
  benefit: LocalizedString;
  category: string;
  verdict: Verdict;
  rules: RuleResult[];
  missingFields: string[];
  combinableWith: string[];
  eligibleSince?: string;
  becomesEligibleOn?: string;
  sourceUrl: string;
  lastVerified: string;
  officialPageChangedAt?: string;
  documents: Array<{
    docId: string;
    name: LocalizedString;
    required: boolean;
    howToGet: {
      authority: string;
      where: string;
      cost?: string;
      time?: string;
      url?: string;
    };
  }>;
  steps: Array<{
    order: number;
    text: LocalizedString;
    where?: string;
    when?: string;
    why?: string;
  }>;
}

export * from '../types/yojana';
