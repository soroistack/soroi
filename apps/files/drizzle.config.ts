import type { Config } from "drizzle-kit";

export default {
  schema: "./src/features/*/server/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.POSTGRES_URL ?? "" },
  casing: "snake_case",
  // The suite database also holds the "auth" schema and other apps. Files manages only its own schema.
  schemaFilter: ["files"],
  migrations: { schema: "drizzle", table: "__files_migrations" },
} satisfies Config;
