import type { Config } from "drizzle-kit";

export default {
  schema: ["./src/platform/pg-schema.ts", "./src/features/*/server/schema.ts"],
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.POSTGRES_URL ?? "" },
  casing: "snake_case",
  schemaFilter: ["secrets"],
  migrations: { schema: "drizzle", table: "__secrets_migrations" },
} satisfies Config;
