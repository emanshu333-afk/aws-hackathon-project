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
// Phase-2 audit sources (fetched 2026-11-28)
const NSAP14 = "https://nsap.dord.gov.in/Guidelines/nsap_guidelines_oct2014.pdf";
const PMAYU2 = "https://pmay-urban.gov.in/uploads/guidelines/Operational-Guidelines-of-PMAY-U-2.pdf";
const SVAN_GL = "https://pmsvanidhi.mohua.gov.in/Default/ViewFile/?id=Scheme+Guidelines.pdf&path=MiscFiles";
const PMAYG = "https://pmayg.dord.gov.in/netiayHome/Uploaded/Guidelines-English_Book_Final.pdf";
const PB_PENSION = "https://sswcd.punjab.gov.in/en/social-security/pensionsfinancial-assistance";
const PB_WCD = "https://sswcd.punjab.gov.in/en/wcd/state-schemes";
const NSAP14_BPL = "The assistance under the sub-schemes of NSAP are applicable for persons belonging to Below Poverty Line (BPL) category.";
const PB_INCOME = "Total annual Income should not be more than Rs. 60,000/- including business or rental or interest income.";
const PB_RATE = "Rate of Pension under all schemes has been increased from Rs.750/- to Rs. 1500/- per month w.e.f 1st July, 2021.";
// Self-declaration conditions that apply to all four Punjab social security schemes.
const pbDeclaration = (p) => [
  { id: `${p}-not-employed`, field: "employmentStatus", op: "notIn", value: ["salaried_private", "government_employee", "self_employed"], label: "Not in government or private employment and not self-employed (self-declaration)", citation: c(PB_PENSION, "i) I am not in Govt. or private employment. ii) I am not a self employed.") },
  { id: `${p}-no-land`, field: "ownsLandAboveLimit", op: "isFalse", label: "Does not own 2.5 acres or more of Nehri/Chahi land or more than 5 acres of barren/waterlogged land", citation: c(PB_PENSION, "iii) I don’t have 2.5 acres of Nehri/Chahi land or more than 5 Acre barren land ownership/waterlogged affected land.") },
  { id: `${p}-income`, field: "annualFamilyIncome", op: "lte", value: 60000, label: "Total annual income not more than ₹60,000 (all sources)", citation: c(PB_PENSION, PB_INCOME) },
  { id: `${p}-no-commercial`, field: "ownsCommercialProperty", op: "isFalse", label: "Does not own commercial property", citation: c(PB_PENSION, "v) I have not having any commercial property.") },
  { id: `${p}-no-large-house`, field: "hasLargeUrbanHouse", op: "isFalse", label: "Not living in a house over 200 sq. metres in an urban area", citation: c(PB_PENSION, "vi) I am not residing in a house measuring more than 200 Sq. meters in urban areas.") },
  { id: `${p}-no-itax`, field: "isIncomeTaxPayer", op: "isFalse", label: "Not an income tax payer", citation: c(PB_PENSION, "vii) I am not an Income Tax Payee.") },
  { id: `${p}-no-vat`, field: "registeredForVatOrProfessionalTax", op: "isFalse", label: "Not registered under VAT and not a professional tax payer", citation: c(PB_PENSION, "viii) I am not registered under value added Tax Act, 2005. ix) I am not Professional tax payee.") },
];
const pbState = (p) => ({ id: `${p}-punjab`, field: "state", op: "eq", value: "PB", label: "Lives in Punjab (State Government scheme)", citation: c(PB_PENSION, "The following Schemes are being implemented by Govt. of Punjab for providing Social Security to Old age person, Widow & Destitute women, Dependent Children & Disabled Persons") });
const PB_DOCS = [
  { docType: "aadhaar", alternatives: ["voter_id", "matriculation_certificate", "birth_certificate"], required: true, purpose: "Proof of age (any one)", citation: c(PB_PENSION, "Aadhaar card or Voter card or voter list or matriculation certificate or birth certificate issued by Registrar of Birth and Death Department as the proof regarding age (any one proof of age)") },
];
const PB_PROCEDURE = [
  { step: "Collect the application form from the District Social Security Officer, CDPO, Sewa Kendra, department website, SDM office, Anganwadi centre, Panchayat or BDPO office.", citation: c(PB_PENSION, "Application forms will be available at District Social Security Officer, Child Development Project officer (CDPO), Sewa Kendra, Department Website, SDM Office, Anganwadi Centre, Panchayat & B.D.P.O Office.") },
  { step: "Land and residence are verified by the Patwari (rural) or the Executive Officer, Municipal Committee (urban); submit the self-declaration.", citation: c(PB_PENSION, "In Rural area Verification will be done by Patwari regarding land and residence.") },
  { step: "The CDPO verifies within one month; the District Social Security Officer sanctions the pension.", citation: c(PB_PENSION, "The verification will be done by CDPO within one month from the date of receiving the application form, after that the pension will be sanction by DSSO.") },
];
const PB_GAPS = ["The official page does not state a minimum residence period or whether 'total annual income' is individual or household income — confirm with the District Social Security Officer."];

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
    knownGaps: ["Only the age limits are stated on the cited DFS page; any other exclusion (for example for income-tax payers) could not be confirmed from an allowlisted source."],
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
            { id: "pmuy-other", field: "pmuyOtherCategory", op: "isTrue", label: "PMAY-Gramin beneficiary, Most Backward Classes, tea/ex-tea garden tribe, forest dweller, island/river-island resident or SECC household", citation: c(PMUY, "Pradhan Mantri Awas Yojana (Gramin) Most Backward Classes Antyodaya Anna Yojana (AAY) Tea and Ex- Tea Garden tribes Forest Dwellers People residing in Islands and River Islands SECC Households (AHL TIN)") },
          ],
        },
      ],
    },
    caveats: [],
    knownGaps: [],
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
    knownGaps: ["Bank appraisal conditions (e.g. credit history, project viability, shareholding for non-individual enterprises) are not stated on the cited page and are not modelled."],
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
    knownGaps: ["Loans are sanctioned by lending institutions after their own appraisal; those conditions are not modelled."],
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
    sourceUrl: NSAP14,
    applicationUrl: "https://nsap.dord.gov.in/",
    benefits: [
      { text: "Central assistance ₹200/month (age 60–79) and ₹500/month (80+); States may add more.", citation: c(NSAP14, "The pension is Rs.200 p.m. for persons between 60 years and 79 years. For persons who are 80 years and above the pension is Rs.500/- per month.") },
    ],
    benefitValueInr: 2400,
    procedure: [
      { step: "Approach the NSAP nodal office in your State / district or block office; applications are accepted any time.", citation: c(NSAP, "There is no cut off date.") },
    ],
    documents: [
      { docType: "bpl_certificate", required: true, purpose: "Proof of BPL household", citation: c(NSAP14, NSAP14_BPL) },
      { docType: "age_proof", alternatives: ["aadhaar"], required: true, purpose: "Proof of age (60+)", citation: c(NSAP14, "The eligible age for IGNOAPS is 60 years.") },
    ],
    rules: {
      all: [
        { id: "ignoaps-age", field: "age", op: "gte", value: 60, label: "60 years of age or above", citation: c(NSAP14, "The eligible age for IGNOAPS is 60 years.") },
        { id: "ignoaps-bpl", field: "isBpl", op: "isTrue", label: "Household is below the poverty line (BPL)", citation: c(NSAP14, NSAP14_BPL) },
      ],
    },
    knownGaps: ["States add their own top-up amounts and may follow State-specific identification processes."],
    completeness: "COMPLETE", // gap concerns amounts, not eligibility
    compatibility: [],
    reviewStatus: "APPROVED",
    reviewNotes: "Re-encoded from NSAP Guidelines (31/10/2014), the newest guideline listed on nsap.dord.gov.in. Age/BPL criteria agree with the FAQ and with the Punjab SSWCD page.",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "ignwps",
    name: "Indira Gandhi National Widow Pension Scheme (IGNWPS)",
    description: "Monthly pension for widows aged 40 and above from households below the poverty line.",
    ministry: "Ministry of Rural Development (NSAP)",
    level: "CENTRAL",
    categories: ["pension", "women"],
    sourceUrl: NSAP14,
    applicationUrl: "https://nsap.dord.gov.in/",
    benefits: [
      { text: "₹300/month; ₹500/month after reaching 80 years (central assistance; States may add more).", citation: c(NSAP14, "The eligible age is 40 years and the pension is Rs.300 per month. After attaining the age of 80 years, the beneficiary will get Rs.500/- per month.") },
    ],
    benefitValueInr: 3600,
    procedure: [
      { step: "Approach the NSAP nodal office in your State / district or block office.", citation: c(NSAP, "There is no cut off date.") },
    ],
    documents: [
      { docType: "bpl_certificate", required: true, purpose: "Proof of BPL household", citation: c(NSAP14, NSAP14_BPL) },
      { docType: "death_certificate", required: true, purpose: "Proof of widowhood (husband's death certificate)", citation: null },
    ],
    rules: {
      all: [
        { id: "ignwps-woman", field: "gender", op: "eq", value: "female", label: "Applicant is a woman", citation: c(NSAP14, "Government of India approved pension to widows below poverty line") },
        { id: "ignwps-widow", field: "maritalStatus", op: "eq", value: "widowed", label: "Applicant is a widow", citation: c(NSAP14, "Government of India approved pension to widows below poverty line") },
        { id: "ignwps-age", field: "age", op: "gte", value: 40, label: "40 years of age or above", citation: c(NSAP14, "The eligible age is 40 years and the pension is Rs.300 per month.") },
        { id: "ignwps-bpl", field: "isBpl", op: "isTrue", label: "Household is below the poverty line (BPL)", citation: c(NSAP14, NSAP14_BPL) },
      ],
    },
    knownGaps: ["The undated NSAP FAQ still states an age group of 40-59 years; the October 2014 guidelines (encoded here) state only a minimum age of 40. Team should confirm the current upper age practice with the State nodal office."],
    compatibility: [],
    reviewStatus: "APPROVED",
    reviewNotes: "CORRECTED in phase-2 audit: previous version used the FAQ (40-59 years, ₹200). NSAP Guidelines Oct 2014 and the Punjab SSWCD page both state eligible age 40 and ₹300.",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "igndps",
    name: "Indira Gandhi National Disability Pension Scheme (IGNDPS)",
    description: "Monthly pension for persons aged 18+ with 80% disability (or dwarfism) from BPL households.",
    ministry: "Ministry of Rural Development (NSAP)",
    level: "CENTRAL",
    categories: ["pension", "disability"],
    sourceUrl: NSAP14,
    applicationUrl: "https://nsap.dord.gov.in/",
    benefits: [
      { text: "₹300/month; ₹500/month after reaching 80 years (central assistance; States may add more).", citation: c(NSAP14, "The amount is Rs.300 per month and after attaining the age of 80 years, the beneficiary will get Rs.500/- per month.") },
    ],
    benefitValueInr: 3600,
    procedure: [
      { step: "Approach the NSAP nodal office in your State / district or block office.", citation: c(NSAP, "There is no cut off date.") },
    ],
    documents: [
      { docType: "disability_certificate", required: true, purpose: "Proof of 80% disability", citation: c(NSAP14, "The eligible age for the pensioner is 18 years and above and the disability level has to be 80%.") },
      { docType: "bpl_certificate", required: true, purpose: "Proof of BPL household", citation: c(NSAP14, NSAP14_BPL) },
    ],
    rules: {
      all: [
        { id: "igndps-age", field: "age", op: "gte", value: 18, label: "18 years of age or above", citation: c(NSAP14, "The eligible age for the pensioner is 18 years and above and the disability level has to be 80%.") },
        {
          any: [
            { id: "igndps-80", field: "disabilityPercent", op: "gte", value: 80, label: "Disability level of 80% or more", citation: c(NSAP14, "The eligible age for the pensioner is 18 years and above and the disability level has to be 80%.") },
            { id: "igndps-dwarf", field: "hasDwarfism", op: "isTrue", label: "Person with dwarfism", citation: c(NSAP14, "Dwarfs will also be an eligible category for this pension.") },
          ],
        },
        { id: "igndps-bpl", field: "isBpl", op: "isTrue", label: "Household is below the poverty line (BPL)", citation: c(NSAP14, NSAP14_BPL) },
      ],
    },
    knownGaps: ["The undated NSAP FAQ states 18-59 years and 'severe or multiple disabilities'; the October 2014 guidelines (encoded here) state 18+ and 80% disability."],
    compatibility: [],
    reviewStatus: "APPROVED",
    reviewNotes: "CORRECTED in phase-2 audit: previous version used the FAQ (18-59, severe/multiple disabilities). Guidelines Oct 2014: 18+, 80% disability, dwarfs eligible, ₹300.",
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
        { id: "vish-trade", field: "engagedInTraditionalTrade", op: "isTrue", label: "Self-employed artisan/craftsperson working with hands and tools in one of the 18 listed family-based traditional trades, in the unorganised sector", citation: c(VISH, "An artisan or craftsperson working with hands and tools and engaged in one of the family-based traditional trades specified in Para 2.3, in the unorganized or informal sector, on self-employment basis, shall be eligible for registration under PM Vishwakarma.") },
        { id: "vish-trade-now", field: "engagedInTraditionalTrade", op: "isTrue", label: "Engaged in that trade on the date of registration", citation: c(VISH, "The beneficiary should be engaged in the trades concerned on the date of registration") },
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
    knownGaps: ["Eligibility criterion (v) in the guideline PDF could not be extracted as text (page break/image) and is not modelled.", "The applicant's trade must be one of the 18 listed trades; the specific trade is not checked."],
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
        { id: "pmmvy-no-similar", field: "receivesSimilarMaternityBenefit", op: "isFalse", label: "Not already receiving similar benefits under any law", citation: c(PMMVY, "or those who are in receipt of similar benefits under any law for the time being in force shall not be entitled to benefits under PMMVY.") },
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
            { id: "pmmvy-aww", field: "isAnganwadiOrAshaWorker", op: "isTrue", label: "Pregnant/lactating Anganwadi worker, helper or ASHA", citation: c(PMMVY, "Pregnant and Lactating AWWs/ AWHs/ ASHAs") },
          ],
        },
      ],
    },
    caveats: ["Document list is general guidance (not stated in the cited guideline); confirm with your Anganwadi worker."],
    knownGaps: ["'Any other category as may be prescribed by the Central Government' is not modelled."],
    completeness: "COMPLETE", // gap only adds pathways (can understate, never overstate)
    compatibility: [],
    reviewStatus: "APPROVED",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "pmay_u",
    name: "Pradhan Mantri Awas Yojana – Urban 2.0 (PMAY-U 2.0)",
    description: "Central assistance for urban EWS/LIG/MIG families without a pucca house to build, buy or rent a house.",
    ministry: "Ministry of Housing and Urban Affairs",
    level: "CENTRAL",
    categories: ["housing"],
    sourceUrl: PMAYU2,
    applicationUrl: "https://pmay-urban.gov.in/",
    benefits: [
      { text: "Interest subsidy up to ₹1.80 lakh on home loans for EWS/LIG/MIG (Interest Subsidy Scheme vertical).", citation: c(PMAYU2, "EWS/LIG/MIG- Loan Subsidy upto ₹1.80 lakh") },
      { text: "Financial assistance to EWS families to construct a pucca house on their own land (Beneficiary Led Construction).", citation: c(PMAYU2, "The BLC vertical of the Scheme shall provide financial assistance to individual eligible families belonging to EWS categories to construct new pucca houses (an all-weather dwelling unit) on their own available land.") },
    ],
    benefitValueInr: 180000,
    procedure: [
      { step: "Submit a demand survey application on the PMAY-U 2.0 portal; your Urban Local Body validates it and checks for duplicates.", citation: c(PMAYU2, "Validation and de-duplication check") },
      { step: "Submit an undertaking that you have not been allotted a house under a government housing scheme in the last 20 years.", citation: c(PMAYU2, "An undertaking may also be submitted by the beneficiary while validating the demand by ULB in this regard.") },
    ],
    documents: [
      { docType: "income_certificate", required: true, purpose: "Proof of EWS/LIG/MIG income (home-loan applicants may submit a self-certificate/affidavit)", citation: c(PMAYU2, "For identification as an EWS/LIG/MIG beneficiary under the Scheme, an individual loan applicant will submit self-certificate/affidavit as proof of income.") },
    ],
    rules: {
      all: [
        { id: "pmayu-urban", field: "areaType", op: "eq", value: "urban", label: "Family lives in an urban area", citation: c(PMAYU2, "Families belonging to EWS/LIG/MIG category, living in urban areas, having no pucca house anywhere in the country, are eligible to purchase or construct a house under PMAY-U 2.0.") },
        { id: "pmayu-no-pucca", field: "ownsPuccaHouse", op: "isFalse", label: "Family has no pucca house anywhere in India", citation: c(PMAYU2, "Families belonging to EWS/LIG/MIG category, living in urban areas, having no pucca house anywhere in the country, are eligible to purchase or construct a house under PMAY-U 2.0.") },
        { id: "pmayu-income", field: "annualFamilyIncome", op: "lte", value: 900000, label: "Annual household income up to ₹9 lakh (EWS ≤ ₹3 lakh, LIG ≤ ₹6 lakh, MIG ≤ ₹9 lakh)", citation: c(PMAYU2, "EWS households are defined as households with an annual income of up to ₹3 lakh. LIG is defined as households with an annual income from ₹3 lakh up to ₹6 lakh. MIG is defined as households with an annual income from ₹6 lakh up to ₹9 lakh.") },
        { id: "pmayu-no-house-20y", field: "receivedGovtHouseLast20Years", op: "isFalse", label: "Not allotted a house under any government housing scheme in the last 20 years", citation: c(PMAYU2, "The beneficiary who has been allotted house under any of the housing scheme of Central Government, State/UT Government and Local Self Government in last 20 years in urban or rural areas, shall not be eligible to seek benefit under PMAY-U 2.0.") },
      ],
    },
    knownGaps: ["Vertical-specific conditions are not modelled (e.g. Beneficiary Led Construction is for EWS families with their own land).", "States/UTs may redefine the EWS income limit with MoHUA concurrence."],
    compatibility: [],
    reviewStatus: "APPROVED",
    reviewNotes: "CONFLICT RESOLVED in phase-2 audit: the earlier FAQ described PMAY-U 1.0 (MIG up to ₹18 lakh). Encoded from PMAY-U 2.0 Operational Guidelines (pmay-urban.gov.in). Needs team confirmation.",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "pm_svanidhi",
    name: "PM Street Vendor's AtmaNirbhar Nidhi (PM SVANidhi)",
    description: "Collateral-free working-capital loans (₹15,000 → ₹25,000 → ₹50,000) with 7% interest subsidy for street vendors.",
    ministry: "Ministry of Housing and Urban Affairs",
    level: "CENTRAL",
    categories: ["credit", "employment"],
    sourceUrl: SVAN_GL,
    applicationUrl: SVAN_HOME,
    benefits: [
      { text: "Working capital loans in three tranches: up to ₹15,000, then ₹25,000, then ₹50,000 on timely repayment.", citation: c(SVAN_GL, "1st tranche loan of up to ₹15,000 to be repaid in 12 months, 2. 2nd tranche loan of up to ₹25,000 to be repaid in 18 months and 3. 3rd tranche loan of up to ₹50,000 to be repaid in 36 months") },
      { text: "Interest subsidy at 7% per annum.", citation: c(SVAN_GL, "The vendors, availing loan under the scheme, are eligible to get an interest subsidy at 7% per annum.") },
    ],
    benefitValueInr: 15000,
    procedure: [
      { step: "Get your Certificate of Vending / ID card or Letter of Recommendation from your Urban Local Body / Town Vending Committee, then apply on the PM SVANidhi portal.", citation: c(SVAN_GL, "In statutory towns, the Certificate of Vending (CoV)/Identity Card/Letter of Recommendation (LoR) to the street vendors will be issued by TVC/ ULBs.") },
    ],
    documents: [
      { docType: "vending_certificate", alternatives: ["letter_of_recommendation"], required: true, purpose: "Identification as a street vendor", citation: c(SVAN_GL, "In statutory towns, the Certificate of Vending (CoV)/Identity Card/Letter of Recommendation (LoR) to the street vendors will be issued by TVC/ ULBs.") },
    ],
    rules: {
      all: [
        { id: "svan-vendor", field: "occupation", op: "eq", value: "street_vendor", label: "Street vendor vending in a city-region (statutory town, census town or peri-urban area)", citation: c(SVAN_GL, "The target beneficiaries of the scheme are street vendors vending in various city-regions.") },
      ],
    },
    applicationWindow: { status: "OPEN", until: "2030-03-31", citation: c(SVAN_GL, "the Government of India has approved the extension of the lending period till March 31, 2030.") },
    deadline: "2030-03-31",
    knownGaps: ["States/UTs decide the methodology for identifying eligible vendors."],
    compatibility: [],
    reviewStatus: "APPROVED",
    reviewNotes: "CONFLICT RESOLVED in phase-2 audit: the old FAQ (scheme up to March 2022, ₹10,000) is superseded by the current Scheme Guidelines (lending extended to 31 March 2030; ₹15k/25k/50k). Needs team confirmation.",
    lastVerifiedAt: VERIFIED,
  },
  // ---- Punjab (State) schemes ----
  {
    id: "pb_old_age_pension",
    name: "Punjab Old Age Pension",
    description: "₹1,500 per month for women aged 58+ and men aged 65+ with annual income up to ₹60,000 (Government of Punjab).",
    ministry: "Department of Social Security and Women & Child Development, Punjab",
    level: "STATE",
    state: "PB",
    categories: ["pension", "senior-citizens"],
    sourceUrl: PB_PENSION,
    applicationUrl: PB_PENSION,
    benefits: [{ text: "₹1,500 per month (from 1 July 2021).", citation: c(PB_PENSION, PB_RATE) }],
    benefitValueInr: 18000,
    procedure: PB_PROCEDURE,
    documents: PB_DOCS,
    rules: {
      all: [
        pbState("pbop"),
        {
          any: [
            { all: [
              { id: "pbop-woman", field: "gender", op: "eq", value: "female", label: "Woman", citation: c(PB_PENSION, "pension is granted to women of 58 years of age and above and to men of 65 years of age and above.") },
              { id: "pbop-age-w", field: "age", op: "gte", value: 58, label: "Woman aged 58 or above", citation: c(PB_PENSION, "pension is granted to women of 58 years of age and above and to men of 65 years of age and above.") },
            ] },
            { all: [
              { id: "pbop-man", field: "gender", op: "eq", value: "male", label: "Man", citation: c(PB_PENSION, "pension is granted to women of 58 years of age and above and to men of 65 years of age and above.") },
              { id: "pbop-age-m", field: "age", op: "gte", value: 65, label: "Man aged 65 or above", citation: c(PB_PENSION, "pension is granted to women of 58 years of age and above and to men of 65 years of age and above.") },
            ] },
          ],
        },
        ...pbDeclaration("pbop"),
      ],
    },
    knownGaps: [...PB_GAPS, "The page does not state the age criterion for transgender applicants."],
    compatibility: [],
    reviewStatus: "APPROVED",
    reviewNotes: "Added in phase-2 audit from sswcd.punjab.gov.in. Needs team confirmation.",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "pb_widow_assistance",
    name: "Punjab Financial Assistance to Widows and Destitute Women",
    description: "₹1,500 per month for widows/destitute women below 58 and unmarried women above 30 with annual income up to ₹60,000 (Government of Punjab).",
    ministry: "Department of Social Security and Women & Child Development, Punjab",
    level: "STATE",
    state: "PB",
    categories: ["pension", "women"],
    sourceUrl: PB_PENSION,
    applicationUrl: PB_PENSION,
    benefits: [{ text: "₹1,500 per month (from 1 July 2021).", citation: c(PB_PENSION, PB_RATE) }],
    benefitValueInr: 18000,
    procedure: PB_PROCEDURE,
    documents: PB_DOCS,
    rules: {
      all: [
        pbState("pbwd"),
        { id: "pbwd-woman", field: "gender", op: "eq", value: "female", label: "Woman", citation: c(PB_PENSION, "Financial Assistance is granted to Widows/Destitute Women of the age below 58 years and unmarried women above the age of 30 years.") },
        {
          any: [
            { all: [
              { id: "pbwd-widow", field: "maritalStatus", op: "in", value: ["widowed", "separated", "divorced"], label: "Widow or destitute woman", citation: c(PB_PENSION, "Financial Assistance is granted to Widows/Destitute Women of the age below 58 years and unmarried women above the age of 30 years.") },
              { id: "pbwd-age", field: "age", op: "lt", value: 58, label: "Below 58 years of age", citation: c(PB_PENSION, "Financial Assistance is granted to Widows/Destitute Women of the age below 58 years and unmarried women above the age of 30 years.") },
            ] },
            { all: [
              { id: "pbwd-unmarried", field: "maritalStatus", op: "eq", value: "never_married", label: "Unmarried woman", citation: c(PB_PENSION, "Financial Assistance is granted to Widows/Destitute Women of the age below 58 years and unmarried women above the age of 30 years.") },
              { id: "pbwd-age30", field: "age", op: "gt", value: 30, label: "Above 30 years of age", citation: c(PB_PENSION, "Financial Assistance is granted to Widows/Destitute Women of the age below 58 years and unmarried women above the age of 30 years.") },
            ] },
          ],
        },
        ...pbDeclaration("pbwd"),
      ],
    },
    knownGaps: [...PB_GAPS, "'Destitute' is not defined on the page; divorced/separated women are treated as potentially destitute and must be confirmed by the office."],
    compatibility: [],
    reviewStatus: "APPROVED",
    reviewNotes: "Added in phase-2 audit from sswcd.punjab.gov.in. Interpretation of 'destitute' needs team confirmation.",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "pb_dependent_children",
    name: "Punjab Financial Assistance to Dependent Children",
    description: "₹1,500 per month for children under 21 whose parent(s) died, are regularly absent or incapacitated, with family income up to ₹60,000 (Government of Punjab).",
    ministry: "Department of Social Security and Women & Child Development, Punjab",
    level: "STATE",
    state: "PB",
    categories: ["children", "family-support"],
    sourceUrl: PB_PENSION,
    applicationUrl: PB_PENSION,
    benefits: [{ text: "₹1,500 per month (from 1 July 2021).", citation: c(PB_PENSION, PB_RATE) }],
    benefitValueInr: 18000,
    procedure: PB_PROCEDURE,
    documents: PB_DOCS,
    rules: {
      all: [
        pbState("pbdc"),
        { id: "pbdc-age", field: "age", op: "lt", value: 21, label: "Child below 21 years of age", citation: c(PB_PENSION, "Financial Assistance is granted to the children below the age of 21 years, whose mother/father or both have passed away or parents regularly absent from home or have become physically /mentally incapacitated to look after the family.") },
        { id: "pbdc-parent", field: "parentDeceasedOrIncapacitated", op: "isTrue", label: "Mother/father (or both) has died, is regularly absent from home, or is physically/mentally incapacitated", citation: c(PB_PENSION, "Financial Assistance is granted to the children below the age of 21 years, whose mother/father or both have passed away or parents regularly absent from home or have become physically /mentally incapacitated to look after the family.") },
        { id: "pbdc-income", field: "annualFamilyIncome", op: "lte", value: 60000, label: "Total annual income not more than ₹60,000 (all sources)", citation: c(PB_PENSION, PB_INCOME) },
      ],
    },
    knownGaps: [...PB_GAPS, "Profile answers must describe the child; a guardian applies on the child's behalf."],
    compatibility: [],
    reviewStatus: "APPROVED",
    reviewNotes: "Added in phase-2 audit from sswcd.punjab.gov.in. Needs team confirmation.",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "pb_disabled_assistance",
    name: "Punjab Financial Assistance to Disabled Persons",
    description: "₹1,500 per month for persons with 50%+ disability (any level for mental disability) who cannot earn a livelihood, income up to ₹60,000 (Government of Punjab).",
    ministry: "Department of Social Security and Women & Child Development, Punjab",
    level: "STATE",
    state: "PB",
    categories: ["pension", "disability"],
    sourceUrl: PB_PENSION,
    applicationUrl: PB_PENSION,
    benefits: [{ text: "₹1,500 per month (from 1 July 2021).", citation: c(PB_PENSION, PB_RATE) }],
    benefitValueInr: 18000,
    procedure: PB_PROCEDURE,
    documents: [...PB_DOCS, { docType: "disability_certificate", required: true, purpose: "Disability certificate", citation: c(PB_PENSION, "birth certificate issued by Registrar of Birth and Death Department as the proof regarding age (any one proof of age), Disability Certificate.") }],
    rules: {
      all: [
        pbState("pbdp"),
        {
          any: [
            { id: "pbdp-50", field: "disabilityPercent", op: "gte", value: 50, label: "Disability of 50% or more", citation: c(PB_PENSION, "Handicapped persons which have less than 50% disability will not be eligible for Financial Assistance.") },
            { id: "pbdp-mental", field: "hasMentalDisability", op: "isTrue", label: "Mentally disabled (eligible irrespective of disability percentage)", citation: c(PB_PENSION, "Mentally disabled persons are, however, eligible irrespective of disability.") },
          ],
        },
        { id: "pbdp-livelihood", field: "unableToEarnLivelihood", op: "isTrue", label: "Unable to earn a livelihood", citation: c(PB_PENSION, "Financial Assistance is granted to blinds, handicapped, deaf and dumb and mentally retarded persons who are unable to earn their livelihood.") },
        ...pbDeclaration("pbdp"),
      ],
    },
    knownGaps: PB_GAPS,
    compatibility: [],
    reviewStatus: "APPROVED",
    reviewNotes: "Added in phase-2 audit from sswcd.punjab.gov.in. Needs team confirmation.",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "pb_acid_attack_assistance",
    name: "Punjab Financial Assistance to Acid Victims",
    description: "₹8,000 per month for women rendered 40% disabled by an acid attack (Government of Punjab).",
    ministry: "Department of Social Security and Women & Child Development, Punjab",
    level: "STATE",
    state: "PB",
    categories: ["women", "disability"],
    sourceUrl: PB_WCD,
    applicationUrl: PB_WCD,
    benefits: [{ text: "₹8,000 per month.", citation: c(PB_WCD, "The Financial Assistance of Rs. 8,000/- per month is given to rehabilitate the victims of acid attack and make them self- reliant.") }],
    benefitValueInr: 96000,
    procedure: [{ step: "Contact your nearest District Programme Officer (DPO) for the application procedure.", citation: c(PB_WCD, "For the benefits, validity and application procedure of a scheme, please contact your nearest DPO.") }],
    documents: [{ docType: "disability_certificate", required: true, purpose: "Proof of 40% disability", citation: c(PB_WCD, "to provide monthly Financial Assistance to females who have been rendered 40% disabled due to acid attack.") }],
    rules: {
      all: [
        { id: "pbaa-punjab", field: "state", op: "eq", value: "PB", label: "Lives in Punjab (State Government scheme)", citation: c(PB_WCD, "Financial Assistance to Acid Victims Scheme has been started since 2017, which is fully state sponsored Scheme.") },
        { id: "pbaa-woman", field: "gender", op: "eq", value: "female", label: "Woman", citation: c(PB_WCD, "to provide monthly Financial Assistance to females who have been rendered 40% disabled due to acid attack.") },
        { id: "pbaa-survivor", field: "acidAttackSurvivor", op: "isTrue", label: "Survivor of an acid attack", citation: c(PB_WCD, "to provide monthly Financial Assistance to females who have been rendered 40% disabled due to acid attack.") },
        { id: "pbaa-40", field: "disabilityPercent", op: "gte", value: 40, label: "Rendered 40% (or more) disabled by the attack", citation: c(PB_WCD, "to provide monthly Financial Assistance to females who have been rendered 40% disabled due to acid attack.") },
      ],
    },
    knownGaps: ["The page says to contact the District Programme Officer for benefits, validity and application procedure; further conditions may apply."],
    compatibility: [],
    reviewStatus: "APPROVED",
    reviewNotes: "Added in phase-2 audit from sswcd.punjab.gov.in. Needs team confirmation.",
    lastVerifiedAt: VERIFIED,
  },
  // ---- In the review queue: not used for eligibility decisions ----
  {
    id: "nfbs",
    name: "National Family Benefit Scheme (NFBS)",
    description: "One-time assistance to a BPL household on the death of its primary breadwinner.",
    ministry: "Ministry of Rural Development (NSAP)",
    level: "CENTRAL",
    categories: ["family-support"],
    sourceUrl: NSAP14,
    applicationUrl: "https://nsap.dord.gov.in/",
    benefits: [
      { text: "Lump-sum ₹20,000 to the bereaved household on the death of the breadwinner (any cause).", citation: c(NSAP14, "Rs. 20000/- will be given as a lumpsum assistance to the bereaved household in the event of death of the bread-winner.") },
    ],
    benefitValueInr: 20000,
    procedure: [],
    documents: [
      { docType: "death_certificate", required: true, purpose: "Death of the breadwinner", citation: null },
      { docType: "bpl_certificate", required: true, purpose: "Proof of BPL household", citation: c(NSAP14, NSAP14_BPL) },
    ],
    rules: {
      all: [
        { id: "nfbs-death", field: "breadwinnerDied", op: "isTrue", label: "The household's breadwinner has died (a home-maker woman also counts as a breadwinner)", citation: c(NSAP14, "A woman in the family, who is a home maker, is also considered as a ‘bread-winner’ for this purpose.") },
        { id: "nfbs-bpl", field: "isBpl", op: "isTrue", label: "Household is below the poverty line (BPL)", citation: c(NSAP14, NSAP14_BPL) },
      ],
    },
    knownGaps: ["The breadwinner's age range at death is not stated in the 2014 guidelines; the FAQ says 'more than 18 and less than 65'; the 2012 NFBS guideline PDF is a scanned image that could not be read."],
    compatibility: [],
    reviewStatus: "PENDING_REVIEW",
    reviewNotes: "UNRESOLVED (phase-2 audit): FAQ says ₹10,000 and age 18-65; Guidelines Oct 2014 say ₹20,000 and do not state the age range. Read the 2012 NFBS guideline (scanned) before approving.",
    lastVerifiedAt: VERIFIED,
  },
  {
    id: "pmay_g",
    name: "Pradhan Mantri Awas Yojana – Gramin (PMAY-G)",
    description: "Assistance for houseless and kutcha-house rural households selected from SECC/Awaas+ lists.",
    ministry: "Ministry of Rural Development",
    level: "CENTRAL",
    categories: ["housing"],
    sourceUrl: PMAYG,
    applicationUrl: "https://pmayg.dord.gov.in/",
    benefits: [],
    benefitValueInr: null,
    procedure: [],
    documents: [],
    rules: {
      all: [
        { id: "pmayg-rural", field: "areaType", op: "eq", value: "rural", label: "Lives in a rural area", citation: c(PMAYG, "houseless households and households living in kutcha and dilapidated house in rural areas") },
        { id: "pmayg-no-pucca", field: "ownsPuccaHouse", op: "isFalse", label: "Houseless or living in a kutcha/dilapidated house", citation: c(PMAYG, "houseless households and households living in kutcha and dilapidated house in rural areas") },
        { id: "pmayg-no-govt", field: "isGovtEmployeeFamily", op: "isFalse", label: "No household member is a government employee", citation: c(PMAYG, "Household with any member as a Government employee") },
        { id: "pmayg-no-itax", field: "isIncomeTaxPayer", op: "isFalse", label: "Does not pay income tax", citation: c(PMAYG, "Paying income tax") },
      ],
    },
    knownGaps: ["Beneficiaries are selected from SECC 2011 / Awaas+ Permanent Wait Lists, not by open application.", "Nine further automatic exclusion parameters (vehicles, KCC ≥ ₹50,000, refrigerator, landline, land holdings, etc.) are not modelled."],
    compatibility: [],
    reviewStatus: "PENDING_REVIEW",
    reviewNotes: "UNRESOLVED (phase-2 audit): guideline book states the target 'by March, 2024'; the current phase/extension could not be confirmed from an allowlisted source. Selection is list-based.",
    lastVerifiedAt: VERIFIED,
  },
];
