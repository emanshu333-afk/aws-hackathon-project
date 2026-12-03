import type { CatalogEntry, SchemeListItem } from '../types/backend';
import type { Language, SchemeRecommendation } from '../types/yojana';

export type HelpNeedId = 'all' | 'education' | 'health' | 'work' | 'farming' | 'family';

export interface NeedChoice {
  id: HelpNeedId;
  label: Record<Language, string>;
  categories: string[];
}

export const HELP_NEEDS: NeedChoice[] = [
  {
    id: 'education',
    label: { en: 'Education', hi: 'शिक्षा', pa: 'ਸਿੱਖਿਆ' },
    categories: ['education', 'scholarship', 'skills'],
  },
  {
    id: 'health',
    label: { en: 'Health', hi: 'स्वास्थ्य', pa: 'ਸਿਹਤ' },
    categories: ['healthcare', 'health', 'maternity', 'insurance'],
  },
  {
    id: 'work',
    label: { en: 'Work', hi: 'काम व रोज़गार', pa: 'ਕੰਮ ਅਤੇ ਰੁਜ਼ਗਾਰ' },
    categories: ['employment', 'entrepreneurship', 'skills', 'banking', 'financial-inclusion'],
  },
  {
    id: 'farming',
    label: { en: 'Farming', hi: 'खेती-किसानी', pa: 'ਖੇਤੀਬਾੜੀ' },
    categories: ['farming', 'agriculture'],
  },
  {
    id: 'family',
    label: { en: 'Family', hi: 'परिवार व घर', pa: 'ਪਰਿਵਾਰ ਅਤੇ ਘਰ' },
    categories: ['social_welfare', 'family', 'family-support', 'pension', 'housing', 'women', 'disability'],
  },
];

export function matchesHelpNeed(
  need: HelpNeedId,
  scheme: SchemeRecommendation,
  backendCategories: string[] = [],
  catalogCategories: string[] = []
): boolean {
  if (need === 'all') return true;
  const def = HELP_NEEDS.find((n) => n.id === need);
  if (!def) return true;
  const combined = new Set([
    scheme.category,
    ...backendCategories.map((c) => c.toLowerCase()),
    ...catalogCategories.map((c) => c.toLowerCase()),
  ]);
  for (const cat of def.categories) {
    if (combined.has(cat)) return true;
  }
  const text = `${scheme.title.en} ${scheme.whyMatchedOneLine.en}`.toLowerCase();
  if (need === 'farming') return /\b(farm|kisan|agri|crop|krishi)\b/i.test(text);
  if (need === 'health') return /\b(health|maternity|insurance|bima|medical|hospital|ayushman)\b/i.test(text);
  if (need === 'education') return /\b(scholar|student|education|school|college|tuition)\b/i.test(text);
  if (need === 'work') return /\b(loan|mudra|enterprise|artisan|vishwakarma|employment|vendor|bank)\b/i.test(text);
  if (need === 'family') return /\b(pension|widow|family|house|housing|lpg|ujjwala|disability)\b/i.test(text);
  return false;
}

export type ObviousNextActionKind =
  | 'answer_question'
  | 'review_documents'
  | 'visit_bank'
  | 'open_official';

export interface ObviousNextAction {
  kind: ObviousNextActionKind;
  tab: 'why' | 'need' | 'apply';
  label: Record<Language, string>;
}

export function getObviousNextAction(opts: {
  isNeedsInfo: boolean;
  hasMissingDocs: boolean;
  bankEnrolled: boolean;
  isExcluded: boolean;
}): ObviousNextAction {
  if (opts.isNeedsInfo) {
    return {
      kind: 'answer_question',
      tab: 'why',
      label: {
        en: 'Answer missing question',
        hi: 'बाकी सवाल का जवाब दें',
        pa: 'ਬਾਕੀ ਸਵਾਲ ਦਾ ਜਵਾਬ ਦਿਓ',
      },
    };
  }
  if (!opts.isExcluded && opts.hasMissingDocs) {
    return {
      kind: 'review_documents',
      tab: 'need',
      label: {
        en: 'Review documents',
        hi: 'दस्तावेज़ देखें',
        pa: 'ਦਸਤਾਵੇਜ਼ ਵੇਖੋ',
      },
    };
  }
  if (!opts.isExcluded && opts.bankEnrolled) {
    return {
      kind: 'visit_bank',
      tab: 'apply',
      label: {
        en: 'Visit a bank branch',
        hi: 'बैंक शाखा जाएँ',
        pa: 'ਬੈਂਕ ਸ਼ਾਖਾ ਜਾਓ',
      },
    };
  }
  return {
    kind: 'open_official',
    tab: opts.isExcluded ? 'why' : 'apply',
    label: opts.isExcluded
      ? {
          en: 'See why it did not match',
          hi: 'मेल न खाने का कारण देखें',
          pa: 'ਮੇਲ ਨਾ ਖਾਣ ਦਾ ਕਾਰਨ ਵੇਖੋ',
        }
      : {
          en: 'Open official application page',
          hi: 'आधिकारिक आवेदन पेज खोलें',
          pa: 'ਅਧਿਕਾਰਤ ਅਰਜ਼ੀ ਪੰਨਾ ਖੋਲ੍ਹੋ',
        },
  };
}

export function isSchemeVisibleForRegion(
  selectedState: string,
  meta?: Pick<SchemeListItem, 'level' | 'state'> | Pick<CatalogEntry, 'level' | 'state'> | null
): boolean {
  if (!selectedState) return true;
  if (!meta) return true;
  if (meta.level === 'CENTRAL' || !meta.state) return true;
  return meta.state.toUpperCase() === selectedState.toUpperCase();
}
