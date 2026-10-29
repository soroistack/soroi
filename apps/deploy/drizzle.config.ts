import type { Config } from "drizzle-kit";

export default {
  schema: "./src/**/server/*schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  // eslint-disable-next-line no-restricted-properties
  dbCredentials: { url: process.env.POSTGRES_URL ?? "" },
  casing: "snake_case",
} satisfies Config;
