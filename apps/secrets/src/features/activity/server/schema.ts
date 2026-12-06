import { index, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { secretsSchema } from "~/platform/pg-schema";

// Append-only. No foreign keys, so the log outlives deleted projects, secrets and people.
export const activity = secretsSchema.table(
  "activity",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    projectId: uuid(),
    secretId: uuid(),
    // Null when a share link is opened by someone without an account.
    actorId: uuid(),
    // The person a grant or revoke is about.
    subjectId: uuid(),
    action: text({
      enum: [
        "project.create",
        "project.rename",
        "project.delete",
        "secret.create",
        "secret.update",
        "secret.delete",
        "secret.reveal",
        "secret.copy",
        // An AI agent revealed the value over the Soroi MCP, as the person.
        "secret.agent_reveal",
        "secret.export",
        "access.grant",
        "access.change",
        "access.revoke",
        "person.revoke",
        "rotation.dismiss",
        "share.create",
        "share.open",
        "share.delete",
        // End-to-end vaults. The server sees only that an item changed, never its content.
        "vault.create",
        "vault.rotate",
        "vault.key_grant",
        // A server-sealed project moved to end-to-end. Its values left the server once, to the mover.
        "vault.migrate_start",
        "vault.migrate",
        "item.create",
        "item.update",
        "item.delete",
        "item.restore",
        // The client reports these. The server cannot see when a person opens an end-to-end item.
        "item.reveal",
        "item.copy",
        "item.keep",
      ],
    }).notNull(),
    // Names at the time of the event, for rows whose project or secret is gone.
    label: text(),
    ip: text(),
    at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.workspaceId, t.at),
    index().on(t.secretId),
    index().on(t.actorId),
  ],
);
