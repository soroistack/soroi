import type { DesignSpec } from "~/features/designs/spec";
import { index, jsonb, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { postsSchema } from "~/features/posts/server/schema";

// A brand's recurring kind of post, saved from a design. New designs can start from it.
export const postType = postsSchema.table(
  "post_type",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    // The design language it belongs to. Null means any post may use it.
    languageId: uuid(),
    name: text().notNull(),
    spec: jsonb().$type<DesignSpec>().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.workspaceId)],
);
