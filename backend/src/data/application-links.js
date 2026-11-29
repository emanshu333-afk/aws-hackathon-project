// Human classification of each curated scheme's application route, based on the live link audit
// of 2026-11-29 (npm run links:audit → LINK_AUDIT.md) and the scheme's own cited procedure.
// Modes:
//   ONLINE_DIRECT          official online application start page for this scheme (gov.in/nic.in)
//   REGISTRATION_ENTRY     scheme-specific registration / login entry page
//   OFFICIAL_INSTRUCTIONS  official scheme page explaining how to apply (or linking to the forms)
//   OFFLINE                application only at an office, bank, post office or distributor
//   CLOSED                 applications closed according to an official source
//   UNKNOWN                availability not established
// A URL appears here only if the audit reached it on an allowlisted official domain. `evidence`
// records what was observed. Nothing here is a guess; unknown stays UNKNOWN.
export const APPLICATION_LINKS = {
  pmuy: {
    mode: "OFFICIAL_INSTRUCTIONS",
    online: true,
    url: "https://www.pmuy.gov.in/ujjwala2.html",
    label: "Apply for a new PMUY connection (official page)",
    note: "The official page links to the online application portals of Indian Oil, Bharat Gas and HP Gas. You can also apply at any LPG distributor or a CSC.",
    evidence: "Page title 'PMUY : New Ujjwala 2.0 Connection'; text 'Click Here to apply for New PMUY Connection' and 'Applicants may apply to any distributor of her choice'.",
  },
  pmay_u: {
    mode: "ONLINE_DIRECT",
    online: true,
    url: "https://pmaymis.gov.in/PMAYMIS2_2024/PMAY_SURVEY/EligiblityCheck.aspx",
    label: "Apply for PMAY-U 2.0 (official portal)",
    note: "Starts with an eligibility check on the official PMAY-U 2.0 portal; your Urban Local Body then validates the application.",
    evidence: "Linked from pmay-urban.gov.in → pmaymis.gov.in; menu item 'Apply for PMAY-U 2.0'.",
  },
  pm_svanidhi: {
    mode: "REGISTRATION_ENTRY",
    online: true,
    url: "https://pmsvanidhi.mohua.gov.in/LoginLoRCumLoan",
    label: "Apply for a PM SVANidhi loan (Aadhaar login)",
    note: "Official loan application login. You need your Certificate of Vending / ID card or a Letter of Recommendation from your Urban Local Body.",
    evidence: "pmsvanidhi.mohua.gov.in home: 'Apply For Loan' → 'With Aadhaar' links to /LoginLoRCumLoan.",
  },
  pm_vishwakarma: {
    mode: "OFFICIAL_INSTRUCTIONS",
    online: false,
    url: "https://pmvishwakarma.gov.in/Home/HowToRegister",
    label: "How to register for PM Vishwakarma (official page)",
    note: "Registration is done at a Common Service Centre (CSC) with Aadhaar biometric authentication. The portal's 'Apply Now' button opens the CSC operator login, so visit a CSC.",
    evidence: "Portal 'Apply Now' → /Login/CSCLogin?cscLoginRedirection=RegisterArtisans; 'How to Register' page.",
  },
  pmmvy: {
    mode: "OFFICIAL_INSTRUCTIONS",
    online: false,
    url: "https://pmmvy.wcd.gov.in/",
    label: "PMMVY official portal",
    note: "Register through your Anganwadi worker or ASHA. The portal's citizen login could not be verified automatically (it redirects in a loop without a session), so FairShare does not present it as a direct application link.",
    evidence: "/Account/Login → repeated 302 to /Account/LogOut; 'Applicant Login' link → /Error/PageCitizenNotFound.",
  },
  pmjdy: {
    mode: "OFFLINE",
    online: false,
    url: "https://pmjdy.gov.in/scheme",
    label: "PMJDY official scheme page",
    note: "Open the account at any bank branch or Business Correspondent (Bank Mitra) outlet.",
    evidence: "Cited procedure: 'can be opened in any bank branch or Business Correspondent (Bank Mitra) outlet'.",
  },
  pmsby: {
    mode: "OFFLINE",
    online: false,
    url: "https://financialservices.gov.in/pradhan-mantri-suraksha-bima-yojana-pmsby",
    label: "PMSBY official page (Department of Financial Services)",
    note: "Enrol through the bank where you have your savings account; the premium is auto-debited. jansuraksha.gov.in failed TLS certificate verification, so it is not shown as a link.",
    evidence: "Cited procedure (bank account linked enrolment). jansuraksha.gov.in: TLS_ERROR (fail-closed).",
  },
  pmjjby: {
    mode: "OFFLINE",
    online: false,
    url: "https://financialservices.gov.in/pradhan-mantri-jeevan-jyoti-bima-yojana-pmjjby",
    label: "PMJJBY official page (Department of Financial Services)",
    note: "Enrol through your bank; the premium is auto-debited from your savings account. jansuraksha.gov.in failed TLS certificate verification, so it is not shown as a link.",
    evidence: "Cited procedure (bank account linked enrolment). jansuraksha.gov.in: TLS_ERROR (fail-closed).",
  },
  apy: {
    mode: "OFFICIAL_INSTRUCTIONS",
    online: false,
    url: "https://financialservices.gov.in/atal-pension-yojana-apy",
    label: "Atal Pension Yojana official page",
    note: "FairShare has no cited online enrolment route for APY. Ask the bank where you hold your savings account.",
    evidence: "Official page reachable (HTTP 200); no application link found in its HTML.",
  },
  stand_up_india: {
    mode: "OFFICIAL_INSTRUCTIONS",
    online: true,
    url: "https://financialservices.gov.in/stand-india-scheme-supi",
    label: "Stand-Up India official page",
    note: "The cited procedure names the Stand-Up Mitra portal (www.standupmitra.in) and JanSamarth (www.jansamarth.in) for guidance and applications; those portals are outside FairShare's gov.in/nic.in allowlist, so they are named, not linked.",
    evidence: "Cited procedure quote mentions www.standupmitra.in.",
  },
  pmmy: {
    mode: "OFFLINE",
    online: false,
    url: "https://financialservices.gov.in/pradhan-mantri-mudra-yojana-pmmy",
    label: "PMMY official page",
    note: "Apply to a Member Lending Institution: a bank, RRB, small finance bank, NBFC or MFI.",
    evidence: "Cited procedure lists Member Lending Institutions.",
  },
  ignoaps: { mode: "OFFLINE", online: false, url: "https://nsap.dord.gov.in/", label: "NSAP official portal", note: "Apply at the NSAP nodal office for your State, district or block. There is no cut-off date. The NSAP portal offers an application tracker, not an online application.", evidence: "Cited procedure; NSAP home lists 'Application Tracker' only." },
  ignwps: { mode: "OFFLINE", online: false, url: "https://nsap.dord.gov.in/", label: "NSAP official portal", note: "Apply at the NSAP nodal office for your State, district or block. The NSAP portal offers an application tracker, not an online application.", evidence: "Cited procedure; NSAP home lists 'Application Tracker' only." },
  igndps: { mode: "OFFLINE", online: false, url: "https://nsap.dord.gov.in/", label: "NSAP official portal", note: "Apply at the NSAP nodal office for your State, district or block. The NSAP portal offers an application tracker, not an online application.", evidence: "Cited procedure; NSAP home lists 'Application Tracker' only." },
  nfbs: { mode: "OFFLINE", online: false, url: "https://nsap.dord.gov.in/", label: "NSAP official portal", note: "Apply at the NSAP nodal office for your State, district or block.", evidence: "NSAP home lists 'Application Tracker' only." },
  pmay_g: {
    mode: "OFFICIAL_INSTRUCTIONS",
    online: false,
    url: "https://pmayg.dord.gov.in/netiayHome/Home.aspx",
    label: "PMAY-Gramin official portal",
    note: "The portal offers beneficiary search (IAY/PMAY-G, SECC and AwaasPlus details), not a citizen application form. Ask your Gram Panchayat.",
    evidence: "Home page links: 'IAY/PMAYG Beneficiary', 'SECC Family Member Details', 'AwaasPlus Beneficiary Details'.",
  },
  pb_old_age_pension: { mode: "OFFICIAL_INSTRUCTIONS", online: false, url: "https://amritsar.nic.in/district-social-security-office/", label: "Amritsar district pension forms", note: "The Amritsar District Social Security Office lists the Old Age Pension form for offline applications. Ask your district office about local submission and current availability.", evidence: "Apply Offline Old Age Pension" },
  pb_widow_assistance: { mode: "OFFICIAL_INSTRUCTIONS", online: false, url: "https://amritsar.nic.in/district-social-security-office/", label: "Amritsar district pension forms", note: "The Amritsar District Social Security Office lists the Widow Pension and Dependent Pension Form form for offline applications. Ask your district office about local submission and current availability.", evidence: "Apply Offline Widow Pension and Dependent Pension Form" },
  pb_dependent_children: { mode: "UNKNOWN", online: false, url: null, label: null, note: "The Punjab department website could not be reached through FairShare's verified connection. Forms are available at the District Social Security Office, CDPO, Sewa Kendra, SDM office, Anganwadi centre or Panchayat.", evidence: "sswcd.punjab.gov.in: NETWORK_ERROR." },
  pb_disabled_assistance: { mode: "UNKNOWN", online: false, url: null, label: null, note: "The Punjab department website could not be reached through FairShare's verified connection. Forms are available at the District Social Security Office, CDPO, Sewa Kendra, SDM office, Anganwadi centre or Panchayat.", evidence: "sswcd.punjab.gov.in: NETWORK_ERROR." },
  pb_acid_attack_assistance: { mode: "UNKNOWN", online: false, url: null, label: null, note: "Contact your nearest District Programme Officer (DPO) for the application procedure.", evidence: "sswcd.punjab.gov.in: NETWORK_ERROR." },
};

export const MODE_LABELS = {
  ONLINE_DIRECT: "Apply online",
  REGISTRATION_ENTRY: "Register / log in to apply",
  OFFICIAL_INSTRUCTIONS: "Official application instructions",
  OFFLINE: "Apply offline",
  CLOSED: "Applications closed",
  UNKNOWN: "Application availability unknown",
};

/**
 * The application route shown to citizens: the human classification, downgraded when the latest
 * automated check found the entry URL broken (a broken link is never presented as working).
 */
export function applicationRoute(schemeId, linkCheck = null) {
  const meta = APPLICATION_LINKS[schemeId];
  if (!meta) return { mode: "UNKNOWN", label: MODE_LABELS.UNKNOWN, url: null, note: "Application availability has not been established.", verified: false, lastChecked: linkCheck?.checkedAt ?? null };
  const broken = meta.url && linkCheck && linkCheck.ok === false;
  return {
    mode: meta.mode,
    modeLabel: MODE_LABELS[meta.mode],
    online: Boolean(meta.online),
    url: broken ? null : meta.url,
    label: meta.label,
    note: broken ? `The official link did not respond in the latest check (${linkCheck.error ?? "error"}). ${meta.note}` : meta.note,
    linkStatus: !meta.url ? "NO_LINK" : !linkCheck ? "UNCHECKED" : linkCheck.ok ? "WORKING" : "BROKEN",
    lastChecked: linkCheck?.checkedAt ?? null,
  };
}
