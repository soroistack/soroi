import {
  date,
  index,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { timeSchema } from "~/platform/time-schema";

// An admin asks a person about one entry or about their hours in a period.
export const question = timeSchema.table(
  "question",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    askedBy: uuid().notNull(),
    // The person whose hours the question is about.
    personId: uuid().notNull(),
    // Set for a question about one entry. The id stays when the entry is deleted.
    entryId: uuid(),
    // Set for a question about a period.
    startDate: date({ mode: "string" }),
    endDate: date({ mode: "string" }),
    startsAt: timestamp({ withTimezone: true }),
    endsAt: timestamp({ withTimezone: true }),
    status: text({ enum: ["open", "resolved"] })
      .notNull()
      .default("open"),
    resolvedAt: timestamp({ withTimezone: true }),
    resolvedBy: uuid(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    // The last message, status change or change of an entry in question. Drives the notices.
    activityAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    activityBy: uuid().notNull(),
  },
  (table) => [
    index().on(table.workspaceId, table.personId, table.activityAt),
    index().on(table.workspaceId, table.activityAt),
    index().on(table.entryId),
  ],
);

export const questionMessage = timeSchema.table(
  "question_message",
  {
    id: uuid().primaryKey().defaultRandom(),
    questionId: uuid()
      .notNull()
      .references(() => question.id, { onDelete: "cascade" }),
    authorId: uuid().notNull(),
    body: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.questionId, table.createdAt)],
);

// When a person last opened a question. Newer activity by someone else is a notice.
export const questionRead = timeSchema.table(
  "question_read",
  {
    questionId: uuid()
      .notNull()
      .references(() => question.id, { onDelete: "cascade" }),
    userId: uuid().notNull(),
    readAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.questionId, table.userId] })],
);
