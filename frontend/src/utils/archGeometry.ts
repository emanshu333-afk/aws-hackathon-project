import type { TranslationKey } from '../i18n/translations';

/** The four citizen services reachable from the dashboard. */
export type ArchJourneyStep = 'scam' | 'eligibility' | 'documents' | 'explore';

export interface ServiceStepConfig {
  id: ArchJourneyStep;
  labelKey: TranslationKey;
}

/** Display order on the dashboard: the most common task first. */
export const SERVICE_STEPS: ServiceStepConfig[] = [
  { id: 'eligibility', labelKey: 'archStepEligibility' },
  { id: 'documents', labelKey: 'archStepDocuments' },
  { id: 'explore', labelKey: 'archStepApply' },
  { id: 'scam', labelKey: 'archStepProfile' },
];
