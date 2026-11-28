// Start the server with the System Lab enabled (development only).
//   npm run lab            → http://127.0.0.1:5050/lab/   (override with LAB_PORT)
// Requires an ADMIN account (npm run admin:create with ADMIN_EMAIL / ADMIN_PASSWORD).
// settings() refuses DEMO_LAB_ENABLED when NODE_ENV=production.
process.env.DEMO_LAB_ENABLED = "true";
process.env.PORT = process.env.LAB_PORT ?? "5050"; // separate from the main server port in .env
process.env.INGEST_ENABLED ??= "false";
await import("../src/server.js");
console.log(`System Lab: http://${process.env.HOST ?? "127.0.0.1"}:${process.env.PORT}/lab/`);
