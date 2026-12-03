"""Rebuild the judge guide with ReportLab. No environment files or citizen data are read."""
from pathlib import Path
from html import escape
from reportlab.pdfgen import canvas
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak, KeepTogether
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.colors import HexColor, white
from reportlab.lib.enums import TA_LEFT

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'output' / 'pdf' / 'FairShare-Judge-and-Deployment-Guide.pdf'
OUT.parent.mkdir(parents=True, exist_ok=True)
styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name='KickerFS', fontName='Helvetica-Bold', fontSize=9, leading=13, textColor=HexColor('#087f8c'), spaceAfter=10))
styles.add(ParagraphStyle(name='TitleFS', fontName='Helvetica-Bold', fontSize=27, leading=32, textColor=HexColor('#142c43'), spaceAfter=16))
styles.add(ParagraphStyle(name='SubFS', fontName='Helvetica-Bold', fontSize=12, leading=16, textColor=HexColor('#142c43'), spaceBefore=13, spaceAfter=6))
styles.add(ParagraphStyle(name='BodyFS', fontName='Helvetica', fontSize=10.2, leading=15, textColor=HexColor('#273c4e'), spaceAfter=8))
styles.add(ParagraphStyle(name='BulletFS', parent=styles['BodyFS'], leftIndent=12, firstLineIndent=-9, spaceAfter=6))
styles.add(ParagraphStyle(name='QuoteFS', parent=styles['BodyFS'], fontName='Helvetica-Oblique', backColor=HexColor('#edf6f5'), borderPadding=10, spaceBefore=8, spaceAfter=13))
styles.add(ParagraphStyle(name='SmallFS', parent=styles['BodyFS'], fontSize=8.2, leading=12))
story=[]
def p(text,style='BodyFS'):
    story.append(Paragraph(escape(text),styles[style]))
def bullet(text): p('- '+text,'BulletFS')
def sub(title,text):
    story.append(KeepTogether([Paragraph(escape(title),styles['SubFS']),Paragraph(escape(text),styles['BodyFS'])]))
def page(n,title,intro):
    if story: story.append(PageBreak())
    p(f'FAIRSHARE  /  FIELD GUIDE  /  {n:02d}','KickerFS')
    p(title,'TitleFS');p(intro)
def quote(text): p(text,'QuoteFS')

page(1,'Government support,\nmade understandable','Project explanation, technical defence, finishing checkpoint and AWS demo handoff. Prepared 3 December 2026. Written for the team and hackathon judges.')
quote('FairShare helps people discover support, understand the rules and prepare an application. A government authority or lender makes the final award decision.')
sub('The problem','Useful support is spread across official websites. Citizens must work out which rules apply, which documents are missing and what to do next. A list of links alone does not solve the preparation problem.')
sub('Our approach','Combine official-source discovery, deterministic eligibility checks, cited explanations, document preparation and a conversational helper. Preserve uncertainty rather than guessing.')
sub('What is verified at this checkpoint','364 backend tests passed across 19 files; 44 frontend tests passed across 4 files. Backend ESLint and frontend production build passed. These are local results, not a production certification. The new tests exercise document privacy, rejected replacements, type switching and retention.')
sub('What is still awaiting external setup','AWS console authentication, a hosted PostgreSQL database, deployment tooling, actual stack deployment, S3 live operations and a public end-to-end demo. Current PostgreSQL is on the laptop. Live AI providers were not rechecked in this finishing pass.')
sub('Read this guide in order','2: architecture and technologies. 3: decisions and planning. 4: security. 5: documents. 6: global discovery and Saathi. 7: AWS. 8: demo and API choices. 9: limitations and evidence. 10-11: frontend prompt. 12: file map and judge answers.')

page(2,'How the parts fit together','The browser is the interface. The backend is the decision and access-control layer. PostgreSQL holds structured records. Private file storage holds consented document originals.')
quote('Browser -> versioned API -> authentication and validation -> service -> rule engine / PostgreSQL / private storage -> evidence-backed response.')
sub('Frontend: React 19.3.1, TypeScript 5.8.3, Vite 6.4.6','React renders interactive screens. TypeScript catches many coding mistakes before running. Vite serves development pages and builds production assets. Versions are from the frontend lockfile.')
sub('Backend: Node.js, Express 5.3.0, Zod 4.6.7','Node runs JavaScript on the server; Express routes API requests; Zod checks inputs and rejects unexpected fields. Source uses ECMAScript modules. The package declares Node 22.x while the Lambda image uses Node 24: align and verify the production runtime before release.')
sub('Database: PostgreSQL and Prisma 7.10.1','Prisma provides queries and migrations. Foreign keys link owners to records; unique constraints prevent duplicate current document types, scheme versions and notification keys. Transactions and row locks protect critical updates. Migrations are additive; no migration was needed for this finishing pass.')
sub('Flexible policy data','Scheme rules use structured trees. Sensitive profile values are encrypted rather than adding a database column for every new question. This supports changing policy requirements, but encrypted facts cannot be freely searched with SQL.')
sub('Important dependencies','jsonwebtoken 9.0.3; Helmet 8.3.0; express-rate-limit 8.7.5; multer 2.5.0; unpdf 2.2.3; Pino 10.4.0; node-cron 4.6.0; serverless-http 3.2.0. Tests use Vitest 4.1.12 and Supertest 7.3.2. Dependency versions do not prove security by themselves.')
sub('Why this architecture','A modular application is faster to build and debug than many microservices. Pure engine functions are testable without HTTP or AI. APIs let the frontend evolve without duplicating eligibility rules in the browser.')

page(3,'Rules first. AI explains.','Eligibility uses deterministic rule trees, not an AI judgement. The same supplied facts and rule version produce the same decision.')
sub('Three-valued Kleene logic','A condition returns PASS, FAIL or UNKNOWN. AND fails if any condition fails; otherwise missing facts keep it unknown. OR passes if one alternative passes. NOT reverses pass/fail and preserves unknown. Missing information alone never makes a citizen ineligible.')
quote('Example: if a scheme requires an age range and the birth date is missing, FairShare asks for the missing fact. It does not invent an age or reject the person.')
sub('Evidence and versioning','Rules carry official source URLs and quoted passages. AI ingestion creates pending-review proposals. Approval is explicit; source changes flag review rather than silently overwriting approved versions. Quoted text is evidence of content, not proof that all current legal conditions have been modeled.')
sub('Document planning','AND/OR prerequisite graphs represent required proofs and alternatives. Tarjan strongly connected components detect cycles. Exact depth-first branch-and-bound searches preparation combinations and prunes impossible or unhelpful branches. Above 18 relevant actions, a labelled greedy fallback controls computation.')
sub('Compatible benefit planning','Maximum-weight independent set with exact branch-and-bound searches combinations avoiding known conflict edges. Above 24 candidates it uses a greedy fallback. Union-find groups possible overlaps. Loans and insurance are not added to cash as if they were income. Unknown compatibility remains unknown.')
sub('Other algorithms','Normalized Levenshtein distance flags possible spelling discrepancies, not identity. SHA-256 fingerprints help detect source changes. Calendar-day expiry respects the configured Indian civil-date logic; extending eligibility globally requires country-specific dates, currencies and rules.')
sub('What is innovative','The contribution is combining cited decisions, uncertainty, shared document preparation, conflict handling and resilient explanations into one journey. We did not invent encryption, graph algorithms or the underlying language models.')

page(4,'Security in normal language','Different mechanisms protect different things. Encryption, hashing, signatures and access checks are not interchangeable.')
sub('AES-256-GCM: selected sensitive data','A 32-byte key encrypts profile values and local document bytes. Each encryption uses a random 12-byte IV and a 16-byte authentication tag. Additional authenticated data binds ciphertext to its owner/purpose, so moving it into another user context fails authentication. Not every database column is encrypted; account email remains a normal column.')
sub('scrypt: passwords','Passwords are hashed, not recoverably encrypted. Configuration: N=32768, r=8, p=1; random 16-byte salt; 64-byte derived key; 64 MiB configured memory ceiling. Salt prevents equal passwords producing equal hashes. CPU and memory cost slow guessing. Verification uses a timing-safe comparison.')
sub('JWT HS256: short-lived access','Access tokens are signed with HS256 and expire after 900 seconds (15 minutes). Issuer, audience and the permitted algorithm are checked. The API also checks the database session. A signed JWT is not encrypted; it must not carry confidential profile facts.')
sub('Refresh sessions','Refresh tokens contain 32 random bytes and have a 7-day session lifetime. The database stores SHA-256 token hashes. Refresh rotates the token. HttpOnly cookies prevent JavaScript reading the token; production cookies require Secure. Auth endpoints also check the expected header and allowed origin.')
sub('Other controls','HMAC-SHA256 blind indexes support selected equality lookups. Ownership and role checks protect records and admin actions. Zod validates requests; Helmet sets headers; rate limits reduce abuse; parameterized queries and constraints protect database operations. CORS is a browser control, not user authentication.')
quote('Judge answer: We use authenticated encryption for selected sensitive data, scrypt for passwords and short-lived signed tokens for access. These controls still require deployment review, key management and ongoing testing.')

page(5,'Documents: useful and honest','The app distinguishes possession, uploaded content, content matching and official authenticity. Recognizing a document type does not prove that it is genuine.')
sub('Current flow','Choose a searchable PDF -> preview -> upload -> local text extraction and slot checks -> review proposed values -> explicitly confirm. No document text or bytes are sent to Gemini or Groq after this finishing fix. The legacy consentToAi field remains accepted for frontend compatibility, but does not enable external processing.')
sub('Trade-off: scanned images','Images and PDFs without readable text cannot currently be confirmed through local OCR. They fail closed and request a searchable PDF. This deliberately avoids identity-document disclosure and additional AI charges. A future local OCR engine needs separate accuracy and resource testing.')
sub('Checks and corrections','Signature/format checks, selected-slot matching, PDF active-content checks and encrypted-PDF rejection remain. A PAN document in the Aadhaar slot is rejected. Confirmation cannot change an already checked type. Confirming a rejected replacement now preserves an existing proof. An empty checklist says requirements are unavailable, not all documents ready.')
sub('Private originals and previews','Storing the original requires the storage option. Local files use AES-256-GCM. S3 uses private objects, server-side AES-256 encryption and AWS SigV4. Default preview links last 60 seconds. Old uploads may have no original. View/replace/delete must reflect actual storage availability.')
sub('Retention finishing fix','Preview and authenticated file reads are denied after retention expires. Database-aware cleanup removes expired stored files while preserving proof metadata. Failed cleanup retains references for retry. The unsafe S3 pending-prefix expiry rule was removed because confirmed files retain their original keys. Existing signed S3 links may last until their short TTL ends.')
sub('Limits','Keyword matching can be spoofed and is not government authentication or full malware scanning. Cleanup failures in some other deletion paths still need broader operational reconciliation. Use synthetic documents for the public demo.')

page(6,'Global discovery and Saathi','Global readiness means a repeatable way to add countries with evidence. It does not mean every country already has eligibility coverage.')
sub('India','The existing data.gov.in integration discovers catalogue records. Those rows are browse-only unless they link to separately supported, reviewed eligibility logic. The curated rule engine is the decision path. Bank selections describe supported application channels; no bank partnership is established by a filter.')
sub('UK pilot','The GOV.UK Content API adapter has ten configured citizen-support pages. Records use country GB, retain source provenance and remain browse-only with no eligibility decisions. UK domains are separately allowlisted; Indian evidence policy is preserved. The official API requires no authentication [1].')
sub('Fast browsing','Cached catalogue rows allow normal requests to read PostgreSQL rather than repeatedly fetching government pages. Scheduled/manual refresh, pagination and bounded retries reduce latency and external load. Live ingestion and completeness of the UK catalogue still need deployment verification.')
sub('Saathi','Local intent handling supplies supported guidance. Public evidence can support constrained AI explanations, with independent output/citation checks. Missing information triggers clarification. Gemini and Groq failover paths and a deterministic fallback are implemented. Live availability depends on provider quotas and models.')
sub('Cost and quota controls','Timeouts, bounded retries, cooldowns and public-data caching avoid endless provider work. Usage uses integer half-units: one credit equals two units. No floating-point credit accounting. Resilience tests can inject provider failures without spending live-provider credits.')
quote('Judge answer: We have an India experience and a UK official-content browsing pilot. Each additional country needs its own source adapter, reviewed rules and localization. Saathi explains; it never decides eligibility.')

page(7,'AWS demo: prepared, not deployed','The requested region is Sydney (ap-southeast-2). The console currently needs sign-in. The configured database is on the laptop and is not reachable from Lambda through localhost.')
sub('Proposed request path','HTTPS frontend -> API Gateway HTTP API -> Lambda Express adapter -> hosted PostgreSQL. Private document files go to S3. Secrets Manager supplies backend settings. A separate function handles catalogue sync and database-aware document cleanup. CloudWatch provides operational logs.')
sub('What is already in the repository','SAM template, container Dockerfile, Lambda API adapter, sync handler, private encrypted bucket configuration, restrictive object permissions and API URL output. The application is reused; it has not been rewritten as many services.')
sub('Low-cost defaults added','AI disabled by default; unattended catalogue schedule disabled by default; API reserved concurrency 3; sync concurrency 1; API timeout 29 seconds; sync timeout 300 seconds; upload limit 4 MB; demo file retention 7 days. Reserved concurrency limits parallel work; it is not a pre-warmed paid instance [2].')
sub('What still costs money','Database hosting, API Gateway, ECR images, S3, Secrets Manager and logs may incur charges even if Lambda use is small. Credits and free-tier coverage are account-specific. This template creates no new database, NAT gateway or provisioned concurrency. There is no promise of zero cost.')
sub('Before publication','Sign in; verify the intended account; choose an approved TLS-enabled hosted database and final HTTPS frontend origin; configure a budget and finite log retention; validate/build/deploy the template; apply migrations; seed curated data; run synthetic login, document and catalogue checks. Do not copy real citizen data to staging.')
sub('Cleanup and budget','Enable the cleanup schedule before keeping files hosted unattended, or invoke it manually during a short demo. Alerts are delayed notifications, not a hard spending cap [3]. Remove unneeded demo resources after judging with the owner data-retention decision.')

page(8,'Demo setup and API priorities','Finish the reliable user journey before adding more vendors. Existing services are sufficient for a strong demonstration.')
sub('Run locally','From backend/: npm ci; npm run db:generate; npm run db:migrate; npm run dev. Use the existing ignored backend environment file. From frontend/: npm ci; npm run dev. Configure the documented frontend API base URL and allow its exact origin in backend CORS. Never copy backend secrets into frontend variables.')
sub('AWS tooling and execution','AWS CLI, SAM and Docker were not installed on this checked workstation. Once tools, account access, secret name, hosted database and frontend origin exist: sam validate --lint --template-file aws/template.yaml; sam build --template-file aws/template.yaml; sam deploy --guided --region ap-southeast-2 --stack-name fairshare-demo --resolve-image-repos. Run from backend/. Secrets belong in Secrets Manager, not command arguments.')
sub('APIs to use now','Reuse data.gov.in with your own authorized key [4]. Reuse the UK GOV.UK Content API without a key [1]. Keep existing Gemini/Groq adapters, but enable paid/live calls only for a deliberate provider demonstration. S3 is document storage, not a scheme-data API.')
sub('APIs to defer','API Setu/DigiLocker-style issuer integrations need provider-approved access and a legitimate onboarding path; do not treat them as instant free verification. Defer visa decisions, bank-account linking, paid translation, Textract and another LLM until a demonstrated need justifies cost and privacy work. No extra API key is required for animations or contextual hints.')
sub('Five-minute judge demo','1. Explain the problem. 2. Enter a synthetic profile with one missing fact. 3. Show the unknown result and its source. 4. Add the missing fact and recheck. 5. Reject a wrong document, then confirm a searchable synthetic PDF and preview it. 6. Show a UK browse-only entry. 7. Demonstrate deterministic fallback. 8. Show actual test results and the remaining deployment boundary.')

page(9,'Evidence and limits','Be confident about what was tested and precise about what was not. A passing test suite is engineering evidence, not a certification.')
sub('Current local evidence','Backend: 364 passing tests, 19 files. Frontend: 44 passing tests, 4 files. ESLint: passed. Frontend build: passed, with a large-chunk warning (main bundle about 1 MB minified / 292 kB gzip). Backend tests use the isolated local test database; external providers are simulated where the fixtures say so.')
sub('Finishing changes in this pass','Removed outbound document AI processing; corrected frontend guidance; blocked document-type switching at confirmation; preserved existing proofs on rejected replacements; denied expired-retention previews; added retryable retention cleanup; removed unsafe S3 prefix expiry; included UK refresh and cleanup in the AWS handler; added conservative demo defaults.')
sub('Live citation check','14 schemes and 98 quoted passages checked; zero missing and zero unreachable. Three NSAP pages changed while cited rules remained intact. This does not replace human review of applicability.')
sub('Not reverified live','Gemini and Groq availability/latency, deployed AWS behavior, S3 storage round trips, full product browser acceptance and large-scale load. The earlier live-provider timings are historical and are not promises for a judge demonstration.')
sub('Known limitations','Image OCR unavailable locally; document classification is heuristic; some catalogue rules still need human evidence review; UK has browsing only; bank partnerships and payment settlement are not live; in-process limits/schedulers need multi-instance operations review; cloud backups, alerting and restore drills are not completed.')
sub('Release decision','Freeze new features. The local core is ready for a synthetic demonstration after the normal user-flow smoke test. A cloud release remains blocked by account sign-in, hosted database configuration and deployment verification. No completion percentage is claimed because external acceptance remains outstanding.')
quote('Use the words implemented, locally tested, simulated and live verified accurately. Do not say government authenticated, worldwide eligibility, zero cost, fully secure or AWS deployed unless evidence supports that specific claim.')

page(10,'Frontend prompt: warm and useful','Send the accompanying INTERACTION_PROMPT.txt to Sparsh. These interactions should help someone complete a task without creating new backend features or API spending.')
sub('Direction for the frontend AI','Continue the existing React interface. Read current contracts and inspect completed work. Reuse existing CSS, Motion and Radix. Preserve routes and backend behavior. Do not add a design framework, paid API, analytics SDK or AI call for UI copy.')
sub('A small Saathi companion','Use an existing icon or lightweight SVG/CSS character. Wave once on a first visit and offer: "Hi, I am Saathi. What help are you looking for?" Include Dismiss and disable-tips controls. Never cover important text, repeatedly open chat or distract during document review.')
sub('Contextual tips','One hint at a time: "Choose your location to see relevant support"; "One more answer can help us check this scheme"; "Review the official source here". Trigger tips from real UI state. Respect dismissal and do not expose sensitive profile facts in popups.')
sub('Progress and feedback','Use Your details -> Matches -> Documents -> Official application. Mark a step complete only after server confirmation. A subtle checkmark or toast can acknowledge Saved or Document added. Never celebrate a match as approved benefits or claim that tracking status submits an application.')
sub('Clear recovery','Skeletons while loading, inline Retry on errors, and preserved form values reduce frustration. No fake percentages. Prevent duplicate submissions. Empty results should offer Clear filters. Unknown requirements must remain unknown. Keep official-source and browse-only labels visible.')
sub('Friendly, not manipulative','No fake urgency, fake users, reward streaks, flashing confetti or pressure to upload sensitive documents. A calm helper that explains the next step is more useful than constant animations.')

page(11,'Frontend prompt: document details','The recent privacy change must be reflected in the interface. External AI reading is no longer a document-processing option.')
sub('Upload and review','Choose a searchable PDF, show its local preview, upload, display the real backend decision, let the user select extracted fields and confirm. Send consentToAi=false for compatibility. Explain that scans cannot currently be confirmed locally. Do not mark rejected files ready.')
sub('View, replace and delete','Show originals only when stored. Refresh expired authorized links. Explain expired retention or missing historical files. Confirm Delete in a focused dialog; do not promise Undo without a real restoration mechanism. Keep the previous proof visible when replacement is rejected.')
sub('Accessibility','Support keyboard navigation, focus trapping and focus restoration, Escape to dismiss, labelled inputs, visible focus and large touch targets. Respect prefers-reduced-motion. Use restrained aria-live announcements. Important status must remain inline, not exist only in a disappearing toast.')
sub('Performance','Reuse dependencies, lazy-load heavy screens where justified, debounce searches and ignore stale responses. Cache public discovery data appropriately and clear private caches on logout. Greetings, success animations and tips need no AI calls.')
sub('Tests for Sparsh','Desktop/mobile layouts, keyboard-only operation, reduced motion, tip dismissal, slow network, duplicate clicks, unknown checklist, rejected upload, confirmed upload, preview expiry, retention expiry, replace/delete, account switching and logout. Run frontend tests and build; verify the real API flow before declaring completion.')
quote('Expected handoff: WHAT changed, WHY it helps, HOW it connects to the API, actual tests and remaining dependencies. Commit focused changes without overwriting teammates or putting secrets in Git.')

page(12,'Files and answers to remember','You do not need to memorize every line. Understand which component owns each responsibility and point judges to it.')
for label,body in [
 ('backend/src/engine/eligibility.js','Pure deterministic eligibility and three-valued rule evaluation.'),
 ('backend/src/engine/optimizer.js and portfolio.js','Document planning, exact/greedy search and compatible benefit combinations.'),
 ('backend/src/lib/crypto.js','AES-GCM encryption, owner-bound AAD and HMAC blind indexes.'),
 ('backend/src/modules/auth/credentials.js','scrypt hashing and JWT signing settings.'),
 ('backend/src/services/documents.js and lib/document-storage.js','Local document checks, confirmation, retention and private file access.'),
 ('backend/src/services/uk-catalog.js and assistant.js','UK browse-only discovery and Saathi guidance.'),
 ('backend/prisma/schema.prisma and aws/template.yaml','Database constraints and the prepared AWS infrastructure.'),
]:
    p(label,'SubFS');p(body,'SmallFS')
sub('Three judge answers','Why not let AI decide? Rules are reproducible and missing information must stay unknown. What makes it global? Separate official-source adapters and country-aware browsing; reviewed rules still need local work. What is your innovation? Combining evidence, uncertainty and preparation planning into an understandable citizen journey.')
p('Official references checked 3 December 2026','SubFS')
for text,url in [
 ('[1] GOV.UK Content API: authentication and endpoint','https://content-api.publishing.service.gov.uk/get-started.html'),
 ('[2] AWS Lambda concurrency controls','https://docs.aws.amazon.com/lambda/latest/dg/configuration-concurrency.html'),
 ('[3] AWS Budgets: tracking, alerts and update timing','https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html'),
 ('[4] India Open Government Data help','https://www.data.gov.in/help'),
 ('[5] AWS S3 object expiry behavior','https://docs.aws.amazon.com/AmazonS3/latest/userguide/lifecycle-expire-general-considerations.html'),
]:
    story.append(Paragraph(f'<link href="{url}" color="#087f8c">{escape(text)}</link>',styles['SmallFS']))

class NumberedCanvas(canvas.Canvas):
    def __init__(self,*a,**kw): super().__init__(*a,**kw);self.saved=[]
    def showPage(self): self.saved.append(dict(self.__dict__));self._startPage()
    def save(self):
        count=len(self.saved)
        for state in self.saved:
            self.__dict__.update(state)
            self.setStrokeColor(HexColor('#d9e5e9'));self.line(44,44,551,44)
            self.setFont('Helvetica',8);self.setFillColor(HexColor('#607486'))
            self.drawString(44,29,'FAIRSHARE  |  Team & judge guide  |  03 Dec 2026')
            self.drawRightString(551,29,f'{self._pageNumber} / {count}')
            super().showPage()
        super().save()

doc=SimpleDocTemplate(str(OUT),pagesize=(595.28,841.89),rightMargin=44,leftMargin=44,topMargin=43,bottomMargin=60,title='FairShare: Judge and Deployment Guide',author='FairShare team',pageCompression=1)
doc.build(story,canvasmaker=NumberedCanvas)
print(OUT)
