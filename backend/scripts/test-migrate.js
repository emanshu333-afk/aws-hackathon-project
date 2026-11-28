import { spawnSync } from "node:child_process";
import { assertTestDatabase } from "./test-db.js";
assertTestDatabase();
process.exit(
  spawnSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    { stdio: "inherit" },
  ).status ?? 1,
);
