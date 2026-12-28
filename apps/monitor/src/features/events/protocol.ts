import type {
  Breadcrumb,
  NormalizedEvent,
} from "~/features/events/event-types";
import { z } from "zod/v4";

// The Soroi Monitor ingest protocol: one JSON event per POST to /api/<project>/events.
// Every SDK (JS, PHP, Python) sends this shape. It is also the HTTP API for other languages.

const text = (max: number) =>
  z
    .string()
    .transform((value) => value.slice(0, max))
    .optional()
    .nullable();

const frameSchema = z.object({
  file: z.string().max(1000).default("<unknown>"),
  function: text(300),
  line: z.number().int().optional().nullable(),
  column: z.number().int().optional().nullable(),
  inApp: z.boolean().optional(),
  context: z
    .object({
      pre: z.array(z.string().max(500)).max(10).default([]),
      line: z.string().max(500),
      post: z.array(z.string().max(500)).max(10).default([]),
    })
    .optional()
    .nullable(),
});

const breadcrumbsSchema = z
  .array(
    z.object({
      timestamp: z.union([z.string(), z.number()]).optional(),
      category: z.string().max(60).default("default"),
      message: z.string().max(1000).default(""),
      level: z.enum(["fatal", "error", "warning", "info"]).optional(),
    }),
  )
  .max(100)
  .default([]);

const sdkSchema = z
  .object({ name: z.string().max(60), version: z.string().max(30) })
  .optional();

export const eventSchema = z.object({
  id: z.string().max(64).optional(),
  timestamp: z.union([z.string(), z.number()]).optional(),
  platform: z.string().max(40).default("other"),
  sdk: sdkSchema,
  level: z.enum(["fatal", "error", "warning", "info"]).default("error"),
  release: text(200),
  environment: text(60),
  message: text(5000),
  exception: z
    .object({
      type: z.string().max(200).default("Error"),
      message: z.string().max(5000).default(""),
      frames: z.array(frameSchema).max(100).default([]),
    })
    .optional()
    .nullable(),
  request: z
    .object({
      method: z.string().max(10).default("GET"),
      url: z.string().max(2000),
      headers: z.record(z.string(), z.string().max(1000)).optional(),
    })
    .optional()
    .nullable(),
  user: z
    .object({
      id: z.union([z.string(), z.number()]).optional().nullable(),
      email: z.string().max(200).optional().nullable(),
      ipAddress: z.string().max(60).optional().nullable(),
    })
    .optional()
    .nullable(),
  tags: z.record(z.string().max(60), z.string().max(200)).default({}),
  breadcrumbs: breadcrumbsSchema,
});

export type IncomingEvent = z.input<typeof eventSchema>;

// A bug report a person writes in the app: one JSON object per POST to /api/<project>/reports.
// SDKs send it with sendReport / send_report, even when automatic error reports are off.
export const reportSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1)
    .transform((value) => value.slice(0, 10_000)),
  email: z
    .string()
    .trim()
    .max(200)
    .optional()
    .nullable()
    .transform((value) => value || null),
  release: text(200),
  environment: text(60),
  platform: z.string().max(40).default("other"),
  sdk: sdkSchema,
  tags: z.record(z.string().max(60), z.string().max(200)).default({}),
  breadcrumbs: breadcrumbsSchema,
  lastEventId: z.string().max(64).optional().nullable(),
});

export type IncomingReport = z.input<typeof reportSchema>;

function toDate(value: string | number | undefined, fallback: Date) {
  if (value === undefined) return fallback;
  const date = new Date(value);
  // Events from the future or from long ago are clock errors.
  const skew = Math.abs(date.getTime() - fallback.getTime());
  return Number.isNaN(date.getTime()) || skew > 86_400_000 ? fallback : date;
}

export function toNormalizedEvent(
  input: z.output<typeof eventSchema>,
  receivedAt: Date,
  clientIp: string | null,
): NormalizedEvent {
  return {
    eventId: (input.id ?? crypto.randomUUID()).replaceAll("-", ""),
    platform: input.platform,
    sdk: input.sdk ? `${input.sdk.name}/${input.sdk.version}` : null,
    level: input.level,
    timestamp: toDate(input.timestamp, receivedAt),
    release: input.release ?? null,
    environment: input.environment ?? null,
    message: input.message ?? null,
    exception: input.exception
      ? {
          type: input.exception.type,
          message: input.exception.message,
          frames: input.exception.frames.map((frame) => ({
            file: frame.file,
            function: frame.function ?? null,
            line: frame.line ?? null,
            column: frame.column ?? null,
            inApp:
              frame.inApp ??
              !/node_modules|\/vendor\/|site-packages|^node:/.test(frame.file),
            context: frame.context ?? null,
          })),
        }
      : null,
    request: input.request
      ? {
          method: input.request.method,
          url: input.request.url,
          headers: input.request.headers,
        }
      : null,
    user:
      input.user || clientIp
        ? {
            id: input.user?.id == null ? undefined : String(input.user.id),
            email: input.user?.email ?? undefined,
            ipAddress: input.user?.ipAddress ?? clientIp ?? undefined,
          }
        : null,
    tags: input.tags,
    breadcrumbs: normalizeBreadcrumbs(input.breadcrumbs, receivedAt),
  };
}

function normalizeBreadcrumbs(
  crumbs: z.output<typeof breadcrumbsSchema>,
  receivedAt: Date,
): Breadcrumb[] {
  return crumbs.slice(-50).map((crumb) => ({
    timestamp: toDate(crumb.timestamp, receivedAt).toISOString(),
    category: crumb.category,
    message: crumb.message,
    level: crumb.level,
  }));
}

export type NormalizedReport = {
  message: string;
  email: string | null;
  release: string | null;
  environment: string | null;
  platform: string;
  sdk: string | null;
  tags: Record<string, string>;
  breadcrumbs: Breadcrumb[];
  lastEventId: string | null;
  createdAt: Date;
};

export function toNormalizedReport(
  input: z.output<typeof reportSchema>,
  receivedAt: Date,
): NormalizedReport {
  return {
    message: input.message,
    email: input.email,
    release: input.release ?? null,
    environment: input.environment ?? null,
    platform: input.platform,
    sdk: input.sdk ? `${input.sdk.name}/${input.sdk.version}` : null,
    tags: input.tags,
    breadcrumbs: normalizeBreadcrumbs(input.breadcrumbs, receivedAt),
    // Event ids are stored without dashes.
    lastEventId: input.lastEventId?.replaceAll("-", "") || null,
    createdAt: receivedAt,
  };
}
