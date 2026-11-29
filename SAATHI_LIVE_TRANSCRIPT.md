# Saathi conversation transcript (in-process, live catalogue DB, deterministic paths, synthetic profile)

Generated 2026-11-29T05:51Z with scripts/saathi-probe.js. AI providers disabled for this run so every line is reproducible; see AI_LIVE_VERIFICATION.json for live Gemini/Groq calls.

```

### Hi -> intent=GREETING mode=verified_template schemes= catalog=0 286ms
Hello! I’m Saathi, your government scheme assistant. How can I help you today?

### kya haal hai -> intent=GREETING mode=verified_template schemes= catalog=0 3ms
Main badhiya hoon! Batayiye, aapko kisi government scheme ya document ke baare mein madad chahiye?

### sat sri akal -> intent=GREETING mode=verified_template schemes= catalog=0 2ms
ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ਸਾਥੀ ਹਾਂ, ਤੁਹਾਡਾ ਸਰਕਾਰੀ ਸਕੀਮ ਸਹਾਇਕ। ਦੱਸੋ, ਅੱਜ ਮੈਂ ਤੁਹਾਡੀ ਕੀ ਮਦਦ ਕਰਾਂ?

### ujwala yojna kya hai -> intent=OVERVIEW mode=verified_template schemes=pmuy catalog=0 4ms
Pradhan Mantri Ujjwala Yojana (PMUY)
Deposit-free LPG connection with free first refill and stove for adult women from poor households.
What you get: Security-deposit-free LPG connection with no installation charges. [1]
Who can apply:
- Applicant is an adult woman [2]
- 18 years of age or older [3]
- No other LPG connection in the same household [4]
- One of: Belongs to an SC or ST household [5]; Antyodaya Anna Yojana (AAY) household [6]; Poor household as per the 14-point declaration [7]; PMAY-Gramin beneficiary, Most Backward Classes, tea/ex-tea garden tribe, forest dweller, island/river-island resident or SECC household [8]
Apply (Official application instructions): https://www.pmuy.gov.in/ujjwala2.html
Official source: https://www.pmuy.gov.in/about.html

How do I apply for Pradhan Mantri Ujjwala Yojana?

### उज्ज्वला योजना क्या है -> intent=OVERVIEW mode=verified_template schemes=pmuy catalog=0 4ms
Pradhan Mantri Ujjwala Yojana (PMUY)
Deposit-free LPG connection with free first refill and stove for adult women from poor households.
क्या मिलता है: Security-deposit-free LPG connection with no installation charges. [1]
कौन आवेदन कर सकता है:
- Applicant is an adult woman [2]
- 18 years of age or older [3]
- No other LPG connection in the same household [4]
- इनमें से एक: Belongs to an SC or ST household [5]; Antyodaya Anna Yojana (AAY) household [6]; Poor household as per the 14-point declaration [7]; PMAY-Gramin beneficiary, Most Backward Classes, tea/ex-tea garden tribe, forest dweller, island/river-island resident or SECC household [8]
आवेदन (Official application instructions): https://www.pmuy.gov.in/ujjwala2.html
सरकारी स्रोत: https://www.pmuy.gov.in/about.html

आवेदन कैसे करें Pradhan Mantri Ujjwala Yojana?

### ਉੱਜਵਲਾ ਯੋਜਨਾ ਕੀ ਹੈ -> intent=OVERVIEW mode=verified_template schemes=pmuy catalog=0 2ms
Pradhan Mantri Ujjwala Yojana (PMUY)
Deposit-free LPG connection with free first refill and stove for adult women from poor households.
ਕੀ ਮਿਲਦਾ ਹੈ: Security-deposit-free LPG connection with no installation charges. [1]
ਕੌਣ ਅਰਜ਼ੀ ਦੇ ਸਕਦਾ ਹੈ:
- Applicant is an adult woman [2]
- 18 years of age or older [3]
- No other LPG connection in the same household [4]
- ਇਹਨਾਂ ਵਿੱਚੋਂ ਇੱਕ: Belongs to an SC or ST household [5]; Antyodaya Anna Yojana (AAY) household [6]; Poor household as per the 14-point declaration [7]; PMAY-Gramin beneficiary, Most Backward Classes, tea/ex-tea garden tribe, forest dweller, island/river-island resident or SECC household [8]
ਅਰਜ਼ੀ (Official application instructions): https://www.pmuy.gov.in/ujjwala2.html
ਸਰਕਾਰੀ ਸਰੋਤ: https://www.pmuy.gov.in/about.html

ਅਰਜ਼ੀ ਕਿਵੇਂ ਦੇਣੀ ਹੈ Pradhan Mantri Ujjwala Yojana?

### pmay kaise apply karu -> intent=CLARIFY mode=verified_template schemes=pmay_u catalog=0 7ms
Pradhan Mantri Awas Yojana has two parts. Which one fits you?
1. PMAY-Urban — if you live in a town or city
2. PMAY-Gramin — if you live in a village
Reply “city” or “village” and I’ll show the right steps.

### village -> intent=UNAVAILABLE mode=verified_template schemes= catalog=0 3ms
I don’t have reviewed guidance for that scheme. Which other scheme would you like to check?
Official information: https://pmayg.dord.gov.in/netiayHome/Home.aspx
The portal offers beneficiary search (IAY/PMAY-G, SECC and AwaasPlus details), not a citizen application form. Ask your Gram Panchayat.

### how can i get income certificate -> intent=GET_DOCUMENT mode=verified_template schemes=pmay_u catalog=0 3ms
General document guidance — Income certificate
Issuing office: State Revenue Department (Tehsildar / e-District)
1. Apply on your State's e-District portal or at a Common Service Centre (CSC).
2. Attach identity proof, address proof and income evidence (salary slip / self-declaration) as required by your State.
3. The Revenue office verifies and issues the certificate; validity is set by your State.
Official information: https://csc.gov.in/
No application in your current plan needs this paper.
Ask the issuing office about alternatives.

Guide me step by step

### suggest romantic movies -> intent=HELP mode=verified_template schemes= catalog=0 4ms
I’m here to help with government schemes, eligibility, documents and applications. I can’t assist with unrelated topics.

### how can i get benefits after marriage -> intent=CATALOG mode=verified_template schemes= catalog=5 22ms
I found these in the official government registers FairShare syncs from data.gov.in:
1. Moovallur Ramamirtham Ammaiyar Memorial Marriage Scheme (Tamil Nadu) — Government of Tamil Nadu
2. Dr. Dharmambal Ammaiyar Memorial Widow Re-marriage Scheme (Tamil Nadu) — Government of Tamil Nadu
3. E.V.R. Maniammaiyar Memorial Poor Widow Daughter Marriage Scheme (Tamil Nadu) — Government of Tamil Nadu
4. Moovalur Ramamirtham Ammaiyar Ninaivu Marriage Assistance Scheme (Tamil Nadu) — Government of Tamil Nadu
5. Annai Theresa Ninaivu Marriage Assistance Scheme for Orphan Girls (Tamil Nadu) — Government of Tamil Nadu
Official source: https://www.data.gov.in/search?title=Women%20Welfare%20Schemes%20in%20Tiruvallur%20District%20%3A%20DHB%202017-18
FairShare has not verified the eligibility rules for these yet, so I can’t say whether you qualify. Check with the department named before applying.
Which State do you live in? Many of these schemes are run by State Governments.

### Tamil Nadu -> intent=CATALOG mode=verified_template schemes= catalog=5 9ms
I found these in the official government registers FairShare syncs from data.gov.in:
1. Moovallur Ramamirtham Ammaiyar Memorial Marriage Scheme (Tamil Nadu) — Government of Tamil Nadu
2. Dr. Dharmambal Ammaiyar Memorial Widow Re-marriage Scheme (Tamil Nadu) — Government of Tamil Nadu
3. E.V.R. Maniammaiyar Memorial Poor Widow Daughter Marriage Scheme (Tamil Nadu) — Government of Tamil Nadu
4. Moovalur Ramamirtham Ammaiyar Ninaivu Marriage Assistance Scheme (Tamil Nadu) — Government of Tamil Nadu
5. Annai Theresa Ninaivu Marriage Assistance Scheme for Orphan Girls (Tamil Nadu) — Government of Tamil Nadu
Official source: https://www.data.gov.in/search?title=Women%20Welfare%20Schemes%20in%20Tiruvallur%20District%20%3A%20DHB%202017-18
FairShare has not verified the eligibility rules for these yet, so I can’t say whether you qualify. Check with the department named before applying.

### suraksha bima kya hai -> intent=OVERVIEW mode=verified_template schemes=pmsby catalog=0 3ms
Pradhan Mantri Suraksha Bima Yojana (PMSBY)
One-year accident insurance, renewable every year, for death or disability due to an accident.
What you get: ₹2 lakh on accidental death or permanent total disability; ₹1 lakh on partial disability. [1]
Who can apply:
- Age between 18 and 70 years [2]
- Has a bank account [3]
Apply (Apply offline): https://financialservices.gov.in/pradhan-mantri-suraksha-bima-yojana-pmsby
Official source: https://financialservices.gov.in/pradhan-mantri-suraksha-bima-yojana-pmsby

How do I apply for Pradhan Mantri Suraksha Bima Yojana?

### jeevan jyoti -> intent=OVERVIEW mode=verified_template schemes=pmjjby catalog=0 3ms
Pradhan Mantri Jeevan Jyoti Bima Yojana (PMJJBY)
One-year life insurance, renewable every year, covering death due to any reason.
What you get: ₹2 lakh life cover for death due to any reason. [1]
Who can apply:
- Age between 18 and 50 years [2]
- Has a bank account [2]
Apply (Apply offline): https://financialservices.gov.in/pradhan-mantri-jeevan-jyoti-bima-yojana-pmjjby
Official source: https://financialservices.gov.in/pradhan-mantri-jeevan-jyoti-bima-yojana-pmjjby

How do I apply for Pradhan Mantri Jeevan Jyoti Bima Yojana?

### atal pension -> intent=OVERVIEW mode=verified_template schemes=apy catalog=0 4ms
Atal Pension Yojana (APY)
Guaranteed minimum monthly pension from age 60 for workers who save regularly, mainly in the unorganised sector.
What you get: Fixed minimum pension of ₹1,000 to ₹5,000 per month from age 60, depending on contributions. [1]
Who can apply:
- Age between 18 and 40 years at joining [2]
Apply (Official application instructions): https://financialservices.gov.in/atal-pension-yojana-apy
Official source: https://financialservices.gov.in/atal-pension-yojana-apy

How do I apply for Atal Pension Yojana?

### matru vandna kaise milega -> intent=HOW_TO_APPLY mode=verified_template schemes=pmmvy catalog=0 6ms
How to apply for Pradhan Mantri Matru Vandana Yojana (PMMVY):
What you get: ₹5,000 in two instalments for the first child; ₹6,000 in one instalment after birth if the second child is a girl. [1]
Documents:
- Aadhaar card — missing
- Mother and Child Protection (MCP) card — missing
- Bank account (passbook / account number and IFSC) — missing
Steps:
1. Register during pregnancy (mandatory to claim the second-child benefit) through your Anganwadi worker/ASHA or the PMMVY portal. [2]
Apply (Official application instructions): https://pmmvy.wcd.gov.in/
Register through your Anganwadi worker or ASHA. The portal's citizen login could not be verified automatically (it redirects in a loop without a session), so FairShare does not present it as a direct application link.
Deadline: No verified deadline is published in the official sources FairShare uses.
Official source: https://pmmvy.wcd.gov.in/Content/assets/PDF/MissionShaktiGuidelines.pdf
Final approval is decided by the government office.

You can also ask: “Which documents do I need for Pradhan Mantri Matru Vandana Yojana?”

### Mudra loan kaise milega -> intent=HOW_TO_APPLY mode=verified_template schemes=pmmy catalog=0 7ms
How to apply for Pradhan Mantri MUDRA Yojana (PMMY):
What you get: Shishu – upto Rs.50,000; Kishore– Above Rs.50,000 and upto Rs.5 lakh; Tarun- Above Rs.5 lakh and upto Rs.10 lakh [1]
Steps:
1. Apply to a Member Lending Institution: public/private/foreign banks, RRBs, small finance banks, NBFCs or MFIs. [2]
Apply (Apply offline): https://financialservices.gov.in/pradhan-mantri-mudra-yojana-pmmy
Apply to a Member Lending Institution: a bank, RRB, small finance bank, NBFC or MFI.
Deadline: No verified deadline is published in the official sources FairShare uses.
Official source: https://financialservices.gov.in/pradhan-mantri-mudra-yojana-pmmy
Final approval is decided by the government office.

### kisan samman nidhi kya hai -> intent=UNAVAILABLE mode=verified_template schemes= catalog=1 19ms
I found these in the official government registers FairShare syncs from data.gov.in:
1. Pradhan Mantri Kisan Samman Nidhi (PM-Kisan) (Central) — Department of Agriculture and Farmers Welfare
Official source: https://www.data.gov.in/search?title=Category-wise%20Central%20Sector%20Schemes%20under%20Union%20Budget%20from%202021-22%20to%202023-24
FairShare has not verified the eligibility rules for these yet, so I can’t say whether you qualify. Check with the department named before applying.

### How do I apply for PMSBY? -> intent=HOW_TO_APPLY mode=verified_template schemes=pmsby catalog=0 10ms
How to apply for Pradhan Mantri Suraksha Bima Yojana (PMSBY):
What you get: ₹2 lakh on accidental death or permanent total disability; ₹1 lakh on partial disability. [1]
Documents:
- Bank account (passbook / account number and IFSC) — missing [2]
Steps:
1. Enrol through the bank where you hold your savings account; the premium is auto-debited every year. [3]
Apply (Apply offline): https://financialservices.gov.in/pradhan-mantri-suraksha-bima-yojana-pmsby
Enrol through the bank where you have your savings account; the premium is auto-debited. jansuraksha.gov.in failed TLS certificate verification, so it is not shown as a link.
Deadline: No verified deadline is published in the official sources FairShare uses.
Official source: https://financialservices.gov.in/pradhan-mantri-suraksha-bima-yojana-pmsby
Final approval is decided by the government office.

You can also ask: “Which documents do I need for Pradhan Mantri Suraksha Bima Yojana?”

### thanks -> intent=THANKS mode=verified_template schemes= catalog=0 7ms
You’re welcome. Ask whenever you need a hand.
```
