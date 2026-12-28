import type { Config } from "drizzle-kit";

export default {
  schema: [
    "./src/features/monitors/server/schema.ts",
    "./src/features/incidents/server/schema.ts",
    "./src/features/pages/server/schema.ts",
  ],
  out: "./drizzle-status",
  dialect: "postgresql",
  dbCredentials: { url: process.env.POSTGRES_URL ?? "" },
  casing: "snake_case",
  // The suite database also holds the "auth" schema and other apps. These tables use only the "status" schema. The SQLite tables use drizzle.config.ts.
  schemaFilter: ["status"],
  migrations: { schema: "drizzle", table: "__status_migrations" },
} satisfies Config;
