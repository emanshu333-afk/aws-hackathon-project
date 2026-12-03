import { settings } from "../src/config.js";
import { connect } from "../src/database.js";
import { hashPassword } from "../src/modules/auth/credentials.js";
const config = settings();
if (
  config.NODE_ENV !== "development" ||
  !["localhost", "127.0.0.1"].includes(new URL(config.DATABASE_URL).hostname) ||
  !process.env.SEED_PASSWORD ||
  process.env.SEED_PASSWORD.length < 12
)
  throw Error(
    "Use a local development database and set SEED_PASSWORD (12+ characters)",
  );
const db = connect(config.DATABASE_URL);
try {
  await db.user.upsert({
    where: { email: "demo@example.test" },
    update: {},
    create: {
      name: "Demo User",
      email: "demo@example.test",
      passwordHash: await hashPassword(process.env.SEED_PASSWORD),
    },
  });
} finally {
  await db.$disconnect();
}
