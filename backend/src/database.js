import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
export const connect = (url) =>
  new PrismaClient({
    adapter: new PrismaPg({
      connectionString: url,
      max: 3,
      connectionTimeoutMillis: 8000,
      statement_timeout: 5000,
    }),
  });
