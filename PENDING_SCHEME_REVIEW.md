# FairShare pending proposal checklist

Snapshot for Emanshu and Sparsh. Every listed version is pending. Recommendations are advisory.

1. Sign in as an administrator. Open the version detail at `GET /api/v1/admin/rule-versions/{versionId}` and compare its latest snapshot checks with the official page.
2. Check each quotation, the person or household it refers to, units, dates, AND/OR grouping, omitted exceptions and the current approved version.
3. Record the decision and unresolved issues. Use the existing approve or reject endpoint only after a human decision. Record human verification separately after checking the approved version. Leave uncertain versions pending.

## Ayushman Bharat Pradhan Mantri Jan Arogya Yojana (AB PM-JAY) for Senior Citizens · version 1

Version ID `cd02644e-9ca1-4727-bc80-f9aa156c3c2f`

**Recommendation.** Check only the senior-citizen expansion. Age 70 cannot be used as a minimum age for every PM-JAY pathway.

**Application availability.** Senior citizens aged 70 and over can use the NHA beneficiary portal for this enrolment pathway. Other PM-JAY pathways have separate criteria.

**Proposed logic**
`(age gte 70)`

- Senior citizens aged 70 years and above — “The benefit of the AB PM-JAY is available to senior citizens of the age 70 years and above irrespective of their socio-economic status.” [Official source](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2110780&lang=2&reg=48)

**Conditions and differences to resolve**

- Ready for review

## e-Shram Portal · version 1

Version ID `168b29aa-c590-4500-9608-4c27027dd2ca`

**Recommendation.** Hold. Separate portal registration from entitlements in linked schemes. Check worker status, tax and statutory coverage exclusions.

**Application availability.** No current intake window established for this proposal.

**Proposed logic**
`(age gte 16 AND isIncomeTaxPayer isFalse)`

- Worker must be 16 years or older — “Any worker aged 16 years and above , engaged in the unorganised sector, is eligible to register on the e-Shram Portal.” [Official source](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2303053&lang=1&reg=48)
- Must not be an income tax-payer — “A worker must not be an income tax-payer or a member of the Employees' Provident Fund Organisation (EPFO) or the Employees' State Insurance Corporation (ESIC) .” [Official source](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2303053&lang=1&reg=48)

**Conditions and differences to resolve**

- LOW CONFIDENCE (0.57  0.85); 1 condition(s) could not be encoded
- Must be engaged in the unorganised sector
- UNPARSEABLE_VALUE Must not be a member of EPFO or ESIC
- REQUIREMENT_EMPTY_AFTER_CHECKS

## Janani Suraksha Yojana · version 1

Version ID `73c6b050-2b95-4416-8bbe-b9e96fd1c81f`

**Recommendation.** Hold. Pregnancy alone cannot establish qualification. Check delivery location and the different state, poverty and caste pathways.

**Application availability.** No current intake window established for this proposal.

**Proposed logic**
`(isPregnantOrLactating isTrue)`

- Must be a pregnant woman — “The scheme, launched on 12 April 2005 by the Hon'ble Prime Minister, is under implementation in all states and Union Territories (UTs), with a special focus on Low Performing States (LPS).” [Official source](https://nhm.gov.in/index1.php?lang=1&level=3&sublinkid=841&lid=309)

**Conditions and differences to resolve**

- LOW CONFIDENCE (0.8  0.85); 2 condition(s) could not be encoded
- Delivering in government health centres or accredited private institutions
- Specific eligibility rules (BPL/SC/ST criteria) based on state classification (Low Performing States vs High Performing States)

## National Means-cum-Merit Scholarship Scheme · version 1

Version ID `3c82fe49-71fb-45de-a90a-2b0f76ac87bc`

**Recommendation.** Hold. Distinguish parental income from household income. Check school type, examination, marks, SC/ST relaxation and renewal. Officer verification dates are separate from student submission.

**Application availability.** The published 2026–27 student submission window ended on 15 November 2026. The later dates are for officer verification.

**Proposed logic**
`(annualFamilyIncome lte 350000)`

- Parental income must not exceed ₹3.50 lakh per annum — “The parental income of the applicant should not exceed ₹3.50 lakh per annum.” [Official source](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2330936&lang=1&reg=3)

**Conditions and differences to resolve**

- LOW CONFIDENCE (0.7  0.85); 3 condition(s) could not be encoded
- Students must have secured at least 55 per cent marks or equivalent grade in Class VII (with a 5-percentage point relaxation for SC/ST students) for appearing in the selection test.
- Must be studying in state government, government-aided schools, or schools managed by local self governments.
- Must qualify in the selection examination conducted by the respective State/UT Governments for Class IX students.

## National Family Benefit Scheme (NFBS) · version 5

Version ID `fdf74e35-8ca1-419d-b7f6-ba31c440e1fc`

**Recommendation.** Recommend rejection for the same cross-scheme mixture as version 4. Neither version is an independent corroborating source.

**Application availability.** No current intake window established for this proposal.

**Proposed logic**
`(isBpl isTrue AND (age gte 60 OR age gte 40 OR age gte 18) AND hasDisability isTrue)`

- Must belong to Below Poverty Line (BPL) category — “The assistance under the sub-schemes of NSAP are applicable for persons belonging to Below Poverty Line (BPL) category.” [Official source](https://nsap.dord.gov.in/Guidelines/nsap_guidelines_oct2014.pdf)
- Age 60 or above for IGNOAPS — “The eligible age for IGNOAPS is 60 years.” [Official source](https://nsap.dord.gov.in/Guidelines/nsap_guidelines_oct2014.pdf)
- Age 40 or above for IGNWPS — “The eligible age is 40 years and the pension is Rs.300 per month.” [Official source](https://nsap.dord.gov.in/Guidelines/nsap_guidelines_oct2014.pdf)
- Age 18 or above for IGNDPS — “The eligible age for the pensioner is 18 years and above and the disability level has to be 80%.” [Official source](https://nsap.dord.gov.in/Guidelines/nsap_guidelines_oct2014.pdf)
- Disability level 80% or more for IGNDPS — “The eligible age for the pensioner is 18 years and above and the disability level has to be 80%.” [Official source](https://nsap.dord.gov.in/Guidelines/nsap_guidelines_oct2014.pdf)

**Conditions and differences to resolve**

- LOW CONFIDENCE (0.62  0.85); 6 condition(s) could not be encoded
- For NFBS, the family benefit will be paid to such surviving member of the household of the deceased poor, who after local inquiry, is found to be the head of the household.
- For NFBS, the term 'household' would include spouse, minor children, unmarried daughters and dependent parents. In case of death of an unmarried adult, the term household would include minor brothers/ sisters and dependent parents.
- For IGNDPS, Dwarfs will also be an eligible category for this pension.
- For IGNWPS, the beneficiary must be a widow.
- For NFBS, any event of death (natural or otherwise) would make the family eligible for assistance.
- For NFBS, a woman in the family, who is a home maker, is also considered as a ‘bread-winner’ for this purpose.
- QUOTE_NOT_IN_SOURCE Breadwinner age between 18 and 60 for NFBS

## National Family Benefit Scheme (NFBS) · version 4

Version ID `258ccecc-10d7-473e-98b1-ec4aa58ceb43`

**Recommendation.** Recommend rejection. The proposal mixes widowhood, disability and old-age pension conditions from adjacent NSAP schemes with the family benefit. Check the deceased breadwinner and surviving household separately.

**Application availability.** No current intake window established for this proposal.

**Proposed logic**
`(isBpl isTrue AND (age gte 60 OR age gte 40 OR age gte 18) AND hasDisability isTrue)`

- Must belong to Below Poverty Line (BPL) category — “The assistance under the sub-schemes of NSAP are applicable for persons belonging to Below Poverty Line (BPL) category.” [Official source](https://nsap.dord.gov.in/Guidelines/nsap_guidelines_oct2014.pdf)
- Age 60 or above for IGNOAPS — “The eligible age for IGNOAPS is 60 years.” [Official source](https://nsap.dord.gov.in/Guidelines/nsap_guidelines_oct2014.pdf)
- Age 40 or above for IGNWPS — “The eligible age is 40 years and the pension is Rs.300 per month.” [Official source](https://nsap.dord.gov.in/Guidelines/nsap_guidelines_oct2014.pdf)
- Age 18 or above for IGNDPS — “The eligible age for the pensioner is 18 years and above and the disability level has to be 80%.” [Official source](https://nsap.dord.gov.in/Guidelines/nsap_guidelines_oct2014.pdf)
- Disability level 80% or more for IGNDPS — “The eligible age for the pensioner is 18 years and above and the disability level has to be 80%.” [Official source](https://nsap.dord.gov.in/Guidelines/nsap_guidelines_oct2014.pdf)

**Conditions and differences to resolve**

- LOW CONFIDENCE (0.62  0.85); 6 condition(s) could not be encoded
- For NFBS, the family benefit will be paid to such surviving member of the household of the deceased poor, who after local inquiry, is found to be the head of the household.
- For NFBS, the term 'household' would include spouse, minor children, unmarried daughters and dependent parents. In case of death of an unmarried adult, the term household would include minor brothers/ sisters and dependent parents.
- For IGNDPS, Dwarfs will also be an eligible category for this pension.
- For IGNWPS, the beneficiary must be a widow.
- For NFBS, any event of death (natural or otherwise) would make the family eligible for assistance.
- For NFBS, a woman in the family, who is a home maker, is also considered as a ‘bread-winner’ for this purpose.
- QUOTE_NOT_IN_SOURCE Breadwinner age between 18 and 60 for NFBS

## Punjab Financial Assistance to Acid Victims · version 3

Version ID `30dab61c-65f5-4d3f-b201-f9a857add45a`

**Recommendation.** Recommend rejection. The extracted conditions describe a girl-child scheme on a shared state page. They cannot establish acid attack assistance. The independent Punjab evidence gate also applies.

**Application availability.** No current intake window established for this proposal.

**Proposed logic**
`(annualFamilyIncome lt 30000)`

- Annual family income must be less than Rs. 30,000 — “This benefit will be given to those families whose annual income is less than Rs.30,000/- and the proof of income will be the blue card issued by the Food and Supply Department, Punjab.” [Official source](https://sswcd.punjab.gov.in/en/wcd/state-schemes)

**Conditions and differences to resolve**

- Legacy transport was used during curation. Independently corroborate all passages on a trusted official channel and record that source before signing.
- LOW CONFIDENCE (0.2  0.85); DIFFERS FROM APPROVED RULES; 3 condition(s) could not be encoded
- The girls born after 1.1.2011
- The abundant girls found after 1.1.2011 and are residing in Orphanage and Children Homes in the Punjab State
- If the girl child drops from school due to any reason then no benefit will be given to the beneficiaries or the families after that date
- UNPARSEABLE_VALUE Parents must be permanent residents of Punjab
- REQUIREMENT_EMPTY_AFTER_CHECKS
- Removed from the active rule tree: state eq "PB"
- Removed from the active rule tree: gender eq "female"
- Removed from the active rule tree: acidAttackSurvivor isTrue null
- Removed from the active rule tree: disabilityPercent gte 40
- Added to the active rule tree: annualFamilyIncome lt 30000

## PM KUSUM (Pradhan Mantri Kisan Urja Suraksha evam Utthaan Mahabhiyan) · version 1

Version ID `a825cae3-2cf7-4e36-9940-404703bf3996`

**Recommendation.** Hold. The 2022 FAQ describes several components with different applicants. Check current component guidelines and the state implementing agency. Project completion dates do not establish new intake.

**Application availability.** No current intake window established for this proposal.

**Proposed logic**
`(occupation eq "farmer")`

- Farmer / Agriculture related entity — “Individual farmers / group of farmers / cooperatives / panchayats / Farmer Producer Organisations (FPO) / Water User associations (WUA) will be covered under this component.” [Official source](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2022/jun/doc202261766501.pdf)

**Conditions and differences to resolve**

- LOW CONFIDENCE (0.7  0.85); 4 condition(s) could not be encoded
- Under Component-A: Land proposed for project installation should be within 5 km from the nearest electricity sub-station.
- Under Component-A: Solar or renewable power plants capacity 500 kW to 2 MW can be installed on barren or uncultivable agriculture land, or on agriculture land with raised structure for solar panels (slit fashion).
- Under Component-B: For replacing existing diesel-powered agriculture pumps with standalone solar pumps up to 7.5 HP in off-grid areas.
- Under Component-C: For solarizing existing grid-connected agriculture pumps of capacity up to 7.5 HP.

## Pradhan Mantri Awas Yojana – Gramin (PMAY-G) · version 4

Version ID `00fb5d42-281d-4452-85f9-5b0a20f99620`

**Recommendation.** Hold. Compare with version 3 and the approved tree. The same guideline and missing selection steps recur.

**Application availability.** No current intake window established for this proposal.

**Proposed logic**
`(areaType eq "rural" AND ownsPuccaHouse isFalse AND isBpl isTrue)`

- Must be in a rural area — “PMAY-G aims to provide pucca houses with basic amenities to all eligible houseless households and households living in kutcha and dilapidated house in rural areas by 2024.” [Official source](https://pmayg.dord.gov.in/netiayHome/Uploaded/Guidelines-English_Book_Final.pdf)
- Must not own a pucca house — “The universe of eligible beneficiaries under PMAY-G will include all the houseless and households living in zero, one or two room with kutcha wall and kutcha roof (kutcha houses) as per SECC data subject to the exclusion process described in Annexure-I.” [Official source](https://pmayg.dord.gov.in/netiayHome/Uploaded/Guidelines-English_Book_Final.pdf)
- Must be identified as eligible via SECC 2011 data or Awaas+ lists — “Identification and selection of beneficiaries, based on the housing deficiency and other social deprivation parameters in SECC-2011 data and finalised Awaas+ lists, and verified by the respective Gram Sabhas.” [Official source](https://pmayg.dord.gov.in/netiayHome/Uploaded/Guidelines-English_Book_Final.pdf)

**Conditions and differences to resolve**

- LOW CONFIDENCE (0.7  0.85); 3 condition(s) could not be encoded
- Must be verified by the respective Gram Sabhas
- Must be included in the Permanent Wait List (PWL) or Awaas+ list
- Households in notified planning/development areas are only eligible if the house was sanctioned before the change in status from rural to urban

## Pradhan Mantri Awas Yojana – Gramin (PMAY-G) · version 3

Version ID `f73581fd-16e3-42b0-ae84-b9c34d12f562`

**Recommendation.** Hold. Check the permanent wait list, Gram Sabha verification and boundary changes. BPL alone cannot establish selection.

**Application availability.** No current intake window established for this proposal.

**Proposed logic**
`(areaType eq "rural" AND ownsPuccaHouse isFalse AND isBpl isTrue)`

- Must be in a rural area — “PMAY-G aims to provide pucca houses with basic amenities to all eligible houseless households and households living in kutcha and dilapidated house in rural areas by 2024.” [Official source](https://pmayg.dord.gov.in/netiayHome/Uploaded/Guidelines-English_Book_Final.pdf)
- Must not own a pucca house — “The universe of eligible beneficiaries under PMAY-G will include all the houseless and households living in zero, one or two room with kutcha wall and kutcha roof (kutcha houses) as per SECC data subject to the exclusion process described in Annexure-I.” [Official source](https://pmayg.dord.gov.in/netiayHome/Uploaded/Guidelines-English_Book_Final.pdf)
- Must be identified as eligible via SECC 2011 data or Awaas+ lists — “Identification and selection of beneficiaries, based on the housing deficiency and other social deprivation parameters in SECC-2011 data and finalised Awaas+ lists, and verified by the respective Gram Sabhas.” [Official source](https://pmayg.dord.gov.in/netiayHome/Uploaded/Guidelines-English_Book_Final.pdf)

**Conditions and differences to resolve**

- LOW CONFIDENCE (0.7  0.85); 3 condition(s) could not be encoded
- Must be verified by the respective Gram Sabhas
- Must be included in the Permanent Wait List (PWL) or Awaas+ list
- Households in notified planning/development areas are only eligible if the house was sanctioned before the change in status from rural to urban

## Pradhan Mantri Ujjwala Yojana (PMUY) · version 2

Version ID `1c9943d3-bb20-4046-995a-cc5a951c56ac`

**Recommendation.** Hold. The rules omit the deprivation declaration and household category pathways. Compare with the active LPG rule tree.

**Application availability.** No current intake window established for this proposal.

**Proposed logic**
`(gender eq "female" AND age gte 18 AND householdHasLpgConnection isFalse)`

- Applicant must be a female — “Adult woman from poor household Based on submission of a Deprivation declaration (as per standard format).” [Official source](https://www.pmuy.gov.in/faq.html)
- Applicant must be at least 18 years old — “Applicant must have attained 18 years of age.” [Official source](https://www.pmuy.gov.in/faq.html)
- Household must not have an existing LPG connection — “There should not be any other LPG connections in the same household.” [Official source](https://www.pmuy.gov.in/faq.html)

**Conditions and differences to resolve**

- DIFFERS FROM APPROVED RULES; 1 condition(s) could not be encoded
- Applicant must belong to a poor household based on submission of a Deprivation declaration (or listed categories such as SC/ST Households, PMAY-G, MBC, AAY, Tea/Ex-Tea Garden tribes, Forest Dwellers, Island/River Island residents, SECC Households).
- Removed from the active rule tree: socialCategory in ["sc","st"]
- Removed from the active rule tree: rationCardType eq "aay"
- Removed from the active rule tree: poorHouseholdDeclaration isTrue null

## Pradhan Mantri Fasal Bima Yojana (PMFBY) · version 1

Version ID `0125a9d7-1ce3-4e8b-b783-c143d064c887`

**Recommendation.** Hold. Farmer occupation alone cannot establish cover. Check notified area, crop, season, tenure and the state enrolment window.

**Application availability.** No current intake window established for this proposal.

**Proposed logic**
`(occupation eq "farmer")`

- Must be a farmer — “PMFBY provides inclusive crop insurance coverage to farmers, including tenant farmers and sharecroppers, subject to prescribed eligibility conditions.” [Official source](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2304549&lang=1&reg=48)

**Conditions and differences to resolve**

- LOW CONFIDENCE (0.3  0.85); 2 condition(s) could not be encoded
- valid land documents or tenure agreements or sowing certificates as per state-specific pre-defined requirements
- apply within the specified timeframe
- UNPARSEABLE_VALUE Must have an insurable interest
- REQUIREMENT_EMPTY_AFTER_CHECKS

## Pradhan Mantri Shram Yogi Maandhan (PM-SYM) · version 1

Version ID `fce32981-efdc-4dde-8616-e6038fa908bc`

**Recommendation.** Hold. The notice measures the individual worker’s monthly income. An annual family income field cannot establish that condition. Check unorganised work and EPFO, ESIC, NPS and pension exclusions.

**Application availability.** The ministry describes CSC enrolment, the documents to bring and the contribution process.

**Proposed logic**
`(age between [18,40] AND annualFamilyIncome lte 180000 AND isIncomeTaxPayer isFalse)`

- Age between 18 and 40 years — “Age Requirement : 18 to 40 years.” [Official source](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2108082&lang=2&reg=3)
- Monthly income of ₹15,000 or less — “Income Limit : Monthly income should be ₹15,000 or less.” [Official source](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2108082&lang=2&reg=3)
- Should not be an income taxpayer — “Should not be an income taxpayer.” [Official source](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2108082&lang=2&reg=3)

**Conditions and differences to resolve**

- LOW CONFIDENCE (0.5  0.85)
- UNPARSEABLE_VALUE Must be an unorganised sector worker
- REQUIREMENT_EMPTY_AFTER_CHECKS
- UNPARSEABLE_VALUE Should not be covered under EPF, ESIC, or NPS
- REQUIREMENT_EMPTY_AFTER_CHECKS
- UNPARSEABLE_VALUE Should not be receiving benefits from any other government pension scheme
- REQUIREMENT_EMPTY_AFTER_CHECKS

## Prime Minister Internship Scheme (PMIS) · version 1

Version ID `590adec0-8be0-4a8a-9c32-ce01f07d00cf`

**Recommendation.** Hold. Separate the pilot’s expanded student pathway and NOC requirement from other youth pathways. Verify the current round.

**Application availability.** The ministry describes the pilot and its portal. Check for a current round before applying.

**Proposed logic**
`(age between [18,25] AND isStudent isTrue)`

- Age between 18 and 25 years — “Final year students between 18-25 years of age can now apply to paid internships in top companies through the PMIS portal” [Official source](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2254498&lang=2&reg=3)
- Must be a final-year undergraduate or postgraduate student — “Final-year undergraduate and postgraduate students are now eligible to apply under PMIS” [Official source](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2254498&lang=2&reg=3)

**Conditions and differences to resolve**

- LOW CONFIDENCE (0.7  0.85); 4 condition(s) could not be encoded
- Applicants must continue to meet the existing eligibility criteria under the scheme
- Students are required to submit a No Objection Certificate (NOC) from their respective educational institutions during the application process
- The NOC must confirm that participation in the internship will not interfere with academic requirements
- Authorized signatories include Heads of Department, Deans, Principals, or Training & Placement Officers

## Soil Health Card Scheme · version 1

Version ID `7cc1399e-f006-4b03-a673-bb250db28b25`

**Recommendation.** Check district annual action plan coverage and the testing process with the agriculture office.

**Application availability.** No current intake window established for this proposal.

**Proposed logic**
`(age between [18,27])`

- Age of the village level entrepreneur must be between 18 and 27 years — “The beneficiary/village level entrepreneur should be a youth whose age should not be below 18 years and should not be more than 27 years.” [Official source](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/feb/doc2025218505001.pdf)

**Conditions and differences to resolve**

- LOW CONFIDENCE (0.8  0.85); 2 condition(s) could not be encoded
- VLSTLs can be set up by individual entrepreneurs i.e. rural youth and community based entrepreneurs, including Self Help Groups (SHGs), Schools, Agriculture Universities etc.
- Self Help Groups, Farmers Producers Organisation (FPO) can also be enrolled as VLSTL.
