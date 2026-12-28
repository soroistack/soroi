import type { Config } from "drizzle-kit";

export default {
  schema: "./src/features/*/server/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.POSTGRES_URL ?? "" },
  casing: "snake_case",
  // The suite database also holds the "auth" schema and other apps. Send manages only its own schema.
  schemaFilter: ["send"],
  migrations: { schema: "drizzle", table: "__send_migrations" },
} satisfies Config;
