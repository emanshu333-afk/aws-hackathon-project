// Enrichment targets: citizen-facing schemes to enrich from their OWN official pages.
// Every URL here was reached on 2026-11-29 through safeFetch (HTTPS, gov.in/nic.in allowlist,
// verified TLS). Never add a URL that was not reached that way; never add third-party sites.
// `catalogName` links the target to the discovered data.gov.in register entry when one exists.
// Excluded after probing (do not re-add without a fresh successful check):
//   pmkisan.gov.in, pmkmy.gov.in, wcd.gov.in (TLS_ERROR); pmjay.gov.in (TIMEOUT);
//   kviconline.gov.in PMEGP (DNS_FAILED); indiapost Sukanya page (404).
export function namedEnrichmentTarget(message) {
  const words = " " + String(message).normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim() + " ";
  return ENRICHMENT_TARGETS.find((target) => target.aliases?.some((alias) => words.includes(" " + alias + " ")));
}

export const ENRICHMENT_TARGETS = [
  { key: "pmfby", name: "Pradhan Mantri Fasal Bima Yojana", category: "farmers", catalogName: "Crop Insurance Scheme", aliases: ["pmfby","fasal bima","फसल बीमा","ਫਸਲ ਬੀਮਾ"], sources: ["https://www.pib.gov.in/PressReleasePage.aspx?PRID=2304549&lang=1&reg=48", "https://krishi.maharashtra.gov.in/Site/Upload/GR/OG%20titled%20as%20Operational%20Guidelines%20Kharif%2023%20for%20the%20implementation%20of%20PMFBY%20and%20RWBCIS%20From%20Kharif%202023%20onwards-reg%20%282%29.pdf", "https://pmfby.gov.in/"] },
  { key: "soil_health_card", name: "Soil Health Card Scheme", category: "farmers", aliases: ["soil health card"], sources: ["https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/feb/doc2025218505001.pdf", "https://soilhealth.dac.gov.in/"] },
  { key: "pm_jay", name: "Ayushman Bharat Pradhan Mantri Jan Arogya Yojana", category: "healthcare", aliases: ["pm jay","pmjay","ayushman bharat","आयुष्मान भारत","ਆਯੁਸ਼ਮਾਨ ਭਾਰਤ"], catalogName: "Prime Minister Jan Aarogya Yojana (by subsuming RSBY)", route: {"mode":"REGISTRATION_ENTRY","url":"https://beneficiary.nha.gov.in/","note":"Senior citizens aged 70 and over can use the NHA beneficiary portal for this enrolment pathway. Other PM-JAY pathways have separate criteria."}, sources: ["https://www.pib.gov.in/PressReleasePage.aspx?PRID=2110780&lang=2&reg=48", "https://nha.gov.in/PM-JAY"] },
  { key: "jsy", name: "Janani Suraksha Yojana", category: "healthcare", aliases: ["jsy","janani suraksha","जननी सुरक्षा","ਜਨਨੀ ਸੁਰੱਖਿਆ"], sources: ["https://nhm.gov.in/index1.php?lang=1&level=3&sublinkid=841&lid=309"] },
  { key: "nsp", name: "National Scholarship Portal schemes", category: "education", sources: ["https://scholarships.gov.in/"] },
  { key: "pm_internship", name: "Prime Minister Internship Scheme", category: "employment", aliases: ["pmis","pm internship"], route: {"mode":"OFFICIAL_INSTRUCTIONS","note":"The ministry describes the pilot and its portal. Check for a current round before applying."}, sources: ["https://www.pib.gov.in/PressReleasePage.aspx?PRID=2254498&lang=2&reg=3", "https://pminternship.mca.gov.in/"] },
  { key: "naps", name: "National Apprenticeship Promotion Scheme", category: "employment", aliases: ["naps"], sources: ["https://www.pib.gov.in/PressReleasePage.aspx?PRID=2238227&lang=1&reg=3", "https://www.apprenticeshipindia.gov.in/"] },
  { key: "eshram", name: "e-Shram (unorganised workers registration)", category: "employment", aliases: ["e shram"], sources: ["https://www.pib.gov.in/PressReleasePage.aspx?PRID=2303053&lang=1&reg=48", "https://eshram.gov.in/"] },
  { key: "pm_sym", name: "Pradhan Mantri Shram Yogi Maan-dhan", category: "pensions", catalogName: "Pradhan Mantri Shram Yogi Maan-dhan", aliases: ["pm sym","shram yogi","श्रम योगी","ਸ਼੍ਰਮ ਯੋਗੀ"], route: {"mode":"OFFICIAL_INSTRUCTIONS","note":"The ministry describes CSC enrolment, the documents to bring and the contribution process."}, sources: ["https://www.pib.gov.in/PressReleasePage.aspx?PRID=2108082&lang=2&reg=3", "https://www.labour.gov.in/pm-sym"] },
  { key: "pm_surya_ghar", name: "PM Surya Ghar Muft Bijli Yojana", category: "housing", aliases: ["surya ghar"], sources: ["https://www.pib.gov.in/PressReleasePage.aspx?PRID=2290402&lang=2&reg=48", "https://pmsuryaghar.gov.in/"] },
  { key: "nmmss", name: "National Means-cum-Merit Scholarship Scheme", category: "education", aliases: ["nmmss","means cum merit"], catalogName: "National Means cum Merit Scholarship Scheme", route: {"mode":"CLOSED","note":"The published 2026–27 student submission window ended on 15 November 2026. The later dates are for officer verification."}, sources: ["https://www.pib.gov.in/PressReleasePage.aspx?PRID=2330936&lang=1&reg=3"] },
  { key: "pm_kisan", name: "Pradhan Mantri Kisan Samman Nidhi", category: "farmers", aliases: ["pm kisan","pmkisan","पीएम किसान","ਪੀਐਮ ਕਿਸਾਨ"], sources: ["https://www.pib.gov.in/PressReleaseIframePage.aspx?PRID=2146932&lang=2&reg=3"] },
  { key: "pm_kusum", name: "Pradhan Mantri Kisan Urja Suraksha evam Utthaan Mahabhiyan", category: "farmers", aliases: ["pm kusum","pmkusum","पीएम कुसुम","ਪੀਐਮ ਕੁਸੁਮ"], sources: ["https://static.pib.gov.in/WriteReadData/specificdocs/documents/2022/jun/doc202261766501.pdf"] },
];
