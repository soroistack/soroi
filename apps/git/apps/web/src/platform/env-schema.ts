import { z } from "zod/v4";

// gitd resolves the `plaingit serve` flags and passes them as PLAINGIT_* variables. Pure: `env.ts` passes `process.env` in.

const flag = z
  .string()
  .default("")
  .transform((value) => value === "1" || value === "true");

const optionalNumber = z
  .string()
  .default("")
  .transform((value) => (value ? Number(value) : 0))
  .pipe(z.number().int().min(0));

export const serverEnvSchema = z.object({
  PORT: z.string().default("3005"),
  HOST: z.string().default("127.0.0.1"),
  // Set by gitd on each start. Empty in CLI mode, which turns the internal API off.
  PLAINGIT_INTERNAL_SECRET: z.string().default(""),
  PLAINGIT_DATA: z.string().min(1).default("./data"),
  PLAINGIT_DATABASE_URL: z.string().default(""),
  // drizzle-kit and the schema test build the tables of one dialect without a database URL.
  PLAINGIT_SCHEMA_DIALECT: z.enum(["", "sqlite", "pg"]).default(""),
  PLAINGIT_URL: z
    .string()
    .default("http://localhost:3000")
    .transform((value) => value.replace(/\/+$/, "")),
  PLAINGIT_SSH_HOST: z.string().default("localhost"),
  PLAINGIT_SSH_PORT: optionalNumber,
  PLAINGIT_OPEN_SIGNUP: flag,
  PLAINGIT_NAME: z.string().default("Soroi Git"),
  PLAINGIT_SOURCE_URL: z.string().default(""),
  PLAINGIT_PGIT_BINARY: z.string().default(""),
  PLAINGIT_BINARY_SIZE: optionalNumber,
  // JSON of a `plaingit user create` or `token create` call. Set only in CLI mode.
  PLAINGIT_CLI: z.string().default(""),
  // Seconds between mirror fetches. gitd turns --mirror-interval into this.
  PLAINGIT_MIRROR_INTERVAL: z
    .string()
    .default("600")
    .transform((value) => Number(value) || 600),
  // Where GitHub API calls go. Git stays on github.com, or on this URL's host when it is set.
  PLAINGIT_GITHUB_API_URL: z
    .string()
    .default("")
    .transform(
      (value) => value.replace(/\/+$/, "") || "https://api.github.com",
    ),
  PLAINGIT_OIDC_ISSUER: z.string().default(""),
  PLAINGIT_OIDC_CLIENT_ID: z.string().default(""),
  PLAINGIT_OIDC_CLIENT_SECRET: z.string().default(""),
  PLAINGIT_OIDC_NAME: z.string().default("SSO"),
  PLAINGIT_GOOGLE_CLIENT_ID: z.string().default(""),
  PLAINGIT_GOOGLE_CLIENT_SECRET: z.string().default(""),
  PLAINGIT_PROTON_CLIENT_ID: z.string().default(""),
  PLAINGIT_PROTON_CLIENT_SECRET: z.string().default(""),
  // A private CA for imports, mirrors and integrations, as in the Go server: git reads
  // GIT_SSL_CAINFO, and SSL_CERT_FILE stands in for it and replaces the roots of the server's own
  // https calls.
  GIT_SSL_CAINFO: z.string().default(""),
  SSL_CERT_FILE: z.string().default(""),
  // Suite mode for the hosted Soroi Git. A Soroi auth database turns it on: Soroi Account signs
  // people in, and its workspaces own the repositories. gitd passes these through and does not list them.
  SOROI_AUTH_DATABASE_URL: z.string().default(""),
  SOROI_AUTH_SECRET: z.string().default(""),
  SOROI_DOMAIN: z.string().default("soroi.localhost"),
  // Comma-separated e-mails of the instance admins.
  SOROI_GIT_ADMINS: z
    .string()
    .default("")
    .transform((value) =>
      value
        .split(",")
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean),
    ),
  NODE_ENV: z.string().default("production"),
  // git runs from the PATH of the server.
  PATH: z.string().default("/usr/local/bin:/usr/bin:/bin"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(raw: Record<string, string | undefined>) {
  return serverEnvSchema.parse(raw);
}
