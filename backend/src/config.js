import { z } from "zod";
const origins = z.string().transform((value, ctx) => {
  const items = value.split(",").map((s) => s.trim());
  if (
    items.some((s) => {
      try {
        return (
          !["http:", "https:"].includes(new URL(s).protocol) ||
          new URL(s).origin !== s
        );
      } catch {
        return true;
      }
    })
  )
    ctx.addIssue({ code: "custom", message: "Use exact HTTP origins" });
  return items;
});
export function settings(input = process.env) {
  const parsed = z
    .object({
      NODE_ENV: z
        .enum(["production", "development", "test"])
        .default("development"),
      HOST: z.string().default("127.0.0.1"),
      PORT: z.coerce.number().int().min(1).max(65535).default(5000),
      DATABASE_URL: z.url().regex(/^postgres(?:ql)?:\/\//),
      JWT_SECRET: z.string().min(32),
      CORS_ORIGINS: origins,
    })
    .safeParse(input);
  if (!parsed.success)
    throw Error(
      "Invalid environment variables: " +
        parsed.error.issues.map((i) => i.path.join(".")).join(", "),
    );
  if (
    parsed.data.NODE_ENV === "production" &&
    parsed.data.CORS_ORIGINS.some((s) => !s.startsWith("https://"))
  )
    throw Error("Production requires HTTPS frontend origins");
  return parsed.data;
}
