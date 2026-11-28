import type { Config } from "drizzle-kit";

export default {
  schema: "./src/**/server/*schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.POSTGRES_URL ?? "" },
  casing: "snake_case",
  // The suite database also holds the "auth" schema and other apps. Translate manages only its own schema.
  schemaFilter: ["translate"],
  migrations: { schema: "drizzle", table: "__translate_migrations" },
} satisfies Config;
