import type { Config } from "drizzle-kit";

export default {
  schema: [
    "./src/platform/mail-schema.ts",
    "./src/features/*/server/schema.ts",
  ],
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.POSTGRES_URL ?? "" },
  casing: "snake_case",
  // The suite database also holds the "auth" schema and other apps. Mail manages only its own schema.
  schemaFilter: ["mail"],
  migrations: { schema: "drizzle", table: "__mail_migrations" },
} satisfies Config;
