import { index, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { secretsSchema } from "~/platform/pg-schema";

// Append-only. No foreign keys, so the log outlives deleted projects, items and people.
export const activity = secretsSchema.table(
  "activity",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    projectId: uuid(),
    itemId: uuid(),
    // Null when a share link is opened by someone without an account.
    actorId: uuid(),
    // The person a grant or revoke is about.
    subjectId: uuid(),
    action: text({
      enum: [
        "project.create",
        "project.rename",
        "project.delete",
        "access.grant",
        "access.change",
        "access.revoke",
        "person.revoke",
        "share.create",
        "share.open",
        "share.delete",
        // The server sees only that something changed, never an item's content.
        "vault.create",
        "vault.rotate",
        "vault.key_grant",
        "item.create",
        "item.update",
        "item.delete",
        "item.restore",
        // The browser reports these. The server cannot see when a person opens an item.
        "item.reveal",
        "item.copy",
        "item.keep",
      ],
    }).notNull(),
    // The project name at the time of the event, for rows whose project is gone.
    label: text(),
    ip: text(),
    at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.workspaceId, t.at),
    index().on(t.itemId),
    index().on(t.actorId),
  ],
);
