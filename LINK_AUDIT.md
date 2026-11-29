# Application link audit

Run: 2026-11-29T06:53:09.915Z (live, through the SSRF-safe official-domain fetcher: HTTPS only, gov.in/nic.in allowlist checked on every redirect hop).

URLs checked: 40 across 21 curated schemes. Application entries reachable: 18/21.

## Classification

| Scheme | Mode | Entry URL | Note |
|---|---|---|---|
| pmsby | OFFLINE | https://financialservices.gov.in/pradhan-mantri-suraksha-bima-yojana-pmsby | Enrol through the bank where you have your savings account; the premium is auto-debited. jansuraksha.gov.in failed TLS certificate verification, so it is not shown as a link. |
| pmjjby | OFFLINE | https://financialservices.gov.in/pradhan-mantri-jeevan-jyoti-bima-yojana-pmjjby | Enrol through your bank; the premium is auto-debited from your savings account. jansuraksha.gov.in failed TLS certificate verification, so it is not shown as a link. |
| apy | OFFICIAL_INSTRUCTIONS | https://financialservices.gov.in/atal-pension-yojana-apy | FairShare has no cited online enrolment route for APY. Ask the bank where you hold your savings account. |
| pmjdy | OFFLINE | https://pmjdy.gov.in/scheme | Open the account at any bank branch or Business Correspondent (Bank Mitra) outlet. |
| pmuy | OFFICIAL_INSTRUCTIONS | https://www.pmuy.gov.in/ujjwala2.html | The official page links to the online application portals of Indian Oil, Bharat Gas and HP Gas. You can also apply at any LPG distributor or a CSC. |
| stand_up_india | OFFICIAL_INSTRUCTIONS | https://financialservices.gov.in/stand-india-scheme-supi | The cited procedure names the Stand-Up Mitra portal (www.standupmitra.in) and JanSamarth (www.jansamarth.in) for guidance and applications; those portals are outside FairShare's gov.in/nic.in allowlist, so they are named, not linked. |
| pmmy | OFFLINE | https://financialservices.gov.in/pradhan-mantri-mudra-yojana-pmmy | Apply to a Member Lending Institution: a bank, RRB, small finance bank, NBFC or MFI. |
| ignoaps | OFFLINE | https://nsap.dord.gov.in/ | Apply at the NSAP nodal office for your State, district or block. There is no cut-off date. The NSAP portal offers an application tracker, not an online application. |
| ignwps | OFFLINE | https://nsap.dord.gov.in/ | Apply at the NSAP nodal office for your State, district or block. The NSAP portal offers an application tracker, not an online application. |
| igndps | OFFLINE | https://nsap.dord.gov.in/ | Apply at the NSAP nodal office for your State, district or block. The NSAP portal offers an application tracker, not an online application. |
| pm_vishwakarma | OFFICIAL_INSTRUCTIONS | https://pmvishwakarma.gov.in/Home/HowToRegister | Registration is done at a Common Service Centre (CSC) with Aadhaar biometric authentication. The portal's 'Apply Now' button opens the CSC operator login, so visit a CSC. |
| pmmvy | OFFICIAL_INSTRUCTIONS | https://pmmvy.wcd.gov.in/ | Register through your Anganwadi worker or ASHA. The portal's citizen login could not be verified automatically (it redirects in a loop without a session), so FairShare does not present it as a direct application link. |
| pmay_u | ONLINE_DIRECT | https://pmaymis.gov.in/PMAYMIS2_2024/PMAY_SURVEY/EligiblityCheck.aspx | Starts with an eligibility check on the official PMAY-U 2.0 portal; your Urban Local Body then validates the application. |
| pm_svanidhi | REGISTRATION_ENTRY | https://pmsvanidhi.mohua.gov.in/LoginLoRCumLoan | Official loan application login. You need your Certificate of Vending / ID card or a Letter of Recommendation from your Urban Local Body. |
| pb_old_age_pension | OFFICIAL_INSTRUCTIONS | https://amritsar.nic.in/district-social-security-office/ | The Amritsar District Social Security Office lists the Old Age Pension form for offline applications. Ask your district office about local submission and current availability. |
| pb_widow_assistance | OFFICIAL_INSTRUCTIONS | https://amritsar.nic.in/district-social-security-office/ | The Amritsar District Social Security Office lists the Widow Pension and Dependent Pension Form form for offline applications. Ask your district office about local submission and current availability. |
| pb_dependent_children | UNKNOWN | — | The Punjab department website could not be reached through FairShare's verified connection. Forms are available at the District Social Security Office, CDPO, Sewa Kendra, SDM office, Anganwadi centre or Panchayat. |
| pb_disabled_assistance | UNKNOWN | — | The Punjab department website could not be reached through FairShare's verified connection. Forms are available at the District Social Security Office, CDPO, Sewa Kendra, SDM office, Anganwadi centre or Panchayat. |
| pb_acid_attack_assistance | UNKNOWN | — | Contact your nearest District Programme Officer (DPO) for the application procedure. |
| nfbs | OFFLINE | https://nsap.dord.gov.in/ | Apply at the NSAP nodal office for your State, district or block. |
| pmay_g | OFFICIAL_INSTRUCTIONS | https://pmayg.dord.gov.in/netiayHome/Home.aspx | The portal offers beneficiary search (IAY/PMAY-G, SECC and AwaasPlus details), not a citizen application form. Ask your Gram Panchayat. |

## Every URL and its actual destination

| Scheme | Role | URL | Result | Final destination | Redirects | Page title |
|---|---|---|---|---|---|---|
| pmsby | APPLICATION_ENTRY | https://financialservices.gov.in/pradhan-mantri-suraksha-bima-yojana-pmsby | OK 200  | https://financialservices.gov.in/pradhan-mantri-suraksha-bima-yojana-pmsby | 0 | Pradhan Mantri Suraksha Bima Yojana (PMSBY) / Department of Financial Services / Minsitry of Finance / Government of India |
| pmsby | LEGACY_APPLICATION_URL | https://jansuraksha.gov.in/ | FAIL  TLS_ERROR | — | 0 |  |
| pmjjby | APPLICATION_ENTRY | https://financialservices.gov.in/pradhan-mantri-jeevan-jyoti-bima-yojana-pmjjby | OK 200  | https://financialservices.gov.in/pradhan-mantri-jeevan-jyoti-bima-yojana-pmjjby | 0 | Pradhan Mantri Jeevan Jyoti Bima Yojana (PMJJBY)  / Department of Financial Services / Minsitry of Finance / Government of India |
| pmjjby | LEGACY_APPLICATION_URL | https://jansuraksha.gov.in/ | FAIL  TLS_ERROR | — | 0 |  |
| apy | APPLICATION_ENTRY | https://financialservices.gov.in/atal-pension-yojana-apy | OK 200  | https://financialservices.gov.in/atal-pension-yojana-apy | 0 | Atal Pension Yojana (APY) / Department of Financial Services / Minsitry of Finance / Government of India |
| pmjdy | APPLICATION_ENTRY | https://pmjdy.gov.in/scheme | OK 200  | https://pmjdy.gov.in/scheme | 0 | Pradhan Mantri Jan-Dhan Yojana / Department of Financial Services / Ministry of Finance |
| pmuy | APPLICATION_ENTRY | https://www.pmuy.gov.in/ujjwala2.html | OK 200  | https://www.pmuy.gov.in/ujjwala2.html | 0 | PMUY : New Ujjwala 2.0 Connection |
| pmuy | LEGACY_APPLICATION_URL | https://www.pmuy.gov.in/ | OK 200  | https://www.pmuy.gov.in/index.aspx | 1 | PMUY : Home |
| pmuy | OFFICIAL_SOURCE | https://www.pmuy.gov.in/about.html | OK 200  | https://www.pmuy.gov.in/about.html | 0 | PMUY : About |
| stand_up_india | APPLICATION_ENTRY | https://financialservices.gov.in/stand-india-scheme-supi | OK 200  | https://financialservices.gov.in/stand-india-scheme-supi | 0 | Stand Up India Scheme (SUPI) / Department of Financial Services / Minsitry of Finance / Government of India |
| pmmy | APPLICATION_ENTRY | https://financialservices.gov.in/pradhan-mantri-mudra-yojana-pmmy | OK 200  | https://financialservices.gov.in/pradhan-mantri-mudra-yojana-pmmy | 0 | Pradhan Mantri MUDRA Yojana (PMMY) / Department of Financial Services / Minsitry of Finance / Government of India |
| ignoaps | APPLICATION_ENTRY | https://nsap.dord.gov.in/ | OK 200  | https://nsap.dord.gov.in/ | 0 | National Social Assistance Programme (NSAP)/Ministry of Rural Development / GoI |
| ignoaps | OFFICIAL_SOURCE | https://nsap.dord.gov.in/Guidelines/nsap_guidelines_oct2014.pdf | OK 200  | https://nsap.dord.gov.in/Guidelines/nsap_guidelines_oct2014.pdf | 0 |  |
| ignwps | APPLICATION_ENTRY | https://nsap.dord.gov.in/ | OK 200  | https://nsap.dord.gov.in/ | 0 | National Social Assistance Programme (NSAP)/Ministry of Rural Development / GoI |
| ignwps | OFFICIAL_SOURCE | https://nsap.dord.gov.in/Guidelines/nsap_guidelines_oct2014.pdf | OK 200  | https://nsap.dord.gov.in/Guidelines/nsap_guidelines_oct2014.pdf | 0 |  |
| igndps | APPLICATION_ENTRY | https://nsap.dord.gov.in/ | OK 200  | https://nsap.dord.gov.in/ | 0 | National Social Assistance Programme (NSAP)/Ministry of Rural Development / GoI |
| igndps | OFFICIAL_SOURCE | https://nsap.dord.gov.in/Guidelines/nsap_guidelines_oct2014.pdf | OK 200  | https://nsap.dord.gov.in/Guidelines/nsap_guidelines_oct2014.pdf | 0 |  |
| pm_vishwakarma | APPLICATION_ENTRY | https://pmvishwakarma.gov.in/Home/HowToRegister | OK 200  | https://pmvishwakarma.gov.in/Home/HowToRegister | 0 | PM Vishwakarma |
| pm_vishwakarma | LEGACY_APPLICATION_URL | https://pmvishwakarma.gov.in/ | OK 200  | https://pmvishwakarma.gov.in/ | 0 | PM Vishwakarma |
| pm_vishwakarma | OFFICIAL_SOURCE | https://pmvishwakarma.gov.in/cdn/MiscFiles/eng_v30.0_PM_Vishwakarma_Guidelines_final.pdf | OK   | https://pmvishwakarma.gov.in/cdn/MiscFiles/eng_v30.0_PM_Vishwakarma_Guidelines_final.pdf | 0 |  |
| pmmvy | APPLICATION_ENTRY | https://pmmvy.wcd.gov.in/ | OK 200  | https://pmmvy.wcd.gov.in/ | 0 | Pradhan Mantri Matru Vandana Yojana - Home |
| pmmvy | OFFICIAL_SOURCE | https://pmmvy.wcd.gov.in/Content/assets/PDF/MissionShaktiGuidelines.pdf | OK   | https://pmmvy.wcd.gov.in/Content/assets/PDF/MissionShaktiGuidelines.pdf | 0 |  |
| pmay_u | APPLICATION_ENTRY | https://pmaymis.gov.in/PMAYMIS2_2024/PMAY_SURVEY/EligiblityCheck.aspx | OK 200  | https://pmaymis.gov.in/PMAYMIS2_2024/PMAY_SURVEY/EligiblityCheck.aspx | 0 | PMAY-HFA(Urban) |
| pmay_u | LEGACY_APPLICATION_URL | https://pmay-urban.gov.in/ | OK 200  | https://pmay-urban.gov.in/ | 0 | PMAY (U) |
| pmay_u | OFFICIAL_SOURCE | https://pmay-urban.gov.in/uploads/guidelines/Operational-Guidelines-of-PMAY-U-2.pdf | OK   | https://pmay-urban.gov.in/uploads/guidelines/Operational-Guidelines-of-PMAY-U-2.pdf | 0 |  |
| pm_svanidhi | APPLICATION_ENTRY | https://pmsvanidhi.mohua.gov.in/LoginLoRCumLoan | OK 200  | https://pmsvanidhi.mohua.gov.in/LoginLoRCumLoan | 0 | Login - PM SVA Nidhi |
| pm_svanidhi | LEGACY_APPLICATION_URL | https://pmsvanidhi.mohua.gov.in/ | OK 200  | https://pmsvanidhi.mohua.gov.in/ | 0 | PM SVANidhi |
| pm_svanidhi | OFFICIAL_SOURCE | https://pmsvanidhi.mohua.gov.in/Default/ViewFile/?id=Scheme+Guidelines.pdf&path=MiscFiles | OK 200  | https://pmsvanidhi.mohua.gov.in/Default/ViewFile/?id=Scheme+Guidelines.pdf&path=MiscFiles | 0 |  |
| pb_old_age_pension | APPLICATION_ENTRY | https://amritsar.nic.in/district-social-security-office/ | OK 200  | https://amritsar.nic.in/district-social-security-office/ | 0 | District Social Security / District Amritsar, Government of Punjab / India |
| pb_old_age_pension | LEGACY_APPLICATION_URL | https://sswcd.punjab.gov.in/en/social-security/pensionsfinancial-assistance | FAIL  NETWORK_ERROR | — | 0 |  |
| pb_widow_assistance | APPLICATION_ENTRY | https://amritsar.nic.in/district-social-security-office/ | OK 200  | https://amritsar.nic.in/district-social-security-office/ | 0 | District Social Security / District Amritsar, Government of Punjab / India |
| pb_widow_assistance | LEGACY_APPLICATION_URL | https://sswcd.punjab.gov.in/en/social-security/pensionsfinancial-assistance | FAIL  NETWORK_ERROR | — | 0 |  |
| pb_dependent_children | LEGACY_APPLICATION_URL | https://sswcd.punjab.gov.in/en/social-security/pensionsfinancial-assistance | FAIL  NETWORK_ERROR | — | 0 |  |
| pb_disabled_assistance | LEGACY_APPLICATION_URL | https://sswcd.punjab.gov.in/en/social-security/pensionsfinancial-assistance | FAIL  NETWORK_ERROR | — | 0 |  |
| pb_acid_attack_assistance | LEGACY_APPLICATION_URL | https://sswcd.punjab.gov.in/en/wcd/state-schemes | FAIL  NETWORK_ERROR | — | 0 |  |
| nfbs | APPLICATION_ENTRY | https://nsap.dord.gov.in/ | OK 200  | https://nsap.dord.gov.in/ | 0 | National Social Assistance Programme (NSAP)/Ministry of Rural Development / GoI |
| nfbs | OFFICIAL_SOURCE | https://nsap.dord.gov.in/Guidelines/nsap_guidelines_oct2014.pdf | OK 200  | https://nsap.dord.gov.in/Guidelines/nsap_guidelines_oct2014.pdf | 0 |  |
| pmay_g | APPLICATION_ENTRY | https://pmayg.dord.gov.in/netiayHome/Home.aspx | OK 200  | https://pmayg.dord.gov.in/netiayHome/Home.aspx | 0 | Home / Pradhan Mantri Awaas Yojana - Gramin / Ministry of Rural Development / GOI |
| pmay_g | LEGACY_APPLICATION_URL | https://pmayg.dord.gov.in/ | OK 200  | https://pmayg.dord.gov.in/netiayHome/Home.aspx | 1 | Home / Pradhan Mantri Awaas Yojana - Gramin / Ministry of Rural Development / GOI |
| pmay_g | OFFICIAL_SOURCE | https://pmayg.dord.gov.in/netiayHome/Uploaded/Guidelines-English_Book_Final.pdf | OK   | https://pmayg.dord.gov.in/netiayHome/Uploaded/Guidelines-English_Book_Final.pdf | 0 |  |
