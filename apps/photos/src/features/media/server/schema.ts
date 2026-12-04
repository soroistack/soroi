import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const photosSchema = pgSchema("photos");

export const mediaKind = photosSchema.enum("media_kind", ["photo", "video"]);

export type CameraSettings = {
  lens?: string;
  iso?: number;
  aperture?: number;
  exposure?: string;
  focalLength?: number;
};

// One photo or video of one person. The original file stays on disk as it was uploaded.
export const media = photosSchema.table(
  "media",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    ownerId: uuid().notNull(),
    kind: mediaKind().notNull(),
    fileName: text().notNull(),
    mime: text().notNull(),
    size: bigint({ mode: "number" }).notNull(),
    sha256: text().notNull(),
    // After EXIF rotation. 0 when no tool could read the file.
    width: integer().notNull().default(0),
    height: integer().notNull().default(0),
    durationMs: integer(),
    // The wall-clock time where the photo was taken, without a zone, as cameras store it.
    takenAt: timestamp({ mode: "string" }).notNull(),
    latitude: doublePrecision(),
    longitude: doublePrecision(),
    place: text(),
    camera: text(),
    settings: jsonb().$type<CameraSettings>().notNull().default({}),
    // People write these, or their own AI agent over MCP. Search reads them.
    description: text().notNull().default(""),
    labels: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    favorite: boolean().notNull().default(false),
    // In the person's private collection: hidden everywhere else and served only while it is unlocked.
    locked: boolean().notNull().default(false),
    // False when no thumbnail could be made, for example for RAW files.
    hasThumb: boolean().notNull().default(false),
    uploadedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("media_owner_file_unique").on(
      table.workspaceId,
      table.ownerId,
      table.sha256,
    ),
    index("media_owner_taken_idx").on(
      table.workspaceId,
      table.ownerId,
      table.takenAt,
    ),
  ],
);
