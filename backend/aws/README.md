# Lambda staging

The SAM template uses the existing Express app with an HTTP API v2 adapter. Warm containers reuse Prisma. API concurrency is capped at three containers, with up to three SQL connections each. A separate function refreshes India and UK catalogues and performs database-aware document cleanup every six hours when EnableCatalogueSchedule=true (off by default to avoid unattended demo costs) with reserved concurrency one. Use a dedicated staging database and a single scheduler. Existing nightly ingestion, reminder and billing maintenance jobs still need a separate operator or scheduler.

Configure an approved, network-reachable PostgreSQL staging database with TLS, apply existing migrations and seed curated schemes before serving traffic. A private database needs VPC networking and egress for provider requests. Supply the existing staging secret fields referenced by the template in Secrets Manager, a dedicated HTTPS frontend origin and matching cookie configuration. Redeploy after secret rotation. Keep encryption keys stable. The staging upload cap is 4 MB to leave room for base64 and event overhead. Chat's default 22-second budget fits the 29-second HTTP function timeout.

With AWS SAM and Docker installed, build using `sam build --template-file aws/template.yaml` from backend. After account-owner approval, deploy the built template with SAM guided deployment, using dedicated staging parameters. Smoke-test login and refresh cookies, multipart uploads, database connectivity and real provider latency in staging before switching traffic.

## Private Document S3 Bucket

`aws/template.yaml` also defines `PrivateDocumentBucket` with:
- `PublicAccessBlockConfiguration` blocking all public ACLs and policies
- Default server-side encryption (`AES256`)
- Database-aware cleanup of abandoned uploads and expired file retention; never prefix-based expiry because confirmed files keep their original keys
- Least-privilege `PutObject`/`GetObject`/`DeleteObject` access via `DOCUMENT_STORAGE_PROVIDER=s3` and short-lived (60 s) presigned `GetObject` URLs.
- **Cost notice:** Amazon S3 is a paid AWS service (credits or billed usage apply for storage and requests). Do not deploy or provision the bucket until the AWS account owner approves the stack configuration.

Illustrative Lambda-only budget before credits: 10,000 x86 requests at 512 MB and 500 ms each use 2,500 GB-seconds, roughly US$0.044 including request fees at the published example rate. This excludes scheduled runs, database, API Gateway, networking, secrets, logs and S3 document storage. In AWS Billing → Budgets set an account-owner-approved monthly threshold, email alerts at 50%, 80% and 100%, and a forecast alert before deployment. Budget alerts do not cap spending. [AWS Lambda pricing](https://aws.amazon.com/lambda/pricing/)

## Current demo prerequisites (2026-12-03)

The configured development PostgreSQL database is local to the laptop. Lambda cannot reach it through localhost. No hosted database, authenticated AWS session or deployed stack has been verified. Region requested: ap-southeast-2 (Sydney). Use synthetic demo data, an existing approved hosted PostgreSQL database with verified TLS, and the final HTTPS frontend origin. Never expose laptop PostgreSQL to the public internet as a shortcut.

Defaults: AI calls disabled (`EnableAi=false`), automatic catalogue sync disabled (`EnableCatalogueSchedule=false`), API reserved concurrency 3, sync concurrency 1, 4 MB uploads, 7-day stored-file retention. Invoke sync manually after seeding for the demo; enable the scheduled cleanup before leaving retained files hosted unattended. API requests deny expired previews even before physical cleanup. Pre-existing signed S3 links can remain valid until their short TTL ends. The 300-second sync timeout is a budget bound, not a verified completion estimate.

Use `sam validate --lint --template-file aws/template.yaml`, then `sam build --template-file aws/template.yaml`. Deploy the built template with `sam deploy --guided --region ap-southeast-2 --stack-name fairshare-demo --resolve-image-repos` after account sign-in and supplying the existing secret name plus frontend origin. Do not type secret values in command arguments. SAM/Docker/AWS CLI are not installed on the checked workstation. No deployment has run.

Cloud charges can include PostgreSQL, ECR images, CloudWatch logs, API Gateway, S3 and Secrets Manager even if Lambda invocation charges are small. No provisioned concurrency, NAT gateway or new database is created by this template. Budget alerts are notifications, not hard caps. Configure finite log retention and a budget before publishing; teardown demo resources after judging, preserving any data the owner wants to retain. Do not grant browser or frontend code AWS credentials. Lambda uses its temporary execution-role credentials.
