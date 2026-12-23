import { z } from "zod/v4";

export const INTERVALS = [60, 180, 300, 600, 1800, 3600] as const;

export const DEFAULT_INTERVAL = 180;

export function intervalLabel(seconds: number) {
  return seconds < 3600 ? `${seconds / 60} min` : `${seconds / 3600} h`;
}

// A monitor URL is a plain http(s) address without a user name or password.
export function monitorUrlProblem(raw: string) {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return "Enter a full address, like https://example.com.";
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return "The address must start with https:// or http://.";
  }
  if (url.username || url.password) {
    return "Addresses with a user name or password are not supported.";
  }
  return null;
}

export const monitorInput = z.object({
  name: z.string().trim().min(1, "Give the monitor a name.").max(80),
  url: z
    .string()
    .trim()
    .max(2000)
    .refine((value) => monitorUrlProblem(value) === null, {
      message: "Enter a full https:// or http:// address.",
    }),
  intervalSeconds: z
    .number()
    .int()
    .refine((value) => (INTERVALS as readonly number[]).includes(value), {
      message: "Pick one of the intervals.",
    })
    .default(DEFAULT_INTERVAL),
  expectedStatus: z.number().int().min(100).max(599).nullable().default(null),
  keyword: z
    .string()
    .trim()
    .max(200)
    .nullable()
    .default(null)
    .transform((value) => value || null),
  slowMs: z.number().int().min(100).max(30_000).default(2000),
});

export type MonitorInput = z.input<typeof monitorInput>;
