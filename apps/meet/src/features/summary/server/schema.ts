import type { Shape } from "~/features/summary/board";
import {
  bigserial,
  boolean,
  index,
  jsonb,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { meeting } from "~/features/meetings/server/schema";
import { DEFAULT_LANGUAGE } from "~/features/summary/speech";
import { meetSchema } from "~/platform/meet-schema";

// One call of a meeting: from the first person in until the room is empty. The link of a meeting
// works again and again, so a summary belongs to a call.
export const call = meetSchema.table(
  "call",
  {
    id: uuid().primaryKey().defaultRandom(),
    meetingId: uuid()
      .notNull()
      .references(() => meeting.id, { onDelete: "cascade" }),
    startedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    // The last join.
    seenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    // Null until someone in the call, or "always on" of a host, chose.
    summaryOn: boolean(),
    // What people speak. Every browser in the call listens for this language.
    language: text().notNull().default(DEFAULT_LANGUAGE),
    summary: text().notNull().default(""),
    board: jsonb().$type<Shape[]>(),
    // The AI that writes this call: its MCP connection, its name and its last tool call.
    agentId: text(),
    agentName: text(),
    agentSeenAt: timestamp({ withTimezone: true }),
  },
  (table) => [index("call_meeting_idx").on(table.meetingId, table.startedAt)],
);

// What people said, only for the AI that writes the summary. Deleted after a day.
export const callLine = meetSchema.table(
  "call_line",
  {
    // Also the reading position: the AI asks for lines after an id.
    id: bigserial({ mode: "number" }).primaryKey(),
    callId: uuid()
      .notNull()
      .references(() => call.id, { onDelete: "cascade" }),
    speaker: text().notNull(),
    text: text().notNull(),
    saidAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("call_line_call_idx").on(table.callId, table.id)],
);

// A person's own choice, for the calls of their workspaces.
export const person = meetSchema.table("person", {
  userId: uuid().primaryKey(),
  alwaysSummarize: boolean().notNull().default(false),
  language: text().notNull().default(DEFAULT_LANGUAGE),
});
