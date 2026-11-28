// Citizen profile field catalog: the single source of truth for profile validation, rule
// authoring, chatbot questions and barrier resolution.
//
// correctable: the citizen can LEGITIMATELY change this fact (e.g. open a bank account, obtain a
//   document, register on e-Shram). Barrier resolution and hypothetical simulation may only
//   suggest changes to correctable fields. Age, income, caste, gender etc. are never suggested.
// sensitive: stored encrypted; never sent to external AI services.
import { z } from "zod";

export const STATES = {
  AN: "Andaman and Nicobar Islands", AP: "Andhra Pradesh", AR: "Arunachal Pradesh", AS: "Assam",
  BR: "Bihar", CH: "Chandigarh", CG: "Chhattisgarh", DH: "Dadra and Nagar Haveli and Daman and Diu",
  DL: "Delhi", GA: "Goa", GJ: "Gujarat", HR: "Haryana", HP: "Himachal Pradesh",
  JK: "Jammu and Kashmir", JH: "Jharkhand", KA: "Karnataka", KL: "Kerala", LA: "Ladakh",
  LD: "Lakshadweep", MP: "Madhya Pradesh", MH: "Maharashtra", MN: "Manipur", ML: "Meghalaya",
  MZ: "Mizoram", NL: "Nagaland", OD: "Odisha", PY: "Puducherry", PB: "Punjab", RJ: "Rajasthan",
  SK: "Sikkim", TN: "Tamil Nadu", TS: "Telangana", TR: "Tripura", UP: "Uttar Pradesh",
  UK: "Uttarakhand", WB: "West Bengal",
};

const bool = { type: "boolean" };
export const FIELDS = {
  dateOfBirth: { type: "date", label: "Date of birth", question: "What is your date of birth?", sensitive: true },
  gender: { type: "enum", values: ["female", "male", "transgender"], label: "Gender", question: "What is your gender?", sensitive: true },
  maritalStatus: { type: "enum", values: ["never_married", "married", "widowed", "divorced", "separated"], label: "Marital status", question: "What is your marital status?", sensitive: true },
  state: { type: "enum", values: Object.keys(STATES), label: "State/UT of residence", question: "Which State or Union Territory do you live in?" },
  district: { type: "string", label: "District", question: "Which district do you live in?" },
  areaType: { type: "enum", values: ["rural", "urban"], label: "Rural or urban area", question: "Do you live in a rural (village) or urban (town/city) area?" },
  annualFamilyIncome: { type: "number", min: 0, label: "Annual household income (₹)", question: "What is your household's total annual income in rupees?", sensitive: true },
  annualPersonalIncome: { type: "number", min: 0, label: "Your annual income (₹)", question: "What is your own annual income in rupees?", sensitive: true },
  socialCategory: { type: "enum", values: ["general", "obc", "sc", "st"], label: "Social category", question: "Which social category do you belong to (General, OBC, SC or ST)?", sensitive: true },
  isBpl: { ...bool, label: "Household is on the BPL list", question: "Is your household on the Below Poverty Line (BPL) list?", sensitive: true },
  poorHouseholdDeclaration: { ...bool, label: "Household qualifies as poor under the PMUY 14-point deprivation declaration", question: "Would your household qualify as poor under the Ujjwala 14-point deprivation declaration (self-declaration form available from the LPG distributor)?", sensitive: true },
  rationCardType: { type: "enum", values: ["aay", "phh", "bpl", "apl", "none"], label: "Ration card type", question: "What type of ration card does your household have (AAY, Priority/PHH, BPL, APL or none)?", sensitive: true },
  educationLevel: { type: "enum", values: ["none", "primary", "middle", "secondary", "higher_secondary", "diploma", "graduate", "postgraduate"], label: "Highest education", question: "What is your highest level of education?" },
  isStudent: { ...bool, label: "Currently a student", question: "Are you currently studying?" },
  employmentStatus: { type: "enum", values: ["unemployed", "self_employed", "salaried_private", "government_employee", "daily_wage", "retired", "homemaker", "student"], label: "Employment status", question: "What is your current employment status?" },
  occupation: { type: "enum", values: ["farmer", "agricultural_labourer", "street_vendor", "artisan_craftsperson", "construction_worker", "domestic_worker", "small_business", "other", "none"], label: "Occupation", question: "What kind of work do you do?" },
  engagedInTraditionalTrade: { ...bool, label: "Works in a traditional hand/tool trade (carpenter, potter, tailor, etc.)", question: "Do you work in a traditional trade with your hands and tools, such as carpentry, pottery, smithy, tailoring or masonry?" },
  hasDisability: { ...bool, label: "Person with disability", question: "Do you have a disability?", sensitive: true },
  disabilityPercent: { type: "number", min: 0, max: 100, label: "Disability percentage", question: "What disability percentage is written on your disability certificate?", sensitive: true },
  severeOrMultipleDisability: { ...bool, label: "Severe or multiple disabilities", question: "Do you have severe or multiple disabilities?", sensitive: true },
  isPregnantOrLactating: { ...bool, label: "Pregnant or breastfeeding mother", question: "Are you currently pregnant or breastfeeding?", sensitive: true },
  childOrder: { type: "number", min: 1, max: 10, label: "This pregnancy/newborn is which child (1st, 2nd...)", question: "Is this (or your newborn) your first child, second child, or later?", sensitive: true },
  childIsGirl: { ...bool, label: "The second child is a girl", question: "Is the second child a girl?", sensitive: true },
  ownsPuccaHouse: { ...bool, label: "Family owns a pucca (all-weather) house anywhere in India", question: "Does you or anyone in your family own a pucca (all-weather) house anywhere in India?" },
  hasBankAccount: { ...bool, correctable: true, label: "Has a bank account", question: "Do you have a bank account in your own name?" },
  householdHasLpgConnection: { ...bool, label: "Household already has an LPG connection", question: "Does anyone in your household already have an LPG gas connection?" },
  isGovtEmployeeFamily: { ...bool, label: "You or a family member is in government service", question: "Are you or anyone in your family (spouse, unmarried children) in government service?" },
  isRegularGovtOrPsuEmployee: { ...bool, label: "In regular Central/State Government or PSU employment", question: "Are you in regular employment with the Central or State Government or a Public Sector Undertaking?" },
  hadPmegpLoanLast5Years: { ...bool, label: "Took a PMEGP loan in the last 5 years", question: "In the last 5 years, did you take a loan under PMEGP (Prime Minister's Employment Generation Programme)?" },
  hadMudraOrSvanidhiLoanLast5Years: { ...bool, label: "Took a MUDRA or PM SVANidhi loan in the last 5 years", question: "In the last 5 years, did you take a MUDRA or PM SVANidhi loan?" },
  mudraOrSvanidhiLoanFullyRepaid: { ...bool, correctable: true, label: "That MUDRA/PM SVANidhi loan is fully repaid", question: "Have you fully repaid that MUDRA or PM SVANidhi loan?" },
  familyMemberRegisteredVishwakarma: { ...bool, label: "Another family member is already registered under PM Vishwakarma", question: "Is anyone else in your family already registered under PM Vishwakarma?" },
  breadwinnerDied: { ...bool, label: "The household's primary breadwinner has died", question: "Has the main earning member of your household passed away?", sensitive: true },
  breadwinnerAgeAtDeath: { type: "number", min: 0, max: 120, label: "Breadwinner's age at death", question: "How old was the main earning member at the time of death?", sensitive: true },
  hasDwarfism: { ...bool, label: "Person with dwarfism", question: "Do you have dwarfism?", sensitive: true },
  hasMentalDisability: { ...bool, label: "Person with a mental disability", question: "Do you have a mental disability (as certified by a doctor)?", sensitive: true },
  unableToEarnLivelihood: { ...bool, label: "Unable to earn a livelihood", question: "Are you unable to earn your livelihood because of your disability?", sensitive: true },
  acidAttackSurvivor: { ...bool, label: "Survivor of an acid attack", question: "Are you a survivor of an acid attack?", sensitive: true },
  pmuyOtherCategory: { ...bool, label: "Household is in another Ujjwala category (PMAY-Gramin beneficiary, Most Backward Classes, tea/ex-tea garden tribe, forest dweller, island/river-island resident or SECC-listed)", question: "Does your household belong to any of these: PMAY-Gramin beneficiary, Most Backward Classes, tea or ex-tea garden tribe, forest dwellers, island/river-island residents, or SECC-listed household?", sensitive: true },
  isAnganwadiOrAshaWorker: { ...bool, label: "Anganwadi worker/helper or ASHA", question: "Are you an Anganwadi worker, Anganwadi helper or ASHA?" },
  receivesSimilarMaternityBenefit: { ...bool, label: "Already receives similar maternity benefits under another law", question: "Do you already receive maternity benefits (such as paid maternity leave) under any law or employer scheme?", sensitive: true },
  receivedGovtHouseLast20Years: { ...bool, label: "Allotted a house under any government housing scheme in the last 20 years", question: "In the last 20 years, were you or your family allotted a house under any Central, State or local government housing scheme?" },
  parentDeceasedOrIncapacitated: { ...bool, label: "Mother/father (or both) has died, is regularly absent, or is incapacitated", question: "Has your mother or father (or both) died, or are they regularly absent from home or unable to look after the family due to physical or mental incapacity?", sensitive: true },
  isIncomeTaxPayer: { ...bool, label: "Pays income tax", question: "Do you pay income tax?", sensitive: true },
  ownsCommercialProperty: { ...bool, label: "Owns commercial property", question: "Do you own any commercial property?", sensitive: true },
  ownsLandAboveLimit: { ...bool, label: "Owns 2.5 acres or more of Nehri/Chahi land, or more than 5 acres of barani/waterlogged land", question: "Do you own 2.5 acres or more of Nehri/Chahi (irrigated) land, or more than 5 acres of barani or waterlogged land?", sensitive: true },
  hasLargeUrbanHouse: { ...bool, label: "Lives in an urban house larger than 200 sq. metres", question: "Do you live in a house larger than 200 square metres in an urban area?" },
  registeredForVatOrProfessionalTax: { ...bool, label: "Registered under VAT or pays professional tax", question: "Are you registered under the VAT Act or do you pay professional tax?", sensitive: true },
  plansGreenfieldEnterprise: { ...bool, label: "Wants to start a new (greenfield) enterprise", question: "Are you planning to start a new business (manufacturing, services, trading or agri-allied)?" },
  plansMicroEnterprise: { ...bool, label: "Runs or plans a non-farm micro enterprise", question: "Do you run or plan to start a small non-farm business (shop, service, dairy, poultry, etc.)?" },
  existingBenefits: { type: "list", label: "Existing benefits/cards", question: "Which of these do you already have: e-Shram card, MGNREGA job card, Ayushman Bharat (PM-JAY) card, PM-KISAN benefit?", values: ["eshram_card", "mgnrega_job_card", "pmjay_card", "pm_kisan", "pmjdy_account", "pmsby", "pmjjby", "apy", "pmuy_connection"] },
  documents: { type: "list", label: "Documents you have", question: "Which documents do you have?", correctable: true },
};

export const FIELD_NAMES = Object.keys(FIELDS);

function zodFor(def) {
  switch (def.type) {
    case "date":
      return z.iso.date().refine((d) => {
        const t = Date.parse(d);
        return t <= Date.now() && t >= Date.parse("1900-01-01");
      }, "Must be a real past date");
    case "enum":
      return z.enum(def.values);
    case "boolean":
      return z.boolean();
    case "number": {
      let s = z.number().finite();
      if (def.min !== undefined) s = s.min(def.min);
      if (def.max !== undefined) s = s.max(def.max);
      return s.max(def.max ?? 1e10);
    }
    case "string":
      return z.string().trim().min(1).max(80);
    case "list":
      return z.array(def.values ? z.enum(def.values) : z.string().regex(/^[a-z0-9_]{2,40}$/)).max(40);
  }
}

/** Strict profile schema. null clears a field ("I don't know" / remove). */
export const profileSchema = z.strictObject(
  Object.fromEntries(Object.entries(FIELDS).map(([k, d]) => [k, zodFor(d).nullable().optional()])),
);

/** Age in completed years on a given date (default today, Asia/Kolkata calendar date). */
export function ageOn(dateOfBirth, on = new Date()) {
  const [y, m, d] = dateOfBirth.split("-").map(Number);
  const today = istDate(on);
  let age = today.y - y;
  if (today.m < m || (today.m === m && today.d < d)) age--;
  return age;
}
// Constructing Intl.DateTimeFormat costs ~0.1 ms; the engine calls this thousands of times per
// dashboard (what-if simulations), so one shared formatter is reused.
const IST_FORMAT = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
export function istDate(on = new Date()) {
  const s = IST_FORMAT.format(on);
  const [y, m, d] = s.split("-").map(Number);
  return { y, m, d, iso: s };
}
/** Date (YYYY-MM-DD) on which someone born on dateOfBirth turns `years` old. */
export function dateTurning(dateOfBirth, years) {
  const [y, m, d] = dateOfBirth.split("-").map(Number);
  // Feb 29 birthdays turn a year older on Mar 1 in non-leap years.
  const dt = new Date(Date.UTC(y + years, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) dt.setUTCDate(0), dt.setUTCDate(dt.getUTCDate() + 1);
  return dt.toISOString().slice(0, 10);
}

/** Values derived from stored facts at evaluation time. */
export function profileClarifications(p={}) {
  const findings=[];
  const check=(conflict,code,fields,question)=>{if(conflict)findings.push({code,fields,question});};
  check(Number.isFinite(p.annualPersonalIncome)&&Number.isFinite(p.annualFamilyIncome)&&p.annualPersonalIncome>p.annualFamilyIncome,"INCOME_TOTAL",["annualPersonalIncome","annualFamilyIncome"],"Does the annual household total include your own income for the same year?");
  check(p.breadwinnerDied===false && Number.isFinite(p.breadwinnerAgeAtDeath),"BREADWINNER_STATUS",["breadwinnerDied","breadwinnerAgeAtDeath"],"Please confirm the breadwinner status and whether an age at death applies.");
  check(p.hasDisability===false && p.disabilityPercent>0,"DISABILITY_STATUS",["hasDisability","disabilityPercent"],"Please confirm the disability declaration and recorded percentage.");
  check(p.isGovtEmployeeFamily===false && p.employmentStatus==="government_employee","GOVERNMENT_EMPLOYMENT",["employmentStatus","isGovtEmployeeFamily"],"Does the household declaration include your own government employment?");
  return findings;
}
export function deriveFacts(profile, now = new Date()) {
  const facts = { ...profile };
  for(const f of profileClarifications(profile))for(const key of f.fields)delete facts[key];
  if (profile.dateOfBirth) facts.age = ageOn(profile.dateOfBirth, now);
  facts.today = istDate(now).iso;
  return facts;
}
export const DERIVED = {
  age: { type: "number", label: "Age", question: FIELDS.dateOfBirth.question, from: "dateOfBirth" },
  today: { type: "date", label: "Today's date" },
};
export const fieldDef = (name) => FIELDS[name] ?? DERIVED[name];
