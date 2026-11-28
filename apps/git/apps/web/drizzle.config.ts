import type { Config } from "drizzle-kit";

// `pnpm db:generate <name>` writes a migration for each dialect. It runs drizzle-kit under Bun, which
// loads the ESM-only packages that the schema imports through env.ts. The schema modules build their
// tables for PLAINGIT_SCHEMA_DIALECT (see src/platform/table.ts).
const pg = process.env.PLAINGIT_SCHEMA_DIALECT === "pg";

export default {
  schema: "./src/**/server/*schema.ts",
  out: pg ? "./drizzle/pg" : "./drizzle/sqlite",
  dialect: pg ? "postgresql" : "sqlite",
  casing: "snake_case",
} satisfies Config;
