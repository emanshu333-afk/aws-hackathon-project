# Lambda staging

The SAM template uses the existing Express app with an HTTP API v2 adapter. Warm containers reuse Prisma. API concurrency is capped at three containers, with up to three SQL connections each. A separate scheduled function refreshes the catalogue every six hours with reserved concurrency one. Use a dedicated staging database and a single scheduler. Existing nightly ingestion, reminder and billing maintenance jobs still need a separate operator or scheduler.

Configure an approved, network-reachable PostgreSQL staging database with TLS, apply existing migrations and seed curated schemes before serving traffic. A private database needs VPC networking and egress for provider requests. Supply the existing staging secret fields referenced by the template in Secrets Manager, a dedicated HTTPS frontend origin and matching cookie configuration. Redeploy after secret rotation. Keep encryption keys stable. The staging upload cap is 4 MB to leave room for base64 and event overhead. Chat's default 22-second budget fits the 29-second HTTP function timeout.

With AWS SAM and Docker installed, build using `sam build --template-file aws/template.yaml` from backend. After account-owner approval, deploy the built template with SAM guided deployment, using dedicated staging parameters. Smoke-test login and refresh cookies, multipart uploads, database connectivity and real provider latency in staging before switching traffic.

## Private Document S3 Bucket

`aws/template.yaml` also defines `PrivateDocumentBucket` with:
- `PublicAccessBlockConfiguration` blocking all public ACLs and policies
- Default server-side encryption (`AES256`)
- A 1-day lifecycle rule expiring `private-documents/pending/` abandoned uploads
- Least-privilege `PutObject`/`GetObject`/`DeleteObject` access via `DOCUMENT_STORAGE_PROVIDER=s3` and short-lived (60 s) presigned `GetObject` URLs.
- **Cost notice:** Amazon S3 is a paid AWS service (credits or billed usage apply for storage and requests). Do not deploy or provision the bucket until the AWS account owner approves the stack configuration.

Illustrative Lambda-only budget before credits: 10,000 x86 requests at 512 MB and 500 ms each use 2,500 GB-seconds, roughly US$0.044 including request fees at the published example rate. This excludes scheduled runs, database, API Gateway, networking, secrets, logs and S3 document storage. In AWS Billing → Budgets set an account-owner-approved monthly threshold, email alerts at 50%, 80% and 100%, and a forecast alert before deployment. Budget alerts do not cap spending. [AWS Lambda pricing](https://aws.amazon.com/lambda/pricing/)
