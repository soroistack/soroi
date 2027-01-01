import type { ApiDoc } from "~/features/api-doc/api-doc";
import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  json,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { apisSchema } from "~/platform/apis-schema";

export const CHANGE_SOURCES = ["app", "agent", "file"] as const;
export type ChangeSource = (typeof CHANGE_SOURCES)[number];

const now = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const keys = () =>
  text()
    .array()
    .notNull()
    .default(sql`'{}'::text[]`);

export const project = apisSchema.table(
  "project",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    name: text().notNull(),
    doc: json().$type<ApiDoc>().notNull(),
    // Goes up with every save. An upload names the version it started from, so it never writes over
    // somebody else's change.
    version: integer().notNull().default(1),
    // The public address is /<slug>. Unique over all workspaces.
    slug: text().notNull(),
    published: boolean().notNull().default(false),
    // After the first publishing, new endpoints and flows stay private until the owner adds them.
    firstPublishedAt: timestamp({ withTimezone: true }),
    // Endpoint and flow keys that stay off the public page.
    leftOut: keys(),
    // The part of leftOut that came in by itself, after publishing. The owner has not looked at it.
    newKeys: keys(),
    // Server addresses the public page may show.
    publicServers: keys(),
    createdBy: uuid().notNull(),
    createdAt: now(),
    updatedBy: uuid().notNull(),
    updatedAt: now(),
    updatedFrom: text().$type<ChangeSource>().notNull(),
  },
  (table) => [index().on(table.workspaceId), uniqueIndex().on(table.slug)],
);
