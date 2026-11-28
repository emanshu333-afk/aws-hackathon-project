// Curated, source-backed scheme rules (origin: CURATED).
//
// Every rule leaf, benefit and document carries { url, quote } where `quote` was copied verbatim
// from the official page/PDF fetched on 2026-11-28 through the allowlisted safe fetcher.
// `npm run schemes:verify` re-fetches each source and checks every quote is still present.
//
// reviewStatus APPROVED  -> used by the eligibility engine.
// reviewStatus PENDING_REVIEW -> stored and visible to admins only; never used for decisions.
const VERIFIED = "2026-11-28";
const c = (url, quote) => ({ url, quote });

const DFS = (slug) => `https://financialservices.gov.in/${slug}`;
const PMSBY = DFS("pradhan-mantri-suraksha-bima-yojana-pmsby");
const PMJJBY = DFS("pradhan-mantri-jeevan-jyoti-bima-yojana-pmjjby");
const APY = DFS("atal-pension-yojana-apy");
const SUPI = DFS("stand-india-scheme-supi");
const PMMY = DFS("pradhan-mantri-mudra-yojana-pmmy");
const PMJDY = "https://pmjdy.gov.in/scheme";
const PMUY = "https://www.pmuy.gov.in/about.html";
const PMUY_FAQ = "https://www.pmuy.gov.in/faq.html";
const NSAP = "https://nsap.dord.gov.in/circular.do?method=faq";
const VISH = "https://pmvishwakarma.gov.in/cdn/MiscFiles/eng_v30.0_PM_Vishwakarma_Guidelines_final.pdf";
const PMMVY = "https://pmmvy.wcd.gov.in/Content/assets/PDF/MissionShaktiGuidelines.pdf";
const PMAYU = "https://pmay-urban.gov.in/about";
const PMAYU_FAQ = "https://pmay-urban.gov.in/faq";
const SVAN_FAQ = "https://pmsvanidhi.mohua.gov.in/Default/ViewFile/?id=FAQEng.pdf&path=MiscFiles";
const SVAN_HOME = "https://pmsvanidhi.mohua.gov.in/";

const BPL_Q = "The applicant should belong to a household living below the poverty line according to the criteria prescribed by the Govt. of India";

export const SCHEMES = [
  {
    id: "pmsby",
    name: "Pradhan Mantri Suraksha Bima Yojana (PMSBY)",
    description: "One-year accident insurance, renewable every year, for death or disability due to an accident.",
    ministry: "Department of Financial Services, Ministry of Finance",
    level: "CENTRAL",
    categories: ["insurance"],
    sourceUrl: PMSBY,
    applicationUrl: "https://jansuraksha.gov.in/",
    benefits: [
      { text: "₹2 lakh on accidental death or permanent total disability; ₹1 lakh on partial disability.", citation: c(PMSBY, "Benefit of Rs. 2 Lakh payable on death or permanent total disability and Rs. 1 Lakh on partial disability.") },
      { text: "Premium ₹20 per year.", citation: c(PMSBY, "Annual premium is Rs 20 per year") },
    ],
    benefitValueInr: 200000,
    procedure: [
      { step: "Enrol through the bank where you hold your savings account; the premium is auto-debited every year.", citation: c(PMSBY, "It involves convenient bank account linked enrolment with implementation in IT mode and premium payment through auto-debit from the bank account of the subscriber") },
    ],
    documents: [
      { docType: "bank_account_details", required: true, purpose: "Enrolment and auto-debit of premium", citation: c(PMSBY, "available to people in the age group of 18 to 70 years having a bank account") },
    ],
    rules: {
      all: [
        { id: "pmsby-age", field: "age", op: "between", value: [18, 70], label: "Age between 18 and 70 years", citation: c(PMSBY, "available to people in the age group of 18 to 70 years having a bank account and who give their consent to join and enable auto-debit") },
        { id: "pmsby-bank", field: "hasBankAccount", op: "isTrue", label: "Has a bank account", citation: c(PMSBY, "available to people in the age group of 18 to 70 years having a bank account") },
      ],
    },
    compatibility: [],
    reviewStatus: "APPROVED",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "pmjjby",
    name: "Pradhan Mantri Jeevan Jyoti Bima Yojana (PMJJBY)",
    description: "One-year life insurance, renewable every year, covering death due to any reason.",
    ministry: "Department of Financial Services, Ministry of Finance",
    level: "CENTRAL",
    categories: ["insurance"],
    sourceUrl: PMJJBY,
    applicationUrl: "https://jansuraksha.gov.in/",
    benefits: [
      { text: "₹2 lakh life cover for death due to any reason.", citation: c(PMJJBY, "It offers coverage of Rs. Two lacs for death due to any reason") },
      { text: "Premium ₹436 per year.", citation: c(PMJJBY, "Annual premium is Rs.436 per year") },
    ],
    benefitValueInr: 200000,
    procedure: [
      { step: "Enrol through your bank; the premium is auto-debited from your savings account.", citation: c(PMJJBY, "It involves convenient bank account linked enrolment and premium payment through auto-debit from the bank account of the subscriber") },
    ],
    documents: [
      { docType: "bank_account_details", required: true, purpose: "Enrolment and auto-debit of premium", citation: c(PMJJBY, "available to people in the age group of 18 to 50 years having a bank account") },
    ],
    rules: {
      all: [
        { id: "pmjjby-age", field: "age", op: "between", value: [18, 50], label: "Age between 18 and 50 years", citation: c(PMJJBY, "available to people in the age group of 18 to 50 years having a bank account") },
        { id: "pmjjby-bank", field: "hasBankAccount", op: "isTrue", label: "Has a bank account", citation: c(PMJJBY, "available to people in the age group of 18 to 50 years having a bank account") },
      ],
    },
    compatibility: [],
    reviewStatus: "APPROVED",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "apy",
    name: "Atal Pension Yojana (APY)",
    description: "Guaranteed minimum monthly pension from age 60 for workers who save regularly, mainly in the unorganised sector.",
    ministry: "Department of Financial Services, Ministry of Finance",
    level: "CENTRAL",
    categories: ["pension"],
    sourceUrl: APY,
    applicationUrl: APY,
    benefits: [
      { text: "Fixed minimum pension of ₹1,000 to ₹5,000 per month from age 60, depending on contributions.", citation: c(APY, "the subscribers would receive the fixed minimum pension of Rs. 1000 per month, Rs. 2000 per month, Rs. 3000 per month, Rs. 4000 per month and Rs. 5000 per month at the age of 60 years depending on their contributions") },
      { text: "Minimum pension is guaranteed by the Government.", citation: c(APY, "The minimum pension would be guaranteed by the Government") },
    ],
    benefitValueInr: 60000,
    procedure: [
      { step: "Contribute monthly, quarterly or half-yearly until age 60.", citation: c(APY, "Subscribers can make contributions to APY on monthly/ quarterly / half-yearly basis.") },
    ],
    documents: [],
    rules: {
      all: [
        { id: "apy-age", field: "age", op: "between", value: [18, 40], label: "Age between 18 and 40 years at joining", citation: c(APY, "The minimum age of joining APY is 18 years and maximum age is 40 years.") },
      ],
    },
    caveats: ["The official page used here lists only the age limits. Your bank will confirm any other conditions when you enrol."],
    compatibility: [],
    reviewStatus: "APPROVED",
    reviewNotes: "Official DFS page lists only age criteria; reviewer to add any additional exclusion once a gov.in source for it is ingested.",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "pmjdy",
    name: "Pradhan Mantri Jan Dhan Yojana (PMJDY)",
    description: "Zero-balance basic savings bank account with RuPay card, accident cover and overdraft facility.",
    ministry: "Department of Financial Services, Ministry of Finance",
    level: "CENTRAL",
    categories: ["banking", "financial-inclusion"],
    sourceUrl: PMJDY,
    applicationUrl: PMJDY,
    benefits: [
      { text: "No minimum balance required.", citation: c(PMJDY, "There is no requirement to maintain any minimum balance in PMJDY accounts.") },
      { text: "RuPay debit card with accident insurance cover (₹2 lakh for accounts opened after 28.8.2018).", citation: c(PMJDY, "Accident Insurance Cover of Rs.1 lakh (enhanced to Rs. 2 lakh to new PMJDY accounts opened after 28.8.2018) is available with RuPay card issued to the PMJDY account holders.") },
      { text: "Overdraft up to ₹10,000 for eligible account holders.", citation: c(PMJDY, "An overdraft (OD) facility up to Rs. 10,000 to eligible account holders is available.") },
    ],
    benefitValueInr: 10000,
    procedure: [
      { step: "Visit any bank branch or Business Correspondent (Bank Mitra) outlet to open the account.", citation: c(PMJDY, "a basic savings bank deposit (BSBD) account can be opened in any bank branch or Business Correspondent (Bank Mitra) outlet, by persons not having any other account.") },
    ],
    documents: [],
    rules: {
      all: [
        { id: "pmjdy-no-account", field: "hasBankAccount", op: "isFalse", label: "Does not already have a bank account", citation: c(PMJDY, "by persons not having any other account.") },
      ],
    },
    compatibility: [
      { with: "pmjjby", type: "COMPATIBLE", note: "A PMJDY account can be used to join PMJJBY.", citation: c(PMJDY, "PMJDY accounts are eligible for Direct Benefit Transfer (DBT), Pradhan Mantri Jeevan Jyoti Bima Yojana (PMJJBY), Pradhan Mantri Suraksha Bima Yojana (PMSBY), Atal Pension Yojana (APY), Micro Units Development & Refinance Agency Bank (MUDRA) scheme.") },
      { with: "pmsby", type: "COMPATIBLE", note: "A PMJDY account can be used to join PMSBY.", citation: c(PMJDY, "PMJDY accounts are eligible for Direct Benefit Transfer (DBT), Pradhan Mantri Jeevan Jyoti Bima Yojana (PMJJBY), Pradhan Mantri Suraksha Bima Yojana (PMSBY), Atal Pension Yojana (APY), Micro Units Development & Refinance Agency Bank (MUDRA) scheme.") },
      { with: "apy", type: "COMPATIBLE", note: "A PMJDY account can be used to join APY.", citation: c(PMJDY, "PMJDY accounts are eligible for Direct Benefit Transfer (DBT), Pradhan Mantri Jeevan Jyoti Bima Yojana (PMJJBY), Pradhan Mantri Suraksha Bima Yojana (PMSBY), Atal Pension Yojana (APY), Micro Units Development & Refinance Agency Bank (MUDRA) scheme.") },
      { with: "pmmy", type: "COMPATIBLE", note: "PMJDY accounts are eligible for the MUDRA scheme.", citation: c(PMJDY, "PMJDY accounts are eligible for Direct Benefit Transfer (DBT), Pradhan Mantri Jeevan Jyoti Bima Yojana (PMJJBY), Pradhan Mantri Suraksha Bima Yojana (PMSBY), Atal Pension Yojana (APY), Micro Units Development & Refinance Agency Bank (MUDRA) scheme.") },
    ],
    unlocksFields: { hasBankAccount: true },
    reviewStatus: "APPROVED",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "pmuy",
    name: "Pradhan Mantri Ujjwala Yojana (PMUY)",
    description: "Deposit-free LPG connection with free first refill and stove for adult women from poor households.",
    ministry: "Ministry of Petroleum and Natural Gas",
    level: "CENTRAL",
    categories: ["women", "household"],
    sourceUrl: PMUY,
    applicationUrl: "https://www.pmuy.gov.in/",
    benefits: [
      { text: "Security-deposit-free LPG connection with no installation charges.", citation: c(PMUY_FAQ, "A PMUY beneficiary receives Security deposit free LPG Connection with no installation charges") },
      { text: "Free LPG stove and first refill.", citation: c(PMUY_FAQ, "Under PMUY scheme, OMCs will be providing LPG stove and First Refill at free of Cost to the customer.") },
    ],
    benefitValueInr: null,
    procedure: [
      { step: "Apply online at pmuy.gov.in or through the nearest Common Service Centre (CSC charges ₹20; self-submission is free).", citation: c(PMUY_FAQ, "Customers can apply online through the application form available at https://pmuy.gov.in or visit the nearest CSC Centre for assistance in submitting the application. There is no fee for self-submission. However, a charge of ₹20 will be applicable if the application is submitted through CSC Centres.") },
      { step: "Or submit the application directly at the nearest LPG distributor.", citation: c(PMUY_FAQ, "Offline – Customers can directly submit the application at preferably nearest LPG distributorship of OMCs.") },
    ],
    documents: [
      { docType: "ration_card", alternatives: ["family_composition_certificate", "migrant_self_declaration"], required: true, purpose: "Proof of family composition", citation: c(PMUY, "Ration Card issued by the State from which application is being made/ other State Govt. document certifying family composition/ Self-Declaration as per Annexure I (for migrant applicants)") },
      { docType: "aadhaar", required: true, purpose: "Aadhaar of applicant and adult family members", citation: c(PMUY, "Aadhaar of beneficiary and adult family members appearing in document at Sl. 2") },
      { docType: "bank_account_details", required: true, purpose: "Bank account number and IFSC", citation: c(PMUY, "Bank Account Number and IFSC") },
    ],
    rules: {
      all: [
        { id: "pmuy-woman", field: "gender", op: "eq", value: "female", label: "Applicant is an adult woman", citation: c(PMUY, "Adult woman belonging to any of the following categories.") },
        { id: "pmuy-age", field: "age", op: "gte", value: 18, label: "18 years of age or older", citation: c(PMUY, "Applicant must have attained 18 years of age.") },
        { id: "pmuy-no-lpg", field: "householdHasLpgConnection", op: "isFalse", label: "No other LPG connection in the same household", citation: c(PMUY, "There should not be any other LPG connections in the same household.") },
        {
          any: [
            { id: "pmuy-scst", field: "socialCategory", op: "in", value: ["sc", "st"], label: "Belongs to an SC or ST household", citation: c(PMUY, "SC Households ST Households") },
            { id: "pmuy-aay", field: "rationCardType", op: "eq", value: "aay", label: "Antyodaya Anna Yojana (AAY) household", citation: c(PMUY, "Antyodaya Anna Yojana (AAY)") },
            { id: "pmuy-poor", field: "poorHouseholdDeclaration", op: "isTrue", label: "Poor household as per the 14-point declaration", citation: c(PMUY, "Poor Household as per 14-point declaration") },
          ],
        },
      ],
    },
    caveats: ["Other listed categories (PMAY-G beneficiaries, Most Backward Classes, tea garden tribes, forest dwellers, island residents, SECC households) also qualify; the 14-point declaration covers poor households in general."],
    compatibility: [],
    reviewStatus: "APPROVED",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "stand_up_india",
    name: "Stand-Up India",
    description: "Bank loans from ₹10 lakh to ₹1 crore for SC/ST and women entrepreneurs setting up a new enterprise.",
    ministry: "Department of Financial Services, Ministry of Finance",
    level: "CENTRAL",
    categories: ["entrepreneurship", "women"],
    sourceUrl: SUPI,
    applicationUrl: SUPI,
    benefits: [
      { text: "Composite loan between ₹10 lakh and ₹1 crore from Scheduled Commercial Banks.", citation: c(SUPI, "Composite Loan between Rs.10 lakh and Rs.1 crore to entrepreneurs above 18 years of age, through Scheduled Commercial Banks (SCBs)") },
      { text: "Repayment over up to seven years including an 18-month moratorium.", citation: c(SUPI, "Repayment of the loan in a span of upto seven years including moratorium period of 18 months") },
    ],
    benefitValueInr: 1000000,
    procedure: [
      { step: "Get guidance and apply via the Stand-Up Mitra portal (www.standupmitra.in) or the JanSamarth portal (www.jansamarth.in).", citation: c(SUPI, "Online portal www.standupmitra.in is providing guidance to prospective entrepreneurs in their endeavor to set up business enterprises, starting from training to filling up loan applications, as per bank requirements. In addition, one can also apply for loan over www.jansamarth.in portal.") },
      { step: "Arrange at least 10% of the project cost as your own contribution.", citation: c(SUPI, "the borrower has to bring in minimum of 10 % of the project cost as his/her own contribution") },
    ],
    documents: [],
    rules: {
      all: [
        { id: "supi-age", field: "age", op: "gte", value: 18, label: "Entrepreneur above 18 years of age", citation: c(SUPI, "to entrepreneurs above 18 years of age") },
        {
          any: [
            { id: "supi-scst", field: "socialCategory", op: "in", value: ["sc", "st"], label: "Belongs to a Scheduled Caste or Scheduled Tribe", citation: c(SUPI, "to promote entrepreneurship among the Scheduled Castes/ Scheduled Tribes and Women.") },
            { id: "supi-woman", field: "gender", op: "eq", value: "female", label: "Woman entrepreneur", citation: c(SUPI, "to promote entrepreneurship among the Scheduled Castes/ Scheduled Tribes and Women.") },
          ],
        },
        { id: "supi-greenfield", field: "plansGreenfieldEnterprise", op: "isTrue", label: "Setting up a new (greenfield) enterprise in manufacturing, services, trading or agri-allied activities", citation: c(SUPI, "For setting up greenfield projects in manufacturing, services or trading sector and activities allied to agriculture") },
      ],
    },
    compatibility: [],
    reviewStatus: "APPROVED",
    reviewNotes: "'above 18 years of age' encoded as 18 or older.",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "pmmy",
    name: "Pradhan Mantri MUDRA Yojana (PMMY)",
    description: "Collateral-free loans up to ₹20 lakh for non-farm micro enterprises and allied agricultural activities.",
    ministry: "Department of Financial Services, Ministry of Finance",
    level: "CENTRAL",
    categories: ["entrepreneurship", "credit"],
    sourceUrl: PMMY,
    applicationUrl: PMMY,
    benefits: [
      { text: "Shishu up to ₹50,000; Kishore up to ₹5 lakh; Tarun up to ₹10 lakh; Tarun Plus up to ₹20 lakh (after repaying a Tarun loan).", citation: c(PMMY, "Shishu – upto Rs.50,000; Kishore– Above Rs.50,000 and upto Rs.5 lakh; Tarun- Above Rs.5 lakh and upto Rs.10 lakh") },
      { text: "No collateral required.", citation: c(PMMY, "Collateral not required.") },
    ],
    benefitValueInr: 50000,
    procedure: [
      { step: "Apply to a Member Lending Institution: public/private/foreign banks, RRBs, small finance banks, NBFCs or MFIs.", citation: c(PMMY, "Member Lending Institutions (MLIs): Public Sector Banks (PSBs), Private Sector Banks, Foreign Banks, Regional Rural Banks, Small Finance Banks, Non-Banking Financial Companies (NBFCs), Micro Finance Institutions (MFIs) and NBFC- MFIs") },
    ],
    documents: [],
    rules: {
      all: [
        { id: "pmmy-enterprise", field: "plansMicroEnterprise", op: "isTrue", label: "Runs or plans a non-agricultural micro enterprise (incl. allied activities like poultry, dairy, beekeeping)", citation: c(PMMY, "Purposes: Non-agricultural, including activities allied to agriculture such as poultry, dairy, beekeeping etc.") },
      ],
    },
    compatibility: [],
    reviewStatus: "APPROVED",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "ignoaps",
    name: "Indira Gandhi National Old Age Pension Scheme (IGNOAPS)",
    description: "Monthly pension for people aged 60+ from households below the poverty line.",
    ministry: "Ministry of Rural Development (NSAP)",
    level: "CENTRAL",
    categories: ["pension", "senior-citizens"],
    sourceUrl: NSAP,
    applicationUrl: "https://nsap.dord.gov.in/",
    benefits: [
      { text: "Central contribution ₹200/month (age 60–79) and ₹500/month (80+); States may add more.", citation: c(NSAP, "Rs. 200/- per month per beneficiary up to 79 years and Rs.500/- per month per beneficiary from 80 year onwards and the State Governments may contribute over and above to this amount") },
    ],
    benefitValueInr: 2400,
    procedure: [
      { step: "Approach the NSAP nodal office in your State / district or block office; applications are accepted any time.", citation: c(NSAP, "There is no cut off date.") },
    ],
    documents: [
      { docType: "bpl_certificate", required: true, purpose: "Proof of BPL household", citation: c(NSAP, BPL_Q) },
      { docType: "age_proof", alternatives: ["aadhaar"], required: true, purpose: "Proof of age (60+)", citation: c(NSAP, "The age of the applicant (male or female) should be 60 years or above.") },
    ],
    rules: {
      all: [
        { id: "ignoaps-age", field: "age", op: "gte", value: 60, label: "60 years of age or above", citation: c(NSAP, "The age of the applicant (male or female) should be 60 years or above.") },
        { id: "ignoaps-bpl", field: "isBpl", op: "isTrue", label: "Household is below the poverty line (BPL)", citation: c(NSAP, BPL_Q) },
      ],
    },
    compatibility: [],
    reviewStatus: "APPROVED",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "ignwps",
    name: "Indira Gandhi National Widow Pension Scheme (IGNWPS)",
    description: "Monthly pension for widows aged 40–59 from households below the poverty line.",
    ministry: "Ministry of Rural Development (NSAP)",
    level: "CENTRAL",
    categories: ["pension", "women"],
    sourceUrl: NSAP,
    applicationUrl: "https://nsap.dord.gov.in/",
    benefits: [
      { text: "Central contribution ₹200/month; States add at least an equal amount (minimum ₹400/month).", citation: c(NSAP, "Rs. 200/- per month per beneficiary and the State Governments may contribute at least an equal amount so that a beneficiary gets at least Rs.400/- per month") },
    ],
    benefitValueInr: 4800,
    procedure: [
      { step: "Approach the NSAP nodal office in your State / district or block office.", citation: c(NSAP, "There is no cut off date.") },
    ],
    documents: [
      { docType: "bpl_certificate", required: true, purpose: "Proof of BPL household", citation: c(NSAP, BPL_Q) },
      { docType: "death_certificate", required: true, purpose: "Proof of widowhood (husband's death certificate)", citation: c(NSAP, "The applicant must be a widow in the age group of 40-59 years.") },
    ],
    rules: {
      all: [
        { id: "ignwps-woman", field: "gender", op: "eq", value: "female", label: "Applicant is a woman", citation: c(NSAP, "The applicant must be a widow in the age group of 40-59 years.") },
        { id: "ignwps-widow", field: "maritalStatus", op: "eq", value: "widowed", label: "Applicant is a widow", citation: c(NSAP, "The applicant must be a widow in the age group of 40-59 years.") },
        { id: "ignwps-age", field: "age", op: "between", value: [40, 59], label: "Age between 40 and 59 years", citation: c(NSAP, "The applicant must be a widow in the age group of 40-59 years.") },
        { id: "ignwps-bpl", field: "isBpl", op: "isTrue", label: "Household is below the poverty line (BPL)", citation: c(NSAP, BPL_Q) },
      ],
    },
    compatibility: [],
    reviewStatus: "APPROVED",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "igndps",
    name: "Indira Gandhi National Disability Pension Scheme (IGNDPS)",
    description: "Monthly pension for persons aged 18–59 with severe or multiple disabilities from BPL households.",
    ministry: "Ministry of Rural Development (NSAP)",
    level: "CENTRAL",
    categories: ["pension", "disability"],
    sourceUrl: NSAP,
    applicationUrl: "https://nsap.dord.gov.in/",
    benefits: [
      { text: "Central contribution ₹200/month; States add so the beneficiary gets at least ₹400/month.", citation: c(NSAP, "so that a beneficiary gets at least Rs.400/- per month") },
    ],
    benefitValueInr: 4800,
    procedure: [
      { step: "Approach the NSAP nodal office in your State / district or block office.", citation: c(NSAP, "There is no cut off date.") },
    ],
    documents: [
      { docType: "disability_certificate", required: true, purpose: "Proof of severe or multiple disability", citation: c(NSAP, "The applicant should be a person with severe or multiple disabilities") },
      { docType: "bpl_certificate", required: true, purpose: "Proof of BPL household", citation: c(NSAP, BPL_Q) },
    ],
    rules: {
      all: [
        { id: "igndps-age", field: "age", op: "between", value: [18, 59], label: "Age between 18 and 59 years", citation: c(NSAP, "The applicant must be in the age group of 18-59 years.") },
        { id: "igndps-disability", field: "severeOrMultipleDisability", op: "isTrue", label: "Person with severe or multiple disabilities", citation: c(NSAP, "The applicant should be a person with severe or multiple disabilities") },
        { id: "igndps-bpl", field: "isBpl", op: "isTrue", label: "Household is below the poverty line (BPL)", citation: c(NSAP, BPL_Q) },
      ],
    },
    compatibility: [],
    reviewStatus: "APPROVED",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "nfbs",
    name: "National Family Benefit Scheme (NFBS)",
    description: "One-time ₹10,000 assistance to a BPL household on the death of its primary breadwinner (aged 18–64).",
    ministry: "Ministry of Rural Development (NSAP)",
    level: "CENTRAL",
    categories: ["family-support"],
    sourceUrl: NSAP,
    applicationUrl: "https://nsap.dord.gov.in/",
    benefits: [
      { text: "Lump-sum ₹10,000 on death of the primary breadwinner due to natural or accidental causes.", citation: c(NSAP, "The amount of central assistance under the above scheme is Rs. 10000/- in case of death of primary breadwinner due to natural or accidental causes.") },
    ],
    benefitValueInr: 10000,
    procedure: [
      { step: "Approach the NSAP nodal office in your State / district or block office; the benefit is paid to the surviving household head after local enquiry.", citation: c(NSAP, "The family benefit is paid to such surviving member of the household of the deceased who, after local enqui") },
    ],
    documents: [
      { docType: "death_certificate", required: true, purpose: "Death of the primary breadwinner", citation: c(NSAP, "The death of such a primary breadwinner should have occurred while he or she is more than 18 yrs. of age and less than 65 yrs. of age.") },
      { docType: "bpl_certificate", required: true, purpose: "Proof of BPL household", citation: c(NSAP, "The bereaved household qualifies as one below the poverty line according to the criteria prescribed by the Government of India.") },
    ],
    rules: {
      all: [
        { id: "nfbs-death", field: "breadwinnerDied", op: "isTrue", label: "The household's primary breadwinner has died", citation: c(NSAP, "The primary bread winner is to be the member of the household (male and female) whose earnings contribute substantially to the total household income.") },
        { id: "nfbs-age", field: "breadwinnerAgeAtDeath", op: "between", value: [19, 64], label: "Breadwinner was more than 18 and less than 65 years old at death", citation: c(NSAP, "The death of such a primary breadwinner should have occurred while he or she is more than 18 yrs. of age and less than 65 yrs. of age.") },
        { id: "nfbs-bpl", field: "isBpl", op: "isTrue", label: "Household is below the poverty line (BPL)", citation: c(NSAP, "The bereaved household qualifies as one below the poverty line according to the criteria prescribed by the Government of India.") },
      ],
    },
    compatibility: [],
    reviewStatus: "APPROVED",
    reviewNotes: "'more than 18 and less than 65' encoded on completed years as 19–64.",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "pm_vishwakarma",
    name: "PM Vishwakarma",
    description: "Recognition, training with stipend, toolkit incentive and collateral-free credit for traditional artisans and craftspeople.",
    ministry: "Ministry of Micro, Small & Medium Enterprises",
    level: "CENTRAL",
    categories: ["employment", "skills", "entrepreneurship"],
    sourceUrl: VISH,
    applicationUrl: "https://pmvishwakarma.gov.in/",
    benefits: [
      { text: "Training stipend of ₹500 per day during Basic and Advanced Training.", citation: c(VISH, "Each beneficiary will be eligible to receive a training stipend of Rs. 500 per day while undergoing the Basic and Advanced Training programmes.") },
      { text: "Toolkit incentive of up to ₹15,000 (e-voucher).", citation: c(VISH, "A toolkit incentive of upto Rs. 15,000 will be provided to the beneficiary after Skill Assessment at the start of Basic Training.") },
    ],
    benefitValueInr: 15000,
    procedure: [
      { step: "Register through a Common Service Centre (CSC) or online on the Aadhaar-based PM Vishwakarma portal.", citation: c(VISH, "The registration shall be done by seeking applications through Common Service Centres (CSCs) or open online application, through Aadhaar based biometric authenticated PM Vishwakarma portal.") },
      { step: "Your registration is verified in three stages (Gram Panchayat/ULB head, District Implementation Committee, then Screening Committee).", citation: c(VISH, "three-tier verification and approval process for the registration of beneficiaries") },
    ],
    documents: [
      { docType: "aadhaar", required: true, purpose: "Aadhaar-based biometric registration", citation: c(VISH, "through Aadhaar based biometric authenticated PM Vishwakarma portal") },
    ],
    rules: {
      all: [
        { id: "vish-age", field: "age", op: "gte", value: 18, label: "At least 18 years old on the date of registration", citation: c(VISH, "The minimum age of the beneficiary should be 18 years on the date of registration.") },
        { id: "vish-trade", field: "engagedInTraditionalTrade", op: "isTrue", label: "Engaged in one of the scheme's traditional trades on the date of registration", citation: c(VISH, "The beneficiary should be engaged in the trades concerned on the date of registration") },
        { id: "vish-no-pmegp", field: "hadPmegpLoanLast5Years", op: "isFalse", label: "No PMEGP loan in the past 5 years", citation: c(VISH, "should not have availed loans under similar credit-based schemes of Central Government or State Government for self-employment/ business development, e.g. PMEGP, PM SVANidhi, MUDRA, in the past 5 years.") },
        {
          any: [
            { id: "vish-no-mudra", field: "hadMudraOrSvanidhiLoanLast5Years", op: "isFalse", label: "No MUDRA / PM SVANidhi loan in the past 5 years", citation: c(VISH, "should not have availed loans under similar credit-based schemes of Central Government or State Government for self-employment/ business development, e.g. PMEGP, PM SVANidhi, MUDRA, in the past 5 years.") },
            { id: "vish-repaid", field: "mudraOrSvanidhiLoanFullyRepaid", op: "isTrue", label: "Any MUDRA / PM SVANidhi loan has been fully repaid", citation: c(VISH, "However, the beneficiaries of MUDRA and SVANidhi who have fully repaid their loan, will be eligible under PM Vishwakarma.") },
          ],
        },
        { id: "vish-one-per-family", field: "familyMemberRegisteredVishwakarma", op: "isFalse", label: "No other family member already registered (one member per family)", citation: c(VISH, "The registration and benefits under the Scheme shall be restricted to one member of the family.") },
        { id: "vish-no-govt", field: "isGovtEmployeeFamily", op: "isFalse", label: "Neither you nor your family members are in government service", citation: c(VISH, "A person in government service and his/her family members shall not be eligible under the Scheme.") },
      ],
    },
    compatibility: [
      { with: "pmmy", type: "CONDITIONAL", note: "A MUDRA loan taken in the past 5 years blocks PM Vishwakarma unless it has been fully repaid.", citation: c(VISH, "However, the beneficiaries of MUDRA and SVANidhi who have fully repaid their loan, will be eligible under PM Vishwakarma.") },
      { with: "pm_svanidhi", type: "CONDITIONAL", note: "A PM SVANidhi loan taken in the past 5 years blocks PM Vishwakarma unless it has been fully repaid.", citation: c(VISH, "However, the beneficiaries of MUDRA and SVANidhi who have fully repaid their loan, will be eligible under PM Vishwakarma.") },
    ],
    reviewStatus: "APPROVED",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "pmmvy",
    name: "Pradhan Mantri Matru Vandana Yojana (PMMVY)",
    description: "Cash incentive for pregnant women and lactating mothers: ₹5,000 for the first child and ₹6,000 if the second child is a girl.",
    ministry: "Ministry of Women and Child Development",
    level: "CENTRAL",
    categories: ["women", "health", "maternity"],
    sourceUrl: PMMVY,
    applicationUrl: "https://pmmvy.wcd.gov.in/",
    benefits: [
      { text: "₹5,000 in two instalments for the first child; ₹6,000 in one instalment after birth if the second child is a girl.", citation: c(PMMVY, "In case of the first child the amount of ₹5000 in two instalments and for the second child, the benefit of ₹6000 will be provided subject to second child is a girl child in one instalment after the birth.") },
    ],
    benefitValueInr: 5000,
    procedure: [
      { step: "Register during pregnancy (mandatory to claim the second-child benefit) through your Anganwadi worker/ASHA or the PMMVY portal.", citation: c(PMMVY, "However, for availing benefits for second child, registration during the pregnancy shall be mandatory.") },
    ],
    documents: [
      { docType: "aadhaar", required: true, purpose: "Identity (Aadhaar FaceRD registration is used by the portal)", citation: null },
      { docType: "mcp_card", required: true, purpose: "Pregnancy registration record", citation: null },
      { docType: "bank_account_details", required: true, purpose: "Payment by DBT", citation: null },
    ],
    rules: {
      all: [
        { id: "pmmvy-woman", field: "gender", op: "eq", value: "female", label: "Applicant is a woman", citation: c(PMMVY, "The benefit is available to a woman for the first two living children provided the second child is a girl.") },
        { id: "pmmvy-pw", field: "isPregnantOrLactating", op: "isTrue", label: "Pregnant woman or lactating mother", citation: c(PMMVY, "to improve health seeking behaviour amongst the Pregnant Women & Lactating Mothers (PW&LM)") },
        { id: "pmmvy-not-govt", field: "isRegularGovtOrPsuEmployee", op: "isFalse", label: "Not in regular Central/State Government or PSU employment", citation: c(PMMVY, "all pregnant women and lactating mothers in regular employment with the central Government or State Government or public Sector Undertaking or those who are in receipt of similar benefits under any law for the time being in force shall not be entitled to benefits under PMMVY.") },
        {
          any: [
            { id: "pmmvy-first", field: "childOrder", op: "eq", value: 1, label: "First child", citation: c(PMMVY, "The benefit is available to a woman for the first two living children provided the second child is a girl.") },
            {
              all: [
                { id: "pmmvy-second", field: "childOrder", op: "eq", value: 2, label: "Second child", citation: c(PMMVY, "The benefit is available to a woman for the first two living children provided the second child is a girl.") },
                { id: "pmmvy-girl", field: "childIsGirl", op: "isTrue", label: "The second child is a girl", citation: c(PMMVY, "The benefit is available to a woman for the first two living children provided the second child is a girl.") },
              ],
            },
          ],
        },
        {
          any: [
            { id: "pmmvy-scst", field: "socialCategory", op: "in", value: ["sc", "st"], label: "Belongs to a Scheduled Caste or Scheduled Tribe", citation: c(PMMVY, "Women belonging to scheduled castes and scheduled tribes") },
            { id: "pmmvy-disability", field: "disabilityPercent", op: "gte", value: 40, label: "Partially (40%) or fully disabled", citation: c(PMMVY, "Women who are partially (40%) or fully disabled (Divyang Jan)") },
            { id: "pmmvy-bpl-card", field: "rationCardType", op: "eq", value: "bpl", label: "Holds a BPL ration card", citation: c(PMMVY, "Women holder of BPL ration Card") },
            { id: "pmmvy-pmjay", field: "existingBenefits", op: "includes", value: "pmjay_card", label: "Beneficiary under PM-JAY (Ayushman Bharat)", citation: c(PMMVY, "Women Beneficiaries under PradhanMantri Jan AarogyaYojana (PMJAY) under Ayushman Bharat.") },
            { id: "pmmvy-eshram", field: "existingBenefits", op: "includes", value: "eshram_card", label: "Holds an e-Shram card", citation: c(PMMVY, "Women holding E-shram card") },
            { id: "pmmvy-kisan", field: "existingBenefits", op: "includes", value: "pm_kisan", label: "Woman farmer receiving PM-KISAN", citation: c(PMMVY, "Women farmers who are beneficiaries under KishanSammanNidhi") },
            { id: "pmmvy-mgnrega", field: "existingBenefits", op: "includes", value: "mgnrega_job_card", label: "Holds an MGNREGA job card", citation: c(PMMVY, "Women holding MGNREGA Job Card") },
            { id: "pmmvy-income", field: "annualFamilyIncome", op: "lt", value: 800000, label: "Net family income less than ₹8 lakh per year", citation: c(PMMVY, "Women whose net family income is less than Rs. 8 Lakh per annum") },
          ],
        },
      ],
    },
    caveats: ["Pregnant/lactating Anganwadi workers, helpers and ASHAs are also eligible.", "Document list is general guidance; confirm with your Anganwadi worker."],
    compatibility: [],
    reviewStatus: "APPROVED",
    lastVerifiedAt: VERIFIED,
  },
  // ---- In the review queue: not used for eligibility decisions ----
  {
    id: "pmay_u",
    name: "Pradhan Mantri Awas Yojana – Urban (PMAY-U)",
    description: "Central assistance for urban EWS/LIG/MIG families who do not own a pucca house.",
    ministry: "Ministry of Housing and Urban Affairs",
    level: "CENTRAL",
    categories: ["housing"],
    sourceUrl: PMAYU,
    applicationUrl: "https://pmay-urban.gov.in/",
    benefits: [
      { text: "Central assistance of ₹1.5 lakh per house under Beneficiary-led Construction (BLC).", citation: c(PMAYU, "Central Assistance of ₹1.5 lakh is provided to individual eligible fam") },
    ],
    benefitValueInr: 150000,
    procedure: [],
    documents: [],
    rules: {
      all: [
        { id: "pmayu-urban", field: "areaType", op: "eq", value: "urban", label: "Lives in an urban area", citation: c(PMAYU, "in the urban areas through following four verticals") },
        { id: "pmayu-no-pucca", field: "ownsPuccaHouse", op: "isFalse", label: "Family does not own a pucca house anywhere in India", citation: c(PMAYU, "The beneficiary family should not own a pucca house (an all-weather dwelling unit) either in his/her name or in the name of any member of his/her family in any part of India.") },
        { id: "pmayu-income", field: "annualFamilyIncome", op: "lte", value: 600000, label: "EWS/LIG household income up to ₹6 lakh", citation: c(PMAYU_FAQ, "EWS households with an annual income upto Rs. 3.00 lakhs. LIG households with an annual income between Rs. 3.00 lakhs to Rs. 6.00 lakhs.") },
      ],
    },
    compatibility: [],
    reviewStatus: "PENDING_REVIEW",
    reviewNotes: "SOURCE CONFLICT: FAQ income bands (incl. MIG up to ₹18 lakh) are from PMAY-U 1.0; the about page says CLSS for MIG ran 01.01.2017–31.03.2021. Verify PMAY-U 2.0 guideline income limits before approving.",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "pm_svanidhi",
    name: "PM Street Vendor's AtmaNirbhar Nidhi (PM SVANidhi)",
    description: "Collateral-free working-capital loans with interest subsidy and digital cashback for street vendors.",
    ministry: "Ministry of Housing and Urban Affairs",
    level: "CENTRAL",
    categories: ["credit", "employment"],
    sourceUrl: SVAN_HOME,
    applicationUrl: SVAN_HOME,
    benefits: [
      { text: "Interest subsidy on timely/early repayment @ 7% and monthly cashback on digital transactions.", citation: c(SVAN_FAQ, "Interest subsidy on timely/ early repayment @ 7%") },
    ],
    benefitValueInr: 15000,
    procedure: [],
    documents: [],
    rules: {
      all: [
        { id: "svan-vendor", field: "occupation", op: "eq", value: "street_vendor", label: "Street vendor / hawker", citation: c(SVAN_FAQ, "Street vendors/ hawkers vending in urban areas, as on or before March 24, 2020, including the vendors of surrounding peri-urban and rural areas.") },
      ],
    },
    compatibility: [],
    reviewStatus: "PENDING_REVIEW",
    reviewNotes: "SOURCE CONFLICT: FAQ PDF says 'The Scheme shall be implemented up to March, 2022' and loan up to ₹10,000, while the live homepage announces enhanced loan limits and Census-town vendors. Needs current operational guidelines before approval.",
    lastVerifiedAt: VERIFIED,
  },
];
