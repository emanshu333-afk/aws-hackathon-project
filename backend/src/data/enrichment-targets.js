// Enrichment targets: citizen-facing schemes to enrich from their OWN official pages.
// Every URL here was reached on 2026-11-29 through safeFetch (HTTPS, gov.in/nic.in allowlist,
// verified TLS). Never add a URL that was not reached that way; never add third-party sites.
// `catalogName` links the target to the discovered data.gov.in register entry when one exists.
// Excluded after probing (do not re-add without a fresh successful check):
//   pmkisan.gov.in, pmkmy.gov.in, wcd.gov.in (TLS_ERROR); pmjay.gov.in (TIMEOUT);
//   kviconline.gov.in PMEGP (DNS_FAILED); indiapost Sukanya page (404).
export const ENRICHMENT_TARGETS = [
  { key: "pmfby", name: "Pradhan Mantri Fasal Bima Yojana", category: "farmers", catalogName: "Crop Insurance Scheme", sources: ["https://pmfby.gov.in/"] },
  { key: "soil_health_card", name: "Soil Health Card Scheme", category: "farmers", sources: ["https://soilhealth.dac.gov.in/"] },
  { key: "pm_jay", name: "Ayushman Bharat Pradhan Mantri Jan Arogya Yojana", category: "healthcare", sources: ["https://nha.gov.in/PM-JAY"] },
  { key: "jsy", name: "Janani Suraksha Yojana", category: "healthcare", sources: ["https://nhm.gov.in/index1.php?lang=1&level=3&sublinkid=841&lid=309"] },
  { key: "nsp", name: "National Scholarship Portal schemes", category: "education", sources: ["https://scholarships.gov.in/"] },
  { key: "pm_internship", name: "Prime Minister Internship Scheme", category: "employment", sources: ["https://pminternship.mca.gov.in/"] },
  { key: "naps", name: "National Apprenticeship Promotion Scheme", category: "employment", sources: ["https://www.apprenticeshipindia.gov.in/"] },
  { key: "eshram", name: "e-Shram (unorganised workers registration)", category: "employment", sources: ["https://eshram.gov.in/"] },
  { key: "pm_sym", name: "Pradhan Mantri Shram Yogi Maan-dhan", category: "pensions", catalogName: "Pradhan Mantri Shram Yogi Maan-dhan", sources: ["https://www.labour.gov.in/pm-sym"] },
  { key: "pm_surya_ghar", name: "PM Surya Ghar Muft Bijli Yojana", category: "housing", sources: ["https://pmsuryaghar.gov.in/"] },
];
