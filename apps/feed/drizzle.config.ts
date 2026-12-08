import type { Config } from "drizzle-kit";

export default {
  schema: "./src/features/*/server/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.POSTGRES_URL ?? "" },
  casing: "snake_case",
  // The suite database also holds the "auth" schema and other apps. Feed manages only its own schema.
  schemaFilter: ["feed"],
  migrations: { schema: "drizzle", table: "__feed_migrations" },
} satisfies Config;
