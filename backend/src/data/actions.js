// Acquisition actions for the Welfare Accessibility Optimizer.
// - provides: evidence ids (document types, or "fact:<field>" for legitimately obtainable facts)
// - requires: AND of OR-groups of evidence needed before the action can be done
// - costInr: null = UNKNOWN (fees vary by State and none is cited) — never assumed to be zero
// - visits: PLANNING ESTIMATE (synthetic; one office/centre visit unless stated)
// - days:   null = unknown processing time (never invented)
// - basis:  "general" = prerequisite from general guidance (identity proof is normally needed);
//           "cited" = stated on an official page.
// Only documents that a citizen can legitimately obtain are listed. Facts like income, age,
// caste or disability are NEVER "obtained" — a certificate only proves an existing fact.
const ID = ["aadhaar", "voter_id"];
const V = { visits: 1, visitsBasis: "PLANNING_ESTIMATE", days: null, costInr: null, costBasis: "UNKNOWN" };

export const ACTIONS = [
  { id: "enrol_aadhaar", title: "Enrol for Aadhaar at an Aadhaar centre", provides: ["aadhaar"], requires: [], ...V, basis: "general" },
  { id: "get_birth_certificate", title: "Get a birth certificate from the Registrar of Births & Deaths", provides: ["birth_certificate", "age_proof"], requires: [], ...V, basis: "general" },
  { id: "get_voter_id", title: "Apply for a Voter ID card", provides: ["voter_id"], requires: [["aadhaar", "birth_certificate", "age_proof"]], ...V, basis: "general" },
  { id: "open_jan_dhan_account", title: "Open a zero-balance Jan Dhan bank account", provides: ["bank_account_details", "fact:hasBankAccount"], requires: [ID], ...V, basis: "cited", citation: { url: "https://pmjdy.gov.in/scheme", quote: "a basic savings bank deposit (BSBD) account can be opened in any bank branch or Business Correspondent (Bank Mitra) outlet, by persons not having any other account." } },
  { id: "get_income_certificate", title: "Apply for an income certificate (e-District / CSC / Tehsil)", provides: ["income_certificate"], requires: [ID], ...V, basis: "general" },
  { id: "get_caste_certificate", title: "Apply for a caste certificate (e-District / CSC / Tehsil)", provides: ["caste_certificate"], requires: [ID], ...V, basis: "general" },
  { id: "get_ration_card", title: "Apply for a ration card (State Food & Civil Supplies)", provides: ["ration_card"], requires: [["aadhaar"]], ...V, basis: "general" },
  { id: "get_family_certificate", title: "Get a family composition certificate (Tehsil / e-District)", provides: ["family_composition_certificate"], requires: [ID], ...V, basis: "general" },
  { id: "fill_migrant_declaration", title: "Fill the PMUY Annexure I self-declaration (migrants)", provides: ["migrant_self_declaration"], requires: [], ...V, visits: 0, costInr: 0, costBasis: "NO_ISSUER_SELF_DECLARATION", basis: "cited" },
  { id: "get_bpl_certificate", title: "Ask the Gram Panchayat / municipality for a BPL certificate", provides: ["bpl_certificate"], requires: [ID], ...V, basis: "general" },
  { id: "get_udid_certificate", title: "Apply for a UDID disability certificate (Swavlamban portal + medical assessment)", provides: ["disability_certificate"], requires: [ID], ...V, visits: 2, basis: "general" },
  { id: "get_death_certificate", title: "Get the death certificate from the Registrar of Births & Deaths", provides: ["death_certificate"], requires: [], ...V, basis: "general" },
  { id: "register_pregnancy_mcp", title: "Register the pregnancy at the Anganwadi centre (MCP card)", provides: ["mcp_card"], requires: [], ...V, basis: "general" },
  { id: "get_vending_certificate", title: "Ask the ULB / Town Vending Committee for a Certificate of Vending", provides: ["vending_certificate"], requires: [], ...V, basis: "cited" },
  { id: "get_letter_of_recommendation", title: "Apply for a Letter of Recommendation (street vendors)", provides: ["letter_of_recommendation"], requires: [["aadhaar"]], ...V, basis: "general" },
];

/** Facts that an action may legitimately establish (all others are substantive and untouchable). */
export const OBTAINABLE_FACTS = { hasBankAccount: true };
