/**
 * Profile form logic: which questions apply, given the answers so far.
 *
 * Principles
 * - Never guess. A question is skipped only when another answer makes it irrelevant.
 * - "Implied" answers are filled in only when they follow strictly from what the person
 *   already said (e.g. rural area ⇒ not living in an *urban* house over 200 m²). They are
 *   shown to the person, never hidden, and can be changed by changing the original answer.
 * - Everything else that is skipped stays unanswered (null), so the engine reports
 *   "needs more information", never a false "not eligible".
 */

export type Facts = Record<string, unknown>;

export interface FormSection {
  id: string;
  title: string;
  fields: string[];
}

/** Questions grouped the way a person thinks about their life, not the way the database stores it. */
export const FORM_SECTIONS: FormSection[] = [
  { id: 'about', title: 'About you', fields: ['dateOfBirth', 'gender', 'maritalStatus', 'socialCategory'] },
  { id: 'place', title: 'Where you live', fields: ['state', 'district', 'areaType'] },
  {
    id: 'money',
    title: 'Household and income',
    fields: [
      'annualFamilyIncome',
      'annualPersonalIncome',
      'isBpl',
      'rationCardType',
      'poorHouseholdDeclaration',
      'pmuyOtherCategory',
    ],
  },
  {
    id: 'work',
    title: 'Study and work',
    fields: [
      'educationLevel',
      'employmentStatus',
      'isStudent',
      'occupation',
      'engagedInTraditionalTrade',
      'isGovtEmployeeFamily',
      'isRegularGovtOrPsuEmployee',
      'isAnganwadiOrAshaWorker',
      'plansGreenfieldEnterprise',
      'plansMicroEnterprise',
    ],
  },
  {
    id: 'health',
    title: 'Health and disability',
    fields: [
      'hasDisability',
      'disabilityPercent',
      'severeOrMultipleDisability',
      'hasDwarfism',
      'hasMentalDisability',
      'unableToEarnLivelihood',
      'acidAttackSurvivor',
    ],
  },
  {
    id: 'family',
    title: 'Family situation',
    fields: [
      'isPregnantOrLactating',
      'childOrder',
      'childIsGirl',
      'receivesSimilarMaternityBenefit',
      'breadwinnerDied',
      'breadwinnerAgeAtDeath',
      'parentDeceasedOrIncapacitated',
    ],
  },
  {
    id: 'home',
    title: 'Home and property',
    fields: ['ownsPuccaHouse', 'receivedGovtHouseLast20Years', 'householdHasLpgConnection', 'hasBankAccount'],
  },
  {
    id: 'loans',
    title: 'Loans and benefits you already have',
    fields: [
      'hadPmegpLoanLast5Years',
      'hadMudraOrSvanidhiLoanLast5Years',
      'mudraOrSvanidhiLoanFullyRepaid',
      'familyMemberRegisteredVishwakarma',
      'existingBenefits',
      'documents',
    ],
  },
];

/**
 * Wealth exclusions used by state pension rules. Asked as ONE tick-list
 * ("Does any of these apply?") instead of five separate questions.
 */
export const WEALTH_FIELDS = [
  'isIncomeTaxPayer',
  'ownsCommercialProperty',
  'ownsLandAboveLimit',
  'registeredForVatOrProfessionalTax',
  'hasLargeUrbanHouse',
] as const;

export const WEALTH_LABELS: Record<(typeof WEALTH_FIELDS)[number], string> = {
  isIncomeTaxPayer: 'Someone in the household pays income tax',
  ownsCommercialProperty: 'Owns commercial property (shop, office, godown)',
  ownsLandAboveLimit: 'Owns 2.5 acres or more of irrigated land, or more than 5 acres of barani land',
  registeredForVatOrProfessionalTax: 'Registered for VAT, or pays professional tax',
  hasLargeUrbanHouse: 'Lives in a town or city house larger than 200 sq. metres',
};

/** Clearer wording for gate questions whose answer is used to skip others. */
export const QUESTION_OVERRIDES: Record<string, { question?: string; hint?: string }> = {
  hasDisability: {
    question: 'Do you have a disability?',
    hint: 'Include dwarfism, mental disability, and disability caused by an acid attack. If you answer No, we skip the disability questions.',
  },
  isPregnantOrLactating: { question: 'Are you pregnant, or breastfeeding a baby?' },
  breadwinnerDied: { question: 'Has the main earning member of your household passed away?' },
};

const has = (v: unknown) => v !== undefined && v !== null && v !== '';

interface Rule {
  /** Show the question only when this returns true. */
  showIf: (f: Facts) => boolean;
  /** When hidden, the answer that follows strictly from other answers (if any). */
  implied?: (f: Facts) => unknown;
  /** Plain-language reason shown to the person when the question is skipped. */
  because: (f: Facts) => string;
}

const disabilityGate: Rule = {
  showIf: (f) => f.hasDisability === true,
  because: (f) =>
    f.hasDisability === false
      ? 'You said you have no disability.'
      : 'Answer “Do you have a disability?” first.',
};

const RULES: Record<string, Rule> = {
  // Disability details only after the gate says yes. "No" (which explicitly includes dwarfism,
  // mental disability and acid-attack disability) implies each specific condition is absent.
  disabilityPercent: { ...disabilityGate, implied: (f) => (f.hasDisability === false ? 0 : undefined) },
  severeOrMultipleDisability: { ...disabilityGate, implied: (f) => (f.hasDisability === false ? false : undefined) },
  hasDwarfism: { ...disabilityGate, implied: (f) => (f.hasDisability === false ? false : undefined) },
  hasMentalDisability: { ...disabilityGate, implied: (f) => (f.hasDisability === false ? false : undefined) },
  unableToEarnLivelihood: { ...disabilityGate, implied: (f) => (f.hasDisability === false ? false : undefined) },
  acidAttackSurvivor: disabilityGate,

  // Pregnancy questions do not apply to men.
  isPregnantOrLactating: {
    showIf: (f) => f.gender !== 'male',
    implied: (f) => (f.gender === 'male' ? false : undefined),
    because: () => 'You selected male.',
  },
  childOrder: {
    showIf: (f) => f.isPregnantOrLactating === true,
    because: () => 'Only asked if you are pregnant or breastfeeding.',
  },
  receivesSimilarMaternityBenefit: {
    showIf: (f) => f.isPregnantOrLactating === true,
    because: () => 'Only asked if you are pregnant or breastfeeding.',
  },
  childIsGirl: {
    showIf: (f) => f.isPregnantOrLactating === true && Number(f.childOrder) === 2,
    because: () => 'Only asked for a second child.',
  },

  breadwinnerAgeAtDeath: {
    showIf: (f) => f.breadwinnerDied === true,
    because: () => 'Only asked if the main earning member has passed away.',
  },

  mudraOrSvanidhiLoanFullyRepaid: {
    showIf: (f) => f.hadMudraOrSvanidhiLoanLast5Years === true,
    because: () => 'Only asked if you took a MUDRA or PM SVANidhi loan.',
  },

  // A student is, by definition, currently studying.
  isStudent: {
    showIf: (f) => f.employmentStatus !== 'student',
    implied: (f) => (f.employmentStatus === 'student' ? true : undefined),
    because: () => 'You said you are a student.',
  },
  // Regular government/PSU employment is a kind of employment status.
  isRegularGovtOrPsuEmployee: {
    showIf: (f) => !has(f.employmentStatus) || f.employmentStatus === 'government_employee',
    implied: (f) =>
      has(f.employmentStatus) && f.employmentStatus !== 'government_employee' ? false : undefined,
    because: () => 'Your employment status is not government service.',
  },

  // Ujjwala (PMUY) categories matter only for a woman in a household without an LPG connection.
  poorHouseholdDeclaration: {
    showIf: (f) => f.gender !== 'male' && f.householdHasLpgConnection !== true,
    because: (f) =>
      f.gender === 'male' ? 'Only used for the Ujjwala LPG scheme, which is for women.' : 'Your household already has an LPG connection.',
  },
  pmuyOtherCategory: {
    showIf: (f) => f.gender !== 'male' && f.householdHasLpgConnection !== true,
    because: (f) =>
      f.gender === 'male' ? 'Only used for the Ujjwala LPG scheme, which is for women.' : 'Your household already has an LPG connection.',
  },

  // An urban-house condition cannot apply to someone living in a village.
  hasLargeUrbanHouse: {
    showIf: (f) => f.areaType !== 'rural',
    implied: (f) => (f.areaType === 'rural' ? false : undefined),
    because: () => 'You live in a rural area.',
  },
};

export function isApplicable(field: string, facts: Facts): boolean {
  const rule = RULES[field];
  return rule ? rule.showIf(facts) : true;
}

export function impliedValue(field: string, facts: Facts): unknown {
  const rule = RULES[field];
  if (!rule || rule.showIf(facts) || !rule.implied) return undefined;
  return rule.implied(facts);
}

export function skipReason(field: string, facts: Facts): string | null {
  const rule = RULES[field];
  if (!rule || rule.showIf(facts)) return null;
  return rule.because(facts);
}

/**
 * Builds the payload to save: visible answers as given, implied answers filled in,
 * and stale answers to questions that no longer apply cleared (null).
 */
export function buildFactsPatch(
  fieldKeys: string[],
  draft: Facts,
  normalize: (field: string, raw: unknown) => unknown
): Facts {
  const out: Facts = {};
  for (const k of fieldKeys) {
    if (isApplicable(k, draft)) {
      if (k in draft) out[k] = normalize(k, draft[k]);
      continue;
    }
    const implied = impliedValue(k, draft);
    if (implied !== undefined) out[k] = implied;
    else if (has(draft[k])) out[k] = null;
  }
  return out;
}

/** Readable labels for stored enum values. */
const VALUE_LABELS: Record<string, string> = {
  aay: 'Antyodaya (AAY)',
  phh: 'Priority household (PHH)',
  bpl: 'BPL',
  apl: 'APL',
  none: 'None',
  obc: 'OBC',
  sc: 'SC',
  st: 'ST',
  general: 'General',
  higher_secondary: 'Higher secondary (Class 12)',
  secondary: 'Secondary (Class 10)',
  middle: 'Middle (Class 8)',
  primary: 'Primary (Class 5)',
  salaried_private: 'Salaried (private job)',
  government_employee: 'Government employee',
  self_employed: 'Self-employed',
  daily_wage: 'Daily wage worker',
  agricultural_labourer: 'Agricultural labourer',
  artisan_craftsperson: 'Artisan or craftsperson',
  never_married: 'Never married',
  eshram_card: 'e-Shram card',
  mgnrega_job_card: 'MGNREGA job card',
  pmjay_card: 'Ayushman Bharat (PM-JAY) card',
  pm_kisan: 'PM-KISAN',
  pmjdy_account: 'Jan Dhan account',
  pmsby: 'PMSBY insurance',
  pmjjby: 'PMJJBY insurance',
  apy: 'Atal Pension Yojana',
  pmuy_connection: 'Ujjwala LPG connection',
};

const STATE_NAMES: Record<string, string> = {
  AN: 'Andaman and Nicobar Islands', AP: 'Andhra Pradesh', AR: 'Arunachal Pradesh', AS: 'Assam',
  BR: 'Bihar', CH: 'Chandigarh', CG: 'Chhattisgarh', DH: 'Dadra and Nagar Haveli and Daman and Diu',
  DL: 'Delhi', GA: 'Goa', GJ: 'Gujarat', HR: 'Haryana', HP: 'Himachal Pradesh',
  JK: 'Jammu and Kashmir', JH: 'Jharkhand', KA: 'Karnataka', KL: 'Kerala', LA: 'Ladakh',
  LD: 'Lakshadweep', MP: 'Madhya Pradesh', MH: 'Maharashtra', MN: 'Manipur', ML: 'Meghalaya',
  MZ: 'Mizoram', NL: 'Nagaland', OD: 'Odisha', PY: 'Puducherry', PB: 'Punjab', RJ: 'Rajasthan',
  SK: 'Sikkim', TN: 'Tamil Nadu', TS: 'Telangana', TR: 'Tripura', UP: 'Uttar Pradesh',
  UK: 'Uttarakhand', WB: 'West Bengal',
};

export function valueLabel(v: string, field?: string): string {
  if (field === 'state' && STATE_NAMES[v]) return STATE_NAMES[v];
  if (VALUE_LABELS[v]) return VALUE_LABELS[v];
  const s = v.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}
