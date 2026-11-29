import type { Config } from "drizzle-kit";

export default {
  schema: "./src/**/server/*schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
  casing: "snake_case",
  // The suite database also holds the "auth" schema and other apps. Issues manages only its own schema.
  schemaFilter: ["issues"],
  migrations: { schema: "drizzle", table: "__issues_migrations" },
} satisfies Config;
