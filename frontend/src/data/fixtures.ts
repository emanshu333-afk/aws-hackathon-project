import type {
  CatalogueCoverageInfo,
  CitizenProfile,
  DocumentRequirement,
  EligibilityCondition,
  LocalizedText,
  RecommendationsResponse,
  ReviewQueueItem,
  SchemeRecommendation,
  SystemMeta,
} from '../types/yojana';

export const SYSTEM_META_FIXTURE: SystemMeta = {
  totalVerifiedSchemes: 6,
  lastSyncIso: '2026-11-28T17:55+05:30',
};

export const REVIEW_QUEUE_FIXTURES: ReviewQueueItem[] = [
  {
    id: 'rev-pmusp-income',
    schemeId: 'pm-usp-csss',
    schemeName: {
      en: 'PM-USP Central Sector Scheme of Scholarship (CSSS)',
      hi: 'पीएम-उच्चतर शिक्षा प्रोत्साहन (PM-USP) केंद्रीय छात्रवृत्ति योजना',
      pa: 'PM-USP ਕੇਂਦਰੀ ਖੇਤਰ ਵਜ਼ੀਫ਼ਾ ਯੋਜਨਾ (CSSS)',
    },
    ruleLabel: {
      en: 'Parental income ceiling <= ₹4.5 lakh',
      hi: 'पारिवारिक आय सीमा <= ₹4.5 लाख',
      pa: 'ਪਰਿਵਾਰਕ ਆਮਦਨ ਸੀਮਾ <= ₹4.5 ਲੱਖ',
    },
    sourceExcerpt:
      'Department of Higher Education, Ministry of Education — Fresh Scholarship Eligibility Guidelines for College and University Students.',
    highlightedClause:
      'Having gross parental/family income up to Rs. 4.5 lakh per annum.',
    sourceUrl: 'https://www.education.gov.in/scholarships-education-loan-0',
    extractedThreshold: 'annualFamilyIncomeInr <= 450000',
    confidencePercent: 94,
    status: 'approved',
    lastVerified: '2026-10-18',
  },
  {
    id: 'rev-book-compat',
    schemeId: 'institutional-book-grant',
    schemeName: {
      en: 'State Technical Book & Equipment Assistance (Reviewed Sample)',
      hi: 'राज्य तकनीकी पुस्तक एवं उपकरण सहायता योजना (समीक्षित नमूना)',
      pa: 'ਰਾਜ ਤਕਨੀਕੀ ਪੁਸਤਕ ਅਤੇ ਉਪਕਰਣ ਸਹਾਇਤਾ (ਨਮੂਨਾ)',
    },
    ruleLabel: {
      en: 'Concurrent tuition waiver compatibility clause',
      hi: 'अन्य शुल्क छूट के साथ संगतता नियम',
      pa: 'ਹੋਰ ਫ਼ੀਸ ਛੋਟ ਨਾਲ ਅਨੁਕੂਲਤਾ ਨਿਯਮ',
    },
    sourceExcerpt:
      'State Technical Education Portal Circular § 4 — Equipment & Textbook Reimbursement for First-Year B.Tech/Diploma Students.',
    highlightedClause:
      'Annual family income of the student from all sources shall not exceed Rs. 6.00 lakh.',
    sourceUrl: 'https://www.myscheme.gov.in/',
    extractedThreshold: 'compatibility = unconfirmed (circular silent on waivers)',
    confidencePercent: 71,
    status: 'pending',
    lastVerified: '2026-09-29',
  },
];

export const BENEFIT_OPTIONS: Array<{ id: string; label: LocalizedText }> = [
  {
    id: 'state_merit_scholarship',
    label: {
      en: 'State Merit / Post-Matric Scholarship',
      hi: 'राज्य मेरिट / पोस्ट-मैट्रिक छात्रवृत्ति',
    },
  },
  {
    id: 'institutional_fee_waiver',
    label: {
      en: 'College Tuition Fee Waiver',
      hi: 'संस्थान शिक्षण शुल्क छूट',
    },
  },
  {
    id: 'nss_volunteer_grant',
    label: {
      en: 'NSS / Hostel Contingency Allowance',
      hi: 'एनएसएस / छात्रावास आकस्मिक भत्ता',
    },
  },
];

export const WHY_WE_ASK: Record<string, LocalizedText> = {
  annualFamilyIncomeInr: {
    en: 'Many central and state scholarships enforce a gross parental income ceiling (e.g., ₹4.5 lakh/year for PM-USP CSSS). You can leave it blank to see schemes without an income cap.',
    hi: 'कई केंद्रीय और राज्य छात्रवृत्तियाँ वार्षिक पारिवारिक आय सीमा (जैसे PM-USP CSSS हेतु ₹4.5 लाख) लागू करती हैं। बिना आय सीमा वाली योजनाएँ देखने के लिए इसे खाली छोड़ा जा सकता है।',
  },
  category: {
    en: 'Reservation-linked scholarships and state post-matric grants have distinct stream cut-offs and income rules per category.',
    hi: 'आरक्षण से जुड़ी छात्रवृत्तियों और राज्य पोस्ट-मैट्रिक योजनाओं में श्रेणी के अनुसार अलग पात्रता नियम होते हैं।',
  },
  currentBenefitsReceived: {
    en: 'Schemes like PM-USP CSSS prohibit receiving any other merit or state scholarship concurrently. Listing applied-for schemes separately prevents false exclusions.',
    hi: 'PM-USP CSSS जैसी योजनाएँ किसी अन्य छात्रवृत्ति के साथ लाभ लेने की अनुमति नहीं देतीं। केवल आवेदित योजनाओं को अलग रखने से गलत अपात्रता नहीं दिखती।',
  },
};

export const DEMO_PROFILES: Record<string, CitizenProfile> = {
  meera_household: {
    id: 'citizen-meera-01',
    label: {
      en: "Meera's household (Demo profile)",
      hi: 'मीरा का परिवार (डेमो प्रोफ़ाइल)',
      pa: 'ਮੀਰਾ ਦਾ ਪਰਿਵਾਰ (ਡੈਮੋ ਪ੍ਰੋਫ਼ਾਈਲ)',
    },
    isTemporary: false,
    scenarioId: 'meera_household',
    fullName: "Meera's household",
    ageYears: 38,
    dateOfBirth: '1988-05-12',
    stateCode: 'UP',
    annualFamilyIncomeInr: 140000,
    educationStage: 'none',
    courseMode: 'not_enrolled',
    class12Percentile: null,
    category: 'obc',
    occupationOrStatus: 'farmer',
    currentBenefitsReceived: [],
    benefitsAppliedFor: [],
    hasGapYearAfter12: null,
    isHosteller: false,
    factProvenance: {
      ageYears: 'officially_verified',
      annualFamilyIncomeInr: 'self_reported',
      occupationOrStatus: 'extracted_confirmed',
      currentBenefitsReceived: 'self_reported',
    },
  },
  aarav_myself: {
    id: 'citizen-aarav-01',
    label: {
      en: 'Aarav Sharma (Synthetic Citizen)',
      hi: 'आरव शर्मा (कृत्रिम नागरिक)',
    },
    isTemporary: false,
    scenarioId: 'aarav_myself',
    fullName: 'Aarav Sharma',
    ageYears: 19,
    dateOfBirth: '2007-11-28',
    stateCode: 'UP',
    annualFamilyIncomeInr: 280000,
    educationStage: 'undergraduate',
    courseMode: 'regular_full_time',
    class12Percentile: 86,
    category: 'ews',
    occupationOrStatus: 'student',
    currentBenefitsReceived: [],
    benefitsAppliedFor: ['nss_volunteer_grant'],
    hasGapYearAfter12: false,
    isHosteller: null,
    factProvenance: {
      ageYears: 'officially_verified',
      annualFamilyIncomeInr: 'self_reported',
      educationStage: 'extracted_confirmed',
      courseMode: 'self_reported',
      class12Percentile: 'extracted_confirmed',
      currentBenefitsReceived: 'self_reported',
    },
  },
  priya_other_scholarship: {
    id: 'temp-priya-02',
    label: {
      en: 'Priya Verma — Receives State Scholarship',
      hi: 'प्रिया वर्मा — पहले से राज्य छात्रवृत्ति प्राप्तकर्ता',
    },
    isTemporary: true,
    scenarioId: 'priya_other_scholarship',
    fullName: 'Priya Verma',
    ageYears: 19,
    dateOfBirth: '2007-06-14',
    stateCode: 'UP',
    annualFamilyIncomeInr: 280000,
    educationStage: 'undergraduate',
    courseMode: 'regular_full_time',
    class12Percentile: 86,
    category: 'ews',
    occupationOrStatus: 'student',
    currentBenefitsReceived: ['state_merit_scholarship'],
    benefitsAppliedFor: [],
    hasGapYearAfter12: false,
    isHosteller: false,
    factProvenance: {
      ageYears: 'self_reported',
      annualFamilyIncomeInr: 'self_reported',
      educationStage: 'self_reported',
      courseMode: 'self_reported',
      class12Percentile: 'self_reported',
      currentBenefitsReceived: 'self_reported',
    },
  },
  rohan_empty_matches: {
    id: 'temp-rohan-03',
    label: {
      en: 'Rohan Das — Distance Diploma (Empty Match Check)',
      hi: 'रोहन दास — दूरस्थ डिप्लोमा (शून्य मिलान जाँच)',
    },
    isTemporary: true,
    scenarioId: 'rohan_empty_matches',
    fullName: 'Rohan Das',
    ageYears: 24,
    dateOfBirth: '2002-03-10',
    stateCode: 'WB',
    annualFamilyIncomeInr: 680000,
    educationStage: 'diploma',
    courseMode: 'distance_online',
    class12Percentile: 64,
    category: 'general',
    occupationOrStatus: 'student',
    currentBenefitsReceived: [],
    benefitsAppliedFor: [],
    hasGapYearAfter12: true,
    isHosteller: false,
    factProvenance: {
      ageYears: 'self_reported',
      annualFamilyIncomeInr: 'self_reported',
      educationStage: 'self_reported',
      courseMode: 'self_reported',
      class12Percentile: 'self_reported',
      currentBenefitsReceived: 'self_reported',
    },
  },
};

export const CATALOGUE_COVERAGE: CatalogueCoverageInfo = {
  totalReviewedSchemes: 6,
  coveredCategories: [
    { en: 'Rural Housing & Basic Shelter (PMAY-G)', hi: 'ग्रामीण आवास सहायता (PMAY-G)' },
    { en: 'Farmer Income Support (PM-KISAN)', hi: 'किसान आय सहायता (PM-KISAN)' },
    { en: 'Hospitalisation Coverage (Ayushman Bharat PM-JAY)', hi: 'स्वास्थ्य बीमा कवरेज (PM-JAY)' },
    { en: 'Central Sector Higher Education Scholarships', hi: 'केंद्रीय उच्च शिक्षा छात्रवृत्तियाँ' },
    { en: 'Post-Matric & Merit-cum-Means Student Support', hi: 'पोस्ट-मैट्रिक एवं मेरिट-कम-मीन्स सहायता' },
    { en: 'Youth Apprenticeship & Vocational Stipends', hi: 'युवा प्रशिक्षुता एवं कौशल वजीफा' },
  ],
  lastCatalogueAudit: '2026-10-18',
};

const PM_USP_SOURCE_URL = 'https://scholarships.gov.in/';
const EDUCATION_GOV_URL = 'https://www.education.gov.in/scholarships-education-loan-0';
const SERVICES_INDIA_URL = 'https://services.india.gov.in/';
const NAPS_URL = 'https://www.apprenticeshipindia.gov.in/';
const MYSCHEME_URL = 'https://www.myscheme.gov.in/';
const PMAYG_URL = 'https://pmayg.nic.in/';
const PMKISAN_URL = 'https://pmkisan.gov.in/';
const PMJAY_URL = 'https://pmjay.gov.in/';

function formatInr(amount: number | null): LocalizedText {
  if (amount === null) {
    return { en: 'Not provided', hi: 'उपलब्ध नहीं कराया गया' };
  }
  const formatted = amount.toLocaleString('en-IN');
  return {
    en: `₹${formatted} / year`,
    hi: `₹${formatted} प्रति वर्ष`,
  };
}

function buildPmUspScheme(
  profile: CitizenProfile,
  readyDocIds: Set<string>,
  acknowledgedEvents: Set<string>
): SchemeRecommendation {
  const percentileOk =
    profile.class12Percentile !== null && profile.class12Percentile >= 80;
  const incomeOk =
    profile.annualFamilyIncomeInr !== null && profile.annualFamilyIncomeInr <= 450000;
  const courseOk =
    (profile.educationStage === 'undergraduate' ||
      profile.educationStage === 'postgraduate') &&
    profile.courseMode === 'regular_full_time' &&
    profile.hasGapYearAfter12 === false;
  const noOtherScholarship = !profile.currentBenefitsReceived.includes(
    'state_merit_scholarship'
  );

  const eligible = percentileOk && incomeOk && courseOk && noOtherScholarship;

  const conditions: EligibilityCondition[] = [
    {
      id: 'pmusp-percentile',
      label: {
        en: 'Class XII board merit at or above 80th percentile',
        hi: 'कक्षा 12 बोर्ड परीक्षा में 80वें पर्सेंटाइल या उससे अधिक अंक',
      },
      status:
        profile.class12Percentile === null
          ? 'unconfirmed'
          : percentileOk
            ? 'satisfied'
            : 'failed',
      citizenFactLabel: {
        en: 'Class XII Board Percentile',
        hi: 'कक्षा 12 बोर्ड पर्सेंटाइल',
      },
      citizenFactValue:
        profile.class12Percentile !== null
          ? {
              en: `${profile.class12Percentile}th percentile`,
              hi: `${profile.class12Percentile}वाँ पर्सेंटाइल`,
            }
          : { en: 'Not answered', hi: 'उत्तर नहीं दिया' },
      citizenFactProvenance:
        profile.factProvenance.class12Percentile ?? 'self_reported',
      backendRuleApplied: {
        en: 'Requires Class XII stream score >= 80th percentile in the relevant examination board.',
        hi: 'संबंधित परीक्षा बोर्ड की संबंधित शाखा में कक्षा 12 का स्कोर 80वें पर्सेंटाइल से अधिक होना आवश्यक है।',
      },
      officialQuote:
        'Students who are above 80th percentile of successful candidates in the relevant stream from a particular Board of Examination in Class XII of 10+2 pattern or equivalent.',
      officialQuoteLanguage: 'en',
      issuingAuthority: {
        en: 'Department of Higher Education, Ministry of Education, Government of India',
        hi: 'उच्चतर शिक्षा विभाग, शिक्षा मंत्रालय, भारत सरकार',
      },
      sourceTitle: {
        en: 'PM-USP CSSS Official Scheme Guidelines (NSP)',
        hi: 'PM-USP CSSS आधिकारिक योजना दिशानिर्देश (NSP)',
      },
      sourceUrl: PM_USP_SOURCE_URL,
      documentLocation: 'PM-USP CSSS Guidelines — Eligibility Conditions',
      verifiedDate: '2026-10-18',
    },
    {
      id: 'pmusp-income',
      label: {
        en: 'Annual family income up to ₹4.5 lakh',
        hi: 'वार्षिक पारिवारिक आय ₹4.5 लाख या उससे कम',
      },
      status:
        profile.annualFamilyIncomeInr === null
          ? 'unconfirmed'
          : incomeOk
            ? 'satisfied'
            : 'failed',
      citizenFactLabel: {
        en: 'Annual Family Income',
        hi: 'वार्षिक पारिवारिक आय',
      },
      citizenFactValue: formatInr(profile.annualFamilyIncomeInr),
      citizenFactProvenance:
        profile.factProvenance.annualFamilyIncomeInr ?? 'self_reported',
      backendRuleApplied: {
        en: 'Annual gross parental/family income must be <= ₹4,50,000.',
        hi: 'माता-पिता/परिवार की कुल वार्षिक आय ₹4,50,000 या उससे कम होनी चाहिए।',
      },
      officialQuote:
        'Having gross parental/family income up to Rs. 4.5 lakh per annum.',
      officialQuoteLanguage: 'en',
      issuingAuthority: {
        en: 'Department of Higher Education, Ministry of Education, Government of India',
        hi: 'उच्चतर शिक्षा विभाग, शिक्षा मंत्रालय, भारत सरकार',
      },
      sourceTitle: {
        en: 'PM-USP CSSS Official Scheme Guidelines (NSP)',
        hi: 'PM-USP CSSS आधिकारिक योजना दिशानिर्देश (NSP)',
      },
      sourceUrl: EDUCATION_GOV_URL,
      // Deliberately omitted documentLocation to demonstrate honest absence when page/section is unavailable
      verifiedDate: '2026-10-18',
    },
    {
      id: 'pmusp-regular-course',
      label: {
        en: 'Enrolled in regular full-time degree course (no gap year)',
        hi: 'नियमित पूर्णकालिक डिग्री पाठ्यक्रम में नामांकन (बिना गैप ईयर)',
      },
      status: courseOk ? 'satisfied' : 'failed',
      citizenFactLabel: {
        en: 'Enrollment & Study Mode',
        hi: 'नामांकन एवं अध्ययन माध्यम',
      },
      citizenFactValue: {
        en: `${profile.educationStage.replace('_', ' ')} (${profile.courseMode.replace(/_/g, ' ')})`,
        hi:
          profile.educationStage === 'undergraduate' &&
          profile.courseMode === 'regular_full_time'
            ? 'स्नातक (नियमित पूर्णकालिक)'
            : 'डिप्लोमा / दूरस्थ माध्यम',
      },
      citizenFactProvenance: profile.factProvenance.educationStage ?? 'self_reported',
      backendRuleApplied: {
        en: 'Must pursue a regular degree course (not diploma, distance, or post-gap-year entry).',
        hi: 'मान्यता प्राप्त संस्थान में नियमित डिग्री पाठ्यक्रम होना आवश्यक है (डिप्लोमा, दूरस्थ शिक्षा या गैप ईयर मान्य नहीं)।',
      },
      officialQuote:
        'Pursuing regular degree courses and not correspondence or distance mode or pursuing Diploma courses.',
      officialQuoteLanguage: 'en',
      issuingAuthority: {
        en: 'Department of Higher Education, Ministry of Education, Government of India',
        hi: 'उच्चतर शिक्षा विभाग, शिक्षा मंत्रालय, भारत सरकार',
      },
      sourceTitle: {
        en: 'PM-USP CSSS Official Scheme Guidelines (NSP)',
        hi: 'PM-USP CSSS आधिकारिक योजना दिशानिर्देश (NSP)',
      },
      sourceUrl: PM_USP_SOURCE_URL,
      documentLocation: 'PM-USP CSSS Guidelines — Exclusions & Mode of Study',
      verifiedDate: '2026-10-18',
    },
    {
      id: 'pmusp-no-other-scholarship',
      label: {
        en: 'Not availing any other scholarship or fee reimbursement',
        hi: 'किसी अन्य छात्रवृत्ति या शुल्क प्रतिपूर्ति का लाभ नहीं ले रहे हों',
      },
      status: noOtherScholarship ? 'satisfied' : 'failed',
      citizenFactLabel: {
        en: 'Current Scholarships Received',
        hi: 'वर्तमान में प्राप्त छात्रवृत्तियाँ',
      },
      citizenFactValue: noOtherScholarship
        ? {
            en:
              profile.benefitsAppliedFor.length > 0
                ? 'None received (pending allowances excluded from conflict)'
                : 'None received',
            hi:
              profile.benefitsAppliedFor.length > 0
                ? 'कोई नहीं (केवल आवेदित लाभ टकराव में नहीं गिने गए)'
                : 'कोई प्राप्त नहीं',
          }
        : {
            en: 'Receiving State Merit / Post-Matric Scholarship',
            hi: 'राज्य मेरिट / पोस्ट-मैट्रिक छात्रवृत्ति प्राप्त हो रही है',
          },
      citizenFactProvenance:
        profile.factProvenance.currentBenefitsReceived ?? 'self_reported',
      backendRuleApplied: {
        en: 'Excludes applicants currently receiving any other central/state merit scholarship or fee reimbursement.',
        hi: 'यदि आवेदक पहले से किसी अन्य सरकारी छात्रवृत्ति या शुल्क प्रतिपूर्ति का लाभ ले रहा है तो वह पात्र नहीं है।',
      },
      officialQuote:
        'Not availing benefit of any other scholarship scheme including State run scholarship schemes/ fee waiver & reimbursement scheme.',
      officialQuoteLanguage: 'en',
      issuingAuthority: {
        en: 'Department of Higher Education, Ministry of Education, Government of India',
        hi: 'उच्चतर शिक्षा विभाग, शिक्षा मंत्रालय, भारत सरकार',
      },
      sourceTitle: {
        en: 'PM-USP CSSS Non-Duplication Clause (NSP)',
        hi: 'PM-USP CSSS दोहराव-निषेध नियम (NSP)',
      },
      sourceUrl: PM_USP_SOURCE_URL,
      documentLocation: 'PM-USP CSSS Guidelines — Non-Duplication Clause',
      verifiedDate: '2026-10-18',
    },
  ];

  const documents: DocumentRequirement[] = [
    {
      id: 'doc-income-cert',
      name: {
        en: 'Family Income Certificate',
        hi: 'पारिवारिक आय प्रमाणपत्र',
      },
      purpose: {
        en: 'Verifies gross annual family income is within the ₹4.5 lakh ceiling.',
        hi: 'प्रमाणित करता है कि कुल वार्षिक पारिवारिक आय ₹4.5 लाख सीमा के भीतर है।',
      },
      status: readyDocIds.has('doc-income-cert') ? 'have' : 'needed',
      provenance: readyDocIds.has('doc-income-cert')
        ? 'extracted_confirmed'
        : 'self_reported',
      ocrDemoSupported: true,
      ocrMockSample: {
        fieldLabel: {
          en: 'Verified Annual Family Income (Synthetic Sample)',
          hi: 'प्रमाणित वार्षिक पारिवारिक आय (कृत्रिम नमूना)',
        },
        extractedValue: '280000',
        displayValue: { en: '₹2,80,000 per annum', hi: '₹2,80,000 प्रति वर्ष' },
        targetProfileField: 'annualFamilyIncomeInr',
        parsedNumericValue: 280000,
      },
      acceptedAlternatives: [
        {
          en: 'State Revenue Authority / Tehsildar e-District Income Certificate',
          hi: 'राज्य राजस्व प्राधिकरण / तहसीलदार द्वारा जारी ई-डिस्ट्रिक्ट आय प्रमाणपत्र',
        },
      ],
      issuingAuthority: {
        en: 'Tehsildar / Sub-Divisional Revenue Office via State e-District Portal',
        hi: 'तहसीलदार / उप-विभागीय राजस्व कार्यालय (राज्य ई-डिस्ट्रिक्ट पोर्टल के माध्यम से)',
      },
      prerequisites: [
        {
          en: 'Parent/guardian income declaration or salary slip',
          hi: 'माता-पिता/अभिभावक की आय घोषणा या वेतन पर्ची',
        },
        {
          en: 'Proof of residence (ration card / electricity bill)',
          hi: 'निवास प्रमाण (राशन कार्ड / बिजली बिल)',
        },
      ],
      officialSteps: [
        {
          en: 'Visit your State e-District Citizen Portal or nearest Common Service Centre (CSC).',
          hi: 'अपने राज्य के ई-डिस्ट्रिक्ट नागरिक पोर्टल पर जाएँ या निकटतम जन सेवा केंद्र (CSC) पर संपर्क करें।',
        },
        {
          en: 'Select “Income Certificate” under Revenue Department services and upload parent income declaration.',
          hi: 'राजस्व विभाग सेवाओं में “आय प्रमाणपत्र” चुनें और अभिभावक की आय घोषणा अपलोड करें।',
        },
        {
          en: 'Download the digitally signed PDF after Tehsildar verification for NSP upload.',
          hi: 'तहसीलदार सत्यापन के बाद डिजिटल हस्ताक्षरित PDF डाउनलोड करें और NSP पर अपलोड करें।',
        },
      ],
      destinationName: {
        en: 'National Portal of India — State e-District Services Directory',
        hi: 'भारत का राष्ट्रीय पोर्टल — राज्य ई-डिस्ट्रिक्ट सेवा निर्देशिका',
      },
      destinationUrl: SERVICES_INDIA_URL,
      sourceTitle: {
        en: 'National Scholarships Portal Document Checklist',
        hi: 'राष्ट्रीय छात्रवृत्ति पोर्टल दस्तावेज़ सूची',
      },
      sourceUrl: PM_USP_SOURCE_URL,
      feeInfo: {
        en: 'Standard state portal / CSC statutory fee applies (varies by state).',
        hi: 'राज्य पोर्टल / जन सेवा केंद्र का निर्धारित राज्य शुल्क लागू होता है।',
      },
      processingTime: {
        en: 'Typically 7–15 working days depending on Tehsil verification.',
        hi: 'तहसील सत्यापन के अनुसार सामान्यतः 7–15 कार्य दिवस।',
      },
    },
    {
      id: 'doc-class12-marksheet',
      name: {
        en: 'Class XII Board Marksheet',
        hi: 'कक्षा 12 की बोर्ड अंकतालिका',
      },
      purpose: {
        en: 'Confirms stream and above-80th-percentile eligibility.',
        hi: 'संकाय और 80वें पर्सेंटाइल से ऊपर योग्यता की पुष्टि करता है।',
      },
      status: 'have',
      provenance: 'extracted_confirmed',
      acceptedAlternatives: [
        {
          en: 'DigiLocker verified digital marksheet issued by CBSE / State Board',
          hi: 'CBSE / राज्य बोर्ड द्वारा जारी डिजिलॉकर सत्यापित अंकतालिका',
        },
      ],
      issuingAuthority: {
        en: 'Respective Central or State Board of Secondary Education',
        hi: 'संबंधित केंद्रीय या राज्य माध्यमिक शिक्षा बोर्ड',
      },
      prerequisites: [
        {
          en: 'Class XII Roll Number & Passing Year',
          hi: 'कक्षा 12 रोल नंबर एवं उत्तीर्ण वर्ष',
        },
      ],
      officialSteps: [
        {
          en: 'Keep original school-issued marksheet or fetch verified record from DigiLocker.',
          hi: 'विद्यालय से प्राप्त मूल अंकतालिका रखें या डिजिलॉकर से सत्यापित प्रति प्राप्त करें।',
        },
      ],
      destinationName: {
        en: 'National Scholarships Portal (NSP)',
        hi: 'राष्ट्रीय छात्रवृत्ति पोर्टल (NSP)',
      },
      destinationUrl: PM_USP_SOURCE_URL,
      sourceTitle: {
        en: 'PM-USP CSSS Guidelines',
        hi: 'PM-USP CSSS दिशानिर्देश',
      },
      sourceUrl: PM_USP_SOURCE_URL,
    },
    {
      id: 'doc-bonafide',
      name: {
        en: 'College Bonafide & Regular Enrollment Certificate',
        hi: 'महाविद्यालय बोनाफाइड एवं नियमित नामांकन प्रमाणपत्र',
      },
      purpose: {
        en: 'Confirms active full-time degree enrollment for institutional verification on NSP.',
        hi: 'NSP पर संस्थान सत्यापन हेतु नियमित पूर्णकालिक डिग्री नामांकन की पुष्टि करता है।',
      },
      status: readyDocIds.has('doc-bonafide') ? 'have' : 'needed',
      provenance: readyDocIds.has('doc-bonafide') ? 'self_reported' : 'self_reported',
      issuingAuthority: {
        en: 'College / University Nodal Officer (Scholarship Cell)',
        hi: 'महाविद्यालय / विश्वविद्यालय नोडल अधिकारी (छात्रवृत्ति प्रकोष्ठ)',
      },
      prerequisites: [
        {
          en: 'Current semester fee receipt & student ID card',
          hi: 'वर्तमान सेमेस्टर शुल्क रसीद एवं छात्र पहचान पत्र',
        },
      ],
      officialSteps: [
        {
          en: 'Request a Bonafide Student Certificate from your institute’s scholarship desk.',
          hi: 'अपने संस्थान के छात्रवृत्ति प्रकोष्ठ से बोनाफाइड प्रमाणपत्र का अनुरोध करें।',
        },
        {
          en: 'Ensure your NSP application ID is verified by the Institute Nodal Officer (INO) before the deadline.',
          hi: 'अंतिम तिथि से पहले संस्थान नोडल अधिकारी (INO) से अपना NSP आवेदन सत्यापित कराएँ।',
        },
      ],
      destinationName: {
        en: 'Institute Scholarship Nodal Desk & NSP Portal',
        hi: 'संस्थान छात्रवृत्ति नोडल डेस्क एवं NSP पोर्टल',
      },
      destinationUrl: PM_USP_SOURCE_URL,
      sourceTitle: {
        en: 'NSP Institutional Verification Process',
        hi: 'NSP संस्थान सत्यापन प्रक्रिया',
      },
      sourceUrl: PM_USP_SOURCE_URL,
      // Deliberately omit openingHours & feeInfo here so the UI explicitly reports hours were not in source
    },
  ];

  const missingCount = documents.filter((d) => d.status === 'needed').length;

  return {
    schemeId: 'pm-usp-csss',
    category: 'education',
    shortCode: 'PM-USP CSSS',
    title: {
      en: 'PM-USP Central Sector Scheme of Scholarship (CSSS)',
      hi: 'पीएम-उच्चतर शिक्षा प्रोत्साहन (PM-USP) केंद्रीय छात्रवृत्ति योजना',
      pa: 'PM-USP ਕੇਂਦਰੀ ਖੇਤਰ ਵਜ਼ੀਫ਼ਾ ਯੋਜਨਾ (CSSS)',
    },
    shortTitle: {
      en: 'College and university scholarship',
      hi: 'कॉलेज एवं विश्वविद्यालय छात्रवृत्ति',
      pa: 'ਕਾਲਜ ਅਤੇ ਯੂਨੀਵਰਸਿਟੀ ਵਜ਼ੀਫ਼ਾ',
    },
    subtitle: {
      en: 'PM-USP CSSS · Ministry of Education',
      hi: 'PM-USP CSSS · शिक्षा मंत्रालय',
      pa: 'PM-USP CSSS · ਸਿੱਖਿਆ ਮੰਤਰਾਲਾ',
    },
    homeReasonOneLine: {
      en: 'Your Class XII result is above the scholarship’s percentile cutoff.',
      hi: 'आपका कक्षा 12 परिणाम इस छात्रवृत्ति की पर्सेंटाइल सीमा से ऊपर है।',
      pa: 'ਤੁਹਾਡਾ ਜਮਾਤ 12 ਦਾ ਨਤੀਜਾ ਇਸ ਵਜ਼ੀਫ਼ੇ ਦੀ ਪਰਸੈਂਟਾਈਲ ਸੀਮਾ ਤੋਂ ਉੱਪਰ ਹੈ।',
    },
    ministryOrDepartment: {
      en: 'Ministry of Education, Government of India',
      hi: 'शिक्षा मंत्रालय, भारत सरकार',
      pa: 'ਸਿੱਖਿਆ ਮੰਤਰਾਲਾ, ਭਾਰਤ ਸਰਕਾਰ',
    },
    benefitSummary: {
      en: '₹12,000/year for first 3 years of graduation; ₹20,000/year for 4th–5th year / PG',
      hi: 'स्नातक के प्रथम 3 वर्ष ₹12,000/वर्ष; चौथे–पाँचवें वर्ष एवं स्नातकोत्तर में ₹20,000/वर्ष',
      pa: 'ਗ੍ਰੈਜੂਏਸ਼ਨ ਦੇ ਪਹਿਲੇ 3 ਸਾਲ ₹12,000/ਸਾਲ; ਚੌਥੇ-ਪੰਜਵੇਂ ਸਾਲ / PG ਲਈ ₹20,000/ਸਾਲ',
    },
    eligible,
    recommendable: eligible,
    whyMatchedOneLine: {
      en: 'Class XII 86th percentile, ₹2.80L family income, regular UG enrollment, and no conflicting scholarship.',
      hi: 'कक्षा 12 में 86वाँ पर्सेंटाइल, ₹2.80 लाख आय, नियमित स्नातक नामांकन और कोई अन्य छात्रवृत्ति नहीं।',
      pa: 'ਜਮਾਤ 12 ਵਿੱਚ 86ਵਾਂ ਪਰਸੈਂਟਾਈਲ, ₹2.80 ਲੱਖ ਆਮਦਨ, ਨਿਯਮਤ UG ਦਾਖ਼ਲਾ ਅਤੇ ਕੋਈ ਹੋਰ ਵਜ਼ੀਫ਼ਾ ਨਹੀਂ।',
    },
    exclusionSummary: noOtherScholarship
      ? undefined
      : {
          en: 'Excluded because the citizen is currently receiving another scholarship (State Merit / Post-Matric). PM-USP CSSS prohibits concurrent scholarship benefits.',
          hi: 'अपात्र क्योंकि नागरिक वर्तमान में दूसरी छात्रवृत्ति (राज्य मेरिट / पोस्ट-मैट्रिक) प्राप्त कर रहा है। PM-USP CSSS में एक साथ दो छात्रवृत्तियाँ वर्जित हैं।',
        },
    windowStatus: 'unconfirmed',
    windowDetail: {
      en: 'Demo record — check the current academic year opening & closing dates directly on NSP (scholarships.gov.in).',
      hi: 'डेमो संदर्भ — वर्तमान शैक्षणिक सत्र की आवेदन तिथियाँ सीधे NSP (scholarships.gov.in) पर सत्यापित करें।',
    },
    documentReadiness: missingCount === 0 ? 'all_ready' : 'missing_some',
    existingBenefitCompatibility: noOtherScholarship ? 'allowed' : 'prohibited',
    compatibilityDetail: noOtherScholarship
      ? {
          en: 'No conflicting scholarship received. Pending NSS/hostel allowance application is separate.',
          hi: 'कोई विरोधी छात्रवृत्ति सक्रिय नहीं। लंबित आकस्मिक भत्ता आवेदन टकराव में नहीं आता।',
        }
      : {
          en: 'Prohibited alongside State Merit / Post-Matric Scholarship under the non-duplication clause.',
          hi: 'दोहराव-निषेध नियम के तहत राज्य मेरिट / पोस्ट-मैट्रिक छात्रवृत्ति के साथ निषिद्ध।',
        },
    officialSourceTitle: {
      en: 'National Scholarships Portal (NSP) — PM-USP CSSS',
      hi: 'राष्ट्रीय छात्रवृत्ति पोर्टल (NSP) — PM-USP CSSS',
    },
    officialSourceUrl: PM_USP_SOURCE_URL,
    applyDestinationName: {
      en: 'National Scholarships Portal (scholarships.gov.in)',
      hi: 'राष्ट्रीय छात्रवृत्ति पोर्टल (scholarships.gov.in)',
    },
    applyDestinationUrl: PM_USP_SOURCE_URL,
    freshness: {
      lastVerifiedByReviewer: '2026-10-18',
      lastChecked: '2026-11-28',
      sourceChangeDetected: false,
      latestCheckUnavailable: false,
      reviewStatus: 'verified',
    },
    conditions,
    documents,
    guideAnswers: [
      {
        questionId: 'where-apply',
        question: { en: 'Where do I apply?', hi: 'मैं आवेदन कहाँ करूँ?' },
        partialAnswer: false,
        steps: [
          {
            text: {
              en: 'Register and submit the One-Time Registration (OTR) and PM-USP CSSS application on the National Scholarships Portal.',
              hi: 'राष्ट्रीय छात्रवृत्ति पोर्टल (NSP) पर वन-टाइम रजिस्ट्रेशन (OTR) कर PM-USP CSSS आवेदन भरें।',
            },
            citation: {
              label: { en: 'NSP Official Portal', hi: 'NSP आधिकारिक पोर्टल' },
              url: PM_USP_SOURCE_URL,
            },
          },
          {
            text: {
              en: 'Submit a printed copy or verification request to your college’s Institute Nodal Officer (INO) for online endorsement.',
              hi: 'ऑनलाइन सत्यापन हेतु अपने महाविद्यालय के संस्थान नोडल अधिकारी (INO) के पास आवेदन सत्यापित कराएँ।',
            },
            citation: {
              label: { en: 'PM-USP CSSS Guidelines', hi: 'PM-USP CSSS दिशानिर्देश' },
              url: EDUCATION_GOV_URL,
            },
          },
        ],
      },
      {
        questionId: 'what-take',
        question: { en: 'What should I take?', hi: 'मुझे कौन-से दस्तावेज़ साथ रखने चाहिए?' },
        partialAnswer: true,
        steps: [
          {
            text: {
              en: 'Carry your Class XII marksheet, Tehsildar-issued Family Income Certificate (<= ₹4.5L), college admission receipt, and bank passbook linked for DBT.',
              hi: 'कक्षा 12 की अंकतालिका, तहसीलदार द्वारा जारी आय प्रमाणपत्र (<= ₹4.5 लाख), कॉलेज प्रवेश रसीद और DBT से जुड़ा बैंक पासबुक साथ रखें।',
            },
            citation: {
              label: { en: 'NSP Document Guidelines', hi: 'NSP दस्तावेज़ निर्देश' },
              url: PM_USP_SOURCE_URL,
            },
          },
        ],
        missingDetailsNotice: {
          en: 'College scholarship desk office hours are set by each institution and are not listed in the central Ministry circular.',
          hi: 'महाविद्यालय छात्रवृत्ति कार्यालय के खुलने का समय प्रत्येक संस्थान द्वारा तय होता है और केंद्रीय परिपत्र में दर्ज नहीं है।',
        },
      },
      {
        questionId: 'when-apply',
        question: { en: 'When can I apply?', hi: 'मैं कब आवेदन कर सकता हूँ?' },
        partialAnswer: true,
        steps: [
          {
            text: {
              en: 'Fresh applications must be filed in the same academic year immediately after passing Class XII (no gap year). Check the active cycle dates directly on scholarships.gov.in.',
              hi: 'कक्षा 12 उत्तीर्ण करने के तुरंत बाद उसी शैक्षणिक वर्ष में नया आवेदन करना होता है (गैप ईयर मान्य नहीं)। सक्रिय तिथियाँ scholarships.gov.in पर देखें।',
            },
            citation: {
              label: { en: 'NSP Academic Calendar', hi: 'NSP पोर्टल सूचना' },
              url: PM_USP_SOURCE_URL,
            },
          },
        ],
        missingDetailsNotice: {
          en: 'Live portal deadline dates are intentionally not hard-coded in demo mode to avoid displaying stale dates.',
          hi: 'पुरानी या गलत तिथि दिखाने से बचने के लिए डेमो मोड में पोर्टल की अंतिम तिथि अनुमान से नहीं दिखाई गई है।',
        },
      },
      {
        questionId: 'why-doc',
        question: {
          en: 'Why is this document required?',
          hi: 'आय प्रमाणपत्र क्यों आवश्यक है?',
        },
        partialAnswer: false,
        steps: [
          {
            text: {
              en: 'PM-USP CSSS restricts eligibility to students with gross parental/family income up to ₹4.5 lakh per annum; an official income certificate verifies this ceiling.',
              hi: 'PM-USP CSSS केवल ₹4.5 लाख तक की वार्षिक पारिवारिक आय वाले विद्यार्थियों के लिए है; आय प्रमाणपत्र इसी सीमा की पुष्टि करता है।',
            },
            citation: {
              label: { en: 'Ministry of Education Circular', hi: 'शिक्षा मंत्रालय परिपत्र' },
              url: EDUCATION_GOV_URL,
            },
          },
        ],
      },
      {
        questionId: 'concurrent-benefit',
        question: {
          en: 'Can I receive this alongside my current benefit?',
          hi: 'क्या मैं इसे अपने वर्तमान लाभ के साथ ले सकता हूँ?',
        },
        partialAnswer: false,
        steps: [
          {
            text: {
              en: noOtherScholarship
                ? 'You have no active scholarship recorded. Only receiving another merit/state scholarship or fee waiver disqualifies you—having merely applied for an allowance does not.'
                : 'No. Because you already receive a State Merit / Post-Matric scholarship, the PM-USP CSSS non-duplication clause prohibits concurrent receipt.',
              hi: noOtherScholarship
                ? 'आपकी प्रोफ़ाइल में कोई सक्रिय छात्रवृत्ति दर्ज नहीं है। केवल अन्य छात्रवृत्ति या शुल्क छूट प्राप्त करना वर्जित है; किसी भत्ते के लिए केवल आवेदन करना बाधा नहीं है।'
                : 'नहीं। चूँकि आप पहले से राज्य मेरिट / पोस्ट-मैट्रिक छात्रवृत्ति प्राप्त कर रहे हैं, PM-USP CSSS का दोहराव-निषेध नियम इसे एक साथ लेने की अनुमति नहीं देता।',
            },
            citation: {
              label: { en: 'PM-USP Non-Duplication Rule', hi: 'PM-USP दोहराव-निषेध नियम' },
              url: PM_USP_SOURCE_URL,
            },
          },
        ],
      },
    ],
    matchEvent:
      eligible && !acknowledgedEvents.has('evt-pmusp-new')
        ? {
            id: 'evt-pmusp-new',
            schemeId: 'pm-usp-csss',
            type: 'new_since_last_check',
            acknowledged: false,
            changedCondition: {
              en: 'Class XII percentile (86th) was confirmed above the 80th percentile cut-off after marksheet extraction.',
              hi: 'अंकतालिका सत्यापन के बाद आपका कक्षा 12 पर्सेंटाइल (86वाँ) 80वें पर्सेंटाइल की सीमा से ऊपर पुष्ट हुआ।',
            },
          }
        : undefined,
  };
}

function buildCompatibilityUnconfirmedScheme(
  profile: CitizenProfile,
  readyDocIds: Set<string>
): SchemeRecommendation {
  const isUg =
    profile.educationStage === 'undergraduate' &&
    profile.courseMode === 'regular_full_time';
  const incomeOk =
    profile.annualFamilyIncomeInr !== null && profile.annualFamilyIncomeInr <= 600000;
  const eligible = isUg && incomeOk;

  return {
    schemeId: 'institutional-book-grant',
    category: 'education',
    shortCode: 'State Book Grant',
    title: {
      en: 'State Technical Book & Equipment Assistance (Sample Record)',
      hi: 'राज्य तकनीकी पुस्तक एवं उपकरण सहायता योजना (नमूना रिकॉर्ड)',
      pa: 'ਰਾਜ ਤਕਨੀਕੀ ਪੁਸਤਕ ਅਤੇ ਉਪਕਰਣ ਸਹਾਇਤਾ (ਨਮੂਨਾ ਰਿਕਾਰਡ)',
    },
    shortTitle: {
      en: 'Technical book and equipment grant',
      hi: 'तकनीकी पुस्तक एवं उपकरण सहायता',
      pa: 'ਤਕਨੀਕੀ ਪੁਸਤਕ ਅਤੇ ਉਪਕਰਣ ਸਹਾਇਤਾ',
    },
    subtitle: {
      en: 'Department of Technical Education · Sample record',
      hi: 'प्राविधिक शिक्षा विभाग · नमूना रिकॉर्ड',
      pa: 'ਤਕਨੀਕੀ ਸਿੱਖਿਆ ਵਿਭਾਗ · ਨਮੂਨਾ ਰਿਕਾਰਡ',
    },
    homeReasonOneLine: {
      en: 'Matches your regular undergraduate technical enrollment and family income.',
      hi: 'आपके नियमित स्नातक तकनीकी नामांकन और पारिवारिक आय से मेल खाता है।',
      pa: 'ਤੁਹਾਡੇ ਨਿਯਮਤ ਅੰਡਰਗ੍ਰੈਜੂਏਟ ਤਕਨੀਕੀ ਦਾਖ਼ਲੇ ਅਤੇ ਪਰਿਵਾਰਕ ਆਮਦਨ ਨਾਲ ਮੇਲ ਖਾਂਦਾ ਹੈ।',
    },
    isSyntheticRecord: true,
    ministryOrDepartment: {
      en: 'Department of Technical Education (State Portal)',
      hi: 'प्राविधिक शिक्षा विभाग (राज्य पोर्टल)',
    },
    benefitSummary: {
      en: 'One-time textbook & drafting kit reimbursement up to ₹3,000 (illustrative demo record)',
      hi: 'पाठ्यपुस्तक एवं उपकरण हेतु ₹3,000 तक की एकमुश्त सहायता (डेमो रिकॉर्ड)',
    },
    eligible,
    recommendable: eligible,
    whyMatchedOneLine: {
      en: 'Regular undergraduate technical enrollment with annual family income under ₹6.0 lakh.',
      hi: 'नियमित स्नातक नामांकन और ₹6.0 लाख से कम वार्षिक पारिवारिक आय।',
    },
    exclusionSummary: !eligible
      ? {
          en: 'Requires regular full-time undergraduate enrollment and family income <= ₹6,00,000.',
          hi: 'नियमित पूर्णकालिक स्नातक नामांकन और ₹6,00,000 से कम आय आवश्यक है।',
        }
      : undefined,
    windowStatus: 'closed',
    windowDetail: {
      en: 'Previous academic cycle closed. Kept separate from currently open schemes.',
      hi: 'पिछला शैक्षणिक चक्र बंद हो चुका है। सक्रिय अवसरों से अलग प्रदर्शित।',
    },
    documentReadiness: readyDocIds.has('doc-bonafide') ? 'all_ready' : 'missing_some',
    existingBenefitCompatibility: 'unconfirmed',
    compatibilityDetail: {
      en: 'Compatibility unconfirmed: state circular does not explicitly specify whether one-time book assistance overlaps with tuition waivers.',
      hi: 'संगतता अपुष्ट: राज्य परिपत्र में यह स्पष्ट नहीं है कि एकमुश्त पुस्तक सहायता अन्य शुल्क छूट के साथ देय है या नहीं।',
    },
    officialSourceTitle: {
      en: 'MyScheme Catalogue Reference',
      hi: 'माईस्कीम (MyScheme) संदर्भ',
    },
    officialSourceUrl: MYSCHEME_URL,
    applyDestinationName: {
      en: 'MyScheme Official Directory (myscheme.gov.in)',
      hi: 'माईस्कीम आधिकारिक निर्देशिका (myscheme.gov.in)',
    },
    applyDestinationUrl: MYSCHEME_URL,
    freshness: {
      lastVerifiedByReviewer: '2026-09-29',
      lastChecked: '2026-11-28',
      sourceChangeDetected: true,
      latestCheckUnavailable: false,
      reviewStatus: 'review_pending',
      reviewerNote: {
        en: 'Portal notice updated recently; reviewer confirmation is pending.',
        hi: 'पोर्टल सूचना हाल ही में बदली है; मानव समीक्षक की पुष्टि लंबित है।',
      },
    },
    conditions: [
      {
        id: 'book-income',
        label: {
          en: 'Family income <= ₹6,00,000',
          hi: 'पारिवारिक आय ₹6,00,000 या उससे कम',
        },
        status: incomeOk ? 'satisfied' : 'failed',
        citizenFactLabel: { en: 'Annual Family Income', hi: 'वार्षिक पारिवारिक आय' },
        citizenFactValue: formatInr(profile.annualFamilyIncomeInr),
        citizenFactProvenance:
          profile.factProvenance.annualFamilyIncomeInr ?? 'self_reported',
        backendRuleApplied: {
          en: 'Evaluated against state technical book assistance cap of ₹6,00,000.',
          hi: '₹6,00,000 की अधिकतम पारिवारिक आय सीमा से मिलान किया गया।',
        },
        officialQuote:
          'Annual family income of the student from all sources shall not exceed Rs. 6.00 lakh.',
        officialQuoteLanguage: 'en',
        issuingAuthority: {
          en: 'Directorate of Technical Education',
          hi: 'प्राविधिक शिक्षा निदेशालय',
        },
        sourceTitle: {
          en: 'MyScheme Programme Reference',
          hi: 'माईस्कीम कार्यक्रम संदर्भ',
        },
        sourceUrl: MYSCHEME_URL,
        verifiedDate: '2026-09-29',
      },
    ],
    documents: [
      {
        id: 'doc-bonafide',
        name: { en: 'College Bonafide Certificate', hi: 'महाविद्यालय बोनाफाइड प्रमाणपत्र' },
        purpose: {
          en: 'Verifies current semester technical course enrollment.',
          hi: 'वर्तमान सेमेस्टर तकनीकी पाठ्यक्रम नामांकन की पुष्टि।',
        },
        status: readyDocIds.has('doc-bonafide') ? 'have' : 'needed',
        provenance: 'self_reported',
        issuingAuthority: {
          en: 'College Academic Office',
          hi: 'महाविद्यालय शैक्षणिक कार्यालय',
        },
        prerequisites: [{ en: 'Student ID Card', hi: 'छात्र पहचान पत्र' }],
        officialSteps: [
          {
            en: 'Collect signed bonafide certificate from your department office.',
            hi: 'अपने विभाग कार्यालय से हस्ताक्षरित बोनाफाइड प्रमाणपत्र प्राप्त करें।',
          },
        ],
        destinationName: { en: 'MyScheme Portal', hi: 'माईस्कीम पोर्टल' },
        destinationUrl: MYSCHEME_URL,
        sourceTitle: { en: 'MyScheme Portal', hi: 'माईस्कीम पोर्टल' },
        sourceUrl: MYSCHEME_URL,
      },
    ],
    guideAnswers: [
      {
        questionId: 'where-apply',
        question: { en: 'Where do I apply?', hi: 'मैं आवेदन कहाँ करूँ?' },
        partialAnswer: true,
        steps: [
          {
            text: {
              en: 'Watch the official MyScheme entry for next cycle reopening; current window is closed and under reviewer update.',
              hi: 'अगले चक्र के खुलने हेतु माईस्कीम पृष्ठ देखें; वर्तमान अवधि बंद है और समीक्षा जारी है।',
            },
            citation: {
              label: { en: 'MyScheme Reference', hi: 'माईस्कीम संदर्भ' },
              url: MYSCHEME_URL,
            },
          },
        ],
        missingDetailsNotice: {
          en: 'Office hours and next academic cycle date were not found in the reviewed circular.',
          hi: 'कार्यालय समय और अगले चक्र की तिथि समीक्षित परिपत्र में नहीं मिली।',
        },
      },
    ],
  };
}

function buildBirthdayYouthScheme(
  profile: CitizenProfile,
  birthdaySimulationActive: boolean,
  acknowledgedEvents: Set<string>
): SchemeRecommendation {
  // Birthday alert ONLY triggers when backend confirms BOTH age reference date >= 18/19 AND every required condition!
  const effectiveAge = birthdaySimulationActive ? Math.max(profile.ageYears, 19) : 17;
  const ageReferenceConfirmed = birthdaySimulationActive && effectiveAge >= 18;
  const stageOk =
    profile.educationStage === 'undergraduate' ||
    profile.educationStage === 'diploma';
  const eligible = ageReferenceConfirmed && stageOk;

  return {
    schemeId: 'naps-youth-apprenticeship',
    category: 'employment',
    shortCode: 'NAPS-2',
    title: {
      en: 'National Apprenticeship Promotion Scheme (NAPS-2)',
      hi: 'राष्ट्रीय शिक्षुता प्रोत्साहन योजना (NAPS-2)',
      pa: 'ਰਾਸ਼ਟਰੀ ਅਪ੍ਰੈਂਟਿਸਸ਼ਿਪ ਪ੍ਰੋਤਸਾਹਨ ਯੋਜਨਾ (NAPS-2)',
    },
    shortTitle: {
      en: 'Apprenticeship stipend support',
      hi: 'प्रशिक्षुता वजीफा सहायता',
      pa: 'ਅਪ੍ਰੈਂਟਿਸਸ਼ਿਪ ਵਜ਼ੀਫ਼ਾ ਸਹਾਇਤਾ',
    },
    subtitle: {
      en: 'NAPS-2 · Ministry of Skill Development',
      hi: 'NAPS-2 · कौशल विकास मंत्रालय',
      pa: 'NAPS-2 · ਹੁਨਰ ਵਿਕਾਸ ਮੰਤਰਾਲਾ',
    },
    homeReasonOneLine: {
      en: 'Your age on the reference date and enrolled technical study meet the eligibility rules.',
      hi: 'संदर्भ तिथि पर आपकी आयु और तकनीकी अध्ययन प्रशिक्षुता की शर्तों से मेल खाते हैं।',
      pa: 'ਤੁਹਾਡੀ ਉਮਰ ਅਤੇ ਤਕਨੀਕੀ ਪੜ੍ਹਾਈ ਅਪ੍ਰੈਂਟਿਸਸ਼ਿਪ ਦੀਆਂ ਸ਼ਰਤਾਂ ਪੂਰੀਆਂ ਕਰਦੇ ਹਨ।',
    },
    ministryOrDepartment: {
      en: 'Ministry of Skill Development and Entrepreneurship',
      hi: 'कौशल विकास एवं उद्यमिता मंत्रालय, भारत सरकार',
    },
    benefitSummary: {
      en: 'Direct DBT stipend support up to ₹1,500/month during verified apprenticeship training',
      hi: 'सत्यापित प्रशिक्षण अवधि में ₹1,500/माह तक प्रत्यक्ष बैंक अंतरण (DBT) वजीफा सहायता',
    },
    eligible,
    recommendable: eligible,
    whyMatchedOneLine: {
      en: 'Backend verified age >= 18 on cut-off reference date alongside enrolled technical/vocational track.',
      hi: 'बैकएंड ने संदर्भ तिथि पर 18+ आयु और तकनीकी अध्ययन की सभी शर्तें पूर्ण पाईं।',
    },
    exclusionSummary: !eligible
      ? {
          en: 'Age on the previous reference snapshot was below the 18-year threshold for this apprenticeship tier (use the Birthday Simulation control in Freshness to verify transition when backend confirms reference date).',
          hi: 'पिछली जाँच में संदर्भ तिथि पर आयु 18 वर्ष से कम थी (बैकएंड आयु-संदर्भ पुष्टि देखने के लिए नीचे जन्मदिन सिमुलेशन चलाएँ)।',
        }
      : undefined,
    windowStatus: 'open',
    windowDetail: {
      en: 'Rolling registration open on Apprenticeship India Portal (demonstrated when birthday condition passes).',
      hi: 'अप्रेंटिसशिप इंडिया पोर्टल पर पंजीकरण खुला है (जन्मदिन शर्त पूर्ण होने पर अनुशंसित)।',
    },
    documentReadiness: 'all_ready',
    existingBenefitCompatibility: 'allowed',
    compatibilityDetail: {
      en: 'Allowed for registered trainees not claiming duplicate apprenticeship stipend.',
      hi: 'अन्य प्रशिक्षुता वजीफे के बिना पंजीकृत प्रशिक्षुओं हेतु अनुमत।',
    },
    officialSourceTitle: {
      en: 'Apprenticeship India Official Portal',
      hi: 'अप्रेंटिसशिप इंडिया आधिकारिक पोर्टल',
    },
    officialSourceUrl: NAPS_URL,
    applyDestinationName: {
      en: 'apprenticeshipindia.gov.in',
      hi: 'apprenticeshipindia.gov.in',
    },
    applyDestinationUrl: NAPS_URL,
    freshness: {
      lastVerifiedByReviewer: '2026-10-12',
      lastChecked: birthdaySimulationActive ? '2026-11-28' : null,
      sourceChangeDetected: false,
      latestCheckUnavailable: !birthdaySimulationActive,
    reviewStatus: 'verified',
    },
    conditions: [
      {
        id: 'naps-age',
        label: {
          en: 'Minimum age 18 years verified on reference date',
          hi: 'निर्धारित संदर्भ तिथि पर न्यूनतम 18 वर्ष आयु पूर्ण',
        },
        status: ageReferenceConfirmed ? 'satisfied' : 'failed',
        citizenFactLabel: { en: 'Verified Date of Birth / Age', hi: 'सत्यापित आयु' },
        citizenFactValue: {
          en: `${effectiveAge} years (DOB ${profile.dateOfBirth})`,
          hi: `${effectiveAge} वर्ष (जन्म तिथि ${profile.dateOfBirth})`,
        },
        citizenFactProvenance: 'officially_verified',
        backendRuleApplied: {
          en: 'Requires candidate age >= 18 on backend reference date 2026-11-28 AND valid education stage.',
          hi: 'बैकएंड संदर्भ तिथि 2026-11-28 पर आयु >= 18 वर्ष और मान्य शैक्षणिक स्तर आवश्यक।',
        },
        officialQuote:
          'A person shall not be qualified for being engaged as an apprentice unless he is not less than fourteen years of age, and for designated/hazardous trades eighteen years of age.',
        officialQuoteLanguage: 'en',
        issuingAuthority: {
          en: 'Ministry of Skill Development and Entrepreneurship, Government of India',
          hi: 'कौशल विकास एवं उद्यमिता मंत्रालय, भारत सरकार',
        },
        sourceTitle: {
          en: 'Apprenticeship India Guidelines',
          hi: 'अप्रेंटिसशिप इंडिया दिशानिर्देश',
        },
        sourceUrl: NAPS_URL,
        verifiedDate: '2026-10-12',
      },
    ],
    documents: [],
    guideAnswers: [
      {
        questionId: 'where-apply',
        question: { en: 'Where do I apply?', hi: 'मैं आवेदन कहाँ करूँ?' },
        partialAnswer: false,
        steps: [
          {
            text: {
              en: 'Register under Candidate Registration on apprenticeshipindia.gov.in.',
              hi: 'apprenticeshipindia.gov.in पर Candidate Registration के माध्यम से पंजीकरण करें।',
            },
            citation: {
              label: { en: 'Apprenticeship India Portal', hi: 'अप्रेंटिसशिप इंडिया पोर्टल' },
              url: NAPS_URL,
            },
          },
        ],
      },
    ],
    matchEvent:
      eligible && !acknowledgedEvents.has('evt-naps-birthday')
        ? {
            id: 'evt-naps-birthday',
            schemeId: 'naps-youth-apprenticeship',
            type: 'birthday_age_transition',
            acknowledged: false,
            ageReferenceDate: '2026-11-28',
            simulationLabel: {
              en: 'Labelled Demo Simulation: Backend confirmed 18+ age reference date & all other conditions',
              hi: 'चिह्नित डेमो सिमुलेशन: बैकएंड ने संदर्भ तिथि पर 18+ आयु एवं अन्य सभी शर्तें पुष्ट कीं',
            },
            changedCondition: {
              en: 'Age reference threshold (18+ on 2026-11-28) became satisfied alongside existing technical enrollment.',
              hi: 'संदर्भ तिथि 2026-11-28 पर 18+ आयु सीमा और तकनीकी नामांकन दोनों शर्तें पूर्ण हो गईं।',
            },
          }
        : undefined,
  };
}

function buildPmaygScheme(
  profile: CitizenProfile,
  readyDocIds: Set<string>
): SchemeRecommendation {
  const isHouseholdEligible =
    profile.occupationOrStatus === 'farmer' &&
    profile.annualFamilyIncomeInr !== null &&
    profile.annualFamilyIncomeInr <= 300000;

  const docs: DocumentRequirement[] = [
    {
      id: 'doc-pmayg-secc',
      name: {
        en: 'SECC-2011 / Awaas+ Household Registration ID or Job Card',
        hi: 'SECC-2011 / आवास+ परिवार पंजीकरण आईडी या जॉब कार्ड',
        pa: 'SECC-2011 / ਆਵਾਸ+ ਪਰਿਵਾਰ ਰਜਿਸਟ੍ਰੇਸ਼ਨ ID ਜਾਂ ਜੌਬ ਕਾਰਡ',
      },
      purpose: {
        en: 'Confirms Gram Sabha verified permanent waitlist eligibility.',
        hi: 'ग्राम सभा द्वारा सत्यापित स्थायी प्रतीक्षा सूची पात्रता की पुष्टि करता है।',
        pa: 'ਗ੍ਰਾਮ ਸਭਾ ਵੱਲੋਂ ਪੁਸ਼ਟ ਸਥਾਈ ਉਡੀਕ ਸੂਚੀ ਯੋਗਤਾ ਦੀ ਪੁਸ਼ਟੀ ਕਰਦਾ ਹੈ।',
      },
      status: readyDocIds.has('doc-pmayg-secc') ? 'have' : 'needed',
      provenance: 'officially_verified',
      issuingAuthority: {
        en: 'Gram Panchayat / Block Development Office (Rural Development)',
        hi: 'ग्राम पंचायत / विकास खंड कार्यालय',
        pa: 'ਗ੍ਰਾਮ ਪੰਚਾਇਤ / ਬਲਾਕ ਵਿਕਾਸ ਦਫ਼ਤਰ',
      },
      prerequisites: [
        {
          en: 'Family listed in Gram Sabha priority list with no existing pucca dwelling',
          hi: 'परिवार ग्राम सभा प्राथमिकता सूची में हो और पहले से पक्का मकान न हो',
        },
      ],
      officialSteps: [
        {
          en: 'Verify household name in the Gram Panchayat Permanent Wait List (PWL) on pmayg.nic.in.',
          hi: 'pmayg.nic.in पर ग्राम पंचायत की स्थायी प्रतीक्षा सूची (PWL) में नाम सत्यापित करें।',
        },
      ],
      destinationName: {
        en: 'Gram Panchayat Secretary & PMAY-G AwaasSoft',
        hi: 'ग्राम पंचायत सचिव एवं PMAY-G पोर्टल',
      },
      destinationUrl: PMAYG_URL,
      sourceTitle: {
        en: 'PMAY-G Framework for Implementation',
        hi: 'PMAY-G कार्यान्वयन रूपरेखा',
      },
      sourceUrl: PMAYG_URL,
    },
    {
      id: 'doc-pmayg-bank',
      name: {
        en: 'DBT-Enabled Household Bank Passbook',
        hi: 'DBT सक्रिय बैंक पासबुक',
        pa: 'DBT ਚਾਲੂ ਬੈਂਕ ਪਾਸਬੁੱਕ',
      },
      purpose: {
        en: 'Used by state Rural Development authorities to release construction installments.',
        hi: 'आवास निर्माण किस्तों के प्रत्यक्ष बैंक अंतरण (DBT) हेतु आवश्यक।',
      },
      status: readyDocIds.has('doc-pmayg-bank') ? 'have' : 'needed',
      provenance: 'self_reported',
      issuingAuthority: {
        en: 'Public / Regional Rural Bank Branch',
        hi: 'सार्वजनिक / क्षेत्रीय ग्रामीण बैंक शाखा',
      },
      prerequisites: [
        { en: 'Active savings account in beneficiary household name', hi: 'लाभार्थी परिवार के नाम सक्रिय बचत खाता' },
      ],
      officialSteps: [
        {
          en: 'Provide bank passbook copy and signed beneficiary consent at the Gram Panchayat Awaas+ counter.',
          hi: 'ग्राम पंचायत आवास+ काउंटर पर पासबुक प्रति और सहमति पत्र जमा करें।',
        },
      ],
      destinationName: {
        en: 'Block PMAY-G Facilitation Desk',
        hi: 'विकास खंड PMAY-G सहायता केंद्र',
      },
      destinationUrl: PMAYG_URL,
      sourceTitle: {
        en: 'PMAY-G Beneficiary Verification Rules',
        hi: 'PMAY-G लाभार्थी सत्यापन नियम',
      },
      sourceUrl: PMAYG_URL,
    },
  ];

  const missing = docs.filter((d) => d.status === 'needed').length;

  return {
    schemeId: 'pmayg-rural-housing',
    category: 'housing',
    shortCode: 'PMAY-G',
    title: {
      en: 'Pradhan Mantri Awaas Yojana – Gramin (PMAY-G)',
      hi: 'प्रधानमंत्री आवास योजना – ग्रामीण (PMAY-G)',
      pa: 'ਪ੍ਰਧਾਨ ਮੰਤਰੀ ਆਵਾਸ ਯੋਜਨਾ – ਗ੍ਰਾਮੀਣ (PMAY-G)',
    },
    shortTitle: {
      en: 'Rural housing assistance',
      hi: 'ग्रामीण आवास सहायता',
      pa: 'ਗ੍ਰਾਮੀਣ ਰਿਹਾਇਸ਼ ਸਹਾਇਤਾ',
    },
    subtitle: {
      en: 'PMAY-G · Ministry of Rural Development',
      hi: 'PMAY-G · ग्रामीण विकास मंत्रालय',
      pa: 'PMAY-G · ਪੇਂਡੂ ਵਿਕਾਸ ਮੰਤਰਾਲਾ',
    },
    homeReasonOneLine: {
      en: 'Review the household criteria and official process.',
      hi: 'परिवार की पात्रता शर्तें और आधिकारिक आवेदन प्रक्रिया देखें।',
      pa: 'ਪਰਿਵਾਰ ਦੀਆਂ ਸ਼ਰਤਾਂ ਅਤੇ ਅਧਿਕਾਰਤ ਪ੍ਰਕਿਰਿਆ ਦੇਖੋ।',
    },
    ministryOrDepartment: {
      en: 'Ministry of Rural Development, Government of India',
      hi: 'ग्रामीण विकास मंत्रालय, भारत सरकार',
      pa: 'ਪੇਂਡੂ ਵਿਕਾਸ ਮੰਤਰਾਲਾ, ਭਾਰਤ ਸਰਕਾਰ',
    },
    benefitSummary: {
      en: 'Financial assistance of ₹1,20,000 in plain areas (₹1,30,000 in hilly/difficult areas) for building a pucca house',
      hi: 'मैदानी क्षेत्रों में ₹1,20,000 (पहाड़ी/कठिन क्षेत्रों में ₹1,30,000) की पक्का आवास सहायता',
    },
    eligible: isHouseholdEligible,
    recommendable: isHouseholdEligible,
    whyMatchedOneLine: {
      en: 'Rural household income and non-student livelihood track satisfy primary housing priority screening.',
      hi: 'ग्रामीण परिवार आय एवं आजीविका विवरण आवास प्राथमिकता मानदंडों से मेल खाते हैं।',
      pa: 'ਪੇਂਡੂ ਪਰਿਵਾਰਕ ਆਮਦਨ ਅਤੇ ਰੁਜ਼ਗਾਰ ਵੇਰਵੇ ਰਿਹਾਇਸ਼ ਤਰਜੀਹ ਸ਼ਰਤਾਂ ਪੂਰੀਆਂ ਕਰਦੇ ਹਨ।',
    },
    exclusionSummary: !isHouseholdEligible
      ? {
          en: 'Applies to rural households identified for kutcha-to-pucca housing support.',
          hi: 'केवल पात्र ग्रामीण आवासहीन / कच्चा आवास परिवारों के लिए लागू।',
        }
      : undefined,
    windowStatus: 'open',
    windowDetail: {
      en: 'Beneficiary lists and Gram Sabha priority updates remain managed through pmayg.nic.in.',
      hi: 'पात्र सूची एवं ग्राम सभा अद्यतन pmayg.nic.in के माध्यम से संचालित होते हैं।',
    },
    documentReadiness: missing === 0 ? 'all_ready' : 'missing_some',
    existingBenefitCompatibility: 'allowed',
    compatibilityDetail: {
      en: 'Compatible with PM-KISAN income support and Ayushman Bharat PM-JAY health coverage.',
      hi: 'PM-KISAN किसान सहायता और आयुष्मान भारत PM-JAY स्वास्थ्य कवर के साथ संगत।',
    },
    officialSourceTitle: {
      en: 'Ministry of Rural Development — PMAY-G Official Portal',
      hi: 'ग्रामीण विकास मंत्रालय — PMAY-G पोर्टल',
    },
    officialSourceUrl: PMAYG_URL,
    applyDestinationName: {
      en: 'pmayg.nic.in / Gram Panchayat Awaas+',
      hi: 'pmayg.nic.in / ग्राम पंचायत आवास+',
    },
    applyDestinationUrl: PMAYG_URL,
    freshness: {
      lastVerifiedByReviewer: '2026-10-18',
      lastChecked: '2026-11-28',
      sourceChangeDetected: false,
      latestCheckUnavailable: false,
      reviewStatus: 'verified',
    },
    conditions: [
      {
        id: 'pmayg-shelter',
        label: {
          en: 'Rural houseless or kutcha-dwelling deprivation category',
          hi: 'ग्रामीण आवासहीन या कच्चे घर की श्रेणी में पात्रता',
          pa: 'ਪੇਂਡੂ ਬੇਘਰੇ ਜਾਂ ਕੱਚੇ ਘਰ ਦੀ ਸ਼੍ਰੇਣੀ ਵਿੱਚ ਯੋਗਤਾ',
        },
        status: isHouseholdEligible ? 'satisfied' : 'failed',
        citizenFactLabel: { en: 'Household Profile Status', hi: 'परिवार की स्थिति' },
        citizenFactValue: {
          en: `${profile.fullName} · ${formatInr(profile.annualFamilyIncomeInr).en}`,
          hi: `${profile.fullName} · ${formatInr(profile.annualFamilyIncomeInr).hi}`,
        },
        citizenFactProvenance: 'self_reported',
        backendRuleApplied: {
          en: 'Verified household livelihood profile without existing pucca house.',
          hi: 'पक्का मकान न होने वाले ग्रामीण परिवार प्रोफ़ाइल की पुष्टि।',
        },
        officialQuote:
          'All houseless households and households living in zero, one or two room houses with kutcha wall and kutcha roof (as per SECC data) are eligible under PMAY-G.',
        officialQuoteLanguage: 'en',
        issuingAuthority: {
          en: 'Ministry of Rural Development, Government of India',
          hi: 'ग्रामीण विकास मंत्रालय, भारत सरकार',
        },
        sourceTitle: {
          en: 'PMAY-G Framework for Implementation',
          hi: 'PMAY-G कार्यान्वयन रूपरेखा',
        },
        sourceUrl: PMAYG_URL,
        documentLocation: 'Chapter 3 · Identification & Prioritisation of Beneficiaries',
        verifiedDate: '2026-10-18',
      },
    ],
    documents: docs,
    guideAnswers: [
      {
        questionId: 'where-apply',
        question: { en: 'Where do I apply?', hi: 'मैं आवेदन कहाँ करूँ?' },
        partialAnswer: false,
        steps: [
          {
            text: {
              en: 'Check your family registration in the Gram Panchayat Awaas+ / Permanent Wait List on pmayg.nic.in and submit consent documents through the Gram Rozgar Sahayak or Panchayat office.',
              hi: 'pmayg.nic.in पर ग्राम पंचायत आवास+ प्रतीक्षा सूची में नाम जाँचें और पंचायत कार्यालय में दस्तावेज़ जमा करें।',
            },
            citation: {
              label: { en: 'PMAY-G Official Portal', hi: 'PMAY-G आधिकारिक पोर्टल' },
              url: PMAYG_URL,
            },
          },
        ],
      },
      {
        questionId: 'what-take',
        question: { en: 'What should I take?', hi: 'मुझे कौन-से दस्तावेज़ साथ रखने चाहिए?' },
        partialAnswer: false,
        steps: [
          {
            text: {
              en: 'Carry SECC/Awaas+ household ID or MGNREGA Job Card, beneficiary DBT bank passbook, and signed consent form.',
              hi: 'SECC/आवास+ आईडी या जॉब कार्ड, बैंक पासबुक और हस्ताक्षरित सहमति पत्र साथ ले जाएँ।',
            },
            citation: {
              label: { en: 'PMAY-G Document Verification Guide', hi: 'PMAY-G दस्तावेज़ मार्गदर्शिका' },
              url: PMAYG_URL,
            },
          },
        ],
      },
    ],
  };
}

function buildPmKisanScheme(
  profile: CitizenProfile,
  readyDocIds: Set<string>
): SchemeRecommendation {
  const isFarmer =
    profile.occupationOrStatus === 'farmer' &&
    profile.annualFamilyIncomeInr !== null &&
    profile.annualFamilyIncomeInr <= 300000;

  return {
    schemeId: 'pm-kisan-income-support',
    category: 'farming',
    shortCode: 'PM-KISAN',
    title: {
      en: 'Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)',
      hi: 'प्रधानमंत्री किसान सम्मान निधि (PM-KISAN)',
      pa: 'ਪ੍ਰਧਾਨ ਮੰਤਰੀ ਕਿਸਾਨ ਸਨਮਾਨ ਨਿਧੀ (PM-KISAN)',
    },
    shortTitle: {
      en: 'Farmer income support',
      hi: 'किसान आय सहायता',
      pa: 'ਕਿਸਾਨ ਆਮਦਨ ਸਹਾਇਤਾ',
    },
    subtitle: {
      en: 'PM-KISAN · Ministry of Agriculture',
      hi: 'PM-KISAN · कृषि एवं किसान कल्याण मंत्रालय',
      pa: 'PM-KISAN · ਖੇਤੀਬਾੜੀ ਮੰਤਰਾਲਾ',
    },
    homeReasonOneLine: {
      en: 'Annual income support of ₹6,000 paid in three equal installments for landholding farmer families.',
      hi: 'भूमिधारक किसान परिवारों को तीन समान किस्तों में ₹6,000 प्रति वर्ष प्रत्यक्ष आय सहायता।',
      pa: 'ਜ਼ਮੀਨ ਮਾਲਕ ਕਿਸਾਨ ਪਰਿਵਾਰਾਂ ਨੂੰ ਤਿੰਨ ਬਰਾਬਰ ਕਿਸ਼ਤਾਂ ਵਿੱਚ ₹6,000 ਸਾਲਾਨਾ ਸਹਾਇਤਾ।',
    },
    ministryOrDepartment: {
      en: 'Ministry of Agriculture & Farmers Welfare, Government of India',
      hi: 'कृषि एवं किसान कल्याण मंत्रालय, भारत सरकार',
    },
    benefitSummary: {
      en: '₹6,000 per year transferred in three four-monthly installments of ₹2,000 via DBT',
      hi: 'प्रति वर्ष ₹6,000 तीन चार-मासिक ₹2,000 किस्तों में सीधे बैंक खाते में',
    },
    eligible: isFarmer,
    recommendable: isFarmer,
    whyMatchedOneLine: {
      en: 'Household cultivation/farmer status meets small landholding income-support guidelines without exclusion triggers.',
      hi: 'परिवार की कृषि आजीविका बिना अपवर्जन श्रेणी के PM-KISAN शर्तों को पूरा करती है।',
    },
    windowStatus: 'open',
    windowDetail: {
      en: 'New farmer registration and mandatory eKYC remain open continuously on pmkisan.gov.in.',
      hi: 'नया किसान पंजीकरण और eKYC pmkisan.gov.in पर निरंतर खुला है।',
    },
    documentReadiness: readyDocIds.has('doc-pmkisan-land') ? 'all_ready' : 'missing_some',
    existingBenefitCompatibility: 'allowed',
    compatibilityDetail: {
      en: 'Can be received alongside PMAY-G housing assistance and PM-JAY health coverage.',
      hi: 'PMAY-G और PM-JAY स्वास्थ्य कवर के साथ प्राप्त किया जा सकता है।',
    },
    officialSourceTitle: {
      en: 'PM-KISAN Portal — Ministry of Agriculture',
      hi: 'PM-KISAN पोर्टल — कृषि मंत्रालय',
    },
    officialSourceUrl: PMKISAN_URL,
    applyDestinationName: {
      en: 'pmkisan.gov.in (New Farmer Registration)',
      hi: 'pmkisan.gov.in (नया किसान पंजीकरण)',
    },
    applyDestinationUrl: PMKISAN_URL,
    freshness: {
      lastVerifiedByReviewer: '2026-10-18',
      lastChecked: '2026-11-28',
      sourceChangeDetected: false,
      latestCheckUnavailable: false,
      reviewStatus: 'verified',
    },
    conditions: [
      {
        id: 'pmkisan-family',
        label: {
          en: 'Cultivable landholding farmer family without institutional/income-tax exclusion',
          hi: 'आयकर या संवैधानिक अपवर्जन से मुक्त कृषक परिवार',
        },
        status: isFarmer ? 'satisfied' : 'failed',
        citizenFactLabel: { en: 'Livelihood & Income', hi: 'आजीविका एवं आय' },
        citizenFactValue: {
          en: `${profile.occupationOrStatus} · ${formatInr(profile.annualFamilyIncomeInr).en}`,
          hi: `${profile.occupationOrStatus} · ${formatInr(profile.annualFamilyIncomeInr).hi}`,
        },
        citizenFactProvenance: 'extracted_confirmed',
        backendRuleApplied: {
          en: 'Farmer family status verified with income under exclusion thresholds.',
          hi: 'कृषक परिवार स्थिति एवं अपवर्जन सीमा की पुष्टि।',
        },
        officialQuote:
          'Under the Scheme, an income support of Rs. 6,000/- per year in three equal installments will be provided to all land holding farmer families.',
        officialQuoteLanguage: 'en',
        issuingAuthority: {
          en: 'Ministry of Agriculture & Farmers Welfare, Government of India',
          hi: 'कृषि एवं किसान कल्याण मंत्रालय, भारत सरकार',
        },
        sourceTitle: {
          en: 'PM-KISAN Operational Guidelines',
          hi: 'PM-KISAN परिचालन दिशानिर्देश',
        },
        sourceUrl: PMKISAN_URL,
        verifiedDate: '2026-10-18',
      },
    ],
    documents: [
      {
        id: 'doc-pmkisan-land',
        name: {
          en: 'Land Ownership Record (Khatauni / ROR Extract)',
          hi: 'भूमि स्वामित्व अभिलेख (खतौनी / ROR)',
          pa: 'ਜ਼ਮੀਨ ਮਾਲਕੀ ਰਿਕਾਰਡ (ਖਤੌਨੀ / ROR)',
        },
        purpose: {
          en: 'Verifies cultivable agricultural land held in family member names.',
          hi: 'परिवार के नाम कृषि भूमि स्वामित्व की पुष्टि करता है।',
        },
        status: readyDocIds.has('doc-pmkisan-land') ? 'have' : 'needed',
        provenance: 'officially_verified',
        issuingAuthority: {
          en: 'State Revenue / Patwari Land Records Office',
          hi: 'राज्य राजस्व / पटवारी भूमि अभिलेख कार्यालय',
        },
        prerequisites: [
          { en: 'Khata / Khasra number from state Bhulekh portal', hi: 'भूलेख पोर्टल से खाता / खसरा संख्या' },
        ],
        officialSteps: [
          {
            en: 'Download certified land extract (Bhulekh) and complete Farmer eKYC on pmkisan.gov.in or nearest CSC.',
            hi: 'भूलेख से खतौनी प्राप्त कर pmkisan.gov.in या CSC पर eKYC पूर्ण करें।',
          },
        ],
        destinationName: { en: 'pmkisan.gov.in / State Agriculture Nodal Office', hi: 'pmkisan.gov.in / राज्य कृषि नोडल कार्यालय' },
        destinationUrl: PMKISAN_URL,
        sourceTitle: { en: 'PM-KISAN Guidelines', hi: 'PM-KISAN दिशानिर्देश' },
        sourceUrl: PMKISAN_URL,
      },
    ],
    guideAnswers: [
      {
        questionId: 'where-apply',
        question: { en: 'Where do I apply?', hi: 'मैं आवेदन कहाँ करूँ?' },
        partialAnswer: false,
        steps: [
          {
            text: {
              en: 'Register under “New Farmer Registration” on pmkisan.gov.in or via a Common Service Centre (CSC) with land records.',
              hi: 'pmkisan.gov.in पर “New Farmer Registration” या जन सेवा केंद्र (CSC) के माध्यम से आवेदन करें।',
            },
            citation: {
              label: { en: 'PM-KISAN Portal', hi: 'PM-KISAN पोर्टल' },
              url: PMKISAN_URL,
            },
          },
        ],
      },
    ],
  };
}

function buildPmJayScheme(
  profile: CitizenProfile,
  readyDocIds: Set<string>
): SchemeRecommendation {
  const isHealthEligible =
    profile.occupationOrStatus === 'farmer' &&
    profile.annualFamilyIncomeInr !== null &&
    profile.annualFamilyIncomeInr <= 300000;

  return {
    schemeId: 'ab-pmjay-health-cover',
    category: 'healthcare',
    shortCode: 'Ayushman Bharat PM-JAY',
    title: {
      en: 'Ayushman Bharat — Pradhan Mantri Jan Arogya Yojana (PM-JAY)',
      hi: 'आयुष्मान भारत — प्रधानमंत्री जन आरोग्य योजना (PM-JAY)',
      pa: 'ਆਯੁਸ਼ਮਾਨ ਭਾਰਤ — ਪ੍ਰਧਾਨ ਮੰਤਰੀ ਜਨ ਅਰੋਗਿਆ ਯੋਜਨਾ (PM-JAY)',
    },
    shortTitle: {
      en: 'Health coverage',
      hi: 'स्वास्थ्य बीमा कवरेज',
      pa: 'ਸਿਹਤ ਬੀਮਾ ਕਵਰੇਜ',
    },
    subtitle: {
      en: 'Ayushman Bharat PM-JAY · National Health Authority',
      hi: 'आयुष्मान भारत PM-JAY · राष्ट्रीय स्वास्थ्य प्राधिकरण',
      pa: 'ਆਯੁਸ਼ਮਾਨ ਭਾਰਤ PM-JAY · ਰਾਸ਼ਟਰੀ ਸਿਹਤ ਅਥਾਰਟੀ',
    },
    homeReasonOneLine: {
      en: 'Cashless hospitalisation coverage up to ₹5 lakh per family per year across empanelled hospitals.',
      hi: 'सूचीबद्ध अस्पतालों में प्रति परिवार ₹5 लाख/वर्ष तक कैशलेस उपचार सुविधा।',
      pa: 'ਸੂਚੀਬੱਧ ਹਸਪਤਾਲਾਂ ਵਿੱਚ ਪ੍ਰਤੀ ਪਰਿਵਾਰ ₹5 ਲੱਖ/ਸਾਲ ਤੱਕ ਨਕਦ-ਰਹਿਤ ਇਲਾਜ।',
    },
    ministryOrDepartment: {
      en: 'National Health Authority, Ministry of Health & Family Welfare',
      hi: 'राष्ट्रीय स्वास्थ्य प्राधिकरण, स्वास्थ्य एवं परिवार कल्याण मंत्रालय',
    },
    benefitSummary: {
      en: '₹5,00,000 per family per year for secondary and tertiary inpatient hospitalisation',
      hi: 'प्रति परिवार ₹5,00,000 प्रति वर्ष द्वितीयक एवं तृतीयक अस्पताल उपचार हेतु',
    },
    eligible: isHealthEligible,
    recommendable: isHealthEligible,
    whyMatchedOneLine: {
      en: 'Household socioeconomic profile falls inside SECC/state-extended family eligibility criteria.',
      hi: 'परिवार की सामाजिक-आर्थिक स्थिति PM-JAY पात्र सूची मानदंडों में आती है।',
    },
    windowStatus: 'open',
    windowDetail: {
      en: 'Beneficiary e-Card verification and hospital coverage operate year-round through pmjay.gov.in.',
      hi: 'लाभार्थी आयुष्मान कार्ड सत्यापन और उपचार सुविधा पूरे वर्ष चालू रहती है।',
    },
    documentReadiness: readyDocIds.has('doc-pmjay-familyid') ? 'all_ready' : 'missing_some',
    existingBenefitCompatibility: 'allowed',
    compatibilityDetail: {
      en: 'Non-conflicting health assurance compatible with PMAY-G and PM-KISAN.',
      hi: 'PMAY-G और PM-KISAN के साथ पूरी तरह संगत।',
    },
    officialSourceTitle: {
      en: 'National Health Authority — PM-JAY Official Portal',
      hi: 'राष्ट्रीय स्वास्थ्य प्राधिकरण — PM-JAY पोर्टल',
    },
    officialSourceUrl: PMJAY_URL,
    applyDestinationName: {
      en: 'pmjay.gov.in / Empanelled Ayushman Mitra Desk',
      hi: 'pmjay.gov.in / अस्पताल आयुष्मान मित्र डेस्क',
    },
    applyDestinationUrl: PMJAY_URL,
    freshness: {
      lastVerifiedByReviewer: '2026-10-18',
      lastChecked: '2026-11-28',
      sourceChangeDetected: false,
      latestCheckUnavailable: false,
      reviewStatus: 'verified',
    },
    conditions: [
      {
        id: 'pmjay-family',
        label: {
          en: 'Eligible SECC rural household / state ration-family linkage',
          hi: 'SECC ग्रामीण पात्र परिवार / राशन कार्ड परिवार लिंकेज',
        },
        status: isHealthEligible ? 'satisfied' : 'failed',
        citizenFactLabel: { en: 'Household Record', hi: 'परिवार विवरण' },
        citizenFactValue: {
          en: `${profile.fullName} · ${profile.stateCode}`,
          hi: `${profile.fullName} · ${profile.stateCode}`,
        },
        citizenFactProvenance: 'officially_verified',
        backendRuleApplied: {
          en: 'Household entitlement verified against PM-JAY SECC rural deprivation list.',
          hi: 'PM-JAY ग्रामीण पात्रता सूची के अंतर्गत परिवार अधिकार सत्यापित।',
        },
        officialQuote:
          'AB PM-JAY provides health cover of Rs. 5 lakhs per family per year for secondary and tertiary care hospitalization across public and empanelled private hospitals in India.',
        officialQuoteLanguage: 'en',
        issuingAuthority: {
          en: 'National Health Authority, Government of India',
          hi: 'राष्ट्रीय स्वास्थ्य प्राधिकरण, भारत सरकार',
        },
        sourceTitle: { en: 'About PM-JAY — Official Guidelines', hi: 'PM-JAY आधिकारिक दिशानिर्देश' },
        sourceUrl: PMJAY_URL,
        verifiedDate: '2026-10-18',
      },
    ],
    documents: [
      {
        id: 'doc-pmjay-familyid',
        name: {
          en: 'Ration Card / SECC Family Identification & Ayushman Card',
          hi: 'राशन कार्ड / SECC परिवार पहचान एवं आयुष्मान कार्ड',
          pa: 'ਰਾਸ਼ਨ ਕਾਰਡ / SECC ਪਰਿਵਾਰਕ ID ਅਤੇ ਆਯੁਸ਼ਮਾਨ ਕਾਰਡ',
        },
        purpose: {
          en: 'Links family members for cashless admission at empanelled hospitals.',
          hi: 'सूचीबद्ध अस्पतालों में कैशलेस भर्ती हेतु परिवार के सदस्यों की पहचान करता है।',
        },
        status: readyDocIds.has('doc-pmjay-familyid') ? 'have' : 'needed',
        provenance: 'officially_verified',
        issuingAuthority: {
          en: 'National Health Authority / State Health Agency (Ayushman App)',
          hi: 'राष्ट्रीय स्वास्थ्य प्राधिकरण / राज्य स्वास्थ्य एजेंसी',
        },
        prerequisites: [
          { en: 'Verified household ID in Beneficiary Portal', hi: 'बेनिफिशियरी पोर्टल में सत्यापित परिवार आईडी' },
        ],
        officialSteps: [
          {
            en: 'Verify eligibility by family ID at pmjay.gov.in and download the Ayushman Card after eKYC.',
            hi: 'pmjay.gov.in पर परिवार आईडी से पात्रता जाँचें और eKYC के बाद आयुष्मान कार्ड डाउनलोड करें।',
          },
        ],
        destinationName: { en: 'pmjay.gov.in / Hospital Ayushman Mitra', hi: 'pmjay.gov.in / आयुष्मान मित्र डेस्क' },
        destinationUrl: PMJAY_URL,
        sourceTitle: { en: 'NHA Beneficiary Verification Guide', hi: 'NHA लाभार्थी सत्यापन गाइड' },
        sourceUrl: PMJAY_URL,
      },
    ],
    guideAnswers: [
      {
        questionId: 'where-apply',
        question: { en: 'Where do I apply?', hi: 'मैं आवेदन कहाँ करूँ?' },
        partialAnswer: false,
        steps: [
          {
            text: {
              en: 'Check family eligibility on pmjay.gov.in or visit the Ayushman Mitra desk at any empanelled hospital with your Ration Card / Family ID.',
              hi: 'pmjay.gov.in पर पात्रता जाँचें या सूचीबद्ध अस्पताल के आयुष्मान मित्र डेस्क पर राशन कार्ड लेकर जाएँ।',
            },
            citation: {
              label: { en: 'Ayushman Bharat PM-JAY Portal', hi: 'आयुष्मान भारत PM-JAY पोर्टल' },
              url: PMJAY_URL,
            },
          },
        ],
      },
    ],
  };
}

export function evaluateDemoRecommendations(
  profile: CitizenProfile,
  readyDocIds: Set<string>,
  acknowledgedEvents: Set<string>,
  birthdaySimulationActive: boolean
): RecommendationsResponse {
  const allSchemes = [
    buildPmaygScheme(profile, readyDocIds),
    buildPmKisanScheme(profile, readyDocIds),
    buildPmJayScheme(profile, readyDocIds),
    buildPmUspScheme(profile, readyDocIds, acknowledgedEvents),
    buildCompatibilityUnconfirmedScheme(profile, readyDocIds),
    buildBirthdayYouthScheme(profile, birthdaySimulationActive, acknowledgedEvents),
  ];

  const matches = allSchemes.filter((s) => s.eligible && s.recommendable);
  const nonRecommendableSchemes = allSchemes.filter(
    (s) => !s.eligible || !s.recommendable
  );

  const unansweredFieldHint =
    profile.isHosteller === null
      ? {
          fieldKey: 'isHosteller' as const,
          prompt: {
            en: 'Specify whether you live in a recognized college hostel to evaluate 1 additional state maintenance allowance.',
            hi: '1 अतिरिक्त राज्य छात्रावास भत्ता योजना की जाँच के लिए बताएँ कि क्या आप मान्यता प्राप्त छात्रावास में रहते हैं।',
          },
          potentialSchemesCount: 1,
        }
      : undefined;

  return {
    profileId: profile.id,
    evaluatedAt: '2026-11-28T17:55:00+05:30',
    matches,
    nonRecommendableSchemes,
    coverage: CATALOGUE_COVERAGE,
    unansweredFieldHint,
  };
}
