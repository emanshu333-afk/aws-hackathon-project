# Add the first domain module

1. Once the statement arrives, agree with the frontend developer on one end-to-end user action, its owner, role rules, fields and success/error examples.
2. Add the smallest necessary Prisma model and relationships to prisma/schema.prisma. Choose database constraints and indexes based on invariants and actual lookup paths.
3. Run npx prisma migrate dev --name your_change on the development database. Inspect SQL, generate the client and run npm run db:test:migrate.
4. Put strict Zod body/query schemas in src/modules/<feature>/schema.js. Pass body schemas to validate. For lists, call listQuery with a server-defined allowlist and use paginated for output.
5. Write the service for business rules. Use a Prisma interactive transaction for changes that must succeed together. Keep a repository only when queries need reuse. Explicitly select public fields.
6. Use short Express 5 async route handlers as controllers. Return ok or throw an ApiError. Register specific paths before parameterized routes.
7. Apply authenticated(db,config), roles(...allowed), and requireOwner where needed. Scope mutations by owner in the database query if ownership can change concurrently.
8. Mount the feature router on the api router in src/app.js. Pass it the shared database client. Extend the Role enum and migrate only after domain roles are known.
9. Add requests, responses, security and status codes in docs/openapi.json. Mirror the examples in docs/postman.json and FRONTEND_HANDOFF.md.
10. Test the happy path, invalid input, access to another user's record and concurrent writes where relevant. Use a random test identifier and clean just those rows. Run npm test and npm run lint.
11. Give the frontend developer the OpenAPI operation, a Postman example, expected status codes and one working test account or registration flow. Exercise the full browser action together.

## Optional integration interfaces

Add adapters only when the problem requires them. Inject each implementation into its feature's router or service. For missing configuration, raise ApiError(503, 'INTEGRATION_UNAVAILABLE', 'Integration unavailable') on the dependent operation. Keep the core boot independent of provider keys.

| Integration                   | Suggested adapter contract and checks                                                                                                                                                                                                                 |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Files                         | store({stream,mime,size,ownerId}) returns an opaque file ID. Enforce streamed byte limits, verify signatures and image/PDF decoding, generate UUID filenames, and restrict reads by owner. Implement local or cloud storage behind the same contract. |
| Real time                     | publish({room,event,payload}). Authenticate Socket.IO connections and authorize room membership before subscribing.                                                                                                                                   |
| AI                            | generate({input,outputSchema,signal}). Inject provider and model settings, set timeout, validate returned structured output and translate provider failures.                                                                                          |
| Notifications                 | send({channel,recipient,template,data}). Resolve consent and allowed channels in the service, return a provider receipt only on acceptance.                                                                                                           |
| Maps, OCR, QR and analytics   | Inject geocode, extractText, encode or track functions into the first feature needing them. Limit input and define privacy/retention before saving results.                                                                                           |
| Payments, jobs and scheduling | Verify provider signatures, persist idempotency keys and use a transaction for durable state transitions. Add a worker only when delivery or retries must outlive an HTTP request.                                                                    |
