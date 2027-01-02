import type { Config } from "drizzle-kit";

export default {
  schema: [
    "./src/features/*/server/schema.ts",
    "./src/features/platforms/server/mock-schema.ts",
  ],
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.POSTGRES_URL ?? "" },
  casing: "snake_case",
  // The suite database also holds the "auth" schema and other apps. Ads manages only its own schema.
  schemaFilter: ["ads"],
  migrations: { schema: "drizzle", table: "__ads_migrations" },
} satisfies Config;
