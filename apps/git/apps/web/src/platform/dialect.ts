import { env } from "~/platform/env";

export type Dialect = "sqlite" | "pg";

export function isPostgresUrl(url: string) {
  return url.startsWith("postgres://") || url.startsWith("postgresql://");
}

// The schema modules build their tables for this dialect when they load.
export const dialect: Dialect =
  env.PLAINGIT_SCHEMA_DIALECT === "pg" ||
  (!env.PLAINGIT_SCHEMA_DIALECT && isPostgresUrl(env.PLAINGIT_DATABASE_URL))
    ? "pg"
    : "sqlite";
