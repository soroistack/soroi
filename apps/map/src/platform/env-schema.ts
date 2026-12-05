import { z } from "zod/v4";

// The env schemas. Pure: `env.ts` is the only module that passes `process.env` in.

const appEnv = z
  .enum(["development", "test", "production"])
  .default("development");

export const clientEnvSchema = z.object({
  VITE_APP_ENV: appEnv,
});

export const serverEnvSchema = z.object({
  ...clientEnvSchema.shape,
  APP_ENV: appEnv,
  BASE_URL: z
    .string()
    .startsWith("http")
    .refine((value) => !value.endsWith("/"), {
      message: "BASE_URL cannot end with a slash",
    }),
  PORT: z.string().optional(),
  POSTGRES_URL: z.string().startsWith("postgres"),
  AUTH_SECRET: z.string().min(32),
  // Every app runs on a subdomain of this domain and shares the session cookie.
  SOROI_DOMAIN: z.string().default("soroi.localhost"),
  DEV_LOGIN: z.string().optional(),
  // Tiles, fonts and the OSM extract. Built by `pnpm data:build`.
  MAP_DATA_DIR: z.string().default("data"),
  // The PMTiles file inside MAP_DATA_DIR.
  MAP_TILES: z.string().default("estonia.pmtiles"),
  // The low-detail world tiles inside MAP_DATA_DIR, shown outside the region.
  MAP_WORLD_TILES: z.string().default("world.pmtiles"),
  // The road graph file inside MAP_DATA_DIR, built by `pnpm data:routing`.
  MAP_GRAPH: z.string().default("estonia.graph"),
  // Polls open traffic feeds. Off in tests.
  TRAFFIC_FEEDS: z.enum(["on", "off"]).default("on"),
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(source: Record<string, string | undefined>) {
  return serverEnvSchema.parse(source);
}
