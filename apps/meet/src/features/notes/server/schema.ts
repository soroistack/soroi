import type { Board } from "~/features/notes/board";
import {
  bigserial,
  boolean,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { meeting } from "~/features/meetings/server/schema";
import { meetSchema } from "~/platform/meet-schema";

// One call of a meeting: from the first person in until the room is empty. The link of a meeting
// works again and again, so notes belong to a call. A guest reaches only the call they are in.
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
    transcriptOn: boolean().notNull().default(false),
    boardOn: boolean().notNull().default(false),
    board: jsonb().$type<Board>(),
    boardRevision: integer().notNull().default(0),
  },
  (table) => [index("call_meeting_idx").on(table.meetingId, table.startedAt)],
);

export const callLine = meetSchema.table(
  "call_line",
  {
    // Also the reading position: agents ask for lines after an id.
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

// One join of a call, by LiveKit identity. Guests read only the words between the two times.
export const callPerson = meetSchema.table("call_person", {
  identity: text().primaryKey(),
  callId: uuid()
    .notNull()
    .references(() => call.id, { onDelete: "cascade" }),
  guest: boolean().notNull(),
  // When LiveKit showed them in the room. Null until they are in.
  firstSeenAt: timestamp({ withTimezone: true }),
  lastSeenAt: timestamp({ withTimezone: true }),
});

// A person's own choice, for every workspace.
export const person = meetSchema.table("person", {
  userId: uuid().primaryKey(),
  alwaysTranscribe: boolean().notNull().default(false),
});
